// Simulasi V1 (Playwright): layar proses sepulang dari halaman bayar Midtrans (server & akun tiruan, jam dipercepat).
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-setelah-bayar.sim.cjs'. SHOT=/folder untuk menyimpan gambar.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765, URL0='http://localhost:'+PORT+'/index.html';
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 const errs=[];
 // Buka halaman seperti baru pulang dari Midtrans. server: 'aktif' | 'belum' | 'gagal' | 'diam'
 async function pulang(query,o={}){
  const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const p=await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror',e=>errs.push(e.message)); await p.clock.install({time:new Date('2027-01-02T10:00:00')});
  await p.addInitScript(([umur,catat,play])=>{ if(sessionStorage.getItem('sd'))return; sessionStorage.setItem('sd','1'); sessionStorage.setItem('llk_v1_tab','1'); localStorage.setItem('llk_v1_login','1'); localStorage.setItem('llk_v2_choice','lepas'); if(play)sessionStorage.setItem('llk_play_app','1');
   if(catat) localStorage.setItem('llk_bayar_web',JSON.stringify({id:'LLK-1',uid:'u1',at:Date.now()-umur})); },[o.umur||60000,o.catat!==false,!!o.play]);
  await p.goto(URL0+query); await p.clock.runFor(300);
  const awal=await p.evaluate(()=>{const e=document.getElementById('llkPayProses');return e?e.dataset.view:null;});
  await p.evaluate(([server,uid])=>{
   window.__server=server; window.__cek=0; window.__toast=[]; window.toast=m=>__toast.push(m);
   window.firebase={functions:()=>({httpsCallable:()=>()=>{ __cek++; if(__server==='gagal')return Promise.reject(new Error('internal')); if(__server==='diam')return new Promise(()=>{}); if(__server==='aktif')__aktif('LLK-1'); return Promise.resolve({data:{activated:__server==='aktif'?1:0}}); }})};
   window.__aktif=id=>{ _lastSubDoc={exists:true,data:()=>({lastOrderId:id})}; hidePaywall(); };
   document.getElementById('loginGate').style.display='none'; _authResolved=true; currentUser=uid?{uid}:null; _lastSubDoc={exists:true,data:()=>({lastOrderId:'LAMA'})}; window._llkAutoPayCheckDone=true; showPaywall();
  },[o.server||'belum',o.uid===undefined?'u1':o.uid]);
  const lihat=async ms=>{ await p.clock.runFor(ms); return p.evaluate(()=>{const e=document.getElementById('llkPayProses');return e?e.dataset.view:document.getElementById('paywallOverlay').style.display==='none'?'masuk':'paywall';}); };
  return {p,ctx,awal,lihat,shot:n=>process.env.SHOT?p.screenshot({path:process.env.SHOT+'/'+n+'.png'}):null};
 }
 const LUNAS='?order_id=LLK-1&status_code=200&transaction_status=settlement';
 let t,v;
 t=await pulang(LUNAS,{server:'diam'}); ok('lunas: layar proses tampil sejak halaman dibuka',t.awal==='lunas',t.awal); ok('alamat dirapikan',t.p.url()===URL0,t.p.url()); await t.shot('1-lunas');
 v=await t.lihat(3000); ok('server belum selesai: paywall tetap tertutup',v==='lunas',v);
 v=await t.lihat(13000); ok('15 detik: masih diproses',v==='lama',v); await t.shot('2-lama');
 v=await t.lihat(31000); ok('45 detik: tombol Cek Lagi',v==='gagal',v); await t.shot('3-gagal');
 await t.p.evaluate(()=>__aktif('LLK-1')); v=await t.lihat(1500); ok('kabar terlambat: layar menutup sendiri',v==='masuk',v); await t.ctx.close();
 t=await pulang(LUNAS,{server:'belum'}); await t.p.evaluate(()=>__aktif('LAIN')); v=await t.lihat(2000); ok('pesanan lain aktif: tetap menunggu pesanan ini',v==='lunas',v);
 await t.p.evaluate(()=>__aktif('LLK-1')); v=await t.lihat(600); ok('pesanan aktif lewat notifikasi Midtrans: masuk + pesan berhasil',v==='masuk'&&(await t.p.evaluate(()=>__toast.join())).includes('berhasil'),v);
 ok('catatan pesanan dihapus',await t.p.evaluate(()=>localStorage.getItem('llk_bayar_web'))===null); await t.ctx.close();
 t=await pulang(LUNAS,{server:'aktif'}); v=await t.lihat(1500); ok('notifikasi terlambat: server bertanya ke Midtrans lalu aktif',v==='masuk',v); await t.ctx.close();
 t=await pulang(LUNAS,{server:'gagal'}); v=await t.lihat(46000); ok('server gagal: Cek Lagi',v==='gagal',v);
 await t.p.click('#llkPayProses button:text("Cek Lagi")'); v=await t.lihat(600); ok('Cek Lagi: mengecek',v==='cek',v); v=await t.lihat(4500); ok('masih gagal: tombol kembali tampil',v==='gagal',v);
 await t.p.evaluate(()=>{__server='aktif';}); await t.p.click('#llkPayProses button:text("Cek Lagi")'); v=await t.lihat(1500); ok('Cek Lagi berhasil',v==='masuk',v); await t.ctx.close();
 t=await pulang('?order_id=LLK-1&status_code=201&transaction_status=pending'); ok('tertunda: mengecek dulu',t.awal==='cek',t.awal); v=await t.lihat(16000); ok('tertunda: Menunggu pembayaran',v==='tunggu',v); await t.shot('4-tunggu');
 await t.p.click('#llkPayProses button:text("Tutup")'); v=await t.lihat(300); ok('Tutup: pilihan paket',v==='paywall',v); await t.ctx.close();
 t=await pulang(''); ok('tombol Kembali: mengecek sebentar',t.awal==='cek',t.awal); v=await t.lihat(2600); ok('tidak jadi bayar: pilihan paket lagi',v==='paywall',v); await t.ctx.close();
 t=await pulang('',{server:'aktif'}); v=await t.lihat(1500); ok('tombol Kembali tapi sudah bayar: aktif',v==='masuk',v); await t.ctx.close();
 for(const [n,q,o] of [['belum pernah memesan',LUNAS,{catat:false}],['nomor pesanan lain','?order_id=X&transaction_status=settlement',{}],['pembayaran ditolak','?order_id=LLK-1&transaction_status=deny',{}],['catatan lama',"",{umur:3600000}],['aplikasi Play',LUNAS,{play:true}]]){ t=await pulang(q,o); ok(n+': tidak ada layar proses',t.awal===null,t.awal); await t.ctx.close(); }
 t=await pulang(LUNAS,{uid:'u2'}); v=await t.lihat(600); ok('akun lain: layar ditutup',v==='paywall',v); await t.ctx.close();
 t=await pulang(LUNAS,{uid:null}); v=await t.lihat(600); ok('belum login: layar ditutup',v==='paywall',v); await t.ctx.close();
 ok('tanpa error',!errs.length,errs);
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
