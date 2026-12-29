/**
 * ═══════════════════════════════════════════════════════════════
 * JEMBATAN LLK ↔ ONESIGNAL — Cloudflare Worker (versi aman)
 * ═══════════════════════════════════════════════════════════════
 *
 * LLK (browser/HP) → Worker ini (memegang REST API Key rahasia) → OneSignal.
 *
 * KEAMANAN (baru):
 * - Worker HANYA melayani pengguna yang sedang login di LesLesanKu.
 *   Aplikasi mengirim token login Firebase (field `idToken` di body),
 *   dan worker memverifikasi tanda tangannya pakai kunci publik Google.
 *   Tanpa token yang sah → ditolak (401). Sebelumnya siapa pun bisa
 *   memanggil worker ini langsung (CORS tidak berlaku di luar browser)
 *   dan mengirim notifikasi berisi teks bebas ke HP pengguna LLK.
 * - Isi notifikasi dibatasi panjangnya & waktu kirimnya dibatasi
 *   (maks 60 hari ke depan) supaya tidak bisa disalahgunakan untuk spam.
 *
 * YANG PERLU ADA DI Settings → Variables and Secrets:
 *   ONESIGNAL_API_KEY   (secret, sudah ada)
 *   ONESIGNAL_APP_ID    (sudah ada)
 *   FIREBASE_PROJECT_ID (opsional — default 'llk-67a30')
 *   FIREBASE_KUNCI      (secret — kunci baca absen, dibuat tools/kunci-pengingat.sh)
 * YANG PERLU ADA DI Settings → Bindings: D1 database, nama variabel DB → llk-pengingat
 * YANG PERLU ADA DI Settings → Triggers: Cron `* * * * *` (tiap menit)
 *
 * CEK ABSEN SEBELUM PENGINGAT LES BUNYI (28 Des 2026, Daftar Bug no. 1):
 * Web mendaftarkan pengingat lesnya (action 'daftar') → dicatat di D1. Tiap menit
 * worker melihat pengingat yang akan bunyi ≤3 menit lagi, membaca absen & jadwal
 * TERBARU guru itu di Firestore, lalu MEMBATALKAN pengingat yang lesnya sudah
 * Izin/Off/Alpa/Libur/Hadir atau sudah dipindah. Pengingat tetap dititipkan di
 * OneSignal seperti biasa, jadi kalau kunci/database/worker bermasalah,
 * pengingat TETAP terkirim. Tanpa kunci/DB/Cron, worker bekerja seperti dulu.
 * Cek pemasangan: buka alamat worker + /cek di browser.
 *
 * TAMPILAN NOTIFIKASI (baru): aplikasi boleh mengirim ikon, gambar
 * banner, tombol aksi & tautan (lihat notificationDesign). Semua alamat
 * wajib dari domain LesLesanKu sendiri; isian lain diabaikan.
 *
 * APLIKASI ANDROID (Capacitor, 7 Des 2026): aplikasi berjalan dari
 * https://localhost dan memanggil worker lewat HTTP native (tanpa CORS).
 * Alamat https://localhost/... dari aplikasi diubah ke https://leslesanku.com/...
 * (gambar & halaman yang sama ada di sana). Selain kolom web, worker kini juga
 * mengisi kolom Android: big_picture, buttons, data.open & warna aksen.
 * Kolom Android diabaikan oleh web push, jadi PWA tidak berubah.
 *
 * Sumber utama file ini (sejak 28 Des 2026): repo crestiantoferdian.github.io → worker/.
 *
 * CARA DEPLOY: Workers & Pages → llk-onesignal-bridge → Edit code →
 * hapus semua kode lama → tempel seluruh isi file ini → Deploy.
 * ═══════════════════════════════════════════════════════════════
 */

// Alamat yang boleh memanggil worker dari browser. Alamat lama github.io tetap
// diizinkan selama masa pindah ke domain leslesanku.com.
const ALLOWED_ORIGINS = [
  'https://leslesanku.com',
  'https://www.leslesanku.com',
  'https://crestiantoferdian.github.io',
];
const GOOGLE_JWK_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_TITLE = 120;
const MAX_MESSAGE = 500;
const MAX_FUTURE_MS = 60 * 24 * 60 * 60 * 1000; // 60 hari
const MAX_PAST_MS = 10 * 60 * 1000;             // toleransi 10 menit ke belakang

// Header CORS mengikuti alamat pemanggil kalau ada di daftar; selain itu
// dikembalikan alamat utama (browser akan menolak).
function corsHeadersFor(request) {
  const origin = request.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// ── Verifikasi token login Firebase (JWT RS256) ──────────────────
let _jwkCache = { keys: null, expiresAt: 0 };

async function getGoogleKeys(fetchImpl) {
  if (_jwkCache.keys && Date.now() < _jwkCache.expiresAt) return _jwkCache.keys;
  const res = await fetchImpl(GOOGLE_JWK_URL);
  if (!res.ok) throw new Error('Gagal mengambil kunci publik Google');
  const data = await res.json();
  const cc = res.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/);
  const ttl = m ? Number(m[1]) * 1000 : 60 * 60 * 1000;
  _jwkCache = { keys: data.keys || [], expiresAt: Date.now() + ttl };
  return _jwkCache.keys;
}

function b64urlToBytes(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function b64urlToJson(str) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(str)));
}

// Mengembalikan uid pengguna kalau token sah, atau melempar Error.
async function verifyFirebaseIdToken(token, projectId, fetchImpl = fetch, nowMs = Date.now()) {
  if (typeof token !== 'string' || token.split('.').length !== 3) throw new Error('token tidak valid');
  const [h, p, s] = token.split('.');
  const header = b64urlToJson(h);
  const payload = b64urlToJson(p);
  if (header.alg !== 'RS256' || !header.kid) throw new Error('algoritma token tidak didukung');

  const now = Math.floor(nowMs / 1000);
  if (payload.aud !== projectId) throw new Error('token bukan untuk project ini');
  if (payload.iss !== 'https://securetoken.google.com/' + projectId) throw new Error('penerbit token salah');
  if (!payload.sub || typeof payload.sub !== 'string') throw new Error('token tanpa uid');
  if (typeof payload.exp !== 'number' || payload.exp < now - 60) throw new Error('token kedaluwarsa');
  if (typeof payload.iat === 'number' && payload.iat > now + 300) throw new Error('waktu token tidak wajar');

  let keys = await getGoogleKeys(fetchImpl);
  let jwk = keys.find(k => k.kid === header.kid);
  if (!jwk) { // kunci Google baru dirotasi → ambil ulang sekali
    _jwkCache.expiresAt = 0;
    keys = await getGoogleKeys(fetchImpl);
    jwk = keys.find(k => k.kid === header.kid);
  }
  if (!jwk) throw new Error('kunci token tidak dikenal');

  const key = await crypto.subtle.importKey(
    'jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']
  );
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlToBytes(s), new TextEncoder().encode(h + '.' + p)
  );
  if (!ok) throw new Error('tanda tangan token tidak sah');
  return payload.sub;
}

// ── Tampilan notifikasi (opsional) ───────────────────────────────
// Aplikasi boleh mengirim: url (dibuka saat notifikasi diketuk), icon,
// badge (ikon kecil bilah status Android), image (gambar besar), buttons
// (maks 2 tombol aksi) dan ttl (detik). Semua alamat WAJIB dari domain
// LesLesanKu sendiri (ALLOWED_ORIGINS) supaya worker tidak bisa dipakai
// menyebar tautan/gambar asing. Isian yang tidak lolos diam-diam diabaikan.
// Aplikasi Android (Capacitor) berjalan dari https://localhost: alamat
// berkasnya sama dengan di leslesanku.com, jadi diarahkan ke sana.
const APP_ORIGIN = 'https://localhost';
function ownUrl(u) {
  if (typeof u !== 'string') return null;
  if (u === APP_ORIGIN || u.startsWith(APP_ORIGIN + '/')) u = ALLOWED_ORIGINS[0] + u.slice(APP_ORIGIN.length);
  return isOwnUrl(u) ? u : null;
}
function isOwnUrl(u) {
  return typeof u === 'string' && u.length <= 300 && !/\s/.test(u) &&
    ALLOWED_ORIGINS.some(o => u === o || u.startsWith(o + '/'));
}
// Halaman tujuan saat notifikasi diketuk (dari ?open=… pada url): absensi/kirim/pr
function openTarget(u) {
  try { const v = new URL(u).searchParams.get('open'); return /^[a-z]{1,20}$/.test(v || '') ? v : null; } catch (e) { return null; }
}
function notificationDesign(body) {
  const d = {};
  const url = ownUrl(body.url), icon = ownUrl(body.icon), badge = ownUrl(body.badge), image = ownUrl(body.image);
  // ── Web push (PWA, Chrome) ──
  if (url) d.web_url = url;
  if (icon) { d.chrome_web_icon = icon; d.firefox_icon = icon; }
  if (badge) d.chrome_web_badge = badge;
  if (image) d.chrome_web_image = image;
  let btns = [];
  if (Array.isArray(body.buttons)) {
    btns = body.buttons.slice(0, 2)
      .map(b => b && Object.assign({}, b, { url: ownUrl(b.url) }))
      .filter(b => b && typeof b.text === 'string' && b.text.trim() && b.text.trim().length <= 40 && b.url)
      .map((b, i) => ({ id: (String(b.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'btn' + i), text: b.text.trim(), url: b.url }));
    if (btns.length) d.web_buttons = btns;
  }
  // ── Aplikasi Android (diabaikan web push) ──
  // Tanpa `url`: notifikasi yang diketuk membuka aplikasi (bukan browser),
  // lalu aplikasi pindah ke halaman `data.open`.
  if (image) d.big_picture = image;
  if (btns.length) d.buttons = btns.map(b => ({ id: b.id, text: b.text }));
  const open = url && openTarget(url);
  if (open) d.data = { open: open };
  d.android_accent_color = 'FFC0392B';
  if (typeof body.ttl === 'number' && isFinite(body.ttl)) d.ttl = Math.max(60, Math.min(2 * 24 * 60 * 60, Math.round(body.ttl)));
  return d;
}

// ── Cek absen & jadwal terbaru sebelum pengingat les bunyi ───────
const CEK_DEPAN_MS = 3 * 60 * 1000;   // periksa pengingat yang bunyi ≤3 menit lagi (±3 kali diperiksa)
const CEK_MAKS_BATAL = 25;            // batas pembatalan per menit (batas panggilan keluar Cloudflare)
const CEK_MAKS_JADWAL = 12;           // batas guru yang jadwalnya dibaca per menit
const STATUS_BATAL = ['izin', 'off', 'alpa', 'hadir']; // Libur disimpan sebagai 'off'
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ID_RE = /^[0-9a-fA-F-]{8,64}$/;

const batasWaktu = () => (typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined);

async function siapkanDb(env) {
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pengingat (id TEXT PRIMARY KEY, uid TEXT NOT NULL, kunci TEXT NOT NULL, jam TEXT NOT NULL, kirim INTEGER NOT NULL, dibuat INTEGER NOT NULL)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS pengingat_kirim ON pengingat (kirim)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS catatan (nama TEXT PRIMARY KEY, isi TEXT NOT NULL)'),
  ]);
}

// Web mendaftarkan pengingat les yang sudah dititipkan: [{id, key:'YYYY-MM-DD|kunci absen', time:'HH:MM', at:ISO}]
async function daftarPengingat(env, uid, items, nowMs = Date.now()) {
  if (!env.DB) return json({ error: 'Pemeriksa absen belum dipasang' }, 503);
  if (!Array.isArray(items) || items.length > 200) return json({ error: 'items tidak valid' }, 400);
  const rows = items.map(x => x && ({ id: String(x.id || ''), key: String(x.key || ''), time: String(x.time || ''), at: Date.parse(x.at) }))
    .filter(x => x && ID_RE.test(x.id) && /^\d{4}-\d{2}-\d{2}\|.{1,200}$/.test(x.key) && /^\d{2}:\d{2}$/.test(x.time)
      && x.at > nowMs - MAX_PAST_MS && x.at < nowMs + MAX_FUTURE_MS);
  if (rows.length) {
    await siapkanDb(env);
    await env.DB.batch(rows.map(x => env.DB.prepare(
      'INSERT INTO pengingat (id, uid, kunci, jam, kirim, dibuat) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ' +
      'ON CONFLICT(id) DO UPDATE SET kunci=excluded.kunci, jam=excluded.jam, kirim=excluded.kirim, dibuat=excluded.dibuat WHERE uid=excluded.uid'
    ).bind(x.id, uid, x.key, x.time, x.at, nowMs)));
  }
  return json({ ok: true, ids: rows.map(x => x.id) });
}

// Kunci akun layanan → token akses Google. Isi secret boleh JSON atau base64-nya.
function bacaKunci(teks) {
  const t = String(teks || '').trim();
  const k = JSON.parse(t.startsWith('{') ? t : new TextDecoder().decode(b64urlToBytes(t.replace(/[\s=]/g, ''))));
  if (!k.client_email || !k.private_key) throw new Error('isi kunci tidak lengkap');
  return k;
}
function bytesToB64url(bytes) {
  let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
let _akses = { token: null, untuk: null, habis: 0 };
async function tokenGoogle(env, fetchImpl) {
  if (_akses.token && _akses.untuk === env.FIREBASE_KUNCI && Date.now() < _akses.habis) return _akses.token;
  const k = bacaKunci(env.FIREBASE_KUNCI);
  const enc = o => bytesToB64url(new TextEncoder().encode(JSON.stringify(o)));
  const now = Math.floor(Date.now() / 1000);
  const isi = enc({ alg: 'RS256', typ: 'JWT' }) + '.' + enc({
    iss: k.client_email, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  });
  const der = b64urlToBytes(k.private_key.replace(/-----[^-]+-----/g, '').replace(/[\s=]/g, ''));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const ttd = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(isi));
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: batasWaktu(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + isi + '.' + bytesToB64url(ttd),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error('kunci ditolak Google (' + (data.error || res.status) + ')');
  _akses = { token: data.access_token, untuk: env.FIREBASE_KUNCI, habis: Date.now() + Math.max(60, (data.expires_in || 3600) - 300) * 1000 };
  return _akses.token;
}

// Baca beberapa dokumen sekaligus; hanya kolom di `kolom` yang dikirim Firestore.
// Hasil: Map jalur → {fields, updateTime}, dokumen yang tidak ada → null. Gagal baca → melempar Error.
async function bacaDokumen(env, jalur, kolom, fetchImpl) {
  const project = env.FIREBASE_PROJECT_ID || 'llk-67a30';
  const akar = 'projects/' + project + '/databases/(default)/documents';
  const res = await fetchImpl('https://firestore.googleapis.com/v1/' + akar + ':batchGet', {
    method: 'POST', signal: batasWaktu(),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await tokenGoogle(env, fetchImpl) },
    body: JSON.stringify({ documents: jalur.map(j => akar + '/' + j), mask: { fieldPaths: kolom } }),
  });
  if (!res.ok) { if (res.status === 401) _akses.habis = 0; throw new Error('database tidak terbaca (' + res.status + ')'); }
  const hasil = new Map();
  for (const x of await res.json()) {
    if (x.found) hasil.set(x.found.name.slice(akar.length + 1), x.found);
    else if (x.missing) hasil.set(x.missing.slice(akar.length + 1), null);
  }
  return hasil;
}
// Nilai Firestore REST → nilai biasa
function nilai(v) {
  if (!v) return undefined;
  if (v.mapValue) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = nilai(x); return o; }
  if (v.arrayValue) return (v.arrayValue.values || []).map(nilai);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('nullValue' in v) return null;
  return Object.values(v)[0];
}

// Les yang benar-benar berlangsung untuk 1 murid di tanggal dk: [{key, time}].
// Salinan ringkas getStudentsForDay + llkIsMovedAwayCard di index.html; kesamaannya
// diuji tests/pengingat-cek-absen.test.mjs. Kalau aturan jadwal di sana berubah, ubah juga di sini.
function tambahHari(dk, n) { return new Date(Date.parse(dk + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
function lesMurid(s0, dk) {
  if (s0.inactive || (s0.inactivePlan && dk >= s0.inactivePlan)) return [];
  const hari = HARI[new Date(dk + 'T00:00:00Z').getUTCDay()];
  const lama = (s0.schedHistory || []).slice().sort((a, b) => a.until.localeCompare(b.until)).find(x => dk < x.until);
  const j = lama || s0; // jadwal rutin yang berlaku di tanggal ini
  const rs = s0.reschedules || [];
  const keSini = rs.find(r => r.date === dk);
  if (keSini) return [{ key: s0.name, time: keSini.time || j.time || '' }];
  const out = [];
  const pindah = rs.find(r => r.from && r.from === dk && r.date !== dk && r.day === hari)
    || rs.find(r => !r.from && r.day === hari && r.date >= dk);
  const dipindah = !!pindah && (!!pindah.from || !pindah.date || dk >= tambahHari(pindah.date, -7));
  if (!dipindah && !(s0.startDate && dk < s0.startDate)) {
    [[j.day, j.time], [j.day2, j.time2a || j.time], [j.day3, j.time3a || j.time], [j.day4, j.time4a || j.time]]
      .forEach(x => { if (x[0] && x[0] === hari) out.push({ key: s0.name, time: x[1] || '' }); });
  }
  (s0.extraDates || []).forEach((ed, i) => {
    if (!ed.date) return;
    const key = s0.name + '_extra_' + (ed.id !== undefined && ed.id !== null ? ed.id : i);
    const ke = ed.movedTo && ed.movedTo.date;
    if (ed.date === dk && !ke) out.push({ key, time: ed.time || j.time || '' });
    if (ke === dk) out.push({ key, time: ed.movedTo.time || ed.time || j.time || '' });
  });
  return out;
}
// true = les ini PASTI sudah tidak ada di tanggal & jam itu (dipindah / jadwal diganti / nonaktif).
// Murid tidak ditemukan (mis. ganti nama) = tidak pasti → false, pengingat tetap dikirim.
function lesSudahPindah(students, dk, attKey, jam) {
  if (!Array.isArray(students)) return false;
  let murid = students.filter(s => s && s.name === attKey);
  if (!murid.length) murid = students.filter(s => s && s.name && attKey.startsWith(s.name + '_extra_'));
  if (!murid.length) return false;
  return !murid.some(s => lesMurid(s, dk).some(l => l.key === attKey && l.time === jam));
}

async function periksaPengingat(env, fetchImpl = fetch, nowMs = Date.now()) {
  const hasil = { diperiksa: 0, dibatalkan: 0, gagal: null };
  if (!env.DB || !env.FIREBASE_KUNCI) { hasil.gagal = 'belum dipasang'; return hasil; }
  try {
    await siapkanDb(env);
    const q = await env.DB.prepare('SELECT id, uid, kunci, jam, dibuat FROM pengingat WHERE kirim > ?1 AND kirim <= ?2 ORDER BY kirim LIMIT 200')
      .bind(nowMs + 3000, nowMs + CEK_DEPAN_MS).all();
    const rows = (q.results || []).map(r => ({ ...r, dk: r.kunci.slice(0, 10), attKey: r.kunci.slice(11) }));
    hasil.diperiksa = rows.length;
    let sisa = CEK_MAKS_BATAL;
    const batalkan = async (r, alasan) => {
      if (sisa <= 0) return; // sisanya diperiksa lagi menit berikutnya
      sisa--;
      const del = await fetchImpl(`https://api.onesignal.com/notifications/${r.id}?app_id=${env.ONESIGNAL_APP_ID}`,
        { method: 'DELETE', signal: batasWaktu(), headers: { 'Content-Type': 'application/json', Authorization: `Key ${env.ONESIGNAL_API_KEY}` } });
      if (del.status >= 500 || del.status === 429 || del.status === 401) { console.error('batal gagal', r.id, del.status); return; }
      await env.DB.prepare('DELETE FROM pengingat WHERE id = ?1').bind(r.id).run();
      if (del.ok) { hasil.dibatalkan++; console.log('pengingat dibatalkan', r.id, alasan); }
    };
    if (rows.length) {
      // 1) Status absen (hanya tanggal yang diperlukan yang dibaca)
      const uids = [...new Set(rows.map(r => r.uid))];
      const kolom = [...new Set(rows.map(r => r.dk))].map(dk => 'data.`' + dk + '`');
      const dok = await bacaDokumen(env, uids.flatMap(u => ['backups/' + u, 'backups/' + u + '/parts/attendance']), kolom, fetchImpl);
      const sisaRows = [];
      for (const r of rows) {
        const f = (dok.get('backups/' + r.uid + '/parts/attendance') || {}).fields;
        const st = (((nilai(f && f.data) || {})[r.dk]) || {})[r.attKey];
        if (STATUS_BATAL.includes(st)) {
          try { await batalkan(r, 'absen ' + st); } catch (e) { console.error('batal gagal', r.id, e.message); }
        } else sisaRows.push(r);
      }
      // 2) Jadwal: hanya kalau data guru berubah SETELAH pengingat didaftarkan. Tanpa syarat ini,
      //    perubahan jadwal yang belum sempat terkirim ke cloud bisa membuat pengingat yang benar ikut batal.
      const perlu = [...new Set(sisaRows.filter(r => {
        const akar = dok.get('backups/' + r.uid);
        return akar && Date.parse(akar.updateTime) > r.dibuat;
      }).map(r => r.uid))].slice(0, CEK_MAKS_JADWAL);
      for (const uid of perlu) {
        try {
          const jalur = 'backups/' + uid + '/parts/students';
          const d = (await bacaDokumen(env, [jalur], ['data'], fetchImpl)).get(jalur);
          const students = nilai(d && d.fields && d.fields.data);
          for (const r of sisaRows) if (r.uid === uid && Date.parse(dok.get('backups/' + uid).updateTime) > r.dibuat
            && lesSudahPindah(students, r.dk, r.attKey, r.jam)) await batalkan(r, 'jadwal pindah');
        } catch (e) { console.error('cek jadwal gagal, pengingat tetap dikirim:', e.message); }
      }
    }
  } catch (e) {
    hasil.gagal = e.message;
    console.error('cek absen gagal, pengingat tetap dikirim:', e.message);
  }
  try {
    await env.DB.prepare('INSERT INTO catatan (nama, isi) VALUES (?1, ?2) ON CONFLICT(nama) DO UPDATE SET isi=excluded.isi')
      .bind('terakhir', JSON.stringify({ at: nowMs, ...hasil })).run();
    if (Math.floor(nowMs / 60000) % 60 === 0) await env.DB.prepare('DELETE FROM pengingat WHERE kirim < ?1').bind(nowMs - 86400000).run();
  } catch (e) { console.error('catatan gagal', e.message); }
  return hasil;
}

// Halaman /cek: keadaan pemasangan saja, tanpa data guru atau isi kunci.
let _cek = { teks: null, habis: 0 };
async function halamanCek(env, fetchImpl) {
  if (_cek.teks && Date.now() < _cek.habis) return _cek.teks;
  const baris = ['PEMERIKSA ABSEN LLK', ''];
  let kunciOk = false, dbOk = false, cronOk = false;
  if (!env.FIREBASE_KUNCI) baris.push('❌ 1. Kunci: belum dipasang (FIREBASE_KUNCI)');
  else try {
    await bacaDokumen(env, ['backups/cek-pemasangan'], ['syncId'], fetchImpl);
    kunciOk = true; baris.push('✅ 1. Kunci: terpasang dan bisa membaca absen');
  } catch (e) { baris.push('❌ 1. Kunci: ada, tapi belum bisa dipakai. ' + (e instanceof SyntaxError || /base64|decod|atob|invalid character/i.test(e.message) ? 'Isi kunci tidak utuh, salin ulang.' : e.message)); }
  if (!env.DB) baris.push('❌ 2. Buku catatan (D1): belum disambungkan (DB)');
  else try {
    await siapkanDb(env); dbOk = true; baris.push('✅ 2. Buku catatan (D1): tersambung');
    const c = await env.DB.prepare("SELECT isi FROM catatan WHERE nama = 'terakhir'").first();
    const menit = c ? Math.round((Date.now() - JSON.parse(c.isi).at) / 60000) : null;
    cronOk = menit !== null && menit <= 5;
    baris.push(cronOk ? '✅ 3. Jam otomatis: jalan, terakhir ' + menit + ' menit lalu'
      : '❌ 3. Jam otomatis: ' + (menit === null ? 'belum pernah jalan (tunggu sampai 15 menit setelah dipasang)' : 'berhenti sejak ' + menit + ' menit lalu'));
  } catch (e) { baris.push('❌ 2. Buku catatan (D1): ' + e.message); }
  baris.push('', kunciOk && dbOk && cronOk ? 'SEMUA SIAP. Beri tahu Claude: "kunci sudah dipasang".' : 'Belum siap. Pengingat les tetap terkirim seperti biasa.');
  _cek = { teks: baris.join('\n'), habis: Date.now() + 20000 };
  return _cek.teks;
}

export default {
  _lesMurid: lesMurid, _lesSudahPindah: lesSudahPindah, // untuk pengujian
  _periksaPengingat: periksaPengingat,                  // untuk pengujian
  async scheduled(event, env, ctx, fetchImpl = fetch) { await periksaPengingat(env, fetchImpl); },
  _verifyFirebaseIdToken: verifyFirebaseIdToken, // untuk pengujian
  _notificationDesign: notificationDesign,       // untuk pengujian
  async fetch(request, env, ctx, fetchImpl = fetch) {
    const res = await handle(request, env, fetchImpl);
    for (const [k, v] of Object.entries(corsHeadersFor(request))) res.headers.set(k, v);
    return res;
  },
};

async function handle(request, env, fetchImpl) {
  // Preflight CORS dicek paling awal
  if (request.method === 'OPTIONS') return new Response(null);
  if (request.method === 'GET' && new URL(request.url).pathname === '/cek') {
    return new Response(await halamanCek(env, fetchImpl), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let body;
  try { body = await request.json(); }
  catch (e) { return json({ error: 'Body harus JSON' }, 400); }

  // ── 1) Wajib login LesLesanKu ──
  const projectId = env.FIREBASE_PROJECT_ID || 'llk-67a30';
  let uid;
  try {
    uid = await verifyFirebaseIdToken(body.idToken, projectId, fetchImpl);
  } catch (err) {
    return json({ error: 'Tidak diizinkan: ' + err.message }, 401);
  }

  try {
    // ── 2) Daftarkan pengingat les supaya absennya dicek sebelum bunyi ──
    if (body.action === 'daftar') return await daftarPengingat(env, uid, body.items);

    // ── 2a) Bersihkan SEMUA reminder jadwal les yang masih menunggu untuk
    //        1 perangkat, sampai batas waktu tertentu (biasanya akhir hari ini).
    //        Dipakai sebelum menjadwalkan ulang, supaya salinan lama yang ID-nya
    //        sudah tidak diingat aplikasi (penyebab notifikasi dobel) ikut hilang.
    //        Hanya notifikasi berjudul "🎵 …" (reminder les) yang disentuh —
    //        reminder masa trial dll tidak ikut terhapus.
    if (body.action === 'cleanup') {
      const sub = typeof body.subscriptionId === 'string' ? body.subscriptionId.trim() : '';
      if (!/^[0-9a-fA-F-]{8,64}$/.test(sub)) return json({ error: 'subscriptionId tidak valid' }, 400);
      const untilMs = Date.parse(body.until);
      const nowMs = Date.now();
      if (isNaN(untilMs) || untilMs < nowMs || untilMs > nowMs + 2 * 24 * 60 * 60 * 1000) {
        return json({ error: 'until harus antara sekarang dan 2 hari ke depan' }, 400);
      }
      let canceled = 0, checked = 0;
      for (let offset = 0; offset < 300; offset += 50) {
        const listRes = await fetchImpl(
          `https://api.onesignal.com/notifications?app_id=${env.ONESIGNAL_APP_ID}&limit=50&offset=${offset}&kind=1`,
          { headers: { Authorization: `Key ${env.ONESIGNAL_API_KEY}` } }
        );
        if (!listRes.ok) break;
        const page = await listRes.json().catch(() => ({}));
        const list = page.notifications || [];
        for (const n of list) {
          checked++;
          const ids = n.include_player_ids || n.include_subscription_ids || [];
          if (!ids.includes(sub) || n.canceled || n.completed_at) continue;
          const sendAtMs = (n.send_after || 0) * 1000;
          if (sendAtMs <= nowMs || sendAtMs > untilMs) continue;
          const heading = (n.headings && n.headings.en) || '';
          if (!heading.startsWith('🎵')) continue;
          const del = await fetchImpl(
            `https://api.onesignal.com/notifications/${n.id}?app_id=${env.ONESIGNAL_APP_ID}`,
            { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Key ${env.ONESIGNAL_API_KEY}` } }
          );
          if (del.ok) canceled++;
        }
        if (list.length < 50) break;
      }
      console.log('cleanup oleh uid', uid, 'dibatalkan', canceled);
      return json({ ok: true, canceled, checked });
    }

    // ── 2b) Batalkan 1 reminder yang sudah terjadwal ──
    if (body.action === 'cancel') {
      const id = String(body.notificationId || '');
      if (!/^[0-9a-fA-F-]{8,64}$/.test(id)) return json({ error: 'notificationId tidak valid' }, 400);
      const cancelRes = await fetchImpl(
        `https://api.onesignal.com/notifications/${id}?app_id=${env.ONESIGNAL_APP_ID}`,
        { method: 'DELETE', headers: { 'Content-Type': 'application/json', Authorization: `Key ${env.ONESIGNAL_API_KEY}` } }
      );
      const cancelResult = await cancelRes.json().catch(() => ({}));
      return json(cancelResult, cancelRes.status);
    }

    // ── 3) Jadwalkan reminder ──
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const subscriptionId = typeof body.subscriptionId === 'string' ? body.subscriptionId.trim() : '';
    if (!title || !body.send_after) return json({ error: 'title dan send_after wajib diisi' }, 400);
    if (title.length > MAX_TITLE || message.length > MAX_MESSAGE) return json({ error: 'Judul/isi notifikasi terlalu panjang' }, 400);
    if (!/^[0-9a-fA-F-]{8,64}$/.test(subscriptionId)) {
      return json({ error: 'subscriptionId wajib diisi — device pengirim belum terdaftar dengan benar' }, 400);
    }
    const sendAtMs = Date.parse(body.send_after);
    if (isNaN(sendAtMs)) return json({ error: 'send_after bukan format tanggal yang valid' }, 400);
    const nowMs = Date.now();
    if (sendAtMs < nowMs - MAX_PAST_MS || sendAtMs > nowMs + MAX_FUTURE_MS) {
      return json({ error: 'send_after harus antara sekarang dan 60 hari ke depan' }, 400);
    }

    const payload = {
      app_id: env.ONESIGNAL_APP_ID,
      headings: { en: title },
      contents: { en: message || title },
      send_after: new Date(sendAtMs).toISOString(),
      priority: 10,
      include_subscription_ids: [subscriptionId], // hanya ke device pengirim
      ...notificationDesign(body),
    };

    const osResponse = await fetchImpl('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Key ${env.ONESIGNAL_API_KEY}` },
      body: JSON.stringify(payload),
    });
    const osResult = await osResponse.json().catch(() => ({}));

    let warning = null;
    if (osResponse.ok && typeof osResult.recipients === 'number' && osResult.recipients === 0) {
      warning = 'Request diterima OneSignal tapi recipients=0 — device belum benar-benar subscribe.';
    }
    console.log('reminder dijadwalkan oleh uid', uid, 'status', osResponse.status);
    return json({ ...osResult, warning }, osResponse.status);
  } catch (err) {
    return json({ error: err.message }, 500);
  }
}
