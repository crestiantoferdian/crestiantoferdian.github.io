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
 for(const [id,re] of [['#lpLembaga',/\/v2\/\?mulai=lembaga/],['#lpMitra',/\/v2\/\?mulai=mitra/]]){
  await p.goto(ORI+'/'); await p.click(id); ok('tombol '+id,await p.waitForURL(re,{timeout:4000}).then(()=>true,()=>false),p.url()); }
 await p.context().close();
 p=await buka(360,'/'); await p.click('.aw-link'); await p.waitForTimeout(1800); ok('Masuk → halaman login V1',!(await p.$('#llkPick'))); await p.context().close();
 // Guru lama & aplikasi Android tidak melihat halaman ini
 p=await buka(360,'/',()=>localStorage.setItem('llk_v1_login','1')); ok('guru lama tidak terganggu',!(await p.$('#llkPick'))); await p.context().close();
 p=await buka(360,'/',()=>sessionStorage.setItem('llk_play_app','1')); ok('aplikasi Android tidak terganggu',!(await p.$('#llkPick'))); await p.context().close();
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})();
