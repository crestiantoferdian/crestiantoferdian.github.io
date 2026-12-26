// Simulasi V1: Bug kumpulan ke-2 (26 Des 2026) — rekap hanya kalau ada yang Hadir, bagian "Akan datang", 1 progres Hadir terakhir.
// Jalankan: "python3 -m http.server 8765" di root repo, lalu "node tests/v1-kumpulan2.sim.cjs".
const {chromium,devices}=require('playwright');const assert=require('node:assert');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],timezoneId:'Asia/Jakarta'});
await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await c.newPage();const err=[];p.on('pageerror',x=>err.push(x.message));
await p.clock.install({time:new Date('2026-12-25T15:00:00+07:00')});
await p.addInitScript(()=>{sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');
 const m=(name,day,time)=>({name,day,time,time2:'',instrument:'Gitar',payCycle:4,rate:1,startDate:'2026-10-01',extraDates:[],reschedules:[]});
 localStorage.setItem('rms4_s',JSON.stringify([m('Budi','Jumat','16:00'),m('Ani','Jumat','17:00')]));
 localStorage.setItem('rms4_a',JSON.stringify({'2026-12-04':{Budi:'hadir'},'2026-12-11':{Budi:'hadir'},'2026-12-18':{Budi:'izin'},'2026-12-25':{Budi:'off',Ani:'off'},'2027-01-01':{Budi:'off'},'2027-01-08':{Budi:'izin'}}));
 localStorage.setItem('rms4_n',JSON.stringify({'2026-12-04_Budi':{progress:'Lagu lama'},'2026-12-11_Budi':{progress:'Kunci F'},'2026-12-18_Budi':{reason:'Sakit'},'2026-12-25_Budi':{reason:'Natal',kind:'libur'},'2027-01-01_Budi':{reason:'Tahun Baru',kind:'libur'},'2027-01-08_Budi':{reason:'Mudik'}}));});
await p.goto('http://localhost:8765/'+(process.env.P||'index.html'));await p.clock.runFor(2000);
const rekap=(att)=>p.evaluate(a=>{attendance['2026-12-25']=a;return llkDesiredReminders(new Date()).filter(x=>x.kind==='laporan').map(x=>x.key);},att);
assert.deepEqual(await rekap({Budi:'off',Ani:'off'}),[],'libur');
assert.deepEqual(await rekap({Budi:'izin',Ani:'alpa'}),[],'izin/alpa');
assert.deepEqual(await rekap({}),[],'belum diabsen');
assert.deepEqual(await rekap({Budi:'hadir',Ani:'izin'}),['2026-12-25|__laporan'],'1 hadir');
// Rekap yang telanjur dijadwalkan dibatalkan saat ditandai libur
const batal=await p.evaluate(async()=>{attendance['2026-12-25']={Budi:'off',Ani:'off'};const out=[];const asli=window.cancelReminderPush;window.cancelReminderPush=async(d,k)=>{out.push(d+'|'+k);popPushId(d+'|'+k);};
 window._oneSignalReady=true;currentUser={uid:'uji'};localStorage.setItem('llk_push_enabled','1');localStorage.setItem('llk_push_subscription_id','uji');setPushId('2026-12-25|__laporan','abc','s');await llkSyncReminders({});window.cancelReminderPush=asli;return out;});
assert.ok(batal.includes('2026-12-25|__laporan'),'rekap lama dibatalkan');
const prog=await p.evaluate(()=>llkLastProgEntries('Budi','2026-12-25',1).map(e=>e.dk+e.n.progress));assert.deepEqual(prog,['2026-12-11Kunci F']);
await p.evaluate(()=>{hideLoginGate();currentTab='siswa';renderStudentProfile('Budi','all');});await p.clock.runFor(1000);
const t=await p.locator('#mainContent').innerText();const i=t.search(/akan datang\n/i),j=t.search(/riwayat pertemuan/i);
assert.ok(i>0&&j>i,'urutan bagian');const up=t.slice(i,j),old=t.slice(j);
assert.ok(up.indexOf('Tahun Baru')<up.indexOf('Mudik')&&up.includes('Tahun Baru')&&up.includes('Izin'));assert.ok(!/Mudik|Tahun Baru/.test(old)&&old.includes('Sakit')&&old.includes('Natal'));
assert.match(t,/izin\n+1\n/i);
if(process.env.SHOT){await p.locator('.is-upcoming-off').first().scrollIntoViewIfNeeded();await p.screenshot({path:process.env.SHOT});}
await p.locator('.is-upcoming-off button').nth(1).click();await p.clock.runFor(500);
assert.ok(await p.evaluate(()=>!!document.querySelector('.open')),'tombol edit izin terbuka');
assert.deepEqual(err,[]);console.log('LOLOS');await b.close()})().catch(e=>{console.error('GAGAL',e);process.exit(1)});
