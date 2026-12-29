// Uji Bug 1 web: worker membatalkan pengingat les yang sudah Izin/Off/Alpa/Libur/dipindah,
// dan TETAP mengirim kalau database/kunci bermasalah. Jalankan: node tests/pengingat-cek-absen.test.mjs
// Dengan Firestore emulator (FIRESTORE_EMULATOR_HOST terisi), pembacaan data memakai database emulator sungguhan.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { webcrypto } from 'node:crypto';
const src = fs.readFileSync(new URL('../worker/onesignal-bridge-worker.js', import.meta.url), 'utf8');
const muat = async () => (await import('data:text/javascript;base64,' + Buffer.from(src + '\n//' + Math.random()).toString('base64'))).default;
const EMU = process.env.FIRESTORE_EMULATOR_HOST;

function d1() { // tiruan D1 di atas SQLite sungguhan
  const db = new DatabaseSync(':memory:');
  const st = (sql, a = []) => ({ bind: (...x) => st(sql, x),
    run: async () => (db.prepare(sql).run(...a), {}), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null, _r: () => db.prepare(sql).run(...a) });
  return { prepare: s => st(s), batch: async l => l.forEach(x => x._r()), db };
}
const b64u = x => Buffer.from(x).toString('base64url');
const rsa = await webcrypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const pem = '-----BEGIN PRIVATE KEY-----\n' + Buffer.from(await webcrypto.subtle.exportKey('pkcs8', rsa.privateKey)).toString('base64').replace(/(.{64})/g, '$1\n') + '\n-----END PRIVATE KEY-----\n';
const KUNCI = Buffer.from(JSON.stringify({ client_email: 'robot@x', private_key: pem })).toString('base64').replace(/(.{80})/g, '$1\n');
const jwk = { ...(await webcrypto.subtle.exportKey('jwk', rsa.publicKey)), kid: 'k1' };
async function idToken(uid) {
  const now = Math.floor(Date.now() / 1000);
  const t = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1' })) + '.' + b64u(JSON.stringify({ aud: 'llk-67a30', iss: 'https://securetoken.google.com/llk-67a30', sub: uid, exp: now + 3600, iat: now }));
  return t + '.' + b64u(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5', rsa.privateKey, Buffer.from(t)));
}
const toF = v => v === null ? { nullValue: null } : typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : Array.isArray(v) ? { arrayValue: { values: v.map(toF) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toF(x)])) } };

// Dunia tiruan: Google, Firestore, OneSignal
function dunia(cloud, opt = {}) {
  const dihapus = [], baca = [];
  const fetchImpl = async (url, init = {}) => {
    url = String(url);
    const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
    if (url.includes('jwk/securetoken')) return J({ keys: [jwk] });
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      if (opt.kunciDitolak) return J({ error: 'invalid_grant' }, 400);
      const [h, p, s] = new URLSearchParams(init.body).get('assertion').split('.');
      assert.ok(await webcrypto.subtle.verify('RSASSA-PKCS1-v1_5', rsa.publicKey, Buffer.from(s, 'base64url'), Buffer.from(h + '.' + p)), 'tanda tangan kunci');
      return J({ access_token: 'tok', expires_in: 3600 });
    }
    if (url.startsWith('https://firestore.googleapis.com/')) {
      const body = JSON.parse(init.body); baca.push(body);
      if (opt.putus) throw new Error('jaringan putus');
      if (opt.dbGagal) return J({ error: {} }, opt.dbGagal);
      if (opt.jadwalGagal && body.mask.fieldPaths[0] === 'data') return J({}, 503);
      if (EMU) return fetch(url.replace('https://firestore.googleapis.com', 'http://' + EMU), { ...init, headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' } });
      return J(body.documents.map(name => {
        const jalur = name.split('/documents/')[1], d = cloud[jalur];
        if (!d) return { missing: name };
        const data = {}, m = body.mask.fieldPaths;
        if (d.data !== undefined) { if (m.includes('data')) data.data = toF(d.data);
          else { const o = {}; m.forEach(f => { const k = (f.match(/^data\.`(.+)`$/) || [])[1]; if (k && d.data[k]) o[k] = d.data[k]; }); if (Object.keys(o).length) data.data = toF(o); } }
        return { found: { name, fields: data, updateTime: d.updateTime || new Date().toISOString() } };
      }));
    }
    if (url.startsWith('https://api.onesignal.com/notifications/') && init.method === 'DELETE') { if (opt.osGagal) return J({}, 503); dihapus.push(url.split('/').pop().split('?')[0]); return J({ success: true }); }
    throw new Error('panggilan tak terduga ' + url);
  };
  return { fetchImpl, dihapus, baca };
}
async function isiEmulator(cloud) {
  await fetch(`http://${EMU}/emulator/v1/projects/llk-67a30/databases/(default)/documents`, { method: 'DELETE' });
  for (const [p, d] of Object.entries(cloud)) await fetch(`http://${EMU}/v1/projects/llk-67a30/databases/(default)/documents/${p}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: d.data === undefined ? { syncId: { stringValue: 'x' } } : { data: toF(d.data) } }) });
}
const DK = '2026-12-21'; // Senin
const JAM = '16:30', BUNYI = Date.parse('2026-12-21T16:25:00+07:00');
const murid = (name, x = {}) => ({ name, day: 'Senin', time: JAM, time2: '', extraDates: [], reschedules: [], ...x });
const ID = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
// Jalankan 1 skenario: daftar lewat fetch() worker seperti web, lalu jalankan jam otomatis.
async function jalan({ students = [murid('Zhafira')], attendance = {}, opt = {}, key = DK + '|Zhafira', sebelum = 2 * 60000, daftarSetelahData = false, env = {} }) {
  const w = await muat();
  const cloud = { 'backups/guru1': {}, 'backups/guru1/parts/attendance': { data: attendance }, 'backups/guru1/parts/students': { data: students } };
  if (EMU) await isiEmulator(cloud);
  const e = { DB: d1(), FIREBASE_KUNCI: KUNCI, ONESIGNAL_APP_ID: 'app', ONESIGNAL_API_KEY: 'k', ...env };
  const d = dunia(cloud, opt);
  await e.DB.batch([]);
  const daftar = await w.fetch(new Request('https://w/', { method: 'POST', body: JSON.stringify({ action: 'daftar', idToken: await idToken('guru1'), items: [{ id: ID(1), key, time: JAM, at: new Date(Date.now() + 3600000).toISOString() }] }) }), e, {}, d.fetchImpl);
  assert.equal(daftar.status, 200);
  assert.deepEqual((await daftar.json()).ids, [ID(1)]);
  // jam tes: pindahkan waktu bunyi & waktu daftar
  e.DB.db.prepare('UPDATE pengingat SET kirim=?, dibuat=?').run(BUNYI, daftarSetelahData ? Date.now() + 60000 : 1000);
  const h = await w._periksaPengingat(e, d.fetchImpl, BUNYI - sebelum);
  return { batal: d.dihapus.length === 1, h, d, w, e };
}

for (const [nama, st] of [['Izin', 'izin'], ['Off', 'off'], ['Libur (disimpan sebagai off)', 'off'], ['Alpa', 'alpa'], ['sudah Hadir', 'hadir']])
  test(nama + ' → pengingat dibatalkan', async () => { const r = await jalan({ attendance: { [DK]: { Zhafira: st } } }); assert.equal(r.batal, true); assert.equal(r.h.gagal, null); });

test('belum diabsen → tetap dikirim', async () => { const r = await jalan({}); assert.equal(r.batal, false); assert.equal(r.h.diperiksa, 1); assert.equal(r.h.gagal, null); });
test('Izin di tanggal lain / murid lain → tetap dikirim', async () => assert.equal((await jalan({ students: [murid('Zhafira'), murid('Budi')], attendance: { '2026-12-14': { Zhafira: 'izin' }, [DK]: { Budi: 'izin' } } })).batal, false));
test('dipindah ke tanggal lain → dibatalkan', async () => assert.equal((await jalan({ students: [murid('Zhafira', { reschedules: [{ day: 'Senin', from: DK, date: '2026-12-23', time: '15:00' }] })] })).batal, true));
test('dipindah jam di hari yang sama → pengingat jam lama dibatalkan', async () => assert.equal((await jalan({ students: [murid('Zhafira', { reschedules: [{ day: 'Senin', from: DK, date: DK, time: '18:00' }] })] })).batal, true));
test('les hasil pindahan di jam itu → tetap dikirim', async () => assert.equal((await jalan({ students: [murid('Zhafira', { day: 'Rabu', reschedules: [{ day: 'Rabu', from: '2026-12-23', date: DK, time: JAM }] })] })).batal, false));
test('tambahan kelas: Izin → batal, dipindah → batal, biasa → tetap', async () => {
  const k = DK + '|Zhafira_extra_7', m = x => [murid('Zhafira', { day: 'Jumat', extraDates: [{ id: 7, date: DK, time: JAM, ...x }] })];
  assert.equal((await jalan({ key: k, students: m({}) })).batal, false);
  assert.equal((await jalan({ key: k, students: m({}), attendance: { [DK]: { Zhafira_extra_7: 'izin' } } })).batal, true);
  assert.equal((await jalan({ key: k, students: m({ movedTo: { date: '2026-12-22', time: JAM } }) })).batal, true);
});
test('murid nonaktif → dibatalkan; ganti nama/tidak ditemukan → tetap dikirim', async () => {
  assert.equal((await jalan({ students: [murid('Zhafira', { inactive: true })] })).batal, true);
  assert.equal((await jalan({ students: [murid('Zhafira B')] })).batal, false);
});
test('cloud lebih lama dari pengingat (perubahan jadwal belum terkirim) → tetap dikirim', async () =>
  assert.equal((await jalan({ daftarSetelahData: true, students: [murid('Zhafira', { day: 'Kamis' })] })).batal, false));

const izin = { attendance: { [DK]: { Zhafira: 'izin' } } };
for (const [nama, x] of [['database error 503', { opt: { dbGagal: 503 } }], ['izin baca ditolak 403', { opt: { dbGagal: 403 } }], ['jaringan putus', { opt: { putus: true } }],
  ['kunci ditolak Google', { opt: { kunciDitolak: true } }], ['kunci rusak', { env: { FIREBASE_KUNCI: 'abc' } }], ['kunci belum dipasang', { env: { FIREBASE_KUNCI: '' } }]])
  test('GAGAL BACA — ' + nama + ' → pengingat TETAP dikirim, worker tidak mati', async () => { const r = await jalan({ ...izin, ...x }); assert.equal(r.d.dihapus.length, 0); assert.ok(r.h.gagal); });
test('GAGAL BACA — data jadwal saja yang gagal → tetap dikirim', async () => assert.equal((await jalan({ opt: { jadwalGagal: true }, students: [murid('Zhafira', { inactive: true })] })).batal, false));
test('pembatalan gagal → dicoba lagi menit berikutnya', async () => {
  const r = await jalan({ ...izin, opt: { osGagal: true } }); assert.equal(r.batal, false);
  const d2 = dunia({ 'backups/guru1/parts/attendance': { data: izin.attendance } });
  await r.w._periksaPengingat(r.e, d2.fetchImpl, BUNYI - 60000); assert.deepEqual(d2.dihapus, [ID(1)]);
});
test('masih lama (10 menit lagi) → belum diperiksa; sudah lewat → tidak disentuh', async () => {
  assert.equal((await jalan({ ...izin, sebelum: 600000 })).h.diperiksa, 0);
  assert.equal((await jalan({ ...izin, sebelum: -1000 })).h.diperiksa, 0);
});
test('hanya absen tanggal yang diperlukan yang dibaca', async () => { const r = await jalan({}); assert.deepEqual(r.d.baca[0].mask.fieldPaths, ['data.`2026-12-21`']); });
test('daftar: tanpa login 401; tanpa D1 503; isian aneh dibuang; akun lain tidak bisa mengubah', async () => {
  const w = await muat(), d = dunia({}), e = { DB: d1() };
  const kirim = async (body, env = e) => w.fetch(new Request('https://w/', { method: 'POST', body: JSON.stringify({ action: 'daftar', ...body }) }), env, {}, d.fetchImpl);
  const it = { id: ID(1), key: DK + '|A', time: JAM, at: new Date(Date.now() + 9e5).toISOString() };
  assert.equal((await kirim({ items: [it] })).status, 401);
  assert.equal((await kirim({ idToken: await idToken('a'), items: [it] }, {})).status, 503);
  const r = await (await kirim({ idToken: await idToken('a'), items: [it, { ...it, id: 'x;drop' }, { ...it, id: ID(2), key: 'salah' }, null] })).json();
  assert.deepEqual(r.ids, [ID(1)]);
  await kirim({ idToken: await idToken('b'), items: [{ ...it, key: DK + '|B' }] });
  assert.equal(e.DB.db.prepare('SELECT uid, kunci FROM pengingat').get().kunci, DK + '|A');
});
test('/cek menjelaskan keadaan tanpa membocorkan kunci', async () => {
  const cek = async (env, opt) => (await (await muat()).fetch(new Request('https://w/cek'), env, {}, dunia({}, opt).fetchImpl)).text();
  assert.match(await cek({}), /Kunci: belum dipasang[\s\S]*Belum siap/);
  assert.match(await cek({ FIREBASE_KUNCI: 'potongan', DB: d1() }), /tidak utuh/);
  const DB = d1(); await (await muat())._periksaPengingat({ DB, FIREBASE_KUNCI: KUNCI }, dunia({}).fetchImpl);
  const t = await cek({ FIREBASE_KUNCI: KUNCI, DB }); assert.match(t, /SEMUA SIAP/); assert.ok(!t.includes('robot@x'));
});

// Kesamaan aturan jadwal worker dengan index.html (fungsi aslinya diambil langsung dari berkas web)
test('aturan jadwal worker = web (20.000 jadwal acak)', async () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const ambil = n => { const i = html.indexOf('\nfunction ' + n + '('); assert.ok(i > 0, n); return html.slice(i, html.indexOf('\n}\n', i) < 0 ? undefined : (html.slice(i, i + 400).split('\n')[1].trim().endsWith('}') ? i + 1 + html.slice(i + 1).indexOf('\n') : html.indexOf('\n}\n', i) + 3)); };
  const c = vm.createContext({ students: [], HARI_INI: DK, pad: n => String(n).padStart(2, '0') });
  vm.runInContext("const DAYS=['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'];" + html.match(/const DAYS_JS=.*/)[0] + html.match(/const LLK_SCHED_FIELDS=.*/)[0]
    + ['dateKeyOfDate', 'dayNameFromDate', 'llkDkAdd', 'llkScheduleAt', 'llkRsMovedFrom', 'getStudentsForDay', 'llkIsMovedAwayCard'].map(ambil).join('\n')
    + ";function todayStr(){return HARI_INI} function uji(json,dk){students=JSON.parse(json);HARI_INI=dk;return JSON.stringify(getStudentsForDay(dayNameFromDate(dk),dk,false).filter(s=>!llkIsMovedAwayCard(s,dk)).map(s=>[s._attKey||s.name,s.time||'']).sort())}", c);
  const w = await muat(); let seed = 7; const R = n => (seed = (seed * 1103515245 + 12345) % 2147483648, Math.floor(seed / 65536) % n);
  const H = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'], T = ['15:00', '16:30', '18:00', ''], tgl = () => '2026-12-' + String(15 + R(14)).padStart(2, '0'), P = (n, f, z) => R(n) ? z : f();
  let beda = 0, isi = 0;
  for (let i = 0; i < 20000; i++) {
    const jad = () => ({ day: H[R(7)], time: T[R(3)], day2: P(2, () => H[R(7)], ''), time2a: T[R(4)], day3: P(3, () => H[R(7)], ''), time3a: T[R(4)], day4: P(5, () => H[R(7)], ''), time4a: T[R(4)] });
    const s = { name: 'A', ...jad(), inactive: !R(20), inactivePlan: P(8, tgl), startDate: P(4, tgl), schedHistory: P(4, () => [{ until: tgl(), ...jad() }]),
      reschedules: P(2, () => [...Array(1 + R(2))].map(() => ({ day: H[R(7)], from: P(2, tgl), date: tgl(), time: T[R(4)] })), []),
      extraDates: P(2, () => [...Array(1 + R(2))].map(() => ({ id: P(2, () => R(9)), date: tgl(), time: T[R(4)], movedTo: P(2, () => ({ date: tgl(), time: T[R(4)] })) })), []) };
    const js = JSON.stringify([s]), dk = tgl(), web = vm.runInContext(`uji(${JSON.stringify(js)},'${dk}')`, c);
    const kerja = JSON.stringify(w._lesMurid(JSON.parse(js)[0], dk).map(l => [l.key, l.time]).sort());
    if (web !== '[]') isi++;
    if (web !== kerja && beda++ < 3) console.log(dk, js, web, kerja);
  }
  assert.ok(isi > 3000, 'cukup banyak jadwal terisi: ' + isi); assert.equal(beda, 0);
});
