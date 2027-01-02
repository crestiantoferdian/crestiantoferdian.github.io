// Simulasi V1 (2 Jan 2027): Tambahan Kelas yang dipindah jam di HARI YANG SAMA tidak tampil/terkirim dobel.
// Jalankan: "python3 -m http.server 8765" di root repo, lalu "node tests/v1-tambahan-pindah-jam.sim.cjs".
const {chromium,devices}=require('playwright');const assert=require('node:assert');
(async()=>{const b=await chromium.launch();const c=await b.newContext({...devices['Pixel 7'],timezoneId:'Asia/Jakarta'});
await c.route(/^https?:\/\/(?!localhost)/,r=>r.abort());const p=await c.newPage();const err=[];p.on('pageerror',x=>err.push(x.message));
await p.clock.install({time:new Date('2027-01-02T21:31:00+07:00')});
await p.addInitScript(()=>{sessionStorage.setItem('llk_v1_tab','1');localStorage.setItem('llk_v2_choice','lepas');
 const m=(name,x)=>({name,day:'Senin',time:'10:00',time2:'10:45',instrument:'Gitar',phone:'0812',payCycle:8,rate:50000,payTiming:'belakang',startDate:'2026-10-01',extraDates:[],reschedules:[],...x});
 const ex=(id,t,t2,mv)=>({id,date:'2027-01-02',time:t,time2:t2,note:'Mengisi Liburan',movedTo:mv});
 localStorage.setItem('rms4_s',JSON.stringify([
  m('Ardiah',{initialSessions:6,extraDates:[ex('a','08:30','09:15',{date:'2027-01-02',time:'15:30',time2:'16:15'}),ex('b','09:15','10:00',{date:'2027-01-02',time:'16:15',time2:'17:00'})]}),
  m('LainHari',{extraDates:[ex('c','11:00','11:45',{date:'2027-01-03',time:'15:30',time2:'16:15'})]}),
  m('RutinJam',{day:'Sabtu',reschedules:[{day:'Sabtu',from:'2027-01-02',date:'2027-01-02',time:'18:00',time2:'18:45'}]}),
  m('RutinHari',{day:'Sabtu',reschedules:[{day:'Sabtu',from:'2027-01-02',date:'2027-01-03',time:'18:00',time2:'18:45'}]}),
  m('TanpaPindah',{extraDates:[ex('d','12:00','12:45')]})]));
 const h=k=>({[k]:'hadir'});
 localStorage.setItem('rms4_a',JSON.stringify({'2027-01-02':{...h('Ardiah_extra_a'),...h('Ardiah_extra_b'),...h('RutinJam'),...h('TanpaPindah_extra_d')},'2027-01-03':{...h('LainHari_extra_c'),...h('RutinHari')}}));
});
await p.goto('http://localhost:8765/'+(process.env.P||'index.html'));await p.clock.runFor(2000);
const h=await p.evaluate(()=>{const S='2027-01-02',M='2027-01-03';
 document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open'));
 attNotes[S+'_Ardiah_extra_a']={progress:'Belajar Meadow Minuet'};attNotes[S+'_Ardiah_extra_b']={progress:'Meadow Minuet'};
 const kirim=dk=>llkKirimRows(dk).rows.reduce((o,r)=>(o[r.s.name]=(o[r.s.name]||0)+1,o),{});
 paymentMode='session';
 const names=students.map(s=>s.name),due=computeIsDue(students[0]);
 selectAbsDate(S);const kartu=[...document.querySelectorAll('.s-item')].filter(x=>x.querySelector('.s-name').innerText.trim()==='Ardiah').map(x=>x.innerText.replace(/\s+/g,' '));
 const el=document.createElement('div');el.innerHTML=buildDateDetail(S);const kalender=el.querySelector('.date-detail-sub').textContent.replace(/\s+/g,' ').trim();
 trackPeriod='semua';
 return {kirimSab:kirim(S),kirimMin:kirim(M),sesi:Object.fromEntries(names.map(n=>[n,countSessions(n)])),tagihan:{total:due.total,isDue:due.isDue},total:calcTrackTotals(),kartu,kalender,
  rekap:document.getElementById('mainContent').innerText.replace(/\s+/g,' ').slice(0,300)};});
console.log(JSON.stringify(h,null,1));
if(process.env.FOTO)await p.screenshot({path:process.env.FOTO+'-absensi.png',fullPage:true});
if(process.env.FOTO){await p.evaluate(()=>{kirimSelectedDate=null;renderKirim();});await p.screenshot({path:process.env.FOTO+'-kirim.png',fullPage:true});}
if(process.env.LIHAT)process.exit(0);
assert.deepEqual(h.kirimSab,{Ardiah:2,RutinJam:1,TanpaPindah:1},'Kirim Sabtu tanpa dobel');
assert.deepEqual(h.kirimMin,{LainHari:1,RutinHari:1},'Kirim Minggu');
assert.deepEqual(h.sesi,{Ardiah:8,LainHari:1,RutinJam:1,RutinHari:1,TanpaPindah:1},'hitungan pertemuan');
assert.equal(h.tagihan.total,8);assert.equal(h.total.totalHadir,6);assert.equal(h.total.totalPenghasilan,300000);
assert.equal(h.kartu.length,4);
assert.equal(h.kartu.filter(t=>t.includes('Meadow Minuet')).length,2,'progres hanya di jam baru');
assert.equal(h.kartu.filter(t=>t.includes('Waktunya Bayar')).length,2);
assert.equal(h.kartu.filter(t=>t.includes('Diganti ke jam')).length,2);
assert.ok(h.kalender.startsWith('4 Hadir'),'kalender Track: '+h.kalender);assert.ok(h.rekap.includes('Hadir 4 '),'ringkasan Absensi');
// Hapus reschedule dari kartu jam baru: kembali ke jam asal, tetap 2 les
const u=await p.evaluate(()=>{students[0].extraDates.forEach((e,i)=>{openRescheduleModal('Ardiah','Senin',0,i,'2027-01-02','2027-01-02');clearReschedule();});
 return {k:llkKirimRows('2027-01-02').rows.filter(r=>r.s.name==='Ardiah').map(r=>r.s.time),n:countSessions('Ardiah')};});
assert.deepEqual(u,{k:['08:30','09:15'],n:8},'setelah reschedule dihapus');
assert.deepEqual(err,[]);console.log('LOLOS');await b.close()})().catch(e=>{console.error('GAGAL',e.message);process.exit(1)});
