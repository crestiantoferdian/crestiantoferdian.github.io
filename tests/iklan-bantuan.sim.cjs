// Simulasi (Playwright): menu Bantuan di Lainnya & kontak di layar langganan berakhir.
// Jalankan: 'python3 -m http.server 8765' di root repo, lalu 'node tests/iklan-bantuan.sim.cjs'.
const {chromium}=require('playwright');
const PORT=process.env.PORT||8765;
(async()=>{
 const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{}); let bad=0;
 const ok=(n,c,x)=>{ if(!c)bad++; console.log((c?'✓ ':'✗ ')+n+(c||x===undefined?'':' → '+JSON.stringify(x))); };
 const ctx=await b.newContext({viewport:{width:360,height:740},permissions:['clipboard-read','clipboard-write']}); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
 const p=await ctx.newPage(), errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:'+PORT+'/?v1=1'); await p.waitForTimeout(1200);
 await p.evaluate(()=>{ hideLoginGate(); document.querySelectorAll('.overlay.open').forEach(x=>x.classList.remove('open')); currentUser={uid:'u',email:'guru@contoh.com'}; });
 await p.click('#tab-lainnya'); await p.waitForTimeout(500);
 await p.click('.menu-item:has-text("Bantuan")'); await p.waitForTimeout(800);
 const h=decodeURIComponent(await p.getAttribute('#bantuanEmail','href'));
 ok('email ke support@ dengan akun & perangkat',h.startsWith('mailto:support@leslesanku.com?subject=Bantuan LesLesanKu')&&h.includes('guru@contoh.com')&&h.includes('Mozilla'),h);
 await p.click('#bantuanSalin'); await p.waitForTimeout(200); ok('alamat tersalin',await p.evaluate(()=>navigator.clipboard.readText())==='support@leslesanku.com');
 ok('tidak melebar',await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(process.env.SHOT) await p.screenshot({path:process.env.SHOT+'/bantuan.png'});
 await p.click('.hist-back'); await p.waitForTimeout(300); ok('Kembali → Lainnya',(await p.innerText('#mainContent')).includes('Pengaturan & manajemen data'));
 await p.click('.menu-item:has-text("Bantuan")'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(400); ok('tombol Back HP → Lainnya',(await p.innerText('#mainContent')).includes('Pengaturan & manajemen data'));
 await p.evaluate(()=>{ document.getElementById('paywallOverlay').style.display='flex'; document.querySelector('#paywallOverlay a[href^="mailto:support@"]').scrollIntoView(); });
 ok('kontak di layar langganan berakhir',await p.isVisible('#paywallOverlay a[href^="mailto:support@leslesanku.com"]'));
 ok('tanpa error',errs.length===0,errs);
 await b.close(); console.log(bad?bad+' GAGAL':'SEMUA LULUS'); process.exit(bad?1:0);
})();
