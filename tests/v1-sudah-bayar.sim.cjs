// Simulasi V1 (Playwright): tombol "Sudah Bayar" & letak "Pembayaran Custom" di kartu Pembayaran.
// Jalankan: dari root repo 'python3 -m http.server 8765' lalu 'node tests/v1-sudah-bayar.sim.cjs'.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(x!==undefined?' → '+JSON.stringify(x):'')); };
 const mk=(name,o={})=>Object.assign({name,day:'Sabtu',time:'16:00',time2:'16:45',instrument:'Piano',payCycle:4,rate:75000,payTiming:'belakang',startDate:'2026-01-05',phone:'0812',extraDates:[],reschedules:[]},o);
 const S=[mk('Alea'),mk('Bernadetta Christabella Wijayakusuma',{day2:'Rabu',time2a:'15:00',time2b:'15:45'}),mk('Dodo',{payTiming:'depan'}),mk('Budi')];
 const A={}; ['2026-11-21','2026-11-28','2026-12-05','2026-12-12'].forEach(d=>{A[d]={Alea:'hadir','Bernadetta Christabella Wijayakusuma':'hadir'};}); A['2026-12-19']={Alea:'hadir',Budi:'hadir'};
 for(const w of [360,412,1280]) for(const mode of ['session','monthly']){
  const ctx=await b.newContext({viewport:{width:w,height:900},deviceScaleFactor:2}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-31T10:00:00'));
  await p.addInitScript(([S,A,mode])=>{ localStorage.clear(); sessionStorage.setItem('llk_v1_tab','1'); localStorage.setItem('llk_v2_choice','lepas'); localStorage.setItem('llk_tutorial_add_student_done','1'); localStorage.setItem('llk_payment_mode',mode); localStorage.setItem('rms4_s',JSON.stringify(S)); localStorage.setItem('rms4_a',JSON.stringify(A)); },[S,A,mode]);
  await p.goto('http://localhost:'+PORT+'/index.html'); await p.waitForTimeout(1500);
  await p.evaluate(A=>{document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open'));window.requireLoginOrBlock=()=>true;if(!countSessions('Alea')){Object.assign(att,A);}},A);
  await p.click('#tab-siswa'); await p.click('.llk-sm-btn.bayar'); await p.waitForTimeout(900);
  const T=w+' '+mode+': ', card=n=>p.locator('.siswa-card:has-text("'+n+'")');
  if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/bayar-'+w+'-'+mode+'.png'});
  ok(T+'tidak melebar',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('.siswa-card')].every(c=>c.scrollWidth<=c.clientWidth+1)));
  const cb=await card('Alea').boundingBox(), t=await card('Alea').locator('.llk-custom-top').boundingBox();
  ok(T+'Custom di kanan atas',t.y-cb.y<25&&cb.x+cb.width-t.x-t.width<25);
  await card('Alea').locator('.llk-custom-top').click(); await p.waitForTimeout(300);
  ok(T+'Custom membuka pilihan, bukan profil',await p.evaluate(()=>!!document.getElementById('customPayOverlay')&&window._profileName!=='Alea')); await p.evaluate(()=>closeCustomPay()); await p.waitForTimeout(300);
  const snap=()=>p.evaluate(()=>JSON.stringify(students));
  const awal=await snap();
  await card('Alea').locator('text=Sudah Bayar').click(); await p.waitForTimeout(400);
  if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/tanya-'+w+'-'+mode+'.png'});
  ok(T+'tanya dulu',true,await p.innerText('#genericConfirmMsg'));
  await p.evaluate(()=>cancelGenericConfirm()); await p.waitForTimeout(200); ok(T+'Batal → data tetap',await snap()===awal);
  // Hasilnya harus sama dengan jalur Pembayaran Custom → Simpan
  const inti=()=>p.evaluate(()=>{const s=students.find(x=>x.name==='Alea');return JSON.stringify([s.lastPaidAt,s.prepaidThrough,s.monthlyPaidThru,s.paidThruDate,s.invoices.map(i=>[i.total,!!i.paidAt,!!i.voidAt,i.items.map(x=>x.date)]),computeIsDue(s).isDue]);});
  for(const lama of [false,true]){
   const siap=()=>p.evaluate(([a,lama])=>{students=JSON.parse(a);if(lama){const s=students.find(x=>x.name==='Alea');const i=buildInvoiceDraft(s);i.items=i.items.slice(0,1);i.total=i.rate||75000;s.invoices=[i];}render();},[awal,lama]);
   await siap(); await card('Alea').locator('.llk-custom-top').click(); await p.click('#cpSave'); await p.waitForTimeout(500); await p.evaluate(()=>cancelGenericConfirm()); const x=await inti();
   await siap(); await card('Alea').locator('text=Sudah Bayar').click(); await p.click('#genericConfirmYesBtn'); await p.waitForTimeout(600); const y=await inti();
   ok(T+'lunas = jalur Custom'+(lama?' (ada invoice lama beda jumlah)':''),x===y,y);
   // Bulanan: tunggakan November lunas dulu, Desember memang masih ditagih
   ok(T+'status setelah bayar',mode==='monthly'?y.includes('"2026-11"')&&y.endsWith('true]'):y.endsWith('false]'));
   ok(T+'ditawari kirim kuitansi',(await p.innerText('#genericConfirmTitle')).includes('Kirim Kuitansi')); await p.evaluate(()=>cancelGenericConfirm());
  }
  ok(T+'tanpa error',!errs.length,errs); await ctx.close();
 }
 console.log(bad?'GAGAL '+bad:'SEMUA LOLOS'); await b.close(); process.exit(bad?1:0);
})().catch(e=>{console.error('X',e.message.slice(0,900));process.exit(1)});
