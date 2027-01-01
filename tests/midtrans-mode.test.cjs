// Uji: halaman bayar web memakai mode Midtrans (asli / uji coba) yang sama dengan server.
// Hanya Node: cd tests && node midtrans-mode.test.cjs
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cfgSrc = html.slice(html.indexOf('window.LLK_MIDTRANS={'), html.indexOf('</script>', html.indexOf('window.LLK_MIDTRANS={')));
const a = html.indexOf('function llkSnapMode('), b = html.indexOf('let _llkPayBusy=false;', a);
const c = html.indexOf('async function mulaiLangganan(plan){'), d = html.indexOf('\n}\n', c) + 3;
assert(a > 0 && b > a && c > 0, 'blok Midtrans tidak ditemukan');
const P = 'https://app.midtrans.com/snap/v4/redirection/T', S = 'https://app.sandbox.midtrans.com/snap/v4/redirection/T';

function env(o) {
  const log = { loaded: [], paid: [], status: [], catat: [] }; let scripts = [];
  const win = {};
  const ctx = {
    window: win, location: { href: 'awal' }, console: { warn() {}, error() {} }, Promise, String,
    setTimeout: () => 0,
    document: {
      querySelectorAll: () => scripts.slice(),
      createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, remove() { scripts = scripts.filter((x) => x !== this); } }),
      head: { appendChild(sc) { scripts.push(sc); log.loaded.push([sc.src, sc.attrs['data-client-key']]);
        setImmediate(() => { if (o.block) return sc.onerror(); const src = sc.src; win.snap = { pay: (t) => log.paid.push([src, t]) }; sc.onload(); }); } },
    },
    firebase: { functions: () => ({ httpsCallable: () => async () => ({ data: { token: 'T', redirectUrl: o.url, orderId: 'LLK-1' } }) }) },
    llkPlayIsApp: () => false, llkShowPayLoading() {}, llkHidePayLoading() {}, llkHidePayLoadingWhenSnapReady() {},
    llkUnlockPageScroll() {}, setPaywallStatus: (m) => log.status.push(m), toast() {}, cekStatusPembayaran() {}, llkBayarCatat: (id) => log.catat.push(id),
  };
  vm.createContext(ctx);
  vm.runInContext(cfgSrc + '\nlet _llkPayBusy=false;\n' + html.slice(a, b) + html.slice(c, d), ctx);
  if (o.prodKey) win.LLK_MIDTRANS.production.clientKey = o.prodKey;
  return { ctx, log, o, beli: async () => { vm.runInContext('_llkPayBusy=false', ctx); await vm.runInContext("mulaiLangganan('basic_monthly')", ctx); } };
}
let n = 0; const ok = (m) => console.log('OK  ' + (++n) + ' ' + m);
(async () => {
  assert(!/document\.write\([^)]*snap\.js/.test(html)); ok('snap.js tidak lagi dimuat di awal halaman');
  let e = env({ url: S }); await e.beli();
  assert.deepStrictEqual(e.log.paid, [['https://app.sandbox.midtrans.com/snap/snap.js', 'T']]); ok('server uji coba → jendela bayar uji coba (sama seperti sekarang)');
  e = env({ url: P, prodKey: 'Mid-client-ASLI' }); await e.beli();
  assert.deepStrictEqual(e.log.loaded, [['https://app.midtrans.com/snap/snap.js', 'Mid-client-ASLI']]);
  assert.strictEqual(e.log.paid.length, 1); ok('server mode asli → jendela bayar asli dengan Client Key asli');
  e = env({ url: P }); e.ctx.window.LLK_MIDTRANS.production.clientKey = ''; await e.beli();
  assert.strictEqual(e.log.loaded.length, 0); assert.strictEqual(e.ctx.location.href, P); assert.deepStrictEqual(e.log.catat, ['LLK-1']); ok('Client Key asli belum diisi → buka halaman bayar Midtrans asli langsung');
  e = env({ url: S, prodKey: 'K' }); await e.beli(); e.o.url = P; await e.beli();
  assert.deepStrictEqual(e.log.paid.map((x) => x[0]), ['https://app.sandbox.midtrans.com/snap/snap.js', 'https://app.midtrans.com/snap/snap.js']); ok('server berganti mode saat halaman masih terbuka → halaman ikut berganti');
  e = env({ url: P, prodKey: 'K', block: true }); await e.beli();
  assert.strictEqual(e.ctx.location.href, P); ok('snap.js diblokir → buka halaman bayar langsung');
  e = env({ url: 'https://app.midtrans.com.jahat.com/x', prodKey: 'K' }); assert.strictEqual(vm.runInContext("llkSnapMode('https://app.midtrans.com.jahat.com/x')", e.ctx), null); ok('alamat tiruan tidak dianggap Midtrans');
  console.log('\nSemua ' + n + ' pemeriksaan lolos');
})().catch((e) => { console.error('GAGAL:', e.stack); process.exit(1); });
