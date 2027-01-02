// Simulasi (Playwright): siapa yang melihat halaman awal (llk-awal.js) setelah logout, dengan Firebase tiruan.
// Jalankan: 'python3 -m http.server 8765' di root repo, lalu 'node tests/iklan-logout.sim.cjs'.
const {chromium}=require('playwright');
const ORI='http://localhost:'+(process.env.PORT||8765);
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 // siapkan(local, session) dijalankan sekali; user tiruan dibaca dari localStorage "uji_user"
 const buka=async(local={},session={})=>{
  const ctx=await b.newContext({viewport:{width:390,height:800}}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  await ctx.addInitScript(([l,s])=>{
   if(!localStorage.getItem('uji')){ localStorage.setItem('uji','1'); Object.entries(l).forEach(e=>localStorage.setItem(...e)); Object.entries(s).forEach(e=>sessionStorage.setItem(...e)); }
   sessionStorage.setItem('uji_muat',(+sessionStorage.getItem('uji_muat')||0)+1);
   const snap={exists:false,empty:true,docs:[],forEach(){},data:()=>({})}, q=()=>new Proxy(function(){},{get:(t,k)=>k==='get'?()=>Promise.resolve(snap):k==='onSnapshot'?()=>()=>{}:k==='then'?undefined:q(),apply:()=>q()});
   let cb=null; const user=()=>localStorage.getItem('uji_user')?{uid:'u1',email:'g@contoh.com',displayName:'Guru',getIdToken:()=>Promise.resolve('x'),metadata:{}}:null;
   const auth={getRedirectResult:()=>Promise.resolve(null),setPersistence:()=>Promise.resolve(),onAuthStateChanged:f=>{ cb=f; setTimeout(()=>f(user()),50); },
    signOut:()=>{ localStorage.removeItem('uji_user'); cb(null); return Promise.resolve(); },
    signInWithPopup:()=>window.ujiPopup==='blokir'?Promise.reject({code:'auth/popup-blocked'}):(localStorage.setItem('uji_user','1'),setTimeout(()=>cb(user()),20),Promise.resolve()),
    signInWithRedirect:()=>{ localStorage.setItem('uji_user','1'); return new Promise(()=>{}); }};
   const A=()=>auth; A.GoogleAuthProvider=function(){ this.setCustomParameters=()=>{}; }; A.Auth={Persistence:{LOCAL:'l'}};
   const F=()=>q(); window.firebase={initializeApp:()=>({functions:()=>q()}),auth:A,firestore:F,functions:F,app:()=>({functions:()=>q()})};
  },[local,session]);
  const p=await ctx.newPage(); await p.goto(ORI+'/'); await p.waitForTimeout(1300); return p; };
 const awal=p=>p.evaluate(()=>!!document.getElementById('llkPick')), login=p=>p.isVisible('#loginGateBtn');
 const murid='[{"name":"Budi","day":"Senin","time":"16:00","instrument":"Gitar","payCycle":4,"rate":1,"startDate":"2026-10-01","extraDates":[],"reschedules":[]}]';
 const tutup=p=>p.context().close(), lagi=async p=>{ await p.goto(ORI+'/'); await p.waitForTimeout(1300); };
 const uji=[
 async()=>{ const p=await buka({llk_v1_login:'1',rms4_s:murid}); ok('sudah logout sebelum perbaikan: halaman awal',await awal(p)); ok('… data murid di HP utuh',await p.evaluate(m=>localStorage.getItem('rms4_s')===m,murid)); ok('… dimuat ulang sekali saja',await p.evaluate(()=>sessionStorage.getItem('uji_muat'))==='2');
  await p.click('.aw-link'); await p.waitForTimeout(1800); ok('Masuk → kartu login',await login(p)&&!(await awal(p)));
  await p.reload(); await p.waitForTimeout(1300); ok('muat ulang di kartu login: tetap kartu login',await login(p)&&!(await awal(p)));
  await p.click('#loginGateBtn'); await p.waitForTimeout(600); ok('login berhasil',await p.evaluate(()=>!!currentUser&&localStorage.getItem('llk_v1_keluar')===null));
  await lagi(p); ok('sudah login, dibuka lagi: langsung aplikasi',!(await awal(p))&&!(await login(p))); await tutup(p); },
 async()=>{ const p=await buka({llk_v1_login:'1',rms4_s:murid},{llk_v1_tab:'1'}); await p.waitForTimeout(300); ok('tab lama yang masih tersangkut di kartu login',await p.evaluate(()=>localStorage.getItem('llk_v1_keluar')==='1'));
  await lagi(p); ok('… dibuka ulang: halaman awal',await awal(p)); await p.click('.aw-link'); await p.waitForTimeout(1800); await lagi(p); ok('Masuk lalu alamat diketik ulang: halaman awal',await awal(p)); await tutup(p); },
 async()=>{ const p=await buka({llk_v1_login:'1',rms4_s:murid,uji_user:'1'}); ok('guru yang masih login tidak terganggu',!(await awal(p))&&!(await login(p)));
  await p.evaluate(()=>logoutFirebase(true)); await p.waitForTimeout(500); ok('tepat setelah logout: kartu login',await login(p)); await lagi(p); ok('dibuka lagi setelah logout: halaman awal',await awal(p)); await tutup(p); },
 async()=>{ const p=await buka({llk_v1_login:'1'}); await p.click('.aw-link'); await p.waitForTimeout(1800); await p.evaluate(()=>{ window.ujiPopup='blokir'; }); await p.click('#loginGateBtn'); await p.waitForTimeout(300);
  await lagi(p); ok('kembali dari login Google (pindah halaman): langsung masuk',!(await awal(p))&&await p.evaluate(()=>!!currentUser)); await tutup(p); },
 async()=>{ const p=await buka({llk_v1_login:'1',rms4_s:murid},{llk_play_app:'1'}); ok('aplikasi Android: tetap kartu login',!(await awal(p))&&await login(p)&&await p.evaluate(()=>localStorage.getItem('llk_v1_keluar')===null)); await tutup(p); },
 async()=>{ const p=await buka(); const kembali=async()=>{ await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(1500); };
  for(const ke of ['pertama','kedua']){ await p.click('#lpLepas'); await p.waitForTimeout(1800); ok('kartu login '+ke,await login(p)); await kembali(); ok('Back di kartu login ('+ke+'): halaman awal',await awal(p)&&p.url()===ORI+'/',p.url()); }
  await p.click('.aw-link'); await p.waitForTimeout(1800); await p.reload(); await p.waitForTimeout(1300); await p.click('.llk-login-title'); await kembali(); ok('Back sesudah muat ulang & mengetuk kartu: halaman awal',await awal(p));
  await p.click('.aw-link'); await p.waitForTimeout(1800); await p.click('#loginGateSkipBtn'); await p.waitForTimeout(500); await p.evaluate(()=>requireLoginOrBlock()); await p.waitForTimeout(200); await p.click('.llk-login-title'); await kembali(); ok('Back saat lihat-lihat: kartu login tertutup saja',!(await awal(p))&&!(await login(p)));
  await kembali(); ok('Back lagi di Absensi saat lihat-lihat: halaman awal',await awal(p)); await tutup(p); },
 ...['siswa','track','kirim','links','lainnya'].map(tab=>async()=>{ const p=await buka(), kembali=async()=>{ await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(1200); };
  await p.click('.aw-link'); await p.waitForTimeout(1800); await p.click('#loginGateSkipBtn'); await p.waitForTimeout(500); await p.click('#tab-'+tab); await p.waitForTimeout(300);
  await kembali(); ok('lihat-lihat, menu '+tab+' → Back: Absensi',!(await awal(p))&&await p.evaluate(()=>currentTab==='absensi')); await kembali(); ok('… Back lagi: halaman awal, riwayat bersih',await awal(p)&&await p.evaluate(()=>!(history.state&&history.state.d))); await tutup(p); }),
 async()=>{ const p=await buka(); await p.click('.aw-link'); await p.waitForTimeout(1800); await p.click('#loginGateBtn'); await p.waitForTimeout(700); await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(700);
  ok('Back sesudah login: tetap di aplikasi',!(await awal(p))&&await p.evaluate(()=>!!currentUser&&document.getElementById('toast').textContent.includes('sekali lagi'))); await tutup(p); },
 async()=>{ const p=await buka({},{llk_play_app:'1'}); await p.click('.llk-login-title'); await p.waitForTimeout(100); await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(700); ok('Back di aplikasi Android: seperti semula',!(await awal(p))&&await login(p)); await tutup(p); },
 ];
 await Promise.all(uji.map(f=>f()));
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})().catch(e=>{ console.error('X',e.message.slice(0,500)); process.exit(1); });
