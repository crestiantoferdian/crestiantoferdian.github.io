// Simulasi V1 (Playwright): pilihan mapel (pertanyaan awal, form murid, nama mirip, gabungkan) + pilihan kurikulum di form.
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-mapel.sim.cjs'. SHOT=/folder untuk menyimpan gambar.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(); let bad=0; const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(x!==undefined?' → '+JSON.stringify(x):'')); };
 const mk=(n,inst,o={})=>Object.assign({name:n,day:'Jumat',time:'16:00',time2:'16:45',instrument:inst,payCycle:4,rate:75000,payTiming:'belakang',startDate:'2026-01-05',phone:'',extraDates:[],reschedules:[]},o);
 const buat=async(o={})=>{ const ctx=await b.newContext({viewport:{width:o.w||390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}); await ctx.route(/^https?:\/\/(?!localhost)/, r=>r.abort());
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.clock.setFixedTime(new Date('2027-01-01T10:00:00'));
  await p.addInitScript(o=>{ if(sessionStorage.getItem('sd'))return; sessionStorage.setItem('sd','1'); sessionStorage.setItem('llk_v1_tab','1'); localStorage.setItem('llk_v1_login','1'); localStorage.setItem('llk_v2_choice','lepas'); localStorage.setItem('llk_tutorial_add_student_done','1');
   localStorage.setItem('rms4_s',JSON.stringify(o.S||[])); localStorage.setItem('rms4_curriculum',JSON.stringify(o.K||{})); localStorage.setItem('rms4_a',JSON.stringify(o.A||{})); for(const k in (o.ls||{})) localStorage.setItem(k,o.ls[k]); },o);
  await p.goto('http://localhost:'+PORT+'/index.html'); await p.waitForTimeout(1000);
  await p.evaluate(o=>{ document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open')); window.requireLoginOrBlock=()=>true; window.isStudentLimitReached=()=>false; window.scheduleCloudSync=()=>{};
   ['loginGate','llkAwal'].forEach(i=>{const e=document.getElementById(i);if(e)e.style.display='none';}); const st=document.createElement('style'); st.textContent='[class*=toast],[id*=toast]{display:none!important}'; document.head.appendChild(st);
   if(!o.keluar) currentUser={uid:'u',email:'a@x'}; _cloudReadyToPush=!o.belumSiap; currentTab='absensi'; render(); },o); return p; };
 const shot=(p,n)=>process.env.SHOT?p.waitForTimeout(450).then(()=>p.screenshot({path:process.env.SHOT+'/'+n+'.png'})):null;
 const S=(p,n)=>p.evaluate(n=>students.find(s=>s.name===n),n), lanjut=p=>p.click('#llkWizNextBtn'), lebar=p=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
 const isi=(...l)=>l.map((x,i)=>({id:x+i,label:'Materi '+x+' '+i}));
 const simpan=async p=>{ for(let i=0;i<3;i++) await lanjut(p); await p.click('#tut-step-savebtn'); await p.waitForTimeout(150); };

 // 1. Pertanyaan awal
 let p=await buat({w:360}); await shot(p,'1-awal');
 ok('guru baru: ditanya mengajar apa',await p.locator('#llkMapelAwal').count()===1); ok('tidak melebar',await lebar(p));
 await p.click('#llkMapelAwal >> text="Piano"'); await p.click('#llkMapelAwal >> text="Gitar"');
 await p.fill('#mapelAwalInp','vocal'); await p.click('#llkMapelAwal >> text="Tambah"'); ok('vocal → Maksudnya Vokal?',await p.locator('#mapelTanyaOverlay:has-text("Maksudnya Vokal")').count()===1);
 await p.click('#mapelTanyaOverlay .ya'); await p.fill('#mapelAwalInp','Tari Bali'); await p.click('#llkMapelAwal >> text=/Simpan/'); await p.waitForTimeout(150);
 ok('tersimpan, yang belum ditekan Tambah ikut',await p.evaluate(()=>localStorage.llk_mapel)==='["Piano","Gitar","Vokal","Tari Bali"]');
 ok('langkah kurikulum bisa dilewati',await p.locator('#llkMapelAwal >> text=Lewati dulu').count()===1); await shot(p,'2-awal-kurikulum');
 await p.click('#llkMapelAwal >> text=Lewati dulu'); ok('selesai, tidak muncul lagi',await p.evaluate(()=>{render();return !document.getElementById('llkMapelAwal');}));
 // 2. Form: memilih, tanpa mengetik
 await p.click('.add-btn'); await p.waitForTimeout(400); ok('4 mapel + Mapel lain, kolom ketik tersembunyi',await p.locator('#llkMapelPick button').count()===5&&!await p.isVisible('#f_inst'));
 await p.fill('#f_name','Ani'); await p.click('#llkMapelPick >> text=Gitar'); await shot(p,'3-form-tanpa-kurikulum'); ok('belum ada kurikulum → tidak ditanya',!await p.isVisible('#tut-step-curriculum'));
 await simpan(p); ok('Ani tersimpan Gitar tanpa kurikulum',(await S(p,'Ani')).instrument==='Gitar'&&await p.evaluate(()=>!Object.keys(curriculumTemplates).length));
 await p.click('.add-btn'); await p.waitForTimeout(300); await p.fill('#f_name','Budi'); await p.click('#llkMapelPick >> text=Mapel lain'); await p.fill('#f_inst','Gitarr'); await lanjut(p);
 ok('Gitarr → Maksudnya Gitar?',await p.locator('#mapelTanyaOverlay:has-text("Maksudnya Gitar?")').count()===1); await shot(p,'4-maksudnya'); await p.click('#mapelTanyaOverlay .ya'); ok('lanjut ke halaman 2, nilai dibetulkan',await p.evaluate(()=>_llkWizPage===2&&document.getElementById('f_inst').value==='Gitar'));
 await lanjut(p); await lanjut(p); await p.click('#tut-step-savebtn'); ok('Budi = Gitar',(await S(p,'Budi')).instrument==='Gitar');
 await p.click('.add-btn'); await p.waitForTimeout(300); await p.fill('#f_name','Cici'); await p.click('#llkMapelPick >> text=Mapel lain'); await p.fill('#f_inst','Gitaris'); await lanjut(p); if(await p.locator('#mapelTanyaOverlay').count()) await p.click('#mapelTanyaOverlay .tidak');
 await lanjut(p); await lanjut(p); await p.click('#tut-step-savebtn'); ok('mapel baru tetap boleh',(await S(p,'Cici')).instrument==='Gitaris');
 await p.click('.add-btn'); await p.waitForTimeout(300); await p.fill('#f_name','Dodi'); await p.click('#llkMapelPick >> text=Mapel lain'); await p.fill('#f_inst','  PIANO '); await simpan(p); ok('beda huruf besar/spasi → ejaan yang ada, tanpa ditanya',(await S(p,'Dodi')).instrument==='Piano');
 ok('tanpa error',!p.errs.length,p.errs);
 p=await buat(); await p.click('#llkMapelAwal >> text="Piano"'); await p.click('#llkMapelAwal >> text="Gitar"'); await p.click('#llkMapelAwal >> text=/Simpan/'); await p.click('text=Buat sekarang'); await p.waitForTimeout(400); await shot(p,'2b-buat-sekarang'); ok('Buat sekarang → menu Kurikulum berisi mapel pilihan',/Piano[\s\S]*Gitar|Gitar[\s\S]*Piano/.test(await p.innerText('#mapelTanpaKur')));
 p=await buat(); await p.click('#llkMapelAwal >> text=Lewati'); ok('Lewati → tidak ditanya lagi',await p.evaluate(()=>{render();return localStorage.llk_mapel==='[]'&&!document.getElementById('llkMapelAwal');})); await p.click('.add-btn'); await p.waitForTimeout(300); ok('dilewati → langsung kolom ketik',await p.isVisible('#f_inst')&&!await p.isVisible('#llkMapelPick'));
 for(const [n,o] of [['belum login',{keluar:1}],['data akun belum selesai dimuat',{belumSiap:1}],['guru lama yang sudah punya siswa',{S:[mk('A','Piano')]}]]){ p=await buat(o); ok(n+' → tidak ditanya',await p.locator('#llkMapelAwal').count()===0); }
 // 3. Mirip / tidak mirip
 const m=await p.evaluate(()=>{ const y=[['Gitar Clasik','Gitar klasik'],['vocal','Vokal'],['Guitar','Gitar'],['Matematik','Matematika'],['Bahasa Ingris','Bahasa Inggris'],['Gitar  Klasik','gitar-klasik'],['Keybord','Keyboard'],['Violin','Biola']], t=[['Gitar','Gitar Klasik'],['IPA','IPS'],['Bahasa Inggris','Bahasa Indonesia'],['Fisika','Kimia'],['Kelas 4','Kelas 5'],['Gitar Pop','Gitar Klasik'],['Vokal','Vokal Pop'],['Bahasa Arab','Bahasa Jawa'],['Biologi','Geologi'],['Piano','Biola']]; return [y.filter(x=>!llkMapelMirip(...x)),t.filter(x=>llkMapelMirip(...x))]; }); ok('nama mirip dikenali, yang berbeda tidak',!m[0].length&&!m[1].length,m);
 // 4. Gabungkan: kurikulum & centang tetap
 const K={'Gitar Clasik':isi('a','b','c'),'Gitar Pop':isi('p','q'),Piano:isi('x')}, D=[mk('Auto','Gitar Clasik',{curriculumChecked:{a0:true,b1:true},lastPaidAt:2}),mk('Manual','Gitar klasik',{curriculumSubject:'Gitar Pop',curriculumChecked:{p0:true}}),mk('Kosong','Gitar klasik'),mk('Lain','Gitar',{inactive:true}),mk('Pia','Piano')];
 p=await buat({S:D,K,A:{'2026-12-25':{Auto:'hadir',Manual:'izin'}}}); await p.click('#tab-siswa'); await p.click('.llk-sm-btn.info'); await shot(p,'5-info-mirip');
 ok('Info Siswa menawarkan Gabungkan',/Gitar Clasik dan Gitar klasik|Gitar klasik dan Gitar Clasik/.test(await p.innerText('#mapelMirip'))); const sebelum=await p.evaluate(()=>JSON.stringify([attendance,attNotes,curriculumTemplates,students.map(s=>[s.name,s.curriculumChecked,s.lastPaidAt,s.day,llkStudentCurrKey(s)])]));
 await p.click('#mapelMirip >> text=Gabungkan'); ok('saran nama Gitar Klasik',await p.inputValue('#mapelNama')==='Gitar Klasik',await p.inputValue('#mapelNama')); await shot(p,'6-gabung');
 await p.click('#mapelOk'); await p.waitForTimeout(150); await shot(p,'7-yakin'); await p.click('#mapelTanyaOverlay .tidak'); ok('Batal → belum berubah',(await S(p,'Auto')).instrument==='Gitar Clasik'); await p.click('#mapelOk'); await p.click('#mapelTanyaOverlay .ya'); await p.waitForTimeout(200);
 ok('ketiganya Gitar Klasik, Gitar & Piano tidak ikut',await p.evaluate(()=>students.map(s=>s.instrument).join())==='Gitar Klasik,Gitar Klasik,Gitar Klasik,Gitar,Piano'); const sesudah=await p.evaluate(()=>JSON.stringify([attendance,attNotes,curriculumTemplates,students.map(s=>[s.name,s.curriculumChecked,s.lastPaidAt,s.day,llkStudentCurrKey(s)])]));
 ok('kurikulum, centang, absensi, bayar sama persis',sebelum===sesudah); ok('spanduk hilang, satu baris',await p.locator('#mapelMirip').count()===0&&await p.locator('.llk-if-row').count()===3); await shot(p,'8-selesai');
 ok('tersimpan di HP + cadangan darurat',await p.evaluate(()=>JSON.parse(localStorage.rms4_s)[0].instrument==='Gitar Klasik'&&JSON.parse(localStorage.rms4_emergency_backup).students[0].instrument==='Gitar Clasik'));
 // Edit: kurikulum terpilih, ejaan dibetulkan lewat Edit
 await p.evaluate(()=>openEdit(0)); await p.waitForTimeout(400); await shot(p,'9-form-pilih-kurikulum'); ok('Edit: kurikulum siswa tetap terpilih',(await p.innerText('#llkKurPick .on')).includes('Gitar Clasik')); await p.evaluate(()=>closeModal());
 p=await buat({S:D,K}); await p.evaluate(()=>openEdit(0)); await p.waitForTimeout(400); await p.click('#llkMapelPick >> text="Gitar klasik"'); await p.click('#tut-step-savebtn'); await p.waitForTimeout(200); ok('ganti ejaan lewat Edit → kurikulum tetap',await p.evaluate(()=>students[0].instrument==='Gitar klasik'&&llkStudentCurrKey(students[0])==='Gitar Clasik'&&students[0].curriculumChecked.b1));
 await p.evaluate(()=>openEdit(4)); await p.waitForTimeout(300); await p.click('#llkMapelPick >> text="Gitar"'); ok('pilihan kurikulum mengikuti mapel',/Gitar Pop/.test(await p.innerText('#llkKurPick'))); await p.click('#llkKurPick >> text=Gitar Pop'); await p.click('#tut-step-savebtn'); await p.waitForTimeout(200); ok('Gitar + kurikulum Gitar Pop',await p.evaluate(()=>students[4].instrument==='Gitar'&&students[4].curriculumSubject==='Gitar Pop'));
 await p.evaluate(()=>openEdit(4)); await p.waitForTimeout(300); await p.click('#llkKurPick >> text=Lewati'); await p.click('#tut-step-savebtn'); await p.waitForTimeout(200); ok('Lewati → tanpa kurikulum',await p.evaluate(()=>!llkStudentCurrKey(students[4])));
 // Tambah murid saat mapelnya sudah punya kurikulum
 await p.evaluate(()=>{students[4].instrument='Piano';students[4].curriculumSubject='';setTab('absensi');}); await p.click('.add-btn'); await p.waitForTimeout(300); await p.fill('#f_name','Fani'); await p.click('#llkMapelPick >> text=Piano'); await shot(p,'3b-form-pilih-kurikulum'); ok('Piano terpilih otomatis',(await p.innerText('#llkKurPick .on')).includes('Piano'));
 await p.click('#llkKurPick >> text=Lewati'); await simpan(p); ok('Lewati walau namanya sama → tetap tanpa kurikulum',await p.evaluate(()=>{const s=students.find(x=>x.name==='Fani');return s.instrument==='Piano'&&!llkStudentCurrKey(s);})); await p.evaluate(()=>openEdit(students.length-1)); await p.waitForTimeout(300); ok('Edit: Lewati tetap terpilih',(await p.innerText('#llkKurPick .on')).includes('Lewati')); await p.click('#tut-step-savebtn'); ok('disimpan lagi tetap Lewati',await p.evaluate(()=>students[students.length-1].curriculumSubject==='-'));
 p=await buat({S:D,K});
 // Atur mapel, Memang beda, Back, Kurikulum
 await p.click('#tab-siswa'); await p.click('.llk-sm-btn.info'); await p.click('#mapelMirip >> text=Memang beda'); ok('Memang beda → tidak ditanya lagi',await p.locator('#mapelMirip').count()===0);
 await p.click('text=Atur mapel'); await p.fill('#mapelBaru','Ukulele'); await p.click('#mapelOverlay >> text="Tambah"'); await p.waitForTimeout(200); ok('tambah mapel tanpa siswa',await p.locator('#mapelOverlay >> text=Ukulele').count()===1);
 await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(300); ok('Back menutup jendela, tetap di Info Siswa',await p.evaluate(()=>!document.getElementById('mapelOverlay')&&siswaView==='info'));
 await p.evaluate(()=>llkMapelIsiKur('Ukulele')); await p.click('.hist-back'); await p.waitForTimeout(400); await shot(p,'10-kurikulum'); ok('menu Kurikulum memuat mapel tanpa kurikulum',/Ukulele/.test(await p.innerText('#mapelTanpaKur'))&&await p.evaluate(()=>!('Ukulele' in curriculumTemplates)));
 await p.click('#tab-siswa'); await p.click('.llk-sm-btn.info'); await p.click('text=Atur mapel'); await p.click('[aria-label="Hapus Ukulele"]'); ok('hapus mapel tanpa siswa',await p.locator('#mapelOverlay >> text=Ukulele').count()===0); await p.click('#mapelOverlay .mbtn-cancel');
 await p.click('#tab-siswa'); await p.click('.llk-sm-btn.bayar'); await p.evaluate(()=>{window.siswaFilter='Piano';renderSiswa();}); ok('tanpa error, tidak melebar',!p.errs.length&&await lebar(p),p.errs);
 p=await buat({S:[mk("X","<b>Seni</b> 'A'"),mk('Y','Musik')]}); await p.click('#tab-siswa'); await p.click('.llk-sm-btn.info'); await p.click('text=Atur mapel'); await p.evaluate(()=>{llkMapelAturTutup();openEdit(0);}); await p.waitForTimeout(300); ok('nama mapel dengan tanda khusus aman',await p.locator('#llkMapelPick b').count()===0&&!p.errs.length,p.errs);
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
