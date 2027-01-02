// Simulasi (Playwright): halaman pertama untuk pengunjung baru (llk-awal.js).
// Jalankan: 'python3 -m http.server 8765' di root repo, lalu 'node tests/iklan-awal.sim.cjs'.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765, ORI='http://localhost:'+PORT;
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 const buka=async(w,url,init)=>{
  const ctx=await b.newContext({viewport:{width:w,height:800}}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const p=await ctx.newPage(); p.errs=[]; p.on('pageerror',e=>p.errs.push(e.message));
  if(init) await p.addInitScript(init); await p.goto(ORI+url); await p.waitForTimeout(500); return p; };
 for(const w of [320,360,768,1280]){
  const p=await buka(w,'/');
  ok(w+'px: tidak melebar',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  ok(w+'px: tombol coba terlihat tanpa menggulir',await p.evaluate(()=>{ const r=document.getElementById('lpLepas').getBoundingClientRect(); return r.top>=0&&r.bottom<=innerHeight; }));
  ok(w+'px: di tengah',await p.evaluate(()=>{ const r=document.querySelector('#llkPick .aw-top').getBoundingClientRect(); return Math.abs(r.left-(document.documentElement.clientWidth-r.right))<2; }));
  ok(w+'px: gambar termuat',await p.evaluate(()=>[...document.querySelectorAll('#llkPick img')].every(i=>i.complete&&i.naturalWidth>0)));
  ok(w+'px: tanpa error',p.errs.length===0,p.errs); await p.context().close();
 }
 // Harga di halaman pertama = harga di aplikasi
 let p=await buka(360,'/');
 const h=await p.evaluate(()=>{ const rp=n=>'Rp'+Number(n).toLocaleString('id-ID');
  return {tampil:[...document.querySelectorAll('#llkPick .aw-plan')].map(e=>e.innerText.replace(/\s+/g,' ')), tier:LLK_TIERS.map(t=>({n:t.name,b:rp(t.monthly.price),t:t.yearly?rp(t.yearly.price):'',max:isFinite(t.limit)?t.limit:0}))}; });
 ok('jumlah paket sama',h.tampil.length===h.tier.length,h);
 h.tier.forEach((t,i)=>{ const s=h.tampil[i]||''; ok('harga '+t.n,s.includes(t.n)&&s.includes(t.b+' /bulan')&&(t.t?s.includes(t.t+' /tahun'):!s.includes('/tahun'))&&(t.max?s.includes('Sampai '+t.max+' murid'):s.includes('tanpa batas')),[s,t]); });
 ok('LLK Lembaga tidak tampil',!/lembaga|guru mitra/i.test(await p.innerText('#llkPick')));
 ok('ajakan memilih paket di dekat harga',/^Coba gratis 31 hari dulu dan pilih paket dengan tepat\. Kalau ada kendala pembayaran, hubungi Bantuan\.$/.test(await p.innerText('#llkPick .aw-tip')));
 ok('nama LLK dijelaskan (untuk pencarian Google)',/LesLesanKu \(LLK\)/.test(await p.innerText('#llkPick .aw-lead'))&&/Apa itu LLK\?/.test(await p.innerText('#llkPick')));
 ok('data terstruktur sah & memuat LLK',await p.evaluate(()=>{ const d=[...document.querySelectorAll('script[type="application/ld+json"]')].map(s=>JSON.parse(s.textContent)); return ['WebSite','Organization','WebApplication'].every(t=>d.some(x=>x['@type']===t&&x.alternateName.includes('LLK'))); }));
 ok('tidak menulis uang tidak bisa kembali',!/dikembalikan|uang kembali/i.test(await p.evaluate(()=>document.getElementById('llkPick').textContent)));
 await p.context().close();
 // Tombol download: Universal = pasang dari browser, Play Store = tautan
 p=await buka(360,'/');
 ok('dua tombol download',await p.evaluate(()=>[...document.querySelectorAll('.aw-unduh>*')].map(e=>e.textContent.trim()).join('|')==='Download untuk Universal|Download untuk Play Store'&&document.getElementById('lpPlay').href==='https://play.google.com/store/apps/details?id=com.leslesanku.app'));
 await p.evaluate(()=>{ window.dipasang=0; window.tawarkan=()=>{ const e=new Event('beforeinstallprompt',{cancelable:true}); e.prompt=()=>{ dipasang++; return Promise.resolve({outcome:'accepted'}); }; dispatchEvent(e); }; tawarkan(); });
 await p.click('#lpPasang'); ok('Universal membuka tawaran pasang',await p.evaluate(()=>dipasang===1&&document.getElementById('lpPasangInfo').hidden));
 await p.click('#lpPasang'); await p.waitForTimeout(300); await p.evaluate(()=>tawarkan()); await p.waitForTimeout(1600); ok('tawaran yang terlambat tetap dipakai',await p.evaluate(()=>dipasang===2&&document.getElementById('lpPasangInfo').hidden));
 await p.click('#lpPasang'); await p.waitForTimeout(1700); ok('tanpa tawaran: langkah manual',await p.evaluate(()=>{ const i=document.getElementById('lpPasangInfo'); return !i.hidden&&/Instal/.test(i.textContent); }));
 await p.evaluate(()=>dispatchEvent(new Event('appinstalled'))); ok('sesudah terpasang diberi tahu',/sudah terpasang/.test(await p.innerText('#lpPasangInfo'))); ok('tombol download: tanpa error',p.errs.length===0,p.errs);
 await p.context().close();
 // Halaman untuk pencarian Google: harga sama, tidak melebar, tautan & gambar hidup
 p=await buka(360,'/aplikasi-guru-les.html'); const g=await p.evaluate(()=>({h:[...document.querySelectorAll('#harga li')].map(e=>e.innerText),lebar:document.documentElement.scrollWidth<=innerWidth,img:[...document.images].every(i=>i.complete&&i.naturalWidth>0)}));
 ok('halaman guru les: harga sama',g.h.length===h.tier.length&&h.tier.every((t,i)=>g.h[i].includes(t.n)&&g.h[i].includes(t.b+' /bulan')&&(t.max?g.h[i].includes('sampai '+t.max+' murid'):g.h[i].includes('tanpa batas'))),g);
 ok('halaman guru les: tidak melebar & gambar termuat',g.lebar&&g.img,g); await p.context().close();
 p=await buka(360,'/'); await p.click('.aw-link'); await p.waitForTimeout(1800); ok('Masuk → halaman login V1',!(await p.$('#llkPick'))); await p.context().close();
 // LLK Lembaga: pintu masuk hanya di browser yang pernah memakainya
 for(const [n,init,ada] of [['pengunjung baru',()=>{},false],['anggota lembaga',()=>localStorage.setItem('llk_v2_anggota','mitra'),true],['pernah di lembaga, lalu Guru Lepas',()=>{localStorage.setItem('llk_v2_anggota','lembaga');localStorage.setItem('llk_v2_choice','lepas');},true],['aplikasi Android',()=>{sessionStorage.setItem('llk_play_app','1');localStorage.setItem('llk_v2_anggota','lembaga');},false]]){
  p=await buka(360,'/',init); if(n!=='aplikasi Android') ok(n+': tombol lembaga di halaman pertama '+(ada?'ada':'tidak ada'),!!(await p.$('#lpLembagaku'))===ada);
  await p.goto(ORI+'/?v1=1'); await p.waitForTimeout(700);
  ok(n+': di layar login & menu Lainnya '+(ada?'ada':'tidak ada'),await p.evaluate(()=>{ hideLoginGate(); renderLainnya(); return [getComputedStyle(document.getElementById('loginGateV2')).display!=='none',document.getElementById('mainContent').innerText.includes('LLK Lembaga')]; }).then(r=>r.every(x=>x===ada)));
  // Ajakan memilih paket dengan tepat ada di semua tempat memilih paket (web), tidak di aplikasi Play
  ok(n+': ajakan di atas pilihan paket',await p.evaluate(()=>{ const cek=()=>{ const o=document.getElementById('upgradeOfferOverlay'), w=o.querySelector('.llk-plan-hint'), b=o.querySelector('.llk-plan-btn'); return w?(w.compareDocumentPosition(b)&4?'ada':'salah letak'):'tidak'; };
   llkOpenPricing(); const a=cek(); showUpgradeOffer(false); const c=cek(); closeUpgradeOffer(); return a===c?a:a+'/'+c; }).then(r=>r===(n==='aplikasi Android'?'tidak':'ada')));
  ok(n+': tanpa error',p.errs.length===0,p.errs); await p.context().close(); }
 // Ajakan mencoba gratis hanya bila masih masuk akal
 p=await buka(360,'/?v1=1');
 const h2=await p.evaluate(()=>{ const f=()=>{ const d=document.createElement('div'); d.innerHTML=planHintHtml(); return d.textContent; }, H=864e5, r=[f()];
  currentUser={uid:'u',email:'g@contoh.com'}; _subPaidActive=false; _subDates={trialEndsMs:Date.now()+9*H,subEndsMs:0,plan:''}; r.push(f()); _subDates.trialEndsMs=Date.now()-H; r.push(f()); _subPaidActive=true; _subDates.trialEndsMs=Date.now()+H; r.push(f()); return r; });
 ok('belum login: coba gratis 31 hari',/^Coba gratis 31 hari dulu/.test(h2[0]),h2); ok('masa coba berjalan: coba dulu',/masih berjalan/.test(h2[1]),h2);
 ok('masa coba habis / sudah berlangganan: tanpa ajakan gratis',[h2[2],h2[3]].every(x=>/^Pilih paket dengan tepat/.test(x)&&!/gratis/.test(x)),h2); await p.context().close();
 // Guru lama & aplikasi Android tidak melihat halaman ini
 p=await buka(360,'/',()=>localStorage.setItem('llk_v1_login','1')); ok('guru lama tidak terganggu',!(await p.$('#llkPick'))); await p.context().close();
 p=await buka(360,'/',()=>sessionStorage.setItem('llk_play_app','1')); ok('aplikasi Android tidak terganggu',!(await p.$('#llkPick'))); await p.context().close();
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})();
