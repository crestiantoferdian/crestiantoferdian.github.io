// Simulasi V1 (2 Jan 2027): pengingat "kirim progres" hanya untuk siswa Hadir yang belum dikirimi.
// Jalankan: "python3 -m http.server 8765" di root repo, lalu "node tests/v1-progres-izin.sim.cjs".
const {chromium,devices}=require('playwright');const assert=require('node:assert');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],timezoneId:'Asia/Jakarta'});
await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await c.newPage();const err=[];p.on('pageerror',x=>err.push(x.message));
await p.clock.install({time:new Date('2027-01-02T18:00:00+07:00')});
await p.addInitScript(()=>{sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');
 const m=(name,time,x)=>({name,day:'Sabtu',time,time2:'',instrument:'Piano',phone:'0812',payCycle:4,rate:1,startDate:'2026-10-01',extraDates:[],reschedules:[],...x});
 localStorage.setItem('rms4_s',JSON.stringify([m('AryaSaka','09:15'),m('Soraya','08:30'),m('Gayatri','10:45'),m('Devadana','11:30'),m('Acis','10:00'),m('Libur','12:00'),
  m('TanpaWA','13:00',{phone:''}),m('PindahJam','08:30',{reschedules:[{date:'2027-01-02',day:'Sabtu',time:'15:30',time2:'16:15'}]}),
  m('PindahHari','14:00',{reschedules:[{date:'2027-01-04',day:'Senin',time:'15:30',time2:'16:15',from:'2027-01-02'}]})]));
 localStorage.setItem('rms4_a','{}');});
await p.goto('http://localhost:8765/'+(process.env.P||'index.html'));await p.clock.runFor(2000);
const D='2027-01-02';
const uji=(att,sent)=>p.evaluate(([a,s,D])=>{attendance[D]=a;Object.keys(localStorage).filter(k=>k.startsWith('sheet_sent_')).forEach(k=>localStorage.removeItem(k));
 (s||[]).forEach(n=>localStorage.setItem('sheet_sent_'+D+'_'+n,'1'));
 return llkDesiredReminders(new Date()).filter(x=>x.kind==='progres').map(x=>x.key.slice(0,10)+' '+x.title);},[att,sent,D]);
const izin={AryaSaka:'izin',Soraya:'izin',Devadana:'alpa',Libur:'off'};
console.log('hasil kasus foto:',await uji({...izin,Gayatri:'hadir'}));
assert.deepEqual(await uji({...izin,Gayatri:'hadir'}),[D+' 📝 Gayatri · kirim progres'],'hanya yang hadir');
assert.deepEqual(await uji(izin),[],'tidak ada yang hadir');
assert.deepEqual(await uji({}),[],'belum diabsen');
assert.deepEqual(await uji({...izin,Gayatri:'hadir'},['Gayatri']),[],'sudah dikirim');
assert.deepEqual(await uji({...izin,TanpaWA:'hadir'}),[],'tanpa kontak');
assert.deepEqual(await uji({...izin,Gayatri:'hadir',PindahJam:'hadir',Acis:'hadir'}),[D+' 📝 Gayatri, Acis +1 lagi · kirim progres'],'pindah jam dihitung sekali');
assert.deepEqual(await uji({...izin,Gayatri:'hadir',Acis:'hadir'},['Gayatri']),[D+' 📝 Acis · kirim progres'],'yang sudah dikirim keluar');
// Pengingat lama yang telanjur dititipkan dibatalkan saat semua ternyata izin
const batal=await p.evaluate(async([a,D])=>{attendance[D]=a;const out=[];window.cancelReminderPush=async(d,k)=>{out.push(d+'|'+k);popPushId(d+'|'+k);};window.scheduleReminderPush=async()=>true;
 window._oneSignalReady=true;currentUser={uid:'uji'};localStorage.setItem('llk_push_enabled','1');localStorage.setItem('llk_push_subscription_id','uji');setPushId(D+'|__progres','abc','s');await llkSyncReminders({});return out;},[izin,D]);
assert.ok(batal.includes(D+'|__progres'),'pengingat lama dibatalkan');
assert.deepEqual(err,[]);console.log('LOLOS');await b.close()})().catch(e=>{console.error('GAGAL',e.message);process.exit(1)});
