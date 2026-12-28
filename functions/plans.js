/**
 * Katalog paket langganan LLK + aturan perpanjangan.
 * Dipisah dari index.js supaya bisa diuji tanpa Firebase (lihat test/).
 *
 * Harga & batas murid HARUS sama dengan LLK_PLANS di index.html (aplikasi).
 */
const crypto = require('crypto');

const DAY_MS = 24 * 60 * 60 * 1000;
const DURATION_MS = { monthly: 30 * DAY_MS, yearly: 365 * DAY_MS };

// Batas murid AKTIF per tingkat paket (Infinity = tanpa batas)
const TIER_LIMITS = { basic: 10, up: 40, unlimited: Infinity };

const PLANS = {
  basic_monthly: { tier: 'basic', period: 'monthly', price: 35000, label: 'Pro Basic Bulanan' },
  up_monthly: { tier: 'up', period: 'monthly', price: 75000, label: 'Pro Up Bulanan' },
  up_yearly: { tier: 'up', period: 'yearly', price: 700000, label: 'Pro Up Tahunan' },
  unlimited_monthly: { tier: 'unlimited', period: 'monthly', price: 100000, label: 'Pro Unlimited Bulanan' },
  unlimited_yearly: { tier: 'unlimited', period: 'yearly', price: 1000000, label: 'Pro Unlimited Tahunan' },
};

// Paket lama (sebelum ada tingkatan) — hanya untuk memproses order lama yang
// masih tertunda di webhook. Tidak bisa lagi dipakai membuat transaksi baru.
const LEGACY_PLANS = {
  monthly: { tier: 'unlimited', period: 'monthly', price: 40000, label: 'Pro Bulanan' },
  yearly: { tier: 'unlimited', period: 'yearly', price: 400000, label: 'Pro Tahunan' },
};

function resolvePlan(key) {
  return PLANS[key] || LEGACY_PLANS[key] || null;
}

/**
 * Hitung status langganan setelah pembayaran plan `planKey` berhasil.
 * - Paket SAMA dengan yang masih aktif → masa aktif ditambahkan di ujungnya.
 * - Paket BERBEDA (naik/turun paket) → paket baru berlaku mulai sekarang;
 *   sisa masa paket lama tidak dibawa.
 * Pelanggan lama tanpa field `tier` dianggap 'unlimited'.
 *
 * opts.hitungNilai (dipakai saat mengaktifkan pembayaran): uang yang sudah dibayar tidak hangus karena beda paket.
 * - Membayar paket LEBIH RENDAH saat paket lebih tinggi aktif → paket tinggi tetap, masanya ditambah
 *   senilai pembayaran itu (Basic Rp35.000 di atas Unlimited Rp100.000/bulan = 11 hari).
 * - Membayar paket LEBIH TINGGI dengan harga penuh → sisa paket lama ditambahkan senilai harganya.
 *   opts.diskon (harga sudah dipotong khusus naik paket) → sisa paket lama tidak dibawa, seperti tertulis di aplikasi.
 */
function hargaPerHari(plan) { return plan.price / (DURATION_MS[plan.period] / DAY_MS); }
function nextSubscription(current, planKey, nowMs, opts = {}) {
  const plan = resolvePlan(planKey);
  if (!plan) throw new Error('Plan tidak dikenal: ' + planKey);
  const curEnds = current && current.subscriptionEndsMs ? current.subscriptionEndsMs : 0;
  const curActive = !!current && current.status === 'active' && curEnds > nowMs;
  const curTier = curActive ? current.tier || 'unlimited' : null;
  if (opts.hitungNilai && curTier && curTier !== plan.tier) {
    // Tanpa data paket lama: anggap bulanan di tingkat yang sama
    const curKey = resolvePlan(current.plan) && resolvePlan(current.plan).tier === curTier ? current.plan : curTier + '_monthly';
    const kurs = hargaPerHari(plan) / hargaPerHari(resolvePlan(curKey));
    if (TIER_RANK[plan.tier] < TIER_RANK[curTier]) {
      const hari = Math.ceil((DURATION_MS[plan.period] / DAY_MS) * kurs);
      return { tier: curTier, plan: curKey, startsMs: curEnds, subscriptionEndsMs: curEnds + hari * DAY_MS };
    }
    const bawaan = opts.diskon ? 0 : Math.ceil((curEnds - nowMs) / DAY_MS / kurs);
    return { tier: plan.tier, plan: planKey, startsMs: nowMs, subscriptionEndsMs: nowMs + DURATION_MS[plan.period] + bawaan * DAY_MS };
  }
  const base = curTier === plan.tier ? curEnds : nowMs;
  return { tier: plan.tier, plan: planKey, startsMs: base, subscriptionEndsMs: base + DURATION_MS[plan.period] };
}

/**
 * Riwayat pembelian langganan untuk ditampilkan ke pengguna.
 * `orders`: order yang sudah dibayar {id, plan, label, grossAmount, paidAtMs, activeFromMs?, activeUntilMs?}.
 * Order baru menyimpan activeFromMs/activeUntilMs saat diaktifkan; order lama
 * dihitung ulang berurutan memakai aturan yang sama (nextSubscription).
 * sinceMs = awal masa berlangganan tanpa putus yang masih berjalan (null kalau sudah habis).
 */
function purchaseHistory(orders, nowMs) {
  const list = (orders || []).filter((o) => o && o.paidAtMs && resolvePlan(o.plan))
    .slice().sort((a, b) => a.paidAtMs - b.paidAtMs);
  let cur = null, chainStart = null, prevUntil = 0;
  const out = list.map((o) => {
    const plan = resolvePlan(o.plan);
    let from = o.activeFromMs, until = o.activeUntilMs;
    if (!(from && until)) {
      const next = nextSubscription(cur, o.plan, o.paidAtMs);
      from = next.startsMs; until = next.subscriptionEndsMs;
    }
    if (chainStart === null || from > prevUntil) chainStart = from;
    prevUntil = Math.max(prevUntil, until);
    cur = { status: 'active', tier: plan.tier, subscriptionEndsMs: until };
    return { id: o.id, plan: o.plan, label: o.label || plan.label, amount: o.grossAmount || 0,
      paidAtMs: o.paidAtMs, activeFromMs: from, activeUntilMs: until };
  });
  return { purchases: out.reverse(), sinceMs: prevUntil > nowMs ? chainStart : null };
}

// Naik paket (pelanggan BERBAYAR yang masih aktif pindah ke tingkat lebih tinggi):
//   langganan sekarang BULANAN → paket bulanan diskon 50%, paket tahunan diskon 10%
//   langganan sekarang TAHUNAN → paket tahunan diskon 50%, pindah ke bulanan TANPA diskon
// HARUS sama dengan llkUpgradeDiscount() di index.html.
const UPGRADE_DISCOUNT = { monthly: { monthly: 0.5, yearly: 0.1 }, yearly: { monthly: 0, yearly: 0.5 } };
const TIER_RANK = { basic: 0, up: 1, unlimited: 2 };

/**
 * Harga yang ditagih untuk `planKey`, dihitung dari langganan sekarang (dokumen subscriptions).
 * Trial, tester, dan langganan yang sudah habis tidak mendapat diskon naik paket.
 */
function priceFor(current, planKey, nowMs) {
  const plan = resolvePlan(planKey);
  if (!plan) throw new Error('Plan tidak dikenal: ' + planKey);
  const curEnds = current && current.subscriptionEndsMs ? current.subscriptionEndsMs : 0;
  const paidActive = !!current && current.status === 'active' && !current.isTester && curEnds > nowMs;
  const curTier = paidActive ? current.tier || 'unlimited' : null;
  const upgrade = !!curTier && TIER_RANK[plan.tier] > TIER_RANK[curTier];
  if (!upgrade) return { price: plan.price, fullPrice: plan.price, upgrade: false, discount: 0 };
  const curPlan = resolvePlan(current.plan);
  const curPeriod = curPlan ? curPlan.period : 'monthly';
  const discount = UPGRADE_DISCOUNT[curPeriod][plan.period];
  if (!discount) return { price: plan.price, fullPrice: plan.price, upgrade: false, discount: 0 };
  return { price: Math.round(plan.price * (1 - discount)), fullPrice: plan.price, upgrade: true, discount };
}

// Kunci dokumen trialUsage: hash email (bukan email mentah) supaya koleksi
// ini tidak menyimpan alamat email pengguna yang sudah menghapus akunnya.
function trialKey(email) {
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return null;
  return crypto.createHash('sha256').update(norm).digest('hex');
}

module.exports = { DAY_MS, DURATION_MS, TIER_LIMITS, PLANS, LEGACY_PLANS, UPGRADE_DISCOUNT, resolvePlan, nextSubscription, priceFor, purchaseHistory, trialKey };
