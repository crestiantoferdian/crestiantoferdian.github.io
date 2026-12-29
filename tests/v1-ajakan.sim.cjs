// Simulasi V1 (Playwright): ajakan menyalakan pengingat les & petunjuk "Ketuk untuk absen" untuk guru baru.
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-ajakan.sim.cjs'.
const {chromium,devices}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(); let bad=0; const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(x!==undefined?' → '+JSON.stringify(x):'')); };
 const buat=async(o)=>{ const ctx=await b.newContext({...devices['Pixel 7'],viewport:{width:o.w||412,height:860}}); await ctx.route(/^https?:\/\/(?!localhost)/, r=>r.abort());
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-23T10:00:00'));
  await p.addInitScript(o=>{ if(sessionStorage.getItem('sd'))return; sessionStorage.setItem('sd','1'); sessionStorage.setItem('llk_v1_tab','1');
   const s=n=>({name:n,day:'Rabu',time:'16:00',time2:'16:45',instrument:'Piano',payCycle:4,rate:75000,payTiming:'belakang',startDate:'2026-01-05',phone:'',extraDates:[],reschedules:[]});
   localStorage.setItem('llk_v2_choice','lepas');localStorage.setItem('llk_tutorial_done','1');
   localStorage.setItem('rms4_s',JSON.stringify(o.kosong?[]:[s('Alea'),s('Budi')]));
   const a={}; for(let i=0;i<(o.absen||0);i++) a['2026-11-'+String(i+1).padStart(2,'0')]={Alea:'hadir'}; localStorage.setItem('rms4_a',JSON.stringify(a));
   for(const k in (o.ls||{})) localStorage.setItem(k,o.ls[k]); },o);
  await p.goto('http://localhost:'+PORT+'/index.html'); await p.waitForTimeout(1200);
  await p.evaluate(o=>{ document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open')); window.requireLoginOrBlock=()=>true; window.isStudentLimitReached=()=>false; window.__synced=0;
   ['loginGate','llkAwal'].forEach(i=>{const e=document.getElementById(i);if(e)e.style.display='none';});
   if(!o.keluar) currentUser={uid:'u',email:'a@x'};
   window.llkAutoSyncReminders=()=>{ if(localStorage.getItem('llk_push_enabled')) window.__synced++; };
   window.__OS={Notifications:{permission:false,requestPermission:async()=>{window.__OS.Notifications.permission=!o.tolak;}},User:{PushSubscription:{id:'sub1',optIn:async()=>{},optOut:async()=>{}}}};
   window.OneSignalDeferred={push:f=>f(window.__OS)}; Object.defineProperty(Notification,'permission',{configurable:true,get:()=>o.blokir?'denied':'default'});
   currentTab='absensi'; render(); },o); return p; };
 const kartu=p=>p.locator('#llkAjakanPengingat').count(), petunjuk=p=>p.locator('.s-petunjuk:visible').count();
 let p=await buat({w:360});
 ok('guru baru: kartu ajakan muncul',await kartu(p)===1); ok('petunjuk di 2 kartu',await petunjuk(p)===2);
 if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/ajakan.png'});
 ok('tidak melebar',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('.s-petunjuk').first().click(); await p.waitForTimeout(400);
 ok('ketuk petunjuk → tombol absen muncul, petunjuk hilang',await p.locator('.s-item.expanded .a-hadir').isVisible()&&await petunjuk(p)===1);
 if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/ajakan-buka.png'});
 await p.click('#llkAjakanPengingat >> text=Nyalakan'); await p.waitForTimeout(500);
 ok('Nyalakan → aktif, kartu hilang, tetap di Absensi, pengingat disusun',await kartu(p)===0&&await p.evaluate(()=>localStorage.llk_push_enabled==='1'&&currentTab==='absensi'&&__synced>0&&!document.getElementById('pushToggleBtn')));
 await p.evaluate(()=>disablePushNotif()); await p.waitForTimeout(300); await p.evaluate(()=>{currentTab='absensi';render();}); ok('sengaja dimatikan → tidak diajak lagi',await kartu(p)===0); ok('tanpa error',!p.errs.length,p.errs);
 p=await buat({}); await p.click('text=Nanti saja'); await p.waitForTimeout(200); ok('Nanti saja → hilang',await kartu(p)===0);
 await p.clock.setFixedTime(new Date('2026-12-31T10:00:00')); await p.evaluate(()=>render()); ok('7 hari kemudian muncul lagi',await kartu(p)===1); await p.click('text=Nanti saja'); await p.clock.setFixedTime(new Date('2027-03-31T10:00:00')); await p.evaluate(()=>render()); ok('Nanti kedua → selamanya',await kartu(p)===0);
 p=await buat({tolak:1}); await p.click('#llkAjakanPengingat >> text=Nyalakan'); await p.waitForTimeout(400); ok('izin ditolak → tombol bisa ditekan lagi',await p.evaluate(()=>!localStorage.llk_push_enabled&&!document.querySelector('#llkAjakanPengingat button').disabled));
 for(const [n,o] of [['belum punya murid',{kosong:1}],['belum login',{keluar:1}],['notifikasi sudah aktif',{ls:{llk_push_enabled:'1'}}],['izin diblokir di browser',{blokir:1}]]){ p=await buat(o); ok(n+' → tanpa kartu',await kartu(p)===0); }
 p=await buat({absen:10}); ok('sudah 10 absensi → petunjuk hilang',await petunjuk(p)===0); p=await buat({absen:9}); ok('9 absensi → petunjuk masih ada',await petunjuk(p)===2);
 await p.evaluate(()=>{attendance['2026-12-23']={Alea:'izin'};render();}); ok('yang sudah diabsen tanpa petunjuk',await petunjuk(p)<2);
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
