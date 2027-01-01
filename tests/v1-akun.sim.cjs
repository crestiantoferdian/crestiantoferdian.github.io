// Simulasi V1 (Playwright): foto profil yang gagal dimuat & tema setelah ganti akun (data awan tiruan).
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-akun.sim.cjs'. SHOT=/folder untuk menyimpan gambar.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765, URL0='http://localhost:'+PORT+'/index.html';
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0; const errs=[];
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 const p=await ctx.newPage(); p.on('pageerror',e=>errs.push(e.message));
 await p.addInitScript(()=>{ if(sessionStorage.getItem('sd'))return; sessionStorage.setItem('sd','1'); sessionStorage.setItem('llk_v1_tab','1'); localStorage.setItem('llk_v2_choice','lepas'); localStorage.setItem('llk_theme','happy'); });
 await p.goto(URL0); await p.waitForTimeout(1500);
 const foto=async(nama,url)=>{ await p.evaluate(([n,u])=>{ document.getElementById('loginGate').style.display='none'; currentUser={uid:'baru',email:'g@x.id',displayName:n,photoURL:u}; renderLainnya(); renderAccountSection(); },[nama,url]); await p.waitForTimeout(500);
  return p.evaluate(()=>{const s=document.getElementById('accountSectionSlot'),i=s.querySelector('img');return {img:!!i&&i.naturalWidth>0,rusak:!!i&&!i.naturalWidth,huruf:s.querySelector('div').firstElementChild.textContent.trim()};}); };
 let f=await foto('gitar Sakti','https://lh3.googleusercontent.com/mati'); ok('foto gagal: huruf awal, bukan gambar rusak',!f.rusak&&!f.img&&f.huruf==='G',f);
 if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/akun.png'});
 f=await foto('Ferdi','/logo-llk.png'); ok('foto sehat: tampil',f.img,f);
 f=await foto('',null); ok('tanpa nama & foto: huruf email',!f.img&&f.huruf==='G',f);
 // Ganti akun: data di HP milik akun lain bertema Happy Time, akun baru memakai tema lain / belum pernah memilih
 const ganti=(settings)=>p.evaluate(async(settings)=>{
  localStorage.setItem('llk_theme','happy'); llkApplyTheme('happy'); students=[{name:'A',day:'Senin',time:'16:00',instrument:'Gitar'}]; localStorage.setItem('rms4_s',JSON.stringify(students));
  setDataOwner({uid:'lama',email:'lama@x.id'}); setSyncMarker('baru','x');
  const isi={settings:settings?{data:settings}:null}, doc=d=>({exists:!!d,data:()=>d});
  fbDb={collection:()=>({doc:()=>({get:()=>Promise.resolve(doc({syncId:'s1'})),collection:()=>({doc:k=>({get:()=>Promise.resolve(doc(isi[k]))})})})})};
  currentUser={uid:'baru',email:'g@x.id',displayName:'G'}; pullFromCloud(); await new Promise(r=>setTimeout(r,600));
  return {tampil:document.documentElement.getAttribute('data-theme')||'latte',simpan:localStorage.getItem('llk_theme'),murid:students.length}; },settings);
 let t=await ganti({llk_theme:'dark'}); ok('ganti akun: tema akun baru langsung terpasang',t.tampil==='dark'&&t.murid===0,t);
 t=await ganti(null); ok('ganti akun tanpa tema pilihan: kembali ke tema awal',t.tampil==='latte'&&t.simpan===null,t);
 ok('tanpa error',!errs.length,errs);
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
