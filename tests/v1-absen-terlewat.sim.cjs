// Simulasi V1: jendela "Ada absensi yang terlewat" menunggu data cloud, per tanggal ada Tandai Libur + Urungkan (2 Jan 2027).
// Jalankan: "python3 -m http.server 8765" di root repo, lalu "node tests/v1-absen-terlewat.sim.cjs". GAMBAR=folder → simpan gambar.
const {chromium,devices}=require('playwright');const assert=require('node:assert');
(async()=>{const b=await chromium.launch();
for(const [nama,opsi] of [['hp',devices['Pixel 7']],['laptop',{viewport:{width:1366,height:768}}]]){
const c=await b.newContext({...opsi,timezoneId:'Asia/Jakarta'});await c.route(/^https?:\/\/(?!localhost)/,r=>/fonts\.(googleapis|gstatic)/.test(r.request().url())?r.continue():r.abort());
const p=await c.newPage();const err=[];p.on('pageerror',x=>err.push(x.message));
await p.clock.install({time:new Date('2027-01-02T12:30:00+07:00')});
await p.addInitScript(()=>{if(localStorage.getItem('rms4_s'))return;sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');
 const m=(name,day,time,time2,x)=>Object.assign({name,day,time,time2,instrument:'Matematika',payCycle:4,rate:1,startDate:'2026-12-25',extraDates:[],reschedules:[]},x);
 localStorage.setItem('rms4_s',JSON.stringify([m('Alya','Jumat','10:45','11:30'),m('Bima','Jumat','11:30','12:15'),m('Citra','Jumat','12:15','13:00'),m('Dimas','Rabu','15:00','15:45'),m('Eka','Rabu','16:00','16:45'),
  m('Fajar','Kamis','15:00','15:45',{reschedules:[{day:'Kamis',from:'2026-12-31',date:'2027-01-05',time:'15:00',time2:''}]})]));
 localStorage.setItem('rms4_a',JSON.stringify({'2026-12-25':{Alya:'hadir',Bima:'izin',Citra:'off'}}));localStorage.setItem('rms4_n',JSON.stringify({'2027-01-01_Alya':{reason:'',progress:'',prSiswa:'Hal. 12',prGuru:''}}));});
await p.goto('http://localhost:8765/index.html');await p.clock.runFor(2000);
const ada=()=>p.locator('#missOverlay').count(), baris=()=>p.locator('.llk-miss-row').count(), absen=()=>p.evaluate(()=>JSON.stringify([attendance,attNotes,attMeta]));
// Login, tetapi data cloud belum selesai dimuat → jendela belum boleh muncul
const login=()=>p.evaluate(()=>{currentUser={uid:'uji',getIdToken:async()=>'t'};document.querySelectorAll('.overlay.open').forEach(o=>o.classList.remove('open'));if(typeof hideLoginGate==='function')hideLoginGate();});await login();
await p.clock.runFor(90000);assert.equal(await ada(),0,'muncul sebelum data siap');
// Data siap, tetapi pengingat bawaannya MATI → tetap tidak muncul
await p.evaluate(()=>{_cloudReadyToPush=true;scheduleCloudSync=function(){};});await p.clock.runFor(90000);assert.equal(await ada(),0,'muncul padahal mati');
// Menyalakan di Pengaturan Notifikasi → tanggalnya tercatat, les lama tidak diungkit, tetap saat dimatikan lalu dinyalakan lagi
await p.evaluate(()=>{llkSetTabNoHist('lainnya');renderNotifSettings();});
const sak=p.locator('#llkRem-absen .llk-switch');assert.equal(await sak.getAttribute('aria-checked'),'false');
const gp=async n=>{if(process.env.GAMBAR){await p.locator('#llkRem-absen').evaluate(e=>e.scrollIntoView({block:'center'}));await p.clock.runFor(6000);await p.waitForTimeout(1200);await p.screenshot({path:`${process.env.GAMBAR}/${nama}-pengaturan-${n}.png`});}};
await gp('1-mati');await sak.click();await p.clock.runFor(300);assert.equal(await p.evaluate(()=>localStorage.getItem('llk_rem_absen_sejak')),'2027-01-02');
assert.equal(await p.evaluate(()=>llkMissedSessions().length),0);assert.ok(await p.evaluate(()=>{const d=collectSettingsData();return d.llk_rem_absen==='1'&&d.llk_rem_absen_sejak==='2027-01-02';}));
await gp('2-nyala');await p.clock.runFor(10000);assert.equal(await ada(),0);await sak.click();assert.equal(await p.evaluate(()=>llkAbsenRemOn()),false);
await p.evaluate(()=>localStorage.setItem('llk_rem_absen_sejak','2026-12-25'));await sak.click();assert.equal(await p.evaluate(()=>localStorage.getItem('llk_rem_absen_sejak')),'2026-12-25');
// LLK dibuka lagi dengan pengingat menyala sejak 25 Des; cloud belum selesai → ditahan
await p.reload();await p.clock.runFor(2000);await login();await p.clock.runFor(10000);assert.equal(await ada(),0);
// Data terbaru (Eka sudah Izin di perangkat lain) masuk, baru muncul
await p.evaluate(()=>{attendance['2026-12-30']={Eka:'izin'};_cloudReadyToPush=true;scheduleCloudSync=function(){};});
await p.clock.runFor(3500);assert.equal(await ada(),1);
assert.equal(await baris(),4);const t=await p.locator('#missOverlay').innerText();assert.ok(!/Eka|Fajar/.test(t),t);assert.equal(await p.locator('.llk-miss-day').count(),2);
const gbr=async n=>{if(process.env.GAMBAR){await p.clock.runFor(1000);await p.screenshot({path:`${process.env.GAMBAR}/${nama}-${n}.png`});}};
await gbr('1-sebelum');
const awal=await absen();
await p.locator('.llk-miss-off').first().click();
let s=JSON.parse(await absen());assert.deepEqual(s[0]['2027-01-01'],{Alya:'off',Bima:'off',Citra:'off'});assert.equal(s[1]['2027-01-01_Alya'].prSiswa,'Hal. 12');assert.equal(s[1]['2027-01-01_Bima'].kind,'libur');
assert.deepEqual(s[0]['2026-12-30'],{Eka:'izin'});assert.equal(await p.evaluate(()=>llkLiburInfo('2027-01-01').label),'Libur');assert.equal(await baris(),1);
await gbr('2-sesudah');
// Urungkan → persis seperti semula
await p.getByText('Urungkan').click();assert.equal(await absen(),awal);assert.equal(await baris(),4);
// Data berubah saat jendela terbuka → daftar ikut
await p.evaluate(()=>{attendance['2026-12-30'].Dimas='izin';});await p.clock.runFor(2500);assert.equal(await baris(),3);
// Semua ditandai → tertutup lewat Selesai
await p.locator('.llk-miss-off').first().click();await p.locator('#missOverlay').getByText('Selesai',{exact:true}).click();assert.equal(await ada(),0);
assert.deepEqual(err,[]);console.log(nama,'LOLOS');await c.close();}
await b.close()})().catch(e=>{console.error('GAGAL',e);process.exit(1)});
