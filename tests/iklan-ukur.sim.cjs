// Simulasi (Playwright): pengukuran akun baru & pembayaran untuk iklan (llk-iklan.js). Tidak ada yang sampai ke Meta: semua permintaan luar diblokir.
// Jalankan: 'python3 -m http.server 8765' di root repo, lalu 'node tests/iklan-ukur.sim.cjs'.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765, ORI='http://localhost:'+PORT;
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 const buka=async(url,init)=>{
  const ctx=await b.newContext({viewport:{width:360,height:700}}), tr=[];
  await ctx.route(/^https?:\/\/(?!localhost)/,r=>{ const u=r.request().url(); if(u.startsWith('https://www.facebook.com/tr')) tr.push(new URL(u).searchParams); r.abort(); });
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); if(init) await p.addInitScript(init);
  await p.goto(ORI+url); await p.waitForTimeout(700);
  // tiruan akun, server, dan dokumen langganan
  await p.evaluate(()=>{
   window.__user=(uid,umurMnt)=>({uid,email:'rahasia@contoh.com',displayName:'Nama Rahasia',metadata:{creationTime:new Date(Date.now()-umurMnt*6e4).toUTCString()}});
   window.__res={}; firebase={functions:()=>({httpsCallable:()=>async()=>({data:window.__res})})};
   window.__doc=(o)=>({exists:true,data:()=>o}); window.__ts=(ms)=>({toMillis:()=>ms});
   llkEnsureSnap=()=>Promise.resolve(true); window.snap={pay(){}}; });
  return {p,tr,tutup:()=>ctx.close()}; };
 const bayar=(p,plan,id,mode)=>p.evaluate(async([plan,id,mode])=>{ _llkPayBusy=false; window.__res={token:'T',orderId:id,redirectUrl:'https://app.'+(mode||'')+'midtrans.com/snap/x'}; await mulaiLangganan(plan); },[plan,id,mode]);
 const aktif=(p,id,plan)=>p.evaluate(([id,plan])=>{ applySubscriptionDoc(__doc({status:'active',tier:plan.split('_')[0],plan,lastOrderId:id,subscriptionEndsAt:__ts(Date.now()+20*864e5)})); },[id,plan]);
 const t=async(p)=>p.waitForTimeout(250);

 let {p,tr,tutup}=await buka('/?v1=1&fbclid=IwAR_abc-123');
 await p.evaluate(()=>llkReportSignupSource(__user('u1',2))); await t(p);
 ok('akun baru dari iklan → 1 CompleteRegistration',tr.length===1&&tr[0].get('ev')==='CompleteRegistration',tr.map(String));
 ok('penanda iklan ikut',/^fb\.1\.\d+\.IwAR_abc-123$/.test(tr[0]&&tr[0].get('fbc')),tr.map(String));
 await p.evaluate(()=>{ llkReportSignupSource(__user('u1',3)); llkReportSignupSource(__user('u2',60)); }); await t(p);
 ok('akun sama / akun lama tidak dihitung lagi',tr.length===1,tr.length);
 await aktif(p,'LLK-lama','up_monthly'); await t(p); ok('pelanggan lama tidak dihitung sebagai pembayaran baru',tr.length===1,tr.length);
 await p.evaluate(()=>{ _subPaidActive=false; _currentTier='unlimited'; });
 await bayar(p,'basic_monthly','LLK-1'); await t(p); ok('membuka halaman bayar saja belum dihitung',tr.length===1,tr.length);
 await bayar(p,'up_yearly','LLK-2'); await aktif(p,'LLK-1','basic_monthly'); await t(p);
 ok('lunas → 1 Purchase, nilai pesanan yang dibayar',tr.length===2&&tr[1].get('ev')==='Purchase'&&tr[1].get('cd[value]')==='35000'&&tr[1].get('cd[currency]')==='IDR',tr.map(String));
 await aktif(p,'LLK-1','basic_monthly'); await t(p); ok('tidak dihitung dua kali',tr.length===2,tr.length);
 await bayar(p,'up_monthly','LLK-3'); await aktif(p,'LLK-3','up_monthly'); await t(p);
 ok('naik paket: nilai setelah potongan 50%',tr.length===3&&tr[2].get('cd[value]')==='37500',tr.slice(2).map(String));
 await bayar(p,'unlimited_monthly','LLK-4','sandbox.'); await aktif(p,'LLK-4','unlimited_monthly'); await t(p); ok('mode uji coba tidak dihitung',tr.length===3,tr.length);
 const semua=tr.map(String).join(' '); ok('tanpa nama, email, uid, nomor order',!/rahasia|LLK-|u1/i.test(decodeURIComponent(semua)),semua);
 ok('skrip Meta tidak dimuat di aplikasi',await p.evaluate(()=>!window.fbq&&!document.querySelector('script[src*="facebook"]')));
 ok('tanpa error',p.errs.length===0,p.errs); await tutup();

 ({p,tr,tutup}=await buka('/?v1=1')); await p.evaluate(()=>llkReportSignupSource(__user('u9',1))); await t(p); ok('bukan dari iklan → tidak ada yang dikirim',tr.length===0,tr.length); await tutup();
 ({p,tr,tutup}=await buka('/?v1=1&fbclid=X1',()=>sessionStorage.setItem('llk_play_app','1'))); await p.evaluate(()=>{ llkReportSignupSource(__user('u8',1)); llkIklanPesan('A',5); llkIklanLunas('A'); }); await t(p);
 ok('aplikasi Android → tidak ada yang dikirim & tanpa cookie iklan',tr.length===0&&!(await p.evaluate(()=>document.cookie)).includes('_fbc'),tr.length); await tutup();
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})();
