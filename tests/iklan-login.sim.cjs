// Simulasi (Playwright): pengunjung dari browser bawaan Instagram/Facebook/TikTok diarahkan ke Chrome/Safari.
// Jalankan: 'python3 -m http.server 8765' di root repo, lalu 'node tests/iklan-login.sim.cjs'.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765, ORI='http://localhost:'+PORT;
const A='Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36';
const I='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const UA={
 'IG Android':[A+' Instagram 350.0.0.0 Android','Instagram'], 'FB Android':[A+' [FB_IAB/FB4A;FBAV/480.0.0.0;]','Facebook'], 'TikTok Android':[A+' musical_ly_2023 BytedanceWebview/d8a21c6','TikTok'],
 'IG iPhone':[I+' Instagram 350.0.0.0 (iPhone14,5; iOS 18_1)','Instagram'], 'FB iPhone':[I+' [FBAN/FBIOS;FBAV/480.0.0]','Facebook'], 'TikTok iPhone':[I+' musical_ly_35.0 BytedanceWebview/d8a21c6','TikTok'],
 'Chrome Android':['Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',''],
 'Samsung Internet':['Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',''],
 'Safari iPhone':['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',''],
 'Chrome laptop':['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',''],
};
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 for(const [n,[ua,app]] of Object.entries(UA)){
  const ctx=await b.newContext({userAgent:ua,viewport:{width:360,height:700}}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>{errs.push('alert: '+d.message());d.dismiss();});
  await p.goto(ORI+'/?fbclid=ABC123&utm_source=ig'); await p.waitForTimeout(500);
  ok(n+': dikenali',await p.evaluate(()=>llkInAppBrowser())===app);
  await p.click('#lpLepas'); await p.waitForTimeout(app?300:1800);
  if(app){
   ok(n+': petunjuk tampil & terlihat',await p.isVisible('#llkLuarSalin'));
   const u=await p.inputValue('#llkLuarUrl'); ok(n+': alamat ke login + asal iklan',u===ORI+'/?v1=1&fbclid=ABC123&utm_source=ig',u);
   const href=await p.locator('#llkLuarBuka').getAttribute('href',{timeout:500}).catch(()=>null);
   ok(n+': tombol Chrome',n.includes('Android')?/^intent:\/\/localhost.*v1=1.*package=com\.android\.chrome;end$/.test(href):href===null,href);
   ok(n+': tidak melebar',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/luar-'+n.replace(/ /g,'-')+'.png'});
   await p.click('#llkLuarTutup'); ok(n+': bisa ditutup',!(await p.$('#llkLuar')));
   // Jalan kedua: tombol login V1 (alamat langsung /?v1=1)
   await p.goto(ORI+'/?v1=1'); await p.waitForTimeout(1200);
   await p.evaluate(()=>{ window.__pop=0; fbAuth={setPersistence:()=>Promise.resolve(),signInWithPopup:()=>{window.__pop++;return new Promise(()=>{});}}; Object.defineProperty(navigator,'onLine',{get:()=>true}); reopenLoginGate(); loginWithGoogle(); });
   ok(n+': tombol login → petunjuk, Google tidak dipanggil',await p.isVisible('#llkLuarSalin')&&await p.evaluate(()=>window.__pop===0));
  } else ok(n+': langsung ke login biasa',!(await p.$('#llkLuar'))&&!(await p.$('#llkPick')));
  ok(n+': tanpa error/alert',errs.length===0,errs); await ctx.close();
 }
 // Aplikasi Android LLK (WebView, tapi login native) tidak boleh kena
 const ctx=await b.newContext({userAgent:A}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort()); const p=await ctx.newPage();
 await p.addInitScript(()=>sessionStorage.setItem('llk_play_app','1')); await p.goto(ORI+'/'); ok('Aplikasi LLK Android tidak terganggu',await p.evaluate(()=>llkInAppBrowser())==='');
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})();
