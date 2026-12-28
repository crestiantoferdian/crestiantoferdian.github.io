const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const crypto = require('crypto');
const { PLANS, resolvePlan, nextSubscription, priceFor, purchaseHistory, trialKey } = require('./plans');
const OP = require('./orgPlans');
const N = require('./notify');
const R = require('./reminders');
const FC = require('./fercash');
const PB = require('./playbilling');
const { defineSecret } = require('firebase-functions/params');

// Kunci rahasia Fercash (aplikasi keuangan pemilik). Disimpan di Firebase Secret Manager,
// BUKAN di kode / .env:  firebase functions:secrets:set FERCASH_SECRET
// Wajib didaftarkan (runWith secrets) di setiap fungsi yang bisa mengaktifkan order Midtrans.
const FERCASH_SECRET = defineSecret('FERCASH_SECRET');

admin.initializeApp();
const db = admin.firestore();

// Diambil dari file functions/.env (lihat README untuk cara membuatnya)
const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY;
const MIDTRANS_IS_PRODUCTION = process.env.MIDTRANS_IS_PRODUCTION === 'true';
const MIDTRANS_BASE_URL = MIDTRANS_IS_PRODUCTION
  ? 'https://app.midtrans.com'
  : 'https://app.sandbox.midtrans.com';
function midtransAuthHeader(key) {
  return 'Basic ' + Buffer.from((key || MIDTRANS_SERVER_KEY) + ':').toString('base64');
}

// LLK V2 (Lembaga) punya pengaturan Midtrans sendiri supaya V2 bisa diuji di
// SANDBOX walau V1 sudah PRODUCTION. Kalau kosong: kunci sama dengan V1, mode sandbox.
const MIDTRANS_V2_SERVER_KEY = process.env.MIDTRANS_V2_SERVER_KEY || MIDTRANS_SERVER_KEY;
const MIDTRANS_V2_IS_PRODUCTION = process.env.MIDTRANS_V2_IS_PRODUCTION === 'true';
function midtransCfg(order) {
  const v2 = !!order && order.type === 'org';
  const prod = v2 ? MIDTRANS_V2_IS_PRODUCTION : MIDTRANS_IS_PRODUCTION;
  return {
    key: v2 ? MIDTRANS_V2_SERVER_KEY : MIDTRANS_SERVER_KEY,
    env: prod ? 'production' : 'sandbox',
    snap: prod ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com',
    api: prod ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com',
  };
}
// Status transaksi langsung dari Midtrans; null kalau transaksi order itu tidak ada / kunci ditolak.
async function fetchMidtransStatus(cfg, orderId) {
  const resp = await fetch(`${cfg.api}/v2/${encodeURIComponent(orderId)}/status`, {
    headers: { Accept: 'application/json', Authorization: midtransAuthHeader(cfg.key) },
  });
  const st = await resp.json().catch(() => null);
  return st && st.transaction_status && String(st.order_id) === orderId ? st : null;
}
function isPaidStatus(transaction_status, fraud_status) {
  return (transaction_status === 'capture' && fraud_status === 'accept') ||
    transaction_status === 'settlement';
}

// Email (Resend atau Gmail) & Telegram: lihat notify.js untuk isi functions/.env

const TRIAL_DAYS = 31;


/**
 * Kirim email invoice/struk pembayaran setelah langganan berhasil diaktifkan,
 * plus chat Telegram ke pemilik. Kalau email/Telegram belum diisi di .env,
 * fungsi ini diam saja (tidak bikin webhook gagal).
 */
async function sendInvoiceEmail({ toEmail, orderId, plan, label, grossAmount, paidAtMs, subscriptionEndsMs, orgName, v2, env }) {
  const planLabel = label || (resolvePlan(plan) || {}).label || plan;
  // Email invoice ke pembeli + chat Telegram ke pemilik (lihat notify.js). Keduanya tidak pernah
  // menggagalkan aktivasi langganan.
  const mail = N.invoiceEmail({ orderId, label: planLabel, amount: grossAmount, paidAtMs, activeUntilMs: subscriptionEndsMs, orgName, v2 });
  await Promise.all([
    N.sendEmail({ to: toEmail, subject: mail.subject, html: mail.html }),
    N.sendTelegram(N.tgPaid({ v2, orderId, email: toEmail, label: planLabel, amount: grossAmount, orgName, activeUntilMs: subscriptionEndsMs, env })),
  ]);
}

/**
 * Catat pemasukan ke Fercash (lihat fercash.js). Hanya Midtrans PRODUCTION; tidak pernah
 * menggagalkan aktivasi (kesalahan cukup masuk log).
 *
 * ⚠️ HANYA untuk pembayaran MIDTRANS. Saat Google Play Billing dibuat nanti, JANGAN panggil
 * fungsi ini untuk pembelian Play: Fercash mencatat pendapatan Play dari laporan bulanan
 * Google Play, jadi kalau dikirim juga akan tercatat dua kali.
 */
async function catatDiFercash({ orderId, plan, label, grossAmount, v2, env }) {
  let secret = '';
  try { secret = FERCASH_SECRET.value(); } catch (e) { secret = ''; }
  const paket = label || (v2 ? '' : ((resolvePlan(plan) || {}).label || plan));
  return FC.kirimPemasukan({ orderId, grossAmount, label: paket, v2, env }, { secret });
}

/**
 * 1) Dipanggil otomatis oleh Firebase saat ada akun baru (login Google pertama kali).
 *    Ini SATU-SATUNYA tempat trial dimulai -> tidak bisa direset dari client.
 *    Trial hanya diberikan SEKALI per email: pemakaiannya dicatat di
 *    trialUsage/{hash email}, yang tidak ikut terhapus saat akun dihapus.
 *    Tanpa ini, "Hapus Akun" lalu login lagi = uid baru = trial baru.
 *
 *    Firebase bisa mengirim kejadian "akun baru" yang SAMA lebih dari sekali
 *    (dijamin minimal sekali, bukan tepat sekali). Karena itu semuanya dicek dan
 *    ditulis dalam SATU transaksi: kalau subscriptions/{uid} sudah ada, kejadian
 *    ini ulangan → tidak menulis apa pun dan tidak mengirim email/Telegram lagi.
 *    Catatan trialUsage milik akun yang sama (firstUid = uid ini) juga tidak
 *    dianggap "sudah pernah trial". (Kasus 11 Des 2026: kejadian ganda membuat
 *    pendaftar baru mendapat Telegram "ditolak" dan trial-nya tertimpa "expired".)
 */
exports.onUserCreate = functions.runWith({ timeoutSeconds: 120 }).auth.user().onCreate(async (user) => {
  const now = admin.firestore.Timestamp.now();
  const trialEnds = admin.firestore.Timestamp.fromMillis(
    now.toMillis() + TRIAL_DAYS * 24 * 60 * 60 * 1000
  );
  const key = trialKey(user.email);
  const subRef = db.collection('subscriptions').doc(user.uid);
  const usageRef = key ? db.collection('trialUsage').doc(key) : null;
  const result = await db.runTransaction(async (tx) => {
    // Semua baca dulu, baru tulis (aturan transaksi Firestore)
    const sub = await tx.get(subRef);
    const usage = usageRef ? await tx.get(usageRef) : null;
    if (sub.exists) return 'duplicate';
    const usedByOther = !!(usage && usage.exists && (usage.data() || {}).firstUid !== user.uid);
    if (usedByOther) {
      tx.set(subRef, {
        status: 'expired',
        trialDenied: 'already_used',
        trialStartedAt: null,
        trialEndsAt: now,
        subscriptionEndsAt: null,
        plan: null,
        tier: null,
        createdAt: now,
      });
      return 'denied';
    }
    if (usageRef && !(usage && usage.exists)) {
      tx.set(usageRef, { firstUid: user.uid, firstTrialAt: now });
    }
    tx.set(subRef, {
      status: 'trial',
      trialStartedAt: now,
      trialEndsAt: trialEnds,
      subscriptionEndsAt: null,
      plan: null,
      tier: null,
      createdAt: now,
    });
    return 'trial';
  });
  if (result === 'duplicate') {
    console.log('onUserCreate: kejadian ulangan untuk akun yang sama, dilewati:', user.uid);
    return;
  }
  if (result === 'denied') {
    console.log('Trial ditolak, email sudah pernah memakai trial:', user.uid);
    await welcomeNotify(user, { trialDenied: true });
    return;
  }
  await welcomeNotify(user, { trialEndsMs: trialEnds.toMillis() });
});

// Email "terima kasih sudah bergabung" ke pengguna baru + chat Telegram ke pemilik.
// Telegram menunggu sebentar laporan asal pendaftaran dari aplikasi V1 (Website / Play Store,
// lihat reportSignupSource); email selamat datang tidak ikut menunggu.
const SIGNUP_SOURCE_WAIT_MS = Number(process.env.SIGNUP_SOURCE_WAIT_MS || 45000);
async function waitSignupSource(uid) {
  const ref = db.collection('signupSource').doc(uid);
  const until = Date.now() + SIGNUP_SOURCE_WAIT_MS;
  for (;;) {
    const snap = await ref.get();
    if (snap.exists) return snap.data().source || null;
    if (Date.now() >= until) return null;
    await new Promise((r) => setTimeout(r, 2500));
  }
}
async function welcomeNotify(user, { trialEndsMs, trialDenied }) {
  const mail = N.welcomeEmail({ name: user.displayName, trialDays: TRIAL_DAYS, trialEndsMs, trialDenied });
  const emailSent = N.sendEmail({ to: user.email, subject: mail.subject, html: mail.html });
  const source = await waitSignupSource(user.uid).catch(() => null);
  await Promise.all([
    emailSent,
    N.sendTelegram(N.tgNewUser({ name: user.displayName, email: user.email, trialDenied, source })),
  ]);
}

/**
 * 1b) Dipanggil aplikasi sekali setelah login pertama: asal pendaftaran
 *     LLK V1: 'web' = website leslesanku.com, 'play' = aplikasi Play Store.
 *     Hanya diterima untuk akun yang baru dibuat (≤ 1 jam) dan tidak bisa ditimpa.
 */
exports.reportSignupSource = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  }
  const source = data && N.SIGNUP_SOURCE_LABEL[data.source] ? data.source : null;
  if (!source) throw new functions.https.HttpsError('invalid-argument', 'Sumber tidak dikenal.');
  const uid = context.auth.uid;
  const ref = db.collection('signupSource').doc(uid);
  if ((await ref.get()).exists) return { ok: true, already: true };
  let createdMs = 0;
  try {
    const u = await admin.auth().getUser(uid);
    createdMs = Date.parse(u.metadata && u.metadata.creationTime) || 0;
  } catch (e) { /* abaikan */ }
  if (!createdMs || Date.now() - createdMs > 60 * 60 * 1000) return { ok: false, notNew: true };
  await ref.set({ source, at: admin.firestore.Timestamp.now() });
  return { ok: true };
});

/**
 * 1c) LLK V2: lembaga baru dibuat (oleh pemiliknya dari aplikasi) → email selamat datang
 *     ke pemilik + chat Telegram ke pemilik LesLesanKu.
 */
exports.onOrgCreate = functions.firestore.document('orgs/{orgId}').onCreate(async (snap) => {
  const o = snap.data() || {};
  let email = null, name = null;
  try { const u = await admin.auth().getUser(o.ownerUid); email = u.email; name = u.displayName; } catch (e) { console.warn('Pemilik lembaga tidak ditemukan:', o.ownerUid); }
  const createdMs = o.createdAt && o.createdAt.toMillis ? o.createdAt.toMillis() : Date.now();
  const mail = N.orgWelcomeEmail({ name, orgName: o.name || 'Lembaga', trialDays: OP.ORG_TRIAL_DAYS, trialEndsMs: createdMs + OP.ORG_TRIAL_DAYS * 864e5 });
  await Promise.all([
    N.sendEmail({ to: email, subject: mail.subject, html: mail.html }),
    N.sendTelegram(N.tgNewOrg({ orgName: o.name || '-', name, email })),
  ]);
});

/**
 * 1c) LLK Lembaga: tiap pagi 08.00 WIB kirim pengingat H-3 & H-1 sebelum langganan / uji coba
 *     berakhir (email ke pemilik lembaga + Telegram ke pemilik LLK). Lihat reminders.js.
 */
exports.orgEndReminders = functions.pubsub.schedule('0 8 * * *').timeZone('Asia/Jakarta').onRun(async () => {
  const n = await R.runOrgEndReminders({ db, getUser: (uid) => admin.auth().getUser(uid), N, OP, nowMs: Date.now() });
  console.log('Pengingat lembaga terkirim:', n);
  return null;
});

/**
 * 1b) Saat akun dihapus: pastikan email ini tercatat sudah memakai trial.
 *     Menutup celah untuk akun lama yang dibuat sebelum trialUsage ada.
 */
exports.onUserDelete = functions.auth.user().onDelete(async (user) => {
  await db.collection('signupSource').doc(user.uid).delete().catch(() => {});
  const key = trialKey(user.email);
  if (!key) return;
  const usageRef = db.collection('trialUsage').doc(key);
  const usage = await usageRef.get();
  if (!usage.exists) {
    await usageRef.set({ firstUid: user.uid, recordedAtDelete: admin.firestore.Timestamp.now() });
  }
});

/**
 * 2) Dipanggil dari app (httpsCallable) saat user tekan tombol "Berlangganan".
 *    Membuat transaksi Snap di Midtrans dan mengembalikan token untuk dibuka di client.
 */
exports.createMidtransTransaction = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  }

  const uid = context.auth.uid;
  const plan = data.plan; // salah satu kunci PLANS, mis. 'up_monthly'
  if (!PLANS[plan]) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Paket tidak valid. Tutup lalu buka lagi aplikasinya supaya memuat daftar paket terbaru.'
    );
  }

  const orderId = `LLK-${uid.slice(0, 8)}-${Date.now()}`;
  // Harga dihitung di server: pelanggan berbayar yang naik paket mendapat diskon 50%
  const subSnap = await db.collection('subscriptions').doc(uid).get();
  const cur = subSnap.exists ? subSnap.data() : null;
  const pr = priceFor(cur && {
    status: cur.status, tier: cur.tier, plan: cur.plan, isTester: cur.isTester === true,
    subscriptionEndsMs: cur.subscriptionEndsAt ? cur.subscriptionEndsAt.toMillis() : 0,
  }, plan, Date.now());
  const grossAmount = pr.price;
  const email = context.auth.token.email || null; // disimpan supaya webhook nanti tahu ke mana kirim invoice

  await db.collection('orders').doc(orderId).set({
    uid,
    plan,
    grossAmount,
    ...(pr.upgrade ? { fullPrice: pr.fullPrice, discount: 'upgrade' + Math.round(pr.discount * 100), label: PLANS[plan].label + ' · diskon naik paket ' + Math.round(pr.discount * 100) + '%' } : {}),
    email,
    status: 'pending',
    createdAt: admin.firestore.Timestamp.now(),
  });

  const resp = await fetch(`${MIDTRANS_BASE_URL}/snap/v1/transactions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: midtransAuthHeader(),
    },
    body: JSON.stringify({
      transaction_details: { order_id: orderId, gross_amount: grossAmount },
      customer_details: { email: email || undefined },
    }),
  });
  const snapData = await resp.json();
  if (!resp.ok) {
    console.error('Gagal membuat transaksi Midtrans:', snapData);
    throw new functions.https.HttpsError('internal', 'Gagal membuat transaksi Midtrans.');
  }

  return { token: snapData.token, redirectUrl: snapData.redirect_url, orderId };
});

/**
 * 2b) LLK V2: Guru Admin membayar langganan lembaga / menambah slot Guru Mitra.
 *     Harga dihitung di server (orgPlans.js), bukan dari aplikasi.
 *     data: { orgId, action: 'subscribe', extra, period } | { orgId, action: 'addSlots', add }
 */
exports.createOrgTransaction = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  const uid = context.auth.uid;
  const orgId = String((data && data.orgId) || '');
  if (!orgId) throw new functions.https.HttpsError('invalid-argument', 'Lembaga tidak valid.');
  const [orgSnap, memSnap, slotsSnap] = await Promise.all([
    db.collection('orgs').doc(orgId).get(),
    db.collection('orgs').doc(orgId).collection('members').doc(uid).get(),
    db.collection('orgs').doc(orgId).collection('slots').get(),
  ]);
  if (!orgSnap.exists || !memSnap.exists || memSnap.data().role !== 'admin') {
    throw new functions.https.HttpsError('permission-denied', 'Hanya Guru Admin lembaga ini yang bisa membayar langganan.');
  }
  const o = orgSnap.data();
  const org = { ...o, activeUntilMs: o.activeUntil ? o.activeUntil.toMillis() : 0, createdAtMs: o.createdAt ? o.createdAt.toMillis() : Date.now() };
  const used = slotsSnap.size; // undangan + guru (Guru Admin yang ikut mengajar juga memakai slot)
  const now = Date.now();
  let order;
  if (data.action === 'subscribe') {
    const extra = data.extra, period = data.period;
    if (!Number.isInteger(extra) || extra < 0 || extra > OP.ORG_MAX_EXTRA || !OP.ORG_PERIODS[period]) {
      throw new functions.https.HttpsError('invalid-argument', 'Pilihan paket tidak valid.');
    }
    if (OP.ORG_BASE_SLOTS + extra < used) {
      throw new functions.https.HttpsError('failed-precondition', `Slot terpakai ${used} — pilih minimal ${used - OP.ORG_BASE_SLOTS} slot tambahan, atau keluarkan guru dulu.`);
    }
    if (OP.orgPaidActive(org, now) && OP.ORG_BASE_SLOTS + extra > (org.seats || 0)) {
      throw new functions.https.HttpsError('failed-precondition', 'Langganan masih aktif — tambah slot lewat tombol "Tambah Slot Guru".');
    }
    order = { action: 'subscribe', extra, period, grossAmount: OP.periodPrice(extra, period) };
  } else if (data.action === 'addSlots') {
    const add = data.add;
    if (!Number.isInteger(add) || add < 1 || (org.seats || 0) - OP.ORG_BASE_SLOTS + add > OP.ORG_MAX_EXTRA) {
      throw new functions.https.HttpsError('invalid-argument', 'Jumlah slot tidak valid.');
    }
    if (!OP.orgPaidActive(org, now)) {
      throw new functions.https.HttpsError('failed-precondition', 'Pilih paket langganan dulu (slot bisa dipilih di sana).');
    }
    const pr = OP.addSlotsPrice(org, add, now);
    order = { action: 'addSlots', add, period: pr.period, days: pr.days, grossAmount: pr.amount };
  } else {
    throw new functions.https.HttpsError('invalid-argument', 'Aksi tidak valid.');
  }
  if (order.grossAmount < 1000) throw new functions.https.HttpsError('invalid-argument', 'Nominal terlalu kecil.');

  const cfg = midtransCfg({ type: 'org' });
  const payer = await db.collection('subscriptions').doc(uid).get();
  if (!OP.orgPayAllowed({ env: cfg.env, isTester: payer.exists && payer.data().isTester === true, activeUntilMs: org.activeUntilMs })) {
    throw new functions.https.HttpsError('failed-precondition', 'Pembayaran LLK Lembaga belum dibuka. Tulis ke support@leslesanku.com kalau ingin melanjutkan.');
  }
  const orderId = `LLKO-${orgId.slice(0, 8)}-${now}`;
  const email = context.auth.token.email || null;
  const label = OP.orderLabel(order);
  await db.collection('orders').doc(orderId).set({
    type: 'org', orgId, uid, email, ...order, label, env: cfg.env, status: 'pending',
    createdAt: admin.firestore.Timestamp.now(),
  });
  const resp = await fetch(`${cfg.snap}/snap/v1/transactions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: midtransAuthHeader(cfg.key) },
    body: JSON.stringify({
      transaction_details: { order_id: orderId, gross_amount: order.grossAmount },
      item_details: [{ id: order.action, price: order.grossAmount, quantity: 1, name: label.slice(0, 50) }],
      customer_details: { email: email || undefined },
    }),
  });
  const snapData = await resp.json();
  if (!resp.ok) {
    console.error('Gagal membuat transaksi Midtrans (V2):', snapData);
    throw new functions.https.HttpsError('internal', 'Gagal membuat transaksi Midtrans.');
  }
  return { token: snapData.token, redirectUrl: snapData.redirect_url, orderId, grossAmount: order.grossAmount, env: cfg.env };
});

// V2: order lunas → perbarui slot & masa aktif lembaga + catat di riwayat pembayaran lembaga
async function activateOrgOrder(orderId) {
  const orderRef = db.collection('orders').doc(orderId);
  const result = await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) return { activated: false, notFound: true };
    const order = orderSnap.data();
    if (order.status === 'paid') return { activated: false, order };
    const orgRef = db.collection('orgs').doc(order.orgId);
    const orgSnap = await tx.get(orgRef);
    if (!orgSnap.exists) return { activated: false, order };
    const o = orgSnap.data();
    const payer = await tx.get(db.collection('subscriptions').doc(order.uid));
    if (!OP.orgPayAllowed({ env: midtransCfg(order).env, isTester: payer.exists && payer.data().isTester === true, activeUntilMs: o.activeUntil ? o.activeUntil.toMillis() : 0 })) {
      console.warn('Pembayaran uji coba (sandbox) tidak mengaktifkan lembaga:', orderId);
      return { activated: false, order };
    }
    const now = Date.now();
    const next = OP.nextOrg({ ...o, activeUntilMs: o.activeUntil ? o.activeUntil.toMillis() : 0, createdAtMs: o.createdAt ? o.createdAt.toMillis() : now }, order, now);
    const until = admin.firestore.Timestamp.fromMillis(next.activeUntilMs);
    tx.update(orgRef, { seats: next.seats, plan: next.plan, period: next.period, activeUntil: until, lastOrderId: orderId, billingUpdatedAt: admin.firestore.Timestamp.now() });
    tx.set(orgRef.collection('invoices').doc(orderId), {
      action: order.action, extra: order.extra == null ? null : order.extra, add: order.add || null, period: order.period,
      amount: order.grossAmount, label: order.label || OP.orderLabel(order), seats: next.seats, activeUntil: until,
      paidAt: admin.firestore.Timestamp.fromMillis(now), by: order.uid,
    });
    tx.update(orderRef, { status: 'paid', paidAt: admin.firestore.Timestamp.fromMillis(now) });
    return { activated: true, order, paidAtMs: now, subscriptionEndsMs: next.activeUntilMs, orgName: o.name || '' };
  });
  if (result.activated) {
    const env = midtransCfg(result.order).env;
    const label = result.order.label || OP.orderLabel(result.order);
    await Promise.all([
      sendInvoiceEmail({
        toEmail: result.order.email, orderId, label: result.order.label, grossAmount: result.order.grossAmount,
        paidAtMs: result.paidAtMs, subscriptionEndsMs: result.subscriptionEndsMs, orgName: result.orgName, v2: true, env,
      }),
      // Pemasukan Midtrans (LLK Lembaga) → Fercash, hanya production
      catatDiFercash({ orderId, label, grossAmount: result.order.grossAmount, v2: true, env }),
    ]);
  }
  return result;
}

/**
 * Aktifkan/perpanjang langganan untuk 1 order yang SUDAH DIBAYAR.
 * Dijalankan dalam transaksi Firestore: kalau notifikasi Midtrans datang
 * dobel di saat bersamaan (atau webhook & pengecekan manual bersamaan),
 * hanya satu yang berhasil — masa aktif tidak bertambah dua kali.
 */
async function activateOrder(orderId) {
  const orderRef = db.collection('orders').doc(orderId);
  const pre = await orderRef.get();
  if (pre.exists && pre.data().type === 'org') return activateOrgOrder(orderId);
  const result = await db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) return { activated: false, notFound: true };
    const order = orderSnap.data();
    if (order.status === 'paid') return { activated: false, order };
    const subRef = db.collection('subscriptions').doc(order.uid);
    const subSnap = await tx.get(subRef);
    const now = Date.now();
    const cur = subSnap.exists ? subSnap.data() : null;
    const next = nextSubscription(
      cur && {
        status: cur.status,
        tier: cur.tier,
        subscriptionEndsMs: cur.subscriptionEndsAt ? cur.subscriptionEndsAt.toMillis() : 0,
      },
      order.plan,
      now
    );
    tx.set(
      subRef,
      {
        status: 'active',
        plan: order.plan,
        tier: next.tier,
        subscriptionEndsAt: admin.firestore.Timestamp.fromMillis(next.subscriptionEndsMs),
        lastOrderId: orderId,
        updatedAt: admin.firestore.Timestamp.now(),
      },
      { merge: true }
    );
    // Periode aktif order ini disimpan supaya riwayat pembelian di aplikasi akurat
    tx.update(orderRef, { status: 'paid', paidAt: admin.firestore.Timestamp.fromMillis(now),
      activeFromMs: next.startsMs, activeUntilMs: next.subscriptionEndsMs });
    return { activated: true, order, paidAtMs: now, subscriptionEndsMs: next.subscriptionEndsMs };
  });

  if (result.activated) {
    // Kirim invoice — kalau gagal, tidak mempengaruhi langganan yang sudah aktif
    const order = result.order;
    let toEmail = order.email;
    if (!toEmail) {
      // Jaga-jaga untuk order lama (sebelum field `email` ada) — ambil dari Firebase Auth
      try {
        const userRecord = await admin.auth().getUser(order.uid);
        toEmail = userRecord.email;
      } catch (e) {
        console.warn('Tidak bisa ambil email user untuk invoice:', order.uid);
      }
    }
    const env = midtransCfg(order).env;
    await Promise.all([
      sendInvoiceEmail({
        toEmail,
        orderId,
        plan: order.plan,
        label: order.label,
        grossAmount: order.grossAmount,
        paidAtMs: result.paidAtMs,
        subscriptionEndsMs: result.subscriptionEndsMs,
        env,
      }),
      // Pemasukan Midtrans (LLK V1) → Fercash, hanya production
      catatDiFercash({ orderId, plan: order.plan, label: order.label, grossAmount: order.grossAmount, v2: false, env }),
    ]);
  }
  return result;
}

/**
 * 3) Endpoint HTTP yang didaftarkan sebagai "Payment Notification URL" di dashboard Midtrans.
 *    Ini yang benar-benar mengaktifkan/memperpanjang langganan setelah pembayaran sukses,
 *    DAN mengirim email invoice ke pembeli.
 */
exports.midtransWebhook = functions.runWith({ secrets: [FERCASH_SECRET] }).https.onRequest(async (req, res) => {
  try {
    const { order_id, status_code, signature_key } = req.body || {};
    let { gross_amount, transaction_status, fraud_status } = req.body || {};
    if (typeof order_id !== 'string' || !order_id || order_id.includes('/')) return res.status(400).send('Bad request');

    const orderRef = db.collection('orders').doc(order_id);
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      console.warn('Order tidak ditemukan:', order_id);
      return res.status(404).send('Order not found');
    }
    const order = orderSnap.data();
    const cfg = midtransCfg(order); // kunci milik jenis order ini (V1 / V2)
    const expected = crypto.createHash('sha512').update(order_id + status_code + gross_amount + cfg.key).digest('hex');
    if (expected !== signature_key) {
      // Sejak 28 Okt 2026 Midtrans menandatangani notifikasi dengan "Signature Secret Key", yang bisa
      // berbeda dari Server Key. Isi notifikasi seperti itu TIDAK dipercaya: tanyakan langsung ke Midtrans.
      const st = await fetchMidtransStatus(cfg, order_id);
      if (!st) {
        console.warn('Signature tidak cocok & transaksi tidak ada di Midtrans, ditolak:', order_id);
        return res.status(403).send('Invalid signature');
      }
      ({ gross_amount, transaction_status, fraud_status } = st);
    }
    if (Number(gross_amount) !== Number(order.grossAmount)) {
      console.warn('Nominal tidak cocok dengan order, diabaikan:', order_id, gross_amount, order.grossAmount);
      return res.status(400).send('Amount mismatch');
    }

    if (isPaidStatus(transaction_status, fraud_status)) {
      await activateOrder(order_id);
    } else if (['expire', 'cancel', 'deny'].includes(transaction_status) && order.status === 'pending') {
      await orderRef.update({ status: transaction_status });
    }

    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).send('Error');
  }
});

/**
 * 4) Dipanggil dari app: "Sudah bayar tapi belum aktif?" — dan otomatis
 *    setelah jendela pembayaran ditutup. Menanyakan status order-order milik
 *    user yang masih 'pending' LANGSUNG ke Midtrans, lalu mengaktifkan yang
 *    sudah lunas. Cadangan kalau notifikasi webhook gagal/terlambat.
 */
/**
 * 5) Riwayat pembelian langganan LLK V1 milik user yang login (untuk halaman
 *    "Paket & Harga" di aplikasi). Order tidak bisa dibaca langsung oleh client,
 *    jadi dirangkum di sini — hanya order yang sudah dibayar, tanpa data sensitif.
 */
exports.getMySubscriptionHistory = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  }
  const snap = await db.collection('orders')
    .where('uid', '==', context.auth.uid)
    .where('status', '==', 'paid')
    .limit(100)
    .get();
  const orders = snap.docs.map((d) => {
    const o = d.data();
    if (o.type === 'org') return null; // langganan Lembaga (V2) punya halaman sendiri
    return { id: d.id, plan: o.plan, label: o.label, grossAmount: o.grossAmount,
      paidAtMs: o.paidAt ? o.paidAt.toMillis() : 0, activeFromMs: o.activeFromMs, activeUntilMs: o.activeUntilMs };
  }).filter(Boolean);
  return purchaseHistory(orders, Date.now());
});

exports.checkMidtransPayment = functions.runWith({ secrets: [FERCASH_SECRET] }).https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  }
  const uid = context.auth.uid;
  const snap = await db.collection('orders')
    .where('uid', '==', uid)
    .where('status', '==', 'pending')
    .limit(10)
    .get();
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  let activated = 0;
  let checked = 0;
  for (const doc of snap.docs) {
    const order = doc.data();
    if (order.createdAt && order.createdAt.toMillis() < sevenDaysAgo) continue;
    checked++;
    const cfg = midtransCfg(order);
    const st = await fetchMidtransStatus(cfg, doc.id);
    if (!st) continue; // belum ada transaksi (pembeli belum memilih metode bayar) → lewati
    if (Number(st.gross_amount) !== Number(order.grossAmount)) {
      console.warn('Nominal status tidak cocok dengan order:', doc.id);
      continue;
    }
    if (isPaidStatus(st.transaction_status, st.fraud_status)) {
      const r = await activateOrder(doc.id);
      if (r.activated) activated++;
    } else if (['expire', 'cancel', 'deny'].includes(st.transaction_status)) {
      await doc.ref.update({ status: st.transaction_status });
    }
  }
  return { activated, checked };
});

/**
 * 6) Google Play Billing (aplikasi dari Play Store). Lihat playbilling.js.
 *    Memakai akun layanan Cloud Functions (tanpa kunci JSON); pemilik mengundang akun itu
 *    di Play Console (Pengguna & izin) dan mengaktifkan "Google Play Android Developer API".
 */
let _playClient = null;
function playClient() {
  if (!_playClient) {
    _playClient = PB.createPlayClient({
      getToken: async () => {
        const { GoogleAuth } = require('google-auth-library'); // dimuat saat dipakai saja
        const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] });
        return auth.getAccessToken();
      },
    });
  }
  return _playClient;
}
function playService() {
  return PB.createPlayService({ db, Timestamp: admin.firestore.Timestamp, client: playClient() });
}

/**
 * Dipanggil aplikasi setelah pembelian ATAU saat "Pulihkan Langganan".
 * data: { productId, purchaseToken }
 */
exports.verifyPlayPurchase = functions.https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Harus login dulu.');
  const productId = String((data && data.productId) || '');
  const purchaseToken = String((data && data.purchaseToken) || '');
  if (!productId || !purchaseToken || purchaseToken.length > 2000) {
    throw new functions.https.HttpsError('invalid-argument', 'Data pembelian tidak lengkap.');
  }
  try {
    const r = await playService().applyPurchase(context.auth.uid, purchaseToken, { fromUser: true });
    return { access: r.access, action: r.action, plan: r.plan, tier: r.tier, state: r.state, endsMs: r.endsMs, acknowledged: !!r.acknowledged };
  } catch (err) {
    console.error('verifyPlayPurchase gagal:', err && err.message);
    if (err && err.code === 'token-bound-elsewhere') throw new functions.https.HttpsError('permission-denied', err.message);
    if (err && err.code === 'unknown-product') throw new functions.https.HttpsError('failed-precondition', 'Produk langganan tidak dikenal. Perbarui aplikasinya lalu coba lagi.');
    if (err && (err.status === 404 || err.status === 410 || err.status === 400)) throw new functions.https.HttpsError('not-found', 'Pembelian tidak ditemukan di Google Play.');
    throw new functions.https.HttpsError('internal', 'Gagal memverifikasi pembelian. Coba lagi sebentar lagi.');
  }
});

/**
 * Real-time developer notifications dari Google (perpanjangan, pembatalan, kedaluwarsa, dll).
 * Topik Pub/Sub `play-rtdn` — dibuat otomatis saat deploy; pemilik menyambungkannya di
 * Play Console (Monetisasi → Penyiapan monetisasi → Notifikasi developer real-time).
 */
exports.playRtdn = functions.pubsub.topic('play-rtdn').onPublish(async (message) => {
  let payload;
  try { payload = message.json; } catch (e) { console.warn('RTDN bukan JSON, diabaikan'); return null; }
  if (!payload) return null;
  if (payload.packageName && payload.packageName !== PB.PACKAGE_NAME) return null;
  if (payload.testNotification) { console.log('RTDN uji dari Google Play diterima'); return null; }
  try { await playService().handleNotification(payload); }
  catch (err) { console.error('RTDN gagal diproses:', err && err.message); throw err; } // dicoba ulang oleh Pub/Sub
  return null;
});
