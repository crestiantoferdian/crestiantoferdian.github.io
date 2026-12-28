// Uji logika Cloud Functions tanpa Firebase sungguhan: firebase-functions,
// firebase-admin, dan nodemailer diganti tiruan di memori.
// Jalankan: cd functions && npm test
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const Module = require('module');

process.env.MIDTRANS_SERVER_KEY = 'SB-TEST-KEY';
process.env.SIGNUP_SOURCE_WAIT_MS = '0'; // tes: jangan menunggu laporan asal pendaftaran

// ── Firestore tiruan ────────────────────────────────────────────────
const store = new Map(); // 'koleksi/id' -> data
const ts = (ms) => ({ toMillis: () => ms, _ms: ms });
let fakeNow = Date.now(); // waktu sekarang (bukan tanggal tetap) supaya batas "7 hari terakhir" tidak kedaluwarsa
function docRef(path) {
  return {
    path,
    collection: (sub) => collRef(path + '/' + sub),
    async get() {
      const d = store.get(path);
      return { exists: d !== undefined, data: () => d };
    },
    async set(data, opts) {
      store.set(path, opts && opts.merge ? { ...(store.get(path) || {}), ...data } : { ...data });
    },
    async update(data) {
      store.set(path, { ...store.get(path), ...data });
    },
    async delete() { store.delete(path); },
  };
}
function query(name, filters) {
  return {
    where: (f, op, v) => query(name, [...filters, [f, v]]),
    limit: () => query(name, filters),
    async get() {
      const docs = [...store.entries()]
        .filter(([k, d]) => k.startsWith(name + '/') && !k.slice(name.length + 1).includes('/') && filters.every(([f, v]) => d[f] === v))
        .map(([k, d]) => ({ id: k.slice(name.length + 1), data: () => d, ref: docRef(k) }));
      return { docs, size: docs.length };
    },
  };
}
// Transaksi tiruan: semua tulisan ditahan sampai fungsi selesai (seperti Firestore)
let txLock = Promise.resolve();
function collRef(name) {
  return { doc: (id) => docRef(name + '/' + id), where: (f, op, v) => query(name, [[f, v]]), get: () => query(name, []).get() };
}
const db = {
  collection: collRef,
  runTransaction(fn) {
    const run = txLock.then(async () => {
      const writes = [];
      const out = await fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => writes.push(() => ref.set(data, opts)),
        update: (ref, data) => writes.push(() => ref.update(data)),
      });
      for (const w of writes) await w();
      return out;
    });
    txLock = run.catch(() => {});
    return run;
  },
};
const firestore = () => db;
firestore.Timestamp = { now: () => ts(fakeNow), fromMillis: ts };
const fakeAdmin = { initializeApp() {}, firestore, auth: () => ({ getUser: async () => ({ email: null }) }) };

class HttpsError extends Error {
  constructor(code, msg) { super(msg); this.code = code; }
}
const fakeFunctions = {
  auth: { user: () => ({ onCreate: (fn) => fn, onDelete: (fn) => fn }) },
  https: { onCall: (fn) => fn, onRequest: (fn) => fn, HttpsError },
  firestore: { document: () => ({ onCreate: (fn) => fn }) },
  pubsub: { schedule: () => ({ timeZone: () => ({ onRun: (fn) => fn }) }), topic: () => ({ onPublish: (fn) => fn }) },
};
fakeFunctions.runWith = () => fakeFunctions;
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'firebase-functions/v1') return fakeFunctions;
  if (req === 'firebase-admin') return fakeAdmin;
  if (req === 'nodemailer') return { createTransport: () => ({ sendMail: async () => {} }) };
  if (req === 'google-auth-library') return { GoogleAuth: class { async getAccessToken() { return 'token-tiruan'; } } };
  // Secret Manager tiruan: nilai diambil dari process.env (seperti di server)
  if (req === 'firebase-functions/params') return { defineSecret: (name) => ({ name, value: () => process.env[name] || '' }) };
  return origLoad.call(this, req, ...rest);
};
const fns = require('../index.js');
const { trialKey, nextSubscription, PLANS } = require('../plans.js');

const DAY = 24 * 60 * 60 * 1000;

// ── Trial ──────────────────────────────────────────────────────────
test('akun baru mendapat trial 31 hari dan emailnya dicatat', async () => {
  store.clear();
  await fns.onUserCreate({ uid: 'u1', email: 'Guru@Gmail.com' });
  const sub = store.get('subscriptions/u1');
  assert.strictEqual(sub.status, 'trial');
  assert.strictEqual(sub.trialEndsAt.toMillis() - fakeNow, 31 * DAY);
  assert.ok(store.get('trialUsage/' + trialKey('guru@gmail.com')));
});

test('hapus akun lalu daftar lagi dengan email sama: trial tidak diberikan lagi', async () => {
  store.clear();
  await fns.onUserCreate({ uid: 'u1', email: 'guru@gmail.com' });
  await fns.onUserDelete({ uid: 'u1', email: 'guru@gmail.com' });
  await fns.onUserCreate({ uid: 'u2', email: 'GURU@gmail.com ' });
  const sub = store.get('subscriptions/u2');
  assert.strictEqual(sub.status, 'expired');
  assert.strictEqual(sub.trialDenied, 'already_used');
});

test('akun lama (sebelum trialUsage ada) yang dihapus ikut tercatat', async () => {
  store.clear();
  await fns.onUserDelete({ uid: 'lama', email: 'lama@gmail.com' });
  await fns.onUserCreate({ uid: 'baru', email: 'lama@gmail.com' });
  assert.strictEqual(store.get('subscriptions/baru').status, 'expired');
});

test('email berbeda tetap mendapat trial', async () => {
  store.clear();
  await fns.onUserCreate({ uid: 'a', email: 'a@gmail.com' });
  await fns.onUserCreate({ uid: 'b', email: 'b@gmail.com' });
  assert.strictEqual(store.get('subscriptions/b').status, 'trial');
});

test('kejadian akun baru terkirim dua kali (akun sama): trial tetap, tidak ditolak', async () => {
  store.clear();
  await fns.onUserCreate({ uid: 'dobel', email: 'dobel@gmail.com' });
  await fns.onUserCreate({ uid: 'dobel', email: 'dobel@gmail.com' });
  const sub = store.get('subscriptions/dobel');
  assert.strictEqual(sub.status, 'trial');
  assert.strictEqual(sub.trialDenied, undefined);
});

test('kejadian akun baru bersamaan (akun sama): trial tetap', async () => {
  store.clear();
  await Promise.all([
    fns.onUserCreate({ uid: 'kembar', email: 'kembar@gmail.com' }),
    fns.onUserCreate({ uid: 'kembar', email: 'kembar@gmail.com' }),
  ]);
  assert.strictEqual(store.get('subscriptions/kembar').status, 'trial');
});

test('trialUsage milik akun yang sama tidak dianggap "sudah pernah trial"', async () => {
  store.clear();
  store.set('trialUsage/' + trialKey('sendiri@gmail.com'), { firstUid: 'sendiri', firstTrialAt: ts(fakeNow) });
  await fns.onUserCreate({ uid: 'sendiri', email: 'sendiri@gmail.com' });
  assert.strictEqual(store.get('subscriptions/sendiri').status, 'trial');
});

// ── Transaksi Midtrans ─────────────────────────────────────────────
test('createMidtransTransaction memakai harga paket baru', async () => {
  store.clear();
  let sentBody;
  global.fetch = async (url, opts) => {
    sentBody = JSON.parse(opts.body);
    return { ok: true, json: async () => ({ token: 'tok', redirect_url: 'http://x' }) };
  };
  const res = await fns.createMidtransTransaction({ plan: 'up_yearly' }, { auth: { uid: 'user12345', token: { email: 'a@b.c' } } });
  assert.strictEqual(sentBody.transaction_details.gross_amount, 700000);
  assert.strictEqual(store.get('orders/' + res.orderId).grossAmount, 700000);
});

test('naik paket dari langganan BULANAN: bulanan diskon 50%, tahunan diskon 10% (dihitung di server)', async () => {
  store.clear();
  let sentBody;
  global.fetch = async (url, opts) => { sentBody = JSON.parse(opts.body); return { ok: true, json: async () => ({ token: 'tok' }) }; };
  store.set('subscriptions/upg1', { status: 'active', tier: 'basic', plan: 'basic_monthly', subscriptionEndsAt: ts(Date.now() + 10 * DAY) });
  const res = await fns.createMidtransTransaction({ plan: 'unlimited_monthly' }, { auth: { uid: 'upg1', token: { email: 'a@b.c' } } });
  assert.strictEqual(sentBody.transaction_details.gross_amount, 50000);
  const o = store.get('orders/' + res.orderId);
  assert.strictEqual(o.grossAmount, 50000); assert.strictEqual(o.fullPrice, 100000); assert.strictEqual(o.discount, 'upgrade50');
  // ke paket tahunan hanya diskon 10%
  const r2 = await fns.createMidtransTransaction({ plan: 'up_yearly' }, { auth: { uid: 'upg1', token: {} } });
  assert.strictEqual(sentBody.transaction_details.gross_amount, 630000);
  assert.strictEqual(store.get('orders/' + r2.orderId).discount, 'upgrade10');
});

test('naik paket dari langganan TAHUNAN: tahunan diskon 50%, pindah ke bulanan tanpa diskon', async () => {
  store.clear();
  let sentBody;
  global.fetch = async (url, opts) => { sentBody = JSON.parse(opts.body); return { ok: true, json: async () => ({ token: 'tok' }) }; };
  store.set('subscriptions/upg2', { status: 'active', tier: 'up', plan: 'up_yearly', subscriptionEndsAt: ts(Date.now() + 200 * DAY) });
  await fns.createMidtransTransaction({ plan: 'unlimited_yearly' }, { auth: { uid: 'upg2', token: {} } });
  assert.strictEqual(sentBody.transaction_details.gross_amount, 500000);
  const r = await fns.createMidtransTransaction({ plan: 'unlimited_monthly' }, { auth: { uid: 'upg2', token: {} } });
  assert.strictEqual(sentBody.transaction_details.gross_amount, 100000);
  assert.strictEqual(store.get('orders/' + r.orderId).discount, undefined);
});

test('tanpa diskon: perpanjang paket sama, turun paket, trial, tester, langganan habis', async () => {
  const P = require('../plans.js'), now = Date.now();
  assert.strictEqual(P.priceFor({ status: 'active', tier: 'up', subscriptionEndsMs: now + DAY }, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor({ status: 'active', tier: 'unlimited', subscriptionEndsMs: now + DAY }, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor({ status: 'active', subscriptionEndsMs: now + DAY }, 'unlimited_yearly', now).price, 1000000);
  assert.strictEqual(P.priceFor({ status: 'trial', tier: 'basic', subscriptionEndsMs: now + DAY }, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor({ status: 'active', tier: 'basic', isTester: true, subscriptionEndsMs: now + DAY }, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor({ status: 'active', tier: 'basic', subscriptionEndsMs: now - DAY }, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor(null, 'up_monthly', now).price, 75000);
  assert.strictEqual(P.priceFor({ status: 'active', tier: 'up', plan: 'up_monthly', subscriptionEndsMs: now + DAY }, 'unlimited_yearly', now).price, 900000);
});

test('createMidtransTransaction menolak paket lama & paket tak dikenal', async () => {
  for (const plan of ['monthly', 'yearly', 'gratis', undefined]) {
    await assert.rejects(
      fns.createMidtransTransaction({ plan }, { auth: { uid: 'user12345', token: {} } }),
      (e) => e.code === 'invalid-argument'
    );
  }
});

// ── Webhook ────────────────────────────────────────────────────────
function webhookReq(orderId, amount, status = 'settlement') {
  const status_code = '200';
  const gross_amount = amount + '.00';
  const signature_key = crypto.createHash('sha512')
    .update(orderId + status_code + gross_amount + process.env.MIDTRANS_SERVER_KEY).digest('hex');
  return { body: { order_id: orderId, status_code, gross_amount, signature_key, transaction_status: status } };
}
function fakeRes() {
  const r = { code: 200, status(c) { r.code = c; return r; }, send() { return r; } };
  return r;
}

test('webhook: bayar Pro Up bulanan → aktif, tier up, 30 hari', async () => {
  store.clear();
  store.set('orders/O1', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  store.set('subscriptions/u1', { status: 'trial', trialEndsAt: ts(fakeNow + 5 * DAY) });
  const res = fakeRes();
  const before = Date.now();
  await fns.midtransWebhook(webhookReq('O1', 75000), res);
  const after = Date.now();
  assert.strictEqual(res.code, 200);
  const sub = store.get('subscriptions/u1');
  assert.strictEqual(sub.status, 'active');
  assert.strictEqual(sub.tier, 'up');
  const ends = sub.subscriptionEndsAt.toMillis();
  assert.ok(ends >= before + 30 * DAY && ends <= after + 30 * DAY);
  assert.strictEqual(store.get('orders/O1').status, 'paid');
});

test('webhook: signature salah ditolak', async () => {
  store.clear();
  store.set('orders/O2', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const req = webhookReq('O2', 75000);
  req.body.signature_key = 'palsu';
  global.fetch = async () => ({ ok: true, json: async () => ({ status_code: '404' }) });
  const res = fakeRes();
  await fns.midtransWebhook(req, res);
  assert.strictEqual(res.code, 403);
  assert.strictEqual(store.get('subscriptions/u1'), undefined);
});

// Kunci tanda tangan Midtrans bisa berbeda dari Server Key (sejak 28 Okt 2026)
test('webhook: signature kunci lain → status ditanyakan ke Midtrans, isi notifikasi tidak dipercaya', async () => {
  const kirim = async (id, st) => {
    store.set('orders/' + id, { uid: 'u2s', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
    const req = webhookReq(id, 75000);
    req.body.signature_key = 'kunci-lain';
    let asked = null;
    global.fetch = async (url, opts) => { asked = { url, auth: opts.headers.Authorization }; return { ok: true, json: async () => ({ order_id: id, ...st }) }; };
    const res = fakeRes();
    await fns.midtransWebhook(req, res);
    return { res, asked };
  };
  const belum = await kirim('S1', { transaction_status: 'pending', gross_amount: '75000.00' });
  assert.equal(store.get('orders/S1').status, 'pending'); // notifikasi mengaku lunas, Midtrans bilang belum
  assert.match(belum.asked.url, /\/v2\/S1\/status$/);
  assert.equal(belum.asked.auth, 'Basic ' + Buffer.from('SB-TEST-KEY:').toString('base64'));
  await kirim('S2', { transaction_status: 'settlement', gross_amount: '1000.00' });
  assert.equal(store.get('orders/S2').status, 'pending');
  await kirim('S3', { transaction_status: 'settlement', gross_amount: '75000.00' });
  assert.equal(store.get('orders/S3').status, 'paid');
});

test('webhook: notifikasi ganda tidak memperpanjang dua kali', async () => {
  store.clear();
  store.set('orders/O3', { uid: 'u1', plan: 'basic_monthly', grossAmount: 35000, status: 'pending' });
  await fns.midtransWebhook(webhookReq('O3', 35000), fakeRes());
  const first = store.get('subscriptions/u1').subscriptionEndsAt.toMillis();
  await fns.midtransWebhook(webhookReq('O3', 35000), fakeRes());
  assert.strictEqual(store.get('subscriptions/u1').subscriptionEndsAt.toMillis(), first);
});

test('webhook: dua notifikasi bersamaan tidak memperpanjang dua kali', async () => {
  store.clear();
  store.set('orders/O5', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  await Promise.all([
    fns.midtransWebhook(webhookReq('O5', 75000), fakeRes()),
    fns.midtransWebhook(webhookReq('O5', 75000), fakeRes()),
  ]);
  const ends = store.get('subscriptions/u1').subscriptionEndsAt.toMillis();
  assert.ok(ends - Date.now() < 31 * DAY, 'masa aktif hanya 30 hari');
});

test('webhook: nominal tidak cocok dengan order ditolak', async () => {
  store.clear();
  store.set('orders/O6', { uid: 'u1', plan: 'unlimited_yearly', grossAmount: 1000000, status: 'pending' });
  const res = fakeRes();
  await fns.midtransWebhook(webhookReq('O6', 35000), res);
  assert.strictEqual(res.code, 400);
  assert.strictEqual(store.get('subscriptions/u1'), undefined);
});

test('cek status pembayaran: order lunas di Midtrans diaktifkan, milik orang lain tidak', async () => {
  store.clear();
  const now = Date.now();
  store.set('orders/P1', { uid: 'u1', plan: 'basic_monthly', grossAmount: 35000, status: 'pending', createdAt: ts(now) });
  store.set('orders/P2', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending', createdAt: ts(now) });
  store.set('orders/P3', { uid: 'lain', plan: 'up_monthly', grossAmount: 75000, status: 'pending', createdAt: ts(now) });
  const asked = [];
  global.fetch = async (url) => {
    const id = decodeURIComponent(url.split('/v2/')[1].split('/')[0]);
    asked.push(id);
    if (id === 'P1') return { ok: true, json: async () => ({ order_id: 'P1', transaction_status: 'settlement', gross_amount: '35000.00' }) };
    return { ok: true, json: async () => ({ status_code: '404', status_message: "Transaction doesn't exist." }) };
  };
  const r = await fns.checkMidtransPayment({}, { auth: { uid: 'u1', token: {} } });
  assert.strictEqual(r.activated, 1);
  assert.deepStrictEqual(asked.sort(), ['P1', 'P2']);
  assert.strictEqual(store.get('subscriptions/u1').tier, 'basic');
  assert.strictEqual(store.get('orders/P2').status, 'pending');
  assert.strictEqual(store.get('orders/P3').status, 'pending');
});

test('cek status pembayaran: nominal Midtrans beda dari order → tidak diaktifkan', async () => {
  store.clear();
  store.set('orders/P4', { uid: 'u1', plan: 'unlimited_yearly', grossAmount: 1000000, status: 'pending', createdAt: ts(Date.now()) });
  global.fetch = async () => ({ ok: true, json: async () => ({ order_id: 'P4', transaction_status: 'settlement', gross_amount: '1000.00' }) });
  const r = await fns.checkMidtransPayment({}, { auth: { uid: 'u1', token: {} } });
  assert.strictEqual(r.activated, 0);
  assert.strictEqual(store.get('subscriptions/u1'), undefined);
});

test('cek status pembayaran: wajib login', async () => {
  await assert.rejects(fns.checkMidtransPayment({}, {}), (e) => e.code === 'unauthenticated');
});

test('webhook: order lama (plan monthly) tetap diproses sebagai Unlimited', async () => {
  store.clear();
  store.set('orders/O4', { uid: 'u1', plan: 'monthly', grossAmount: 40000, status: 'pending' });
  await fns.midtransWebhook(webhookReq('O4', 40000), fakeRes());
  assert.strictEqual(store.get('subscriptions/u1').tier, 'unlimited');
});

// ── Aturan perpanjangan ────────────────────────────────────────────
test('perpanjang paket yang sama: ditambah di ujung masa aktif', () => {
  const now = 1000 * DAY;
  const r = nextSubscription({ status: 'active', tier: 'up', subscriptionEndsMs: now + 10 * DAY }, 'up_monthly', now);
  assert.strictEqual(r.subscriptionEndsMs, now + 40 * DAY);
});

test('ganti paket: berlaku mulai sekarang', () => {
  const now = 1000 * DAY;
  const r = nextSubscription({ status: 'active', tier: 'basic', subscriptionEndsMs: now + 10 * DAY }, 'unlimited_yearly', now);
  assert.strictEqual(r.tier, 'unlimited');
  assert.strictEqual(r.subscriptionEndsMs, now + 365 * DAY);
});

test('pelanggan PRO lama (tanpa tier) dianggap Unlimited saat perpanjang', () => {
  const now = 1000 * DAY;
  const r = nextSubscription({ status: 'active', subscriptionEndsMs: now + 3 * DAY }, 'unlimited_monthly', now);
  assert.strictEqual(r.subscriptionEndsMs, now + 33 * DAY);
});

test('langganan yang sudah habis: mulai dari sekarang', () => {
  const now = 1000 * DAY;
  const r = nextSubscription({ status: 'active', tier: 'up', subscriptionEndsMs: now - DAY }, 'up_monthly', now);
  assert.strictEqual(r.subscriptionEndsMs, now + 30 * DAY);
});

// ── LLK V2: langganan lembaga ─────────────────────────────────────
const OP = require('../orgPlans.js');
function seedOrg({ seats = 2, plan = 'trial', createdAgoDays = 3, activeUntil = null, period, slots = [] } = {}) {
  store.clear();
  const now = Date.now();
  store.set('orgs/org1', { name: 'Les Rani', ownerUid: 'rani', seats, plan, period, createdAt: ts(now - createdAgoDays * DAY), activeUntil: activeUntil ? ts(activeUntil) : undefined });
  store.set('orgs/org1/members/rani', { role: 'admin' });
  store.set('orgs/org1/members/dimas', { role: 'mitra' });
  slots.forEach((k, i) => store.set('orgs/org1/slots/' + (k === 'self' ? '0' : i + 1), { kind: k }));
}
const asRani = { auth: { uid: 'rani', token: { email: 'rani@gmail.com' } } };
function fakeSnap() {
  const sent = [];
  global.fetch = async (url, opts) => { sent.push({ url, body: JSON.parse(opts.body), auth: opts.headers.Authorization }); return { ok: true, json: async () => ({ token: 'tok', redirect_url: 'http://x' }) }; };
  return sent;
}

test('harga V2: 200rb + slot 100rb, 5 slot 449rb, tahunan 10x', () => {
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6, 10].map(OP.monthlyPrice), [200000, 300000, 400000, 500000, 600000, 649000, 749000, 1098000]);
  assert.strictEqual(OP.periodPrice(1, 'yearly'), 3000000);
});

test('V2 langganan: Rani (uji coba) pilih 1 slot tambahan bulanan → Rp300.000, ke Midtrans sandbox', async () => {
  seedOrg({ slots: ['member', 'member'] });
  const sent = fakeSnap();
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1, period: 'monthly' }, asRani);
  assert.strictEqual(r.grossAmount, 300000);
  assert.strictEqual(r.env, 'sandbox');
  assert.ok(sent[0].url.startsWith('https://app.sandbox.midtrans.com/'));
  const o = store.get('orders/' + r.orderId);
  assert.strictEqual(o.type, 'org'); assert.strictEqual(o.grossAmount, 300000); assert.strictEqual(o.extra, 1);
});

test('V2 langganan: hanya Guru Admin, pilihan tidak valid ditolak', async () => {
  seedOrg();
  fakeSnap();
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 0, period: 'monthly' }, { auth: { uid: 'dimas', token: {} } }), (e) => e.code === 'permission-denied');
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: -1, period: 'monthly' }, asRani), (e) => e.code === 'invalid-argument');
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 0, period: 'mingguan' }, asRani), (e) => e.code === 'invalid-argument');
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1.5, period: 'monthly' }, asRani), (e) => e.code === 'invalid-argument');
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 0, period: 'monthly' }, {}), (e) => e.code === 'unauthenticated');
});

test('V2 langganan: slot tidak boleh kurang dari guru yang sudah ada (Admin yang mengajar ikut dihitung)', async () => {
  seedOrg({ seats: 5, slots: ['member', 'member', 'member', 'self'] });
  fakeSnap();
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1, period: 'monthly' }, asRani), (e) => e.code === 'failed-precondition');
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 2, period: 'monthly' }, asRani);
  assert.strictEqual(r.grossAmount, 400000);
});

test('V2 webhook: lunas → slot & masa aktif lembaga diperbarui, sisa uji coba tidak hangus, riwayat tercatat', async () => {
  seedOrg({ createdAgoDays: 4 }); // uji coba (14 hari) tinggal 10 hari
  fakeSnap();
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 5, period: 'monthly' }, asRani);
  assert.strictEqual(r.grossAmount, 649000);
  const res = fakeRes();
  await fns.midtransWebhook(webhookReq(r.orderId, 649000), res);
  assert.strictEqual(res.code, 200);
  const org = store.get('orgs/org1');
  assert.strictEqual(org.seats, 7); assert.strictEqual(org.plan, 'pro'); assert.strictEqual(org.period, 'monthly');
  const left = org.activeUntil.toMillis() - Date.now();
  assert.ok(left > 39.9 * DAY && left < 40.1 * DAY, '10 hari sisa uji coba + 30 hari');
  const inv = store.get('orgs/org1/invoices/' + r.orderId);
  assert.strictEqual(inv.amount, 649000); assert.strictEqual(inv.seats, 7);
  await fns.midtransWebhook(webhookReq(r.orderId, 649000), fakeRes());
  assert.strictEqual(store.get('orgs/org1').activeUntil.toMillis(), org.activeUntil.toMillis(), 'notifikasi ganda tidak dobel');
});

test('V2 tambah slot di tengah bulan: bayar sisa hari, diskon 5 slot dihitung dari total', async () => {
  const now = Date.now();
  seedOrg({ seats: 6, plan: 'pro', period: 'monthly', createdAgoDays: 60, activeUntil: now + 15 * DAY, slots: ['member', 'member', 'member', 'member', 'member', 'member'] });
  fakeSnap();
  // 4 slot tambahan (Rp600rb) → 5 slot (Rp649rb): selisih Rp49.000/bulan, sisa 15 hari → Rp25.000 (dibulatkan ke atas)
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'addSlots', add: 1 }, asRani);
  assert.strictEqual(r.grossAmount, Math.ceil(49000 * 15 / 30 / 1000) * 1000);
  await fns.midtransWebhook(webhookReq(r.orderId, r.grossAmount), fakeRes());
  const org = store.get('orgs/org1');
  assert.strictEqual(org.seats, 7);
  assert.strictEqual(org.activeUntil.toMillis(), now + 15 * DAY, 'masa aktif tidak berubah');
});

test('V2 tambah slot saat sisa uji coba: hari uji coba tidak ikut dibayar', async () => {
  const now = Date.now();
  // lembaga dibuat 4 hari lalu (uji coba tinggal 10 hari), sudah bayar 1 bulan → aktif sampai 40 hari lagi
  seedOrg({ seats: 3, plan: 'pro', period: 'monthly', createdAgoDays: 4, activeUntil: now + 40 * DAY });
  fakeSnap();
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'addSlots', add: 1 }, asRani);
  assert.strictEqual(r.grossAmount, 100000, '30 hari berbayar × Rp100.000/bulan');
});

test('V2 tambah slot saat masih uji coba / langganan aktif lewat "subscribe" lebih banyak → ditolak', async () => {
  seedOrg();
  fakeSnap();
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'addSlots', add: 1 }, asRani), (e) => e.code === 'failed-precondition');
  seedOrg({ seats: 3, plan: 'pro', period: 'monthly', activeUntil: Date.now() + 10 * DAY });
  await assert.rejects(fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 4, period: 'monthly' }, asRani), (e) => e.code === 'failed-precondition');
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1, period: 'yearly' }, asRani);
  assert.strictEqual(r.grossAmount, 3000000, 'perpanjang tahunan dengan slot sama boleh');
});

test('V2 webhook: kunci V2 terpisah dari V1 (V1 production, V2 sandbox)', async () => {
  // Order V1 tidak boleh disahkan dengan tanda tangan kunci lain
  seedOrg();
  store.set('orders/V1X', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const req = webhookReq('V1X', 75000);
  req.body.signature_key = crypto.createHash('sha512').update('V1X' + '200' + '75000.00' + 'KUNCI-LAIN').digest('hex');
  global.fetch = async () => ({ ok: true, json: async () => ({ status_code: '404' }) });
  const res = fakeRes();
  await fns.midtransWebhook(req, res);
  assert.strictEqual(res.code, 403);
});

test('V2 cek status: order lembaga yang lunas di Midtrans diaktifkan', async () => {
  seedOrg();
  fakeSnap();
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 0, period: 'monthly' }, asRani);
  let asked = '';
  global.fetch = async (url) => { asked = url; return { ok: true, json: async () => ({ order_id: r.orderId, transaction_status: 'settlement', gross_amount: '200000.00' }) }; };
  const c = await fns.checkMidtransPayment({}, asRani);
  assert.strictEqual(c.activated, 1);
  assert.ok(asked.startsWith('https://api.sandbox.midtrans.com/v2/'));
  assert.strictEqual(store.get('orgs/org1').plan, 'pro');
});

// ── Notifikasi: email (Resend) + Telegram ke pemilik, seperti Gitar Sakti ──
function withNotifyEnv(fn) {
  return async () => {
    Object.assign(process.env, { RESEND_API_KEY: 're_test_rahasia', FROM_EMAIL: 'LesLesanKu <no-reply@leslesanku.com>', TELEGRAM_BOT_TOKEN: '123:RAHASIA', TELEGRAM_CHAT_ID: '999' });
    try { await fn(); } finally { ['RESEND_API_KEY', 'FROM_EMAIL', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'].forEach((k) => delete process.env[k]); }
  };
}
function captureFetch(midtrans) {
  const sent = { email: [], tg: [] };
  global.fetch = async (url, opts) => {
    if (url.startsWith('https://api.resend.com')) { sent.email.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({}) }; }
    if (url.startsWith('https://api.telegram.org')) { sent.tg.push(JSON.parse(opts.body)); return { ok: true, json: async () => ({}) }; }
    return midtrans(url, opts);
  };
  return sent;
}

test('notifikasi: pengguna baru → email selamat datang + Telegram ke pemilik', withNotifyEnv(async () => {
  const sent = captureFetch(async () => ({ ok: true, json: async () => ({}) }));
  await fns.onUserCreate({ uid: 'baru1', email: 'guru.baru@gmail.com', displayName: 'Sinta Dewi' });
  assert.strictEqual(sent.email.length, 1);
  assert.deepStrictEqual(sent.email[0].to, ['guru.baru@gmail.com']);
  assert.match(sent.email[0].subject, /Selamat datang/);
  assert.match(sent.email[0].html, /Terima kasih sudah bergabung, Sinta/);
  assert.strictEqual(sent.email[0].reply_to, 'support@leslesanku.com');
  assert.match(sent.email[0].html, /support@leslesanku\.com/);
  assert.strictEqual(sent.tg.length, 1);
  assert.strictEqual(sent.tg[0].chat_id, '999');
  assert.match(sent.tg[0].text, /Pengguna baru[\s\S]*guru\.baru@gmail\.com/);
}));

test('notifikasi: lembaga baru → email ke pemilik lembaga + Telegram', withNotifyEnv(async () => {
  const sent = captureFetch(async () => ({ ok: true, json: async () => ({}) }));
  const prev = fakeAdmin.auth;
  fakeAdmin.auth = () => ({ getUser: async () => ({ email: 'rani@gmail.com', displayName: 'Rani' }) });
  try { await fns.onOrgCreate({ data: () => ({ name: 'Les Musik Rani', ownerUid: 'rani', createdAt: ts(Date.now()) }) }); } finally { fakeAdmin.auth = prev; }
  assert.strictEqual(sent.email.length, 1);
  assert.match(sent.email[0].subject, /Les Musik Rani/);
  assert.match(sent.tg[0].text, /Lembaga baru[\s\S]*Les Musik Rani[\s\S]*rani@gmail\.com/);
}));

test('notifikasi: pembayaran LLK Lembaga lunas → invoice email + Telegram (sekali saja)', withNotifyEnv(async () => {
  seedOrg();
  fakeSnap();
  const r = await fns.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1, period: 'monthly' }, asRani);
  const sent = captureFetch(async () => ({ ok: true, json: async () => ({ order_id: r.orderId, transaction_status: 'settlement', gross_amount: '300000.00' }) }));
  await fns.checkMidtransPayment({}, asRani);
  await fns.checkMidtransPayment({}, asRani); // dicek ulang: tidak boleh kirim dobel
  assert.strictEqual(sent.email.length, 1);
  assert.match(sent.email[0].subject, new RegExp('Invoice ' + r.orderId));
  assert.match(sent.email[0].html, /LUNAS[\s\S]*Rp300\.000/);
  assert.strictEqual(sent.tg.length, 1);
  assert.match(sent.tg[0].text, /Pembayaran berhasil \(SANDBOX[\s\S]*LLK Lembaga[\s\S]*Rp300\.000[\s\S]*rani@gmail\.com/);
}));

test('notifikasi: belum diisi di .env → diam, pembayaran tetap aktif; token tidak bocor ke log', async () => {
  const N = require('../notify.js');
  global.fetch = async () => { throw new Error('tidak boleh memanggil internet'); };
  assert.deepStrictEqual(await N.sendTelegram('x'), { skipped: 'not-configured' });
  assert.deepStrictEqual(await N.sendEmail({ to: 'a@b.c', subject: 's', html: 'h' }), { skipped: 'not-configured' });
  process.env.TELEGRAM_BOT_TOKEN = '123:RAHASIA';
  try { assert.ok(!N.redact('gagal https://api.telegram.org/bot123:RAHASIA/x').includes('RAHASIA')); } finally { delete process.env.TELEGRAM_BOT_TOKEN; }
});

// ── Pengingat H-3 / H-1 sebelum lembaga berakhir ───────────────────
test('pengingat lembaga: H-3 & H-1 (hari WIB), sekali per tanggal berakhir, email saja (tanpa Telegram)', async () => {
  const R = require('../reminders.js'), N = require('../notify.js'), OP = require('../orgPlans.js');
  const sentMail = [], sentTg = [];
  const N2 = Object.assign({}, N, { sendEmail: async (m) => { sentMail.push(m); return { ok: true }; }, sendTelegram: async (t) => { sentTg.push(t); return { ok: true }; } });
  const getUser = async (uid) => ({ email: uid + '@gmail.com', displayName: 'Bu ' + uid });
  // "sekarang" = 11 Okt 2026 08.00 WIB
  const now = Date.UTC(2026, 9, 11, 1, 0);
  store.clear();
  store.set('orgs/a', { name: 'Les A', ownerUid: 'rani', plan: 'pro', createdAt: ts(now - 60 * DAY), activeUntil: ts(Date.UTC(2026, 9, 14, 6, 0)) }); // 14 Okt 13.00 WIB → H-3
  store.set('orgs/b', { name: 'Les B', ownerUid: 'dimas', plan: 'trial', createdAt: ts(Date.UTC(2026, 9, 12, 3, 0) - OP.ORG_TRIAL_DAYS * DAY) }); // uji coba habis 12 Okt → H-1
  store.set('orgs/c', { name: 'Les C', ownerUid: 'sari', plan: 'pro', createdAt: ts(now - 60 * DAY), activeUntil: ts(now + 10 * DAY) }); // masih lama
  const n = await R.runOrgEndReminders({ db: firestore(), getUser, N: N2, OP, nowMs: now });
  assert.strictEqual(n, 2);
  assert.deepStrictEqual(sentMail.map(m => m.to).sort(), ['dimas@gmail.com', 'rani@gmail.com']);
  assert.ok(sentMail.find(m => m.to === 'rani@gmail.com').subject.includes('3 hari lagi'));
  assert.ok(sentMail.find(m => m.to === 'dimas@gmail.com').subject.includes('uji coba') && sentMail.find(m => m.to === 'dimas@gmail.com').subject.includes('besok'));
  assert.strictEqual(sentTg.length, 0, 'pengingat berakhir tidak dikirim ke Telegram');
  // dijalankan lagi di hari yang sama → tidak dobel
  assert.strictEqual(await R.runOrgEndReminders({ db: firestore(), getUser, N: N2, OP, nowMs: now + 3600e3 }), 0);
  // diperpanjang → tanggal berakhir baru → pengingat baru boleh terkirim lagi nanti
  const a = store.get('orgs/a'); store.set('orgs/a', Object.assign({}, a, { activeUntil: ts(Date.UTC(2026, 10, 13, 6, 0)) }));
  assert.strictEqual(await R.runOrgEndReminders({ db: firestore(), getUser, N: N2, OP, nowMs: Date.UTC(2026, 10, 10, 1, 0) }), 1);
});

// ── Riwayat pembelian langganan (halaman Paket & Harga) ───────────
test('riwayat pembelian: periode tiap order, perpanjangan menyambung, naik paket mulai saat bayar', () => {
  const P = require('../plans.js');
  const t0 = Date.UTC(2026, 6, 1);
  const orders = [
    { id: 'o2', plan: 'up_monthly', grossAmount: 75000, paidAtMs: t0 + 20 * DAY },          // perpanjang (paket sama) → menyambung
    { id: 'o1', plan: 'up_monthly', grossAmount: 75000, paidAtMs: t0 },
    { id: 'o3', plan: 'unlimited_monthly', grossAmount: 50000, label: 'Pro Unlimited Bulanan · diskon naik paket 50%', paidAtMs: t0 + 40 * DAY }, // naik paket → mulai saat bayar
    { id: 'x', plan: 'tidak_ada', paidAtMs: t0 },                                              // plan tak dikenal diabaikan
  ];
  const h = P.purchaseHistory(orders, t0 + 45 * DAY);
  assert.deepStrictEqual(h.purchases.map(p => p.id), ['o3', 'o2', 'o1']); // terbaru dulu
  const by = Object.fromEntries(h.purchases.map(p => [p.id, p]));
  assert.strictEqual(by.o1.activeFromMs, t0); assert.strictEqual(by.o1.activeUntilMs, t0 + 30 * DAY);
  assert.strictEqual(by.o2.activeFromMs, t0 + 30 * DAY); assert.strictEqual(by.o2.activeUntilMs, t0 + 60 * DAY);
  assert.strictEqual(by.o3.activeFromMs, t0 + 40 * DAY); assert.strictEqual(by.o3.activeUntilMs, t0 + 70 * DAY);
  assert.strictEqual(by.o3.label, 'Pro Unlimited Bulanan · diskon naik paket 50%');
  assert.strictEqual(by.o1.label, 'Pro Up Bulanan');
  assert.strictEqual(h.sinceMs, t0); // berlangganan tanpa putus sejak pembelian pertama
  // periode yang tersimpan di order dipakai apa adanya
  const h2 = P.purchaseHistory([{ id: 'a', plan: 'basic_monthly', paidAtMs: t0, activeFromMs: t0 + 1, activeUntilMs: t0 + 2 }], t0);
  assert.strictEqual(h2.purchases[0].activeFromMs, t0 + 1);
  // ada jeda (langganan sempat habis) → "sejak" dihitung dari pembelian setelah jeda; sudah habis → null
  const h3 = P.purchaseHistory([{ id: 'a', plan: 'basic_monthly', paidAtMs: t0 }, { id: 'b', plan: 'basic_monthly', paidAtMs: t0 + 50 * DAY }], t0 + 55 * DAY);
  assert.strictEqual(h3.sinceMs, t0 + 50 * DAY);
  assert.strictEqual(P.purchaseHistory([{ id: 'a', plan: 'basic_monthly', paidAtMs: t0 }], t0 + 31 * DAY).sinceMs, null);
});

test('notifikasi: kejadian akun baru ganda → email & Telegram hanya sekali, tanpa "ditolak"', withNotifyEnv(async () => {
  store.clear();
  const sent = captureFetch(async () => ({ ok: true, json: async () => ({}) }));
  const u = { uid: 'kairos', email: 'kairos@gmail.com', displayName: 'Kairos' };
  await Promise.all([fns.onUserCreate(u), fns.onUserCreate(u)]);
  await fns.onUserCreate(u);
  assert.strictEqual(sent.email.length, 1);
  assert.strictEqual(sent.tg.length, 1);
  assert.match(sent.tg[0].text, /Uji coba gratis dimulai/);
  assert.doesNotMatch(sent.tg[0].text, /ditolak/);
}));

// ── Asal pendaftaran pengguna baru V1 (Website / Play Store) di Telegram ──
test('notifikasi: Telegram pengguna baru memuat asal pendaftaran', withNotifyEnv(async () => {
  store.clear();
  const sent = captureFetch(async () => ({ ok: true, json: async () => ({}) }));
  store.set('signupSource/p1', { source: 'play' });
  await fns.onUserCreate({ uid: 'p1', email: 'p1@gmail.com', displayName: 'Guru Play' });
  await fns.onUserCreate({ uid: 'w0', email: 'w0@gmail.com', displayName: 'Tanpa Laporan' });
  assert.match(sent.tg[0].text, /Daftar lewat: 📱 Aplikasi Play Store/);
  assert.match(sent.tg[1].text, /Daftar lewat: tidak diketahui/);
}));

test('reportSignupSource: hanya akun baru, sekali, sumber dikenal', async () => {
  store.clear();
  const prev = fakeAdmin.auth;
  let created = new Date().toUTCString();
  fakeAdmin.auth = () => ({ getUser: async () => ({ metadata: { creationTime: created } }) });
  try {
    await assert.rejects(fns.reportSignupSource({ source: 'web' }, {}), /login/);
    await assert.rejects(fns.reportSignupSource({ source: 'hack' }, { auth: { uid: 'a' } }), /tidak dikenal/);
    assert.deepStrictEqual(await fns.reportSignupSource({ source: 'web' }, { auth: { uid: 'a' } }), { ok: true });
    assert.strictEqual(store.get('signupSource/a').source, 'web');
    // tidak bisa ditimpa
    assert.deepStrictEqual(await fns.reportSignupSource({ source: 'play' }, { auth: { uid: 'a' } }), { ok: true, already: true });
    assert.strictEqual(store.get('signupSource/a').source, 'web');
    // akun lama (dibuat > 1 jam lalu) diabaikan
    created = new Date(Date.now() - 2 * 3600e3).toUTCString();
    assert.deepStrictEqual(await fns.reportSignupSource({ source: 'play' }, { auth: { uid: 'b' } }), { ok: false, notNew: true });
    await assert.rejects(fns.reportSignupSource({ source: 'v2' }, { auth: { uid: 'c' } }), /tidak dikenal/);
    assert.ok(!store.has('signupSource/b'));
    // dihapus saat akun dihapus
    await fns.onUserDelete({ uid: 'a', email: 'a@gmail.com' });
    assert.ok(!store.has('signupSource/a'));
  } finally { fakeAdmin.auth = prev; }
});

// ── Fercash: pemasukan Midtrans production → aplikasi keuangan pemilik ──
const FC = require('../fercash.js');
const FC_URL = FC.FERCASH_URL;
// Muat ulang index.js dengan Midtrans PRODUCTION (pengaturan dibaca saat file dimuat)
function loadProdFns() {
  const keep = { p1: process.env.MIDTRANS_IS_PRODUCTION, p2: process.env.MIDTRANS_V2_IS_PRODUCTION };
  process.env.MIDTRANS_IS_PRODUCTION = 'true';
  process.env.MIDTRANS_V2_IS_PRODUCTION = 'true';
  delete require.cache[require.resolve('../index.js')];
  try { return require('../index.js'); } finally {
    if (keep.p1 === undefined) delete process.env.MIDTRANS_IS_PRODUCTION; else process.env.MIDTRANS_IS_PRODUCTION = keep.p1;
    if (keep.p2 === undefined) delete process.env.MIDTRANS_V2_IS_PRODUCTION; else process.env.MIDTRANS_V2_IS_PRODUCTION = keep.p2;
    delete require.cache[require.resolve('../index.js')];
  }
}
// Tangkap kiriman ke Fercash; `jawab` menentukan balasan Fercash
function captureFercash(jawab = async () => ({ ok: true, status: 200, text: async () => '{"ok":true}' }), midtrans) {
  const sent = [];
  global.fetch = async (url, opts) => {
    if (url === FC_URL) { sent.push({ headers: opts.headers, body: JSON.parse(opts.body), signal: opts.signal }); return jawab(); }
    if (midtrans) return midtrans(url, opts);
    return { ok: true, status: 200, json: async () => ({}), text: async () => '' };
  };
  return sent;
}
function withFercashSecret(fn) {
  return async () => {
    process.env.FERCASH_SECRET = 'KUNCI-FERCASH-UJI';
    try { await fn(); } finally { delete process.env.FERCASH_SECRET; }
  };
}

test('Fercash: isi kiriman sesuai format (v1 / lembaga, nominal bulat)', () => {
  assert.deepStrictEqual(FC.fercashBody({ orderId: 'LLK-JNDcAcPj-1791653684277', grossAmount: 75000, label: 'Pro Up Bulanan', v2: false, env: 'production' }),
    { orderId: 'LLK-JNDcAcPj-1791653684277', nominal: 75000, produk: 'v1', paket: 'Pro Up Bulanan', env: 'production', status: 'paid' });
  const b = FC.fercashBody({ orderId: 'LLKO-org1-1', grossAmount: '300000.00', label: 'Langganan', v2: true, env: 'production' });
  assert.strictEqual(b.produk, 'lembaga');
  assert.strictEqual(b.nominal, 300000);
});

test('Fercash: sandbox atau kunci kosong → tidak dikirim', async () => {
  const sent = captureFercash();
  assert.deepStrictEqual(await FC.kirimPemasukan({ orderId: 'X', grossAmount: 1, env: 'sandbox' }, { secret: 'k' }), { skipped: 'bukan-production' });
  assert.deepStrictEqual(await FC.kirimPemasukan({ orderId: 'X', grossAmount: 1, env: 'production' }, { secret: '' }), { skipped: 'no-secret' });
  assert.strictEqual(sent.length, 0);
});

test('Fercash: kunci dikirim di header, batas waktu dipasang, gagal/putus tidak melempar error', async () => {
  let sent = captureFercash();
  assert.deepStrictEqual(await FC.kirimPemasukan({ orderId: 'A', grossAmount: 75000, label: 'P', env: 'production' }, { secret: 'RAHASIA' }), { ok: true });
  assert.strictEqual(sent[0].headers['x-fercash-secret'], 'RAHASIA');
  assert.strictEqual(sent[0].headers['Content-Type'], 'application/json');
  assert.ok(sent[0].signal, 'harus ada batas waktu (AbortSignal)');
  assert.strictEqual(FC.TIMEOUT_MS, 10000);
  sent = captureFercash(async () => ({ ok: false, status: 500, text: async () => 'error RAHASIA' }));
  assert.deepStrictEqual(await FC.kirimPemasukan({ orderId: 'A', grossAmount: 1, env: 'production' }, { secret: 'RAHASIA' }), { error: 500 });
  global.fetch = async () => { throw new Error('The operation was aborted due to timeout'); };
  assert.deepStrictEqual(await FC.kirimPemasukan({ orderId: 'A', grossAmount: 1, env: 'production' }, { secret: 'RAHASIA' }), { error: true });
});

test('Fercash: pembayaran SANDBOX (V1) aktif tapi TIDAK dikirim ke Fercash', withFercashSecret(async () => {
  store.clear();
  store.set('orders/S1', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const sent = captureFercash();
  const res = fakeRes();
  await fns.midtransWebhook(webhookReq('S1', 75000), res);
  assert.strictEqual(res.code, 200);
  assert.strictEqual(store.get('subscriptions/u1').status, 'active');
  assert.strictEqual(sent.length, 0);
}));

test('Fercash: pembayaran PRODUCTION V1 lewat webhook → tercatat sekali, isi benar', withFercashSecret(async () => {
  const pf = loadProdFns();
  store.clear();
  store.set('orders/LLK-JNDcAcPj-1', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const sent = captureFercash();
  const res = fakeRes();
  await pf.midtransWebhook(webhookReq('LLK-JNDcAcPj-1', 75000), res);
  await pf.midtransWebhook(webhookReq('LLK-JNDcAcPj-1', 75000), fakeRes()); // notifikasi ganda dari Midtrans
  assert.strictEqual(res.code, 200);
  assert.strictEqual(sent.length, 1, 'satu order hanya dikirim sekali');
  assert.deepStrictEqual(sent[0].body, { orderId: 'LLK-JNDcAcPj-1', nominal: 75000, produk: 'v1', paket: 'Pro Up Bulanan', env: 'production', status: 'paid' });
  assert.strictEqual(sent[0].headers['x-fercash-secret'], 'KUNCI-FERCASH-UJI');
}));

test('Fercash: status belum lunas / kedaluwarsa / signature salah → tidak dikirim', withFercashSecret(async () => {
  const pf = loadProdFns();
  store.clear();
  store.set('orders/P1', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const sent = captureFercash();
  await pf.midtransWebhook(webhookReq('P1', 75000, 'pending'), fakeRes());
  await pf.midtransWebhook(webhookReq('P1', 75000, 'expire'), fakeRes());
  const bad = webhookReq('P1', 75000); bad.body.signature_key = 'palsu';
  await pf.midtransWebhook(bad, fakeRes());
  assert.strictEqual(sent.length, 0);
}));

test('Fercash: Fercash error 500 / putus → pembeli TETAP aktif, webhook tetap 200', withFercashSecret(async () => {
  const pf = loadProdFns();
  for (const jawab of [async () => ({ ok: false, status: 500, text: async () => 'down' }), async () => { throw new Error('ECONNRESET'); }]) {
    store.clear();
    store.set('orders/E1', { uid: 'u1', plan: 'basic_monthly', grossAmount: 35000, status: 'pending' });
    const sent = captureFercash(jawab);
    const res = fakeRes();
    await pf.midtransWebhook(webhookReq('E1', 35000), res);
    assert.strictEqual(sent.length, 1);
    assert.strictEqual(res.code, 200);
    assert.strictEqual(store.get('subscriptions/u1').status, 'active');
    assert.strictEqual(store.get('orders/E1').status, 'paid');
  }
}));

test('Fercash: kunci belum dipasang di Secret Manager → pembayaran tetap aktif, tidak dikirim', async () => {
  const pf = loadProdFns();
  store.clear();
  store.set('orders/N1', { uid: 'u1', plan: 'up_monthly', grossAmount: 75000, status: 'pending' });
  const sent = captureFercash();
  const res = fakeRes();
  await pf.midtransWebhook(webhookReq('N1', 75000), res);
  assert.strictEqual(res.code, 200);
  assert.strictEqual(store.get('subscriptions/u1').status, 'active');
  assert.strictEqual(sent.length, 0);
});

test('Fercash: pembayaran PRODUCTION LLK Lembaga (cek status) → produk "lembaga", sekali saja', withFercashSecret(async () => {
  const pf = loadProdFns();
  seedOrg();
  fakeSnap();
  const r = await pf.createOrgTransaction({ orgId: 'org1', action: 'subscribe', extra: 1, period: 'monthly' }, asRani);
  assert.ok(r.orderId.startsWith('LLKO-'));
  const sent = captureFercash(undefined, async () => ({ ok: true, json: async () => ({ order_id: r.orderId, transaction_status: 'settlement', gross_amount: '300000.00' }) }));
  await pf.checkMidtransPayment({}, asRani);
  await pf.checkMidtransPayment({}, asRani);
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(sent[0].body.produk, 'lembaga');
  assert.strictEqual(sent[0].body.nominal, 300000);
  assert.strictEqual(sent[0].body.env, 'production');
  assert.strictEqual(sent[0].body.orderId, r.orderId);
  assert.ok(sent[0].body.paket && sent[0].body.paket !== '-');
}));

test('Fercash: pengguna baru, trial, & lembaga baru TIDAK dikirim', withFercashSecret(async () => {
  const pf = loadProdFns();
  store.clear();
  const sent = captureFercash();
  await pf.onUserCreate({ uid: 'baruF', email: 'baru.f@gmail.com' });
  await pf.onOrgCreate({ data: () => ({ name: 'Les F', ownerUid: 'rani', createdAt: ts(Date.now()) }) });
  assert.strictEqual(sent.length, 0);
}));

// ── Google Play Billing (aplikasi dari Play Store) ─────────────────
test('verifyPlayPurchase: wajib login dan data pembelian lengkap', async () => {
  store.clear();
  await assert.rejects(() => fns.verifyPlayPurchase({ productId: 'llk_up_monthly', purchaseToken: 'T' }, {}), (e) => e.code === 'unauthenticated');
  await assert.rejects(() => fns.verifyPlayPurchase({ productId: '', purchaseToken: 'T' }, { auth: { uid: 'u1' } }), (e) => e.code === 'invalid-argument');
  await assert.rejects(() => fns.verifyPlayPurchase({ productId: 'llk_up_monthly' }, { auth: { uid: 'u1' } }), (e) => e.code === 'invalid-argument');
});

test('verifyPlayPurchase: pembelian valid mengaktifkan langganan & acknowledge lewat Google Play API (tiruan)', async () => {
  store.clear();
  const seen = [];
  const expiry = Date.now() + 25 * DAY;
  global.fetch = async (url, opts) => {
    seen.push([opts.method, url, opts.headers.Authorization]);
    if (url.includes('/subscriptionsv2/')) {
      return { ok: true, status: 200, text: async () => JSON.stringify({
        latestOrderId: 'GPA.1234', startTime: new Date(Date.now() - DAY).toISOString(), subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
        lineItems: [{ productId: 'llk_unlimited_yearly', expiryTime: new Date(expiry).toISOString(), autoRenewingPlan: { autoRenewEnabled: true } }],
      }) };
    }
    return { ok: true, status: 200, text: async () => '{}' };
  };
  const r = await fns.verifyPlayPurchase({ productId: 'llk_unlimited_yearly', purchaseToken: 'TOK-ABC' }, { auth: { uid: 'guru1' } });
  assert.strictEqual(r.access, true);
  assert.strictEqual(r.tier, 'unlimited');
  const sub = store.get('subscriptions/guru1');
  assert.strictEqual(sub.status, 'active');
  assert.strictEqual(sub.source, 'play');
  assert.strictEqual(sub.subscriptionEndsAt.toMillis(), expiry); // masa aktif persis dari Google
  assert.ok(seen.some(([m, u, a]) => m === 'GET' && u.includes('/subscriptionsv2/tokens/TOK-ABC') && a === 'Bearer token-tiruan'));
  assert.ok(seen.some(([m, u]) => m === 'POST' && u.endsWith(':acknowledge')));
});

test('verifyPlayPurchase: token milik akun lain → permission-denied; token palsu → not-found', async () => {
  store.clear();
  global.fetch = async (url) => ({ ok: true, status: 200, text: async () => JSON.stringify({
    latestOrderId: 'GPA.1', startTime: new Date().toISOString(), subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    lineItems: [{ productId: 'llk_basic_monthly', expiryTime: new Date(Date.now() + 5 * DAY).toISOString() }] }) });
  await fns.verifyPlayPurchase({ productId: 'llk_basic_monthly', purchaseToken: 'SHARE' }, { auth: { uid: 'a' } });
  await assert.rejects(() => fns.verifyPlayPurchase({ productId: 'llk_basic_monthly', purchaseToken: 'SHARE' }, { auth: { uid: 'b' } }), (e) => e.code === 'permission-denied');
  global.fetch = async () => ({ ok: false, status: 404, text: async () => '{"error":{"message":"not found"}}' });
  await assert.rejects(() => fns.verifyPlayPurchase({ productId: 'llk_basic_monthly', purchaseToken: 'PALSU' }, { auth: { uid: 'a' } }), (e) => e.code === 'not-found');
});

test('playRtdn: notifikasi uji & paket lain diabaikan tanpa error', async () => {
  store.clear();
  assert.strictEqual(await fns.playRtdn({ json: { packageName: 'com.leslesanku.app', testNotification: { version: '1.0' } } }), null);
  assert.strictEqual(await fns.playRtdn({ json: { packageName: 'com.lain.app', subscriptionNotification: { purchaseToken: 'X' } } }), null);
});

// ── Beli dua kali: tidak ada pembayaran yang hangus ────────────────
async function bayarDua(a, b, { bersamaan = false, awal = null, extraB = {} } = {}) {
  store.clear();
  if (awal) store.set('subscriptions/u1', awal);
  const t0 = Date.now();
  store.set('orders/A', { uid: 'u1', plan: a, grossAmount: PLANS[a].price, status: 'pending' });
  store.set('orders/B', { uid: 'u1', plan: b, grossAmount: PLANS[b].price, status: 'pending', ...extraB });
  const kirim = (id, plan) => fns.midtransWebhook(webhookReq(id, PLANS[plan].price), fakeRes());
  if (bersamaan) await Promise.all([kirim('A', a), kirim('B', b)]); else { await kirim('A', a); await kirim('B', b); }
  const s = store.get('subscriptions/u1');
  return { tier: s.tier, plan: s.plan, hari: Math.round((s.subscriptionEndsAt.toMillis() - t0) / DAY * 10) / 10 };
}
test('beli 2x paket sama → 60 hari, berurutan maupun hampir bersamaan', async () => {
  assert.deepStrictEqual(await bayarDua('basic_monthly', 'basic_monthly'), { tier: 'basic', plan: 'basic_monthly', hari: 60 });
  assert.deepStrictEqual(await bayarDua('basic_monthly', 'basic_monthly', { bersamaan: true }), { tier: 'basic', plan: 'basic_monthly', hari: 60 });
});
test('beli bulanan lalu tahunan di paket yang sama → 395 hari', async () => {
  assert.strictEqual((await bayarDua('up_monthly', 'up_yearly')).hari, 395);
});
test('beli 2x beda paket: paket tertinggi dipakai, uang paket satunya menjadi tambahan hari', async () => {
  for (const bersamaan of [false, true]) {
    // Basic Rp35.000 = 10,5 hari Unlimited → dibulatkan 11 hari
    assert.deepStrictEqual(await bayarDua('basic_monthly', 'unlimited_monthly', { bersamaan }), { tier: 'unlimited', plan: 'unlimited_monthly', hari: 41 });
    assert.deepStrictEqual(await bayarDua('unlimited_monthly', 'basic_monthly', { bersamaan }), { tier: 'unlimited', plan: 'unlimited_monthly', hari: 41 });
  }
  assert.deepStrictEqual(await bayarDua('unlimited_yearly', 'basic_monthly'), { tier: 'unlimited', plan: 'unlimited_yearly', hari: 378 });
});
test('naik paket dengan harga diskon: sisa paket lama tidak dibawa (seperti tertulis di aplikasi)', async () => {
  assert.strictEqual((await bayarDua('basic_monthly', 'unlimited_monthly', { extraB: { discount: 'upgrade50' } })).hari, 30);
});
test('membeli paket rendah berulang tidak lebih murah daripada paket tinggi', () => {
  const now = 1000 * DAY, cur = { status: 'active', tier: 'unlimited', plan: 'unlimited_monthly', subscriptionEndsMs: now + DAY };
  const r = nextSubscription(cur, 'basic_monthly', now, { hitungNilai: true });
  assert.ok((r.subscriptionEndsMs - cur.subscriptionEndsMs) / DAY <= Math.ceil(30 * 35000 / 100000));
});
