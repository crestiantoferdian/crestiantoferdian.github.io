// Simulasi V1 (Playwright): menu Siswa baru — Daftar, Izin, Pembayaran, Progres.
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-menu-siswa.sim.cjs'.
const {chromium,devices}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({...devices['Pixel 7']});
 await ctx.route(/^https?:\/\/(?!localhost)/, r=>r.abort());
 const mk=(n,day,inst,o={})=>Object.assign({name:n,day,time:'16:00',time2:'16:45',instrument:inst,payCycle:4,rate:75000,payTiming:'belakang',startDate:'2026-01-05',phone:'0812',extraDates:[],reschedules:[]},o);
 const cur={Piano:[{id:'h',type:'header',label:'Bab'}].concat(Array.from({length:20},(_,i)=>({id:'p'+i,label:'Materi '+i}))),Gitar:Array.from({length:10},(_,i)=>({id:'g'+i,label:'M'+i}))};
 const ck=(p,n)=>Object.fromEntries(Array.from({length:n},(_,i)=>[p+i,true]));
 const S=[mk('Alea','Sabtu','Piano',{curriculumChecked:ck('p',15)}),mk('Budi','Kamis','Gitar',{curriculumChecked:ck('g',3),startDate:'2026-11-20'}),mk('Citra','Selasa','Piano',{curriculumChecked:ck('p',20)}),mk("Nadia D'Arc",'Rabu','Vokal'),mk('Dodo','Senin','Piano',{payTiming:'depan',curriculumChecked:ck('p',2)}),mk('Lama','Senin','Piano',{inactive:true,inactiveSince:'2026-10-01'})];
 const A={}; const h=(n,ds,st='hadir')=>ds.forEach(d=>{(A[d]=A[d]||{})[n]=st;});
 h('Alea',['2026-11-21','2026-11-28','2026-12-05','2026-12-12']); h('Alea',['2026-12-19'],'izin'); h('Budi',['2026-12-10','2026-12-17']); h('Citra',['2026-12-08','2026-12-15','2026-12-22']);
 const buat=async(mode)=>{ const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-23T10:00:00'));
  await p.addInitScript(([S,A,cur,mode])=>{ if(sessionStorage.getItem('sd'))return; localStorage.clear(); sessionStorage.setItem('sd','1');sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');localStorage.setItem('llk_tutorial_add_student_done','1');localStorage.setItem('llk_payment_mode',mode);localStorage.setItem('rms4_s',JSON.stringify(S));localStorage.setItem('rms4_a',JSON.stringify(A));window.__cur=cur;},[S,A,cur,mode]);
  await p.goto('http://localhost:'+PORT+'/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(c=>{document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open'));window.requireLoginOrBlock=()=>true;curriculumTemplates=c;window.isStudentLimitReached=()=>false;},cur); return p; };
 let bad=0; const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(x!==undefined?' → '+JSON.stringify(x):'')); };
 const shot=(p,n)=>process.env.SHOT?p.screenshot({path:process.env.SHOT+'/'+n+'.png'}):null; // SHOT=/folder untuk menyimpan gambar
 const txt=p=>p.evaluate(()=>document.getElementById('mainContent').innerText);
 const back=async p=>{ await p.evaluate(()=>History.prototype.back.call(history)); await p.waitForTimeout(250); };
 let p=await buat('session');
 await p.click('#tab-siswa'); await p.waitForTimeout(800); await shot(p,'1menu'); let t=await txt(p);
 ok('4 tombol',['Daftar','Izin','Pembayaran','Progres'].every(x=>t.includes(x)),t.replace(/\n+/g,'|'));
 await p.click('.llk-sm-btn.daftar'); await p.waitForTimeout(400); ok('Daftar buka form',await p.evaluate(()=>document.getElementById('overlay').classList.contains('open'))); await back(p); ok('Back tutup form, tetap menu',(await txt(p)).includes('Mau melakukan'));
 // IZIN
 await p.click('.llk-sm-btn.izin'); await p.fill('#izinSearch','ale'); await p.waitForTimeout(700); await shot(p,'2izin'); ok('cari 1 nama',await p.locator('.llk-sm-row').count()===1);
 await p.click('.llk-sm-row'); await p.waitForTimeout(900); await shot(p,'3cal');
 ok('les Des Alea',true,await p.$$eval('[data-dk]',e=>e.map(x=>x.dataset.dk.slice(8)+(x.classList.contains('isi')?'*':''))));
 ok('otomatis pilih 26 Des',(await txt(p)).includes('26 Desember 2026'));
 await p.click('.llk-cal-act .a-izin'); await p.waitForTimeout(400); await p.fill('#noteReason','Sakit'); await p.click('#noteOverlay .mbtn-save'); await p.waitForTimeout(400);
 ok('izin 1 hari tersimpan, tetap di kalender',await p.evaluate(()=>attendance['2026-12-26'].Alea==='izin'&&attNotes['2026-12-26_Alea'].reason==='Sakit'&&siswaIzinName==='Alea'));
 await p.click('text=Izin beberapa tanggal'); await p.click('[aria-label="Bulan berikutnya"]'); await p.click('[data-dk="2027-01-02"]'); await p.click('[data-dk="2027-01-09"]'); await p.fill('#izinMultiReason','Mudik'); await p.waitForTimeout(500); await shot(p,'4multi');
 await p.click('text=Simpan izin 2 tanggal'); await p.waitForTimeout(400);
 ok('izin 2 tanggal',await p.evaluate(()=>attendance['2027-01-02'].Alea==='izin'&&attendance['2027-01-09'].Alea==='izin'&&attNotes['2027-01-09_Alea'].reason==='Mudik'&&attendance['2026-12-26'].Alea==='izin'&&JSON.parse(localStorage.rms4_a)['2027-01-09'].Alea==='izin'));
 await p.click('[data-dk="2027-01-16"]'); await p.click('.llk-cal-act .a-off'); await p.waitForTimeout(400); await shot(p,'5nonaktif'); await p.click('#genericConfirmYesBtn'); await p.waitForTimeout(500); await shot(p,'6nonaktif');
 ok('nonaktif terencana: masih aktif sekarang',await p.evaluate(()=>{const s=students.find(x=>x.name==='Alea');return !s.inactive&&s.inactivePlan==='2027-01-16'&&!getStudentsForDay('Sabtu','2027-01-16').some(x=>x.name==='Alea')&&getStudentsForDay('Sabtu','2026-12-26').some(x=>x.name==='Alea');}));
 await p.clock.setFixedTime(new Date('2027-01-16T10:00:00')); ok('harinya tiba → nonaktif',await p.evaluate(()=>{const c=JSON.stringify(students);render();const s=students.find(x=>x.name==='Alea');const r=s.inactive&&s.inactiveSince==='2027-01-16'&&!s.inactivePlan;students=JSON.parse(c);return r;})); await p.clock.setFixedTime(new Date('2026-12-23T10:00:00')); await p.evaluate(()=>render());
 await p.click('text=Aktifkan lagi'); await p.waitForTimeout(300); ok('aktifkan lagi',await p.evaluate(()=>!students[0].inactivePlan&&!students[0].inactive));
 await back(p); ok('Back → daftar izin',await p.locator('#izinSearch[placeholder="Siapa yang mau izin?"]').isVisible()); await back(p); ok('Back → 4 tombol',(await txt(p)).includes('Mau melakukan')); await back(p); ok('Back → Absensi',await p.evaluate(()=>currentTab==='absensi'));
 // BAYAR
 await p.click('#tab-siswa'); await p.click('.llk-sm-btn.bayar'); await p.waitForTimeout(800); await shot(p,'7bayar'); t=await txt(p); ok('Pembayaran',t.includes('Pembayaran Custom')&&!t.includes('Sudah Bayar'),t.split('\n').slice(0,6).join('|'));
 await p.locator('.siswa-card:has-text("Alea") >> text=Tagih + Invoice').click(); await p.waitForTimeout(1200); await p.evaluate(()=>{saveInvoiceRecord(_currentInvoice);closeInvoiceModal();}); await p.waitForTimeout(300);
 const no=await p.evaluate(()=>students[0].invoices[0].no);
 await p.locator('.siswa-card:has-text("Alea") >> text=Pembayaran Custom').click(); await p.waitForTimeout(700); await shot(p,'8custom'); ok('tagihan sudah terpilih',await p.evaluate(()=>_cp.n===4&&_cp.bill===4),await p.innerText('#cpInfo'));
 await p.click('#cpSave'); await p.waitForTimeout(700); ok('lunas, nomor invoice sama',await p.evaluate(no=>{const s=students[0];return s.lastPaidAt===4&&s.invoices.length===1&&s.invoices[0].no===no&&!!s.invoices[0].paidAt&&!computeIsDue(s).isDue;},no)); await p.evaluate(()=>cancelGenericConfirm());
 await p.locator('.siswa-card:has-text("Budi") >> text=Pembayaran Custom').click(); await p.waitForTimeout(400); ok('belum ditagih → kosong',await p.evaluate(()=>_cp.n===0)); await p.click('.llk-cp-row[data-i="3"]'); await p.waitForTimeout(400); await shot(p,'9custom'); ok('info',true,await p.innerText('#cpInfo')); await p.click('#cpSave'); await p.waitForTimeout(600);
 ok('Budi bayar 4x, sisa 2x',await p.evaluate(()=>{const s=students[1];const d=computeIsDue(s);return s.lastPaidAt===4&&d.credit===2&&s.invoices[0].items.map(x=>x.date).join()==='2026-12-10,2026-12-17,2026-12-24,2026-12-31'&&s.invoices[0].total===300000;}));
 await p.click('#genericConfirmYesBtn'); await p.waitForTimeout(1500); await shot(p,'10kuitansi'); await p.click('text=Batalkan P'); await p.waitForTimeout(600); await p.click('#genericConfirmYesBtn'); await p.waitForTimeout(400); ok('batalkan pembayaran',await p.evaluate(()=>!students[1].lastPaidAt&&siswaView==='bayar'));
 await p.locator('.siswa-card:has-text("Dodo") >> text=Pembayaran Custom').click(); await p.waitForTimeout(400); ok('Dodo bayar depan terpilih 4',await p.evaluate(()=>_cp.n===4),await p.innerText('#cpInfo')); await p.click('#cpSave'); await p.waitForTimeout(500); ok('Dodo lunas 4x',await p.evaluate(()=>{const s=students.find(x=>x.name==='Dodo');return s.prepaidThrough===4&&!computeIsDue(s).isDue;})); await p.evaluate(()=>{cancelGenericConfirm();render();}); await p.waitForTimeout(400); await shot(p,'11kosong'); ok('teks tidak ada tagihan',(await txt(p)).includes('Tidak ada tagihan untuk hari ini'));
 await p.locator('.siswa-card:has-text("Citra") [onclick^="openStudentReport"]').click(); await p.waitForTimeout(400); ok('profil',await p.evaluate(()=>window._profileName==='Citra')); await back(p); ok('Back → Pembayaran',(await txt(p)).includes('siswa aktif')); await p.locator('.siswa-card:has-text("Citra") [onclick^="openStudentReport"]').click(); await p.click('.hist-back'); await p.waitForTimeout(300); ok('Kembali → Pembayaran',(await txt(p)).includes('siswa aktif')); await back(p); ok('Back → 4 tombol',(await txt(p)).includes('Mau melakukan'));
 // PROGRES
 await p.click('.llk-sm-btn.progres'); await p.waitForTimeout(800); await shot(p,'12progres'); ok('urutan Piano',true,await p.$$eval('.llk-pg-row',e=>e.map(x=>x.innerText.replace(/\n/g,' '))));
 for(const k of ['sedikit','lama','baru','hadir','banyak']){ await p.selectOption('.llk-pg-sort select',k); ok('urut '+k,true,await p.$$eval('.llk-sm-card:nth-of-type(3) .llk-pg-row .n, .llk-pg-row .n',e=>e.map(x=>x.innerText).join(', '))); }
 ok('grup per kurikulum, bukan per mapel',await p.evaluate(()=>{const lama=JSON.stringify(students),c0=curriculumTemplates;curriculumTemplates={'Gitar Pop':c0.Piano,'Gitar Clasik':c0.Gitar};students.forEach((s,i)=>{s.instrument='Gitar';s.curriculumSubject=i===3?'':(i%2?'Gitar Pop':'Gitar Clasik');});const g=llkProgresGroups().map(G=>G.label+':'+G.rows.length+'/'+G.tanpa.length+':'+[...new Set(G.rows.map(r=>r.t))]).join('|');students=JSON.parse(lama);curriculumTemplates=c0;return g==='Gitar Clasik:3/0:10|Gitar Pop:1/0:20|Gitar:0/1:';}));
 await p.click('text=Kaitkan dengan kurikulum'); await p.waitForTimeout(400); await shot(p,'13kait'); await p.selectOption('#pgLinkKey','Piano'); await p.click('#pgLinkOverlay .mbtn-save'); await p.waitForTimeout(300); ok('kaitkan kurikulum',await p.evaluate(()=>students[3].curriculumSubject==='Piano'));
 await p.evaluate(()=>{const base=students[0];for(let i=0;i<100;i++)students.push(Object.assign({},base,{name:'Siswa '+i,curriculumChecked:Object.fromEntries(Array.from({length:(i*7)%21},(_,j)=>['p'+j,true])),startDate:i%9?'2025-0'+(1+i%9)+'-01':'2026-12-01',invoices:[]}));render();}); 
 await p.click('text=Grafik ringkas'); await p.waitForTimeout(400); await p.locator('#pgInp1').scrollIntoViewIfNeeded(); await p.evaluate(()=>scrollBy(0,250)); await p.waitForTimeout(200); const bx=await p.locator('#pgInp1').boundingBox(); await p.touchscreen.tap(bx.x+bx.width*0.5,bx.y+80); await p.waitForTimeout(300); await shot(p,'14grafik'); ok('geser → nama',await p.evaluate(()=>_llkPg[1].i>40&&_llkPg[1].i<62),await p.innerText('#pgSel1'));
 await p.click('text=Daftar nama'); ok('lihat semua',await p.locator('text=Lihat semua 104 siswa').count()===1); await p.click('text=Lihat semua'); ok('104 baris',await p.locator('.llk-pg-row').count()>=104); 
 console.log('ERR',p.errs); bad+=p.errs.length; await p.close();
 for(const m of ['off','monthly']){ p=await buat(m); await p.click('#tab-siswa'); await p.click('.llk-sm-btn.bayar'); await p.waitForTimeout(700); await shot(p,'15'+m); t=await txt(p); ok(m,t.includes('Pembayaran Custom'),t.split('\n').filter(Boolean).slice(0,14).join('|'));
  await p.locator('.siswa-card:has-text("Alea") >> text=Pembayaran Custom').click(); await p.waitForTimeout(300); ok(m+' buka custom',true,[await p.evaluate(()=>[_cp.n,_cp.bill]),await p.innerText('#cpInfo')]);
  if(await p.evaluate(()=>_cp.n===0)) await p.click('.llk-cp-row[data-i="1"]'); await p.click('#cpSave'); await p.waitForTimeout(500); ok(m+' tersimpan',await p.evaluate(()=>students[0].invoices.length===1&&!!students[0].invoices[0].paidAt),await p.evaluate(()=>[students[0].lastPaidAt,students[0].paidThruDate,students[0].monthlyPaidThru])); console.log('ERR',p.errs); bad+=p.errs.length; await p.close(); }
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close();
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
