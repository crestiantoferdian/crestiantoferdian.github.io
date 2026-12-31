// Simulasi V1 (Playwright): menu Siswa → Info Siswa (jumlah per mapel, daftar nama, data 1 siswa) dan menu 5 tombol pas satu layar.
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-info-siswa.sim.cjs'. SHOT=/folder untuk menyimpan gambar.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(x!==undefined?' → '+JSON.stringify(x):'')); };
 const mk=(n,inst,o={})=>Object.assign({name:n,day:'Senin',time:'16:00',time2:'16:45',instrument:inst,payCycle:4,rate:75000,payTiming:'belakang',startDate:'2026-01-05',phone:'08120000000',extraDates:[],reschedules:[]},o);
 const S=[]; const isi=(inst,a,n)=>{ for(let i=0;i<a+n;i++) S.push(mk(inst+' '+String(i+1).padStart(2,'0'),inst,i<a?{}:{inactive:true,inactiveSince:'2026-10-01'})); };
 isi('Gitar',20,18); isi('Piano',14,16); isi('Vokal',9,10); isi('Drum',4,5); isi('Biola',1,3);
 S.push(mk("Nadia D'Arc",' gitar ',{day2:'Rabu',time2a:'17:00',time2b:'17:45',notes:'Alergi <b>kacang</b>',initialCount:2,startDate:'2026-12-01',curriculumChecked:{g0:true,g1:true,g2:true}}));
 const A={'2026-11-10':{"Nadia D'Arc":'hadir'},'2026-12-07':{"Nadia D'Arc":'hadir'},'2026-12-14':{"Nadia D'Arc":'izin'},'2026-12-21':{"Nadia D'Arc":'alpa'},'2026-12-28':{"Nadia D'Arc":'hadir'},'2027-01-04':{"Nadia D'Arc":'izin'},'2026-09-07':{'Gitar 21':'hadir'}}, N={"2026-12-28_Nadia D'Arc":{progress:'Lancar <i>kunci G</i>',prSiswa:'Latihan C'},"2026-12-07_Nadia D'Arc":{progress:'Kunci dasar'}};
 const cur={Gitar:Array.from({length:10},(_,i)=>({id:'g'+i,label:'Materi '+(i+1)}))};
 for(const [w,h] of [[360,729],[360,673],[360,560],[412,839],[390,664],[320,568],[1280,800]]){
  const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:2,isMobile:w<700,hasTouch:w<700}); await ctx.route(/^https?:\/\/(?!localhost)/, r=>r.abort());
  const p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  await p.addInitScript(S=>{ if(sessionStorage.getItem('sd'))return; localStorage.clear(); sessionStorage.setItem('sd','1');sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');localStorage.setItem('llk_tutorial_add_student_done','1');localStorage.setItem('rms4_s',JSON.stringify(S));localStorage.setItem('rms4_a','{}'); },S);
  await p.goto('http://localhost:'+PORT+'/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(([S,A,N,cur])=>{document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open'));window.requireLoginOrBlock=()=>true;window.toast=()=>{};document.querySelectorAll('[class*=toast],[id*=toast]').forEach(x=>x.style.display='none');students=JSON.parse(JSON.stringify(S));attendance=A;attNotes=N;curriculumTemplates=cur;},[S,A,N,cur]);
  const T=w+'x'+h+' ', txt=()=>p.evaluate(()=>document.getElementById('mainContent').innerText), shot=n=>process.env.SHOT?p.screenshot({path:process.env.SHOT+'/'+w+'x'+h+'-'+n+'.png'}):null;
  const lebih=()=>p.evaluate(()=>document.documentElement.scrollHeight-innerHeight);
  const muat=()=>p.evaluate(()=>{const nav=document.querySelector('.bottom-nav').getBoundingClientRect().top;return [...document.querySelectorAll('.llk-sm-btn')].every(e=>{const r=e.getBoundingClientRect();return r.bottom<=nav&&e.scrollHeight<=e.clientHeight+1&&[...e.children].every(c=>{const q=c.getBoundingClientRect();return q.top>=r.top&&q.bottom<=r.bottom;});});});
  await p.click('#tab-siswa'); await p.waitForTimeout(700); await shot('1menu');
  ok(T+'5 tombol, Info Siswa paling bawah',await p.$$eval('.llk-sm-btn .t',e=>e.map(x=>x.textContent).join())==='Daftar,Izin,Pembayaran,Progres,Info Siswa');
  if(w<700){ ok(T+'menu pas satu layar',await lebih()<=0&&await muat(),await lebih()); }
  await p.click('.llk-sm-btn.info'); await p.waitForTimeout(700); await shot('2info'); let t=await txt();
  ok(T+'jumlah per mapel, ejaan mapel digabung',/49\s*Aktif\s*52\s*Nonaktif/.test(t)&&/Gitar\s*21 aktif · 18 nonaktif/.test(t)&&await p.locator('.llk-if-row').count()===5);
  if(w<700&&h>=600) ok(T+'info pas satu layar',await lebih()<=0,await lebih());
  if(w===360&&h===729){
   await p.click('.llk-if-row >> nth=0'); await p.waitForTimeout(600); await shot('3nama'); ok('Gitar: 21 nama aktif',await p.locator('.llk-sm-row').count()===21);
   await p.locator('.llk-sm-row:has-text("Nadia")').click(); await p.waitForTimeout(600); await shot('4detail'); t=await txt();
   ok('data siswa',['Alergi <b>kacang</b>','Senin 16:00–16:45','Rabu 17:00–17:45','75.000','4x pertemuan','Bayar di belakang','Aktif'].every(x=>t.includes(x)),t.replace(/\n+/g,'|'));
   ok('masuk sejak = absensi pertama, lama les, kehadiran',/Masuk sejak\s*\S+ 10 Nov 2026/.test(t)&&/Lama les\s*1 bulan/.test(t)&&/Hadir\s*3\s*Izin\s*1\s*Alpa\s*1/i.test(t)&&/Terakhir hadir\s*\S+ 28 Des 2026/.test(t)&&/Waktunya Bayar|\d\/4x/.test(t));
   ok('progres di bawah data',['3 dari 10','Materi berikutnya: Materi 4','Lancar <i>kunci G</i>','PR: Latihan C','Kunci dasar'].every(x=>t.includes(x))&&t.indexOf('3 dari 10')>t.indexOf('Total pertemuan')); await p.screenshot({path:(process.env.SHOT||'/tmp')+'/detail-penuh.png',fullPage:true});
   await p.click('text=Riwayat les'); await p.waitForTimeout(500); ok('Riwayat → profil',await p.evaluate(()=>window._profileName==="Nadia D'Arc"));
   const back=async()=>{ await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(400); };
   await back(); ok('Back → data siswa',(await txt()).includes('Total pertemuan'));
   await p.click('text=Edit data'); await p.waitForTimeout(400); ok('Edit terbuka untuk siswa itu',await p.inputValue('#f_name')==="Nadia D'Arc"); await back(); ok('Back → tetap di data siswa',(await txt()).includes('Total pertemuan'));
   await p.evaluate(()=>{students.find(s=>s.name==="Nadia D'Arc").name='Nadia Baru';render();}); ok('nama diganti → ikut nama baru',(await txt()).includes('Nadia Baru'));
   await back(); ok('Back → daftar nama, posisi kembali',await p.locator('.llk-sm-row').count()===21&&await p.evaluate(()=>scrollY>200));
   await p.evaluate(()=>scrollTo(0,0)); await p.click('.llk-pg-seg >> text=Nonaktif'); await p.waitForTimeout(300); await shot('5nonaktif'); ok('18 nama nonaktif',await p.locator('.llk-sm-row').count()===18&&(await txt()).includes('Nonaktif sejak'));
   await back(); ok('Back → Info Siswa',(await txt()).includes('siswa terdaftar')); await p.click('.llk-if-tot .n'); await p.waitForTimeout(300); ok('semua nonaktif 52',await p.locator('.llk-sm-row').count()===52);
   await p.locator('.llk-sm-row:has-text("Gitar 21")').click(); await p.waitForTimeout(400); t=await txt(); ok('nonaktif: lama les sampai berhenti, tanpa tagihan',/Lama les\s*8 bulan/.test(t)&&/Nonaktif sejak/.test(t)&&!t.includes('Pembayaran')&&t.includes('0 dari 10'),t.replace(/\n+/g,'|')); await p.screenshot({path:(process.env.SHOT||'/tmp')+'/detail-nonaktif.png',fullPage:true}); await back();
   await back(); await back(); ok('Back → 5 tombol',(await txt()).includes('Mau melakukan')); await back(); ok('Back → Absensi',await p.evaluate(()=>currentTab==='absensi'));
   await p.evaluate(()=>{ ['Matematika','Fisika','Kimia','Biologi','Bahasa Inggris','Mengaji','Coding'].forEach((m,i)=>students.push(Object.assign({},students[0],{name:'X'+i,instrument:m}))); }); await p.click('#tab-siswa'); await p.click('.llk-sm-btn.info'); await p.waitForTimeout(600); await shot('6banyak'); ok('12 mapel pas satu layar',await lebih()<=0,await lebih());
   await p.evaluate(()=>{students=[];render();}); ok('tanpa siswa',(await txt()).includes('Belum ada siswa'));
  }
  ok(T+'tanpa error',!errs.length,errs); await ctx.close();
 }
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
