/* LLK — halaman pertama leslesanku.com untuk pengunjung baru (dimuat index.html hanya bila window.llkPicking).
   Menjelaskan manfaat, harga, dan masa coba, lalu masuk ke V1 (Guru Lepas).
   LLK Lembaga (V2) disembunyikan sampai dirilis (lihat PROGRESS.md); hanya browser yang pernah memakainya melihat tombol "Buka lembagaku".
   Harga HARUS sama dengan LLK_TIERS di index.html & functions/plans.js (dicek tests/iklan-awal.sim.cjs).
   Tidak membaca data murid. */
(function(){
  if(!window.llkPicking) return;
  var st=document.createElement('style');
  st.textContent=`
html.llk-pick body>*:not(#llkPick){display:none!important}
html.llk-pick,html.llk-pick body{background:#f6f1e9!important;height:auto!important;overflow:auto!important;padding:0!important;margin:0!important}
#llkPick{font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2420;line-height:1.55;font-size:1rem}
#llkPick *{box-sizing:border-box}
#llkPick .aw{max-width:1040px;margin:0 auto;padding:0 20px}
#llkPick h1,#llkPick h2{font-family:"Fraunces","Iowan Old Style",Georgia,serif;font-weight:600;letter-spacing:-.01em;line-height:1.15;text-wrap:balance;margin:0}
#llkPick h1{font-size:clamp(2rem,8.4vw,3.2rem)}
#llkPick h2{font-size:clamp(1.5rem,5.6vw,2.1rem);margin-bottom:18px}
#llkPick p{margin:0}
#llkPick button,#llkPick a{font-family:inherit}
#llkPick .aw-top{display:flex;align-items:center;justify-content:space-between;padding-top:14px;padding-bottom:14px}
#llkPick .aw-top img{width:132px;height:auto;display:block}
#llkPick .aw-link{background:none;border:0;color:#a8372a;font-weight:700;font-size:.95rem;padding:12px 4px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
#llkPick .aw-hero{padding-top:14px;padding-bottom:8px}
#llkPick .aw-lead{color:#51473f;font-size:1.05rem;margin:14px 0 22px;max-width:34em}
#llkPick .aw-cta{display:block;width:100%;max-width:360px;min-height:56px;border:0;border-radius:14px;background:#a8372a;color:#fff;font-weight:800;font-size:1.08rem;padding:14px 20px;cursor:pointer}
#llkPick .aw-cta:hover{background:#8f2d22}
#llkPick button:focus-visible,#llkPick a:focus-visible{outline:3px solid #2f5a8a;outline-offset:3px}
#llkPick .aw-note{color:#6f6459;font-size:.88rem;margin-top:10px}
#llkPick .aw-shots{display:flex;gap:12px;margin:26px 0 0;justify-content:center}
#llkPick .aw-shots img{width:50%;max-width:250px;height:auto;border-radius:18px;border:1px solid #e4d9c9;box-shadow:0 10px 28px rgba(43,36,32,.12);display:block}
#llkPick section.aw{padding-top:52px}
#llkPick .aw-list{list-style:none;margin:0;padding:0;display:grid;gap:0 36px}
#llkPick .aw-list li{padding:14px 0;border-top:1px solid #e4d9c9}
#llkPick .aw-list b{display:block;font-size:1.02rem}
#llkPick .aw-list span{color:#51473f;font-size:.95rem}
#llkPick .aw-plans{border:1px solid #e4d9c9;border-radius:18px;background:#fffcf7;overflow:hidden}
#llkPick .aw-plan{display:flex;justify-content:space-between;align-items:baseline;gap:14px;padding:16px 18px}
#llkPick .aw-plan+.aw-plan{border-top:1px solid #e4d9c9}
#llkPick .aw-plan b{display:block;font-size:1.02rem}
#llkPick .aw-plan small{color:#6f6459;font-size:.88rem}
#llkPick .aw-plan div:last-child{text-align:right;white-space:nowrap}
#llkPick .aw-price{font-weight:800;font-size:1.08rem;font-variant-numeric:tabular-nums}
#llkPick .aw-tip{margin-top:14px;padding:12px 14px;border:1px solid #e4d9c9;border-radius:14px;background:#fffcf7;color:#51473f;font-size:.92rem}
#llkPick .aw-tip a{color:#a8372a;font-weight:700}
#llkPick details{border-top:1px solid #e4d9c9;padding:4px 0}
#llkPick details:last-of-type{border-bottom:1px solid #e4d9c9}
#llkPick summary{cursor:pointer;font-weight:700;padding:13px 0}
#llkPick details p{color:#51473f;font-size:.95rem;padding:0 0 14px;max-width:40em}
#llkPick .aw-org{display:grid;gap:10px;margin-top:14px}
#llkPick .aw-org button{text-align:left;background:#fffcf7;border:1px solid #e4d9c9;border-radius:14px;padding:14px 16px;color:#2b2420;cursor:pointer;min-height:60px}
#llkPick .aw-org button:hover{border-color:#a8372a}
#llkPick .aw-org b{display:block;font-size:.98rem}#llkPick .aw-org span{color:#6f6459;font-size:.88rem}
#llkPick .aw-foot-in{border-top:1px solid #e4d9c9;padding:22px 0 0}
#llkPick .aw-foot{padding-top:48px;padding-bottom:36px;color:#6f6459;font-size:.86rem;line-height:1.9}
#llkPick .aw-foot a{color:#51473f}
@media(min-width:800px){
#llkPick .aw-hero{display:grid;grid-template-columns:1.05fr 1fr;gap:40px;align-items:center;padding-top:28px}
#llkPick .aw-shots{margin:0}
#llkPick .aw-list{grid-template-columns:1fr 1fr}
#llkPick .aw-org{grid-template-columns:1fr 1fr}
}`;
  document.head.appendChild(st);
  document.addEventListener('DOMContentLoaded',function(){
    var el=document.createElement('div'); el.id='llkPick';
    var lama=!!(window.llkPernahLembaga&&window.llkPernahLembaga());
    var plan=function(nama,isi,harga,tahun){ return '<div class="aw-plan"><div><b>'+nama+'</b><small>'+isi+'</small></div><div><span class="aw-price">'+harga+'</span><small> /bulan</small>'+(tahun?'<br><small>'+tahun+' /tahun</small>':'')+'</div></div>'; };
    var poin=function(j,d){ return '<li><b>'+j+'</b><span>'+d+'</span></li>'; };
    var tanya=function(q,a){ return '<details><summary>'+q+'</summary><p>'+a+'</p></details>'; };
    el.innerHTML='<div class="aw aw-top"><img src="logo-leslesanku.png" alt="LLK, LesLesanKu"/><button class="aw-link" data-mulai>Masuk</button></div>'+
    '<main><div class="aw aw-hero"><div><h1>Absensi, progres, dan tagihan les dalam satu aplikasi</h1>'+
      '<p class="aw-lead">LesLesanKu (LLK) adalah aplikasi untuk guru les privat. Jadwal, catatan murid, dan pembayaran tersimpan rapi di HP dan laptopmu.</p>'+
      '<button class="aw-cta" id="lpLepas" data-mulai>Coba Gratis 31 Hari</button>'+
      '<p class="aw-note">Semua fitur terbuka, tanpa bayar apa pun. Cukup login dengan akun Google.</p></div>'+
      '<div class="aw-shots"><img src="screenshots/awal-absensi.webp" width="540" height="1052" alt="Halaman absensi: daftar murid hari ini dengan tanda hadir dan catatan progres"/><img src="screenshots/awal-pembayaran.webp" width="540" height="1052" alt="Halaman pembayaran: murid yang perlu bayar dengan tombol Tagih dan Sudah Bayar"/></div></div>'+
    '<section class="aw"><h2>Yang bisa kamu kerjakan</h2><ul class="aw-list">'+
      poin('Absen sekali ketuk','Hadir, izin, atau alpa. Daftar murid muncul sesuai jadwal hari itu.')+
      poin('Kirim progres ke orang tua','Tulis catatan setelah les, lalu kirim lewat WhatsApp.')+
      poin('Tagihan dihitung otomatis','LLK memberi tahu siapa yang waktunya bayar dan menyiapkan invoice.')+
      poin('Pengingat sebelum les','Notifikasi muncul sebelum jam mengajar.')+
      poin('Lihat pemasukan bulan ini','Rekap kehadiran dan perkiraan penghasilan langsung terhitung.')+
      poin('Data ikut akunmu','Ganti HP atau buka di laptop, cukup login dengan akun yang sama.')+
    '</ul></section>'+
    '<section class="aw"><h2>Harga setelah masa coba</h2><div class="aw-plans">'+
      plan('Pro Basic','Sampai 10 murid aktif','Rp35.000','')+
      plan('Pro Up','Sampai 40 murid aktif','Rp75.000','Rp700.000')+
      plan('Pro Unlimited','Murid tanpa batas','Rp100.000','Rp1.000.000')+
      '</div><p class="aw-note">Fitur semua paket sama. Yang berbeda hanya jumlah murid aktif.</p><p class="aw-tip">Coba gratis 31 hari dulu dan pilih paket dengan tepat. Kalau ada kendala pembayaran, hubungi <a href="mailto:support@leslesanku.com?subject=Bantuan%20LesLesanKu">Bantuan</a>.</p></section>'+
    '<section class="aw"><h2>Pertanyaan yang sering muncul</h2>'+
      tanya('Apa itu LLK?','LLK adalah singkatan dari LesLesanKu, dibaca "Les Lesan Ku". Aplikasi ini membantu guru les mencatat jadwal, absensi, progres murid, dan pembayaran. Alamat resminya leslesanku.com.')+
      tanya('Apakah saya langsung ditagih setelah 31 hari?','Tidak. Kamu memilih sendiri mau lanjut atau tidak. Pembayaran di website tidak diperpanjang otomatis.')+
      tanya('Bagaimana cara membayarnya?','Lewat QRIS, GoPay, atau transfer Virtual Account.')+
      tanya('Kalau berhenti, apakah data murid hilang?','Tidak. Datamu tetap tersimpan di akunmu dan bisa dibuka lagi saat berlangganan. Kamu juga bisa menghapusnya kapan saja.')+
      tanya('Apakah bisa dipakai untuk semua mata pelajaran?','Bisa. Musik, bahasa, matematika, dan pelajaran lain bisa kamu tulis sendiri.')+
      '<button class="aw-cta" data-mulai style="margin-top:26px">Coba Gratis 31 Hari</button></section>'+
    (lama?'<section class="aw"><h2>LLK Lembaga</h2><div class="aw-org"><button id="lpLembagaku"><b>Buka lembagaku</b><span>Browser ini pernah masuk ke LLK Lembaga</span></button></div></section>':'')+'</main>'+
    '<footer class="aw aw-foot"><div class="aw-foot-in">Butuh bantuan? Tulis ke <a href="mailto:support@leslesanku.com">support@leslesanku.com</a><br><a href="aplikasi-guru-les.html">Tentang LLK, aplikasi guru les</a> · <a href="https://play.google.com/store/apps/details?id=com.leslesanku.app">LLK di Play Store</a> · <a href="https://www.youtube.com/@leslesanku">YouTube</a><br><a href="privacy-policy.html">Kebijakan Privasi</a> · © 2026 FerTune Studio</div></footer>';
    document.body.insertBefore(el,document.body.firstChild);
    // Dibuka dari dalam Instagram/Facebook/TikTok: login Google ditolak di sana → arahkan ke Chrome/Safari dulu (llk-luar.js).
    // Parameter iklan (fbclid, utm) ikut dibawa supaya asal pengunjung tetap terbaca.
    function masuk(peran,alamat,go){
      if(window.llkInAppBrowser&&window.llkInAppBrowser()){
        var q=location.search.replace(/^\?/,''); llkShowOpenOutside(alamat+(q?'&'+q:''));
        try{ if(window.fbq) fbq('trackCustom','PilihPeran',{peran:peran}); }catch(e){}
        return;
      }
      llkPxGo(peran,go);
    }
    el.querySelectorAll('[data-mulai]').forEach(function(b){ b.onclick=function(){
      masuk('lepas','./?v1=1',function(){
        try{ sessionStorage.setItem('llk_v1_tab','1'); localStorage.setItem('llk_v2_choice','lepas'); }catch(e){}
        location.reload();
      });
    }; });
    if(lama) document.getElementById('lpLembagaku').onclick=function(){ masuk('lembaga','v2/?dari=web',function(){ location.href='v2/'; }); };
  });
})();
