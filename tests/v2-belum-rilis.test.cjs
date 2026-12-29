// LLK Lembaga belum dirilis: lembaga baru tidak bisa didaftarkan, tetapi anggota lama & undangan tetap jalan.
// Jalankan lewat emulator: npm run test:belumrilis (server halaman: python3 -m http.server 8765 di root repo)
const { chromium } = require('playwright'); const fs = require('fs');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { doc, setDoc, Timestamp } = require('firebase/firestore');
const FB = __dirname + '/node_modules/firebase/', ROOT = __dirname + '/..';
let fail = 0; const ok = (c, m, x) => { if (!c) fail++; console.log((c ? '  ✅ ' : '  ❌ ') + m + (c || x === undefined ? '' : ' → ' + x)); };
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'llk-67a30', firestore: { host: '127.0.0.1', port: 8089, rules: fs.readFileSync(ROOT + '/firestore.rules', 'utf8') } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => { const f = c.firestore();
    await setDoc(doc(f, 'orgs/o1'), { name: 'Les Lama', ownerUid: 'rani', seats: 2, plan: 'trial', createdAt: Timestamp.now() });
    await setDoc(doc(f, 'orgs/o1/members/rani'), { role: 'admin', name: 'Rani', email: 'rani@x.id' });
    await setDoc(doc(f, 'users/rani'), { orgId: 'o1', orgRole: 'admin' }); });
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const buka = async (uid, q) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
    await ctx.route('**/*', (r) => { const u = r.request().url();
      if (/^http:\/\/(localhost|127\.0\.0\.1)/.test(u)) return r.continue();
      const m = u.match(/firebasejs\/10\.14\.1\/(firebase-[a-z]+\.js)$/); if (m) return r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(FB + m[1], 'utf8') });
      return r.abort(); });
    await ctx.addInitScript((u) => { window.__LLK_TEST__ = { host: '127.0.0.1', port: 8089, user: { uid: u, email: u + '@x.id', displayName: u }, belumRilis: true }; }, uid);
    const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
    await p.goto((process.env.BASE_URL || 'http://localhost:8765') + '/v2/' + (q || '')); await p.waitForTimeout(3500); return p; };
  const teks = (p) => p.evaluate(() => document.body.innerText);
  let p = await buka('baru'); let t = await teks(p);
  ok(t.includes('LLK Lembaga belum dibuka') && !t.includes('Pemilik Lembaga Les'), 'akun baru: pendaftaran lembaga tertutup', t.slice(0, 200)); await p.context().close();
  p = await buka('baru', '?mulai=lembaga'); t = await teks(p); ok(t.includes('LLK Lembaga belum dibuka') && !(await p.$('#coName')), 'alamat lama ?mulai=lembaga juga tertutup', t.slice(0, 200)); await p.context().close();
  p = await buka('guru', '?kode=ABCD1234'); t = await teks(p); ok(!t.includes('belum dibuka') && /kode/i.test(t), 'link undangan Guru Mitra tetap jalan', t.slice(0, 200)); await p.context().close();
  p = await buka('rani'); t = await teks(p); ok(t.includes('Les Lama') && !t.includes('belum dibuka'), 'pemilik lembaga lama tetap masuk', t.slice(0, 200));
  ok(await p.evaluate(() => localStorage.getItem('llk_v2_anggota')) === 'lembaga', 'browser diingat supaya tombol ke lembaga tampil di LLK'); ok(p.errs.length === 0, 'tanpa error', p.errs.join());
  await b.close(); await env.cleanup(); console.log(fail ? fail + ' GAGAL' : 'SEMUA LULUS'); process.exit(fail ? 1 : 0);
})();
