// Simulasi V1: web mendaftarkan pengingat les ke worker supaya absennya dicek sebelum bunyi (Bug 1, 28 Des 2026).
// Jalankan: "python3 -m http.server 8765" di root repo, lalu "node tests/v1-cek-absen.sim.cjs".
const {chromium,devices}=require('playwright');const assert=require('node:assert');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],timezoneId:'Asia/Jakarta'});
const kirim=[];let mati=false,n=0;
await c.route(/^https?:\/\/(?!localhost)/,r=>{const u=r.request().url();if(!u.includes('llk-onesignal-bridge'))return r.abort();
 const h={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};if(r.request().method()==='OPTIONS')return r.fulfill({status:200,headers:h});
 const x=JSON.parse(r.request().postData());kirim.push(x);
 if(x.action==='daftar')return mati?r.fulfill({status:503,headers:h,body:'{"error":"x"}'}):r.fulfill({status:200,headers:h,body:JSON.stringify({ok:true,ids:x.items.map(i=>i.id)})});
 return r.fulfill({status:200,headers:h,body:JSON.stringify({id:'00000000-0000-4000-8000-'+String(++n).padStart(12,'0')})});});
const p=await c.newPage();const err=[];p.on('pageerror',x=>err.push(x.message));
await p.clock.install({time:new Date('2026-12-28T10:00:00+07:00')});
await p.addInitScript(()=>{sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');
 const m=(name,day,time)=>({name,day,time,time2:'',instrument:'Vokal',payCycle:4,rate:1,startDate:'2026-10-01',extraDates:[],reschedules:[]});
 localStorage.setItem('rms4_s',JSON.stringify([m('Zhafira','Senin','16:30'),m('Budi','Selasa','15:00')]));localStorage.setItem('rms4_a','{}');});
await p.goto('http://localhost:8765/index.html');await p.clock.runFor(2000);
const sync=()=>p.evaluate(async()=>{window._oneSignalReady=true;currentUser={uid:'uji',getIdToken:async()=>'tok'};localStorage.setItem('llk_push_enabled','1');localStorage.setItem('llk_push_subscription_id','11111111-2222');
 const r=await llkSyncReminders({});return {jadwal:r.scheduled.length,tetap:r.kept.length,map:getPushIdMap()};});
const daftar=()=>kirim.filter(x=>x.action==='daftar');
// Server pemeriksa belum siap → pengingat tetap terjadwal, dicoba lagi nanti
mati=true;let r=await sync();assert.ok(r.jadwal>=2);assert.equal(daftar().length,1);assert.ok(!Object.values(r.map).some(v=>v.cek));
// Server siap → pengingat LAMA didaftarkan tanpa dijadwalkan ulang/dibatalkan
mati=false;const sebelum=kirim.length;r=await sync();assert.equal(r.jadwal,0);assert.equal(kirim.length,sebelum+1);
const it=daftar()[1].items;assert.deepEqual(it.map(x=>[x.key,x.time,x.at]),[['2026-12-28|Zhafira','16:30','2026-12-28T09:25:00.000Z'],['2026-12-29|Budi','15:00','2026-12-29T07:55:00.000Z']]);
assert.equal(it[0].id,r.map['2026-12-28|Zhafira'].id);assert.equal(r.map['2026-12-28|Zhafira'].cek,1);
// Sudah terdaftar → tidak dikirim berulang
await sync();assert.equal(daftar().length,2);
// Izin di HP yang sama → langsung dibatalkan seperti biasa
await p.evaluate(()=>{attendance['2026-12-28']={Zhafira:'izin'};});r=await sync();assert.ok(kirim.some(x=>x.action==='cancel'&&x.notificationId===it[0].id));assert.ok(!r.map['2026-12-28|Zhafira']);
// Jam berubah → pengingat baru, didaftarkan lagi
await p.evaluate(()=>{students.find(s=>s.name==='Budi').time='17:00';});await sync();assert.equal(daftar().length,3);assert.deepEqual(daftar()[2].items.map(x=>x.time),['17:00']);
assert.deepEqual(err,[]);console.log('LOLOS');await b.close()})().catch(e=>{console.error('GAGAL',e);process.exit(1)});
