/* LLK — halaman pertama leslesanku.com untuk pengunjung baru (dimuat index.html hanya bila window.llkPicking).
   Menjelaskan manfaat, harga, dan masa coba, lalu masuk ke V1 (Guru Lepas).
   LLK Lembaga (V2) disembunyikan sampai dirilis (lihat PROGRESS.md); hanya browser yang pernah memakainya melihat tombol "Buka lembagaku".
   Harga HARUS sama dengan LLK_TIERS di index.html & functions/plans.js (dicek tests/iklan-awal.sim.cjs).
   Tidak membaca data murid. */
(function(){
  if(!window.llkPicking) return;
  // Tombol "Download untuk Universal": memasang web LLK dari browser. Chrome/Edge mengirim tawaran pasang
  // sekali saja dan bisa sebelum halaman selesai dimuat, jadi disimpan sejak awal.
  var tawaran=null, siapPasang=null, terpasang=false;
  window.addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); tawaran=e; if(siapPasang) siapPasang(); });
  window.addEventListener('appinstalled',function(){ terpasang=true; tawaran=null; pesan('LLK sudah terpasang. Buka dari ikon LesLesanKu di perangkatmu.'); });
  function pesan(html){ var p=document.getElementById('lpPasangInfo'); if(p){ p.innerHTML=html; p.hidden=!html; } }
  function caraPasang(){
    var ua=navigator.userAgent, awal='Kalau LLK belum terpasang, ';
    if(/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1)) return awal+'ketuk tombol <b>Bagikan</b> di browser, lalu pilih <b>Tambahkan ke Layar Utama</b>.';
    if(/Android/i.test(ua)) return awal+'ketuk menu browser (titik tiga), lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.';
    if(/Chrome\//.test(ua)) return awal+'klik ikon pasang di ujung kanan kolom alamat, atau buka menu browser lalu pilih <b>Instal</b>.';
    if(/Macintosh/.test(ua)&&/Safari\//.test(ua)) return awal+'buka menu <b>File</b>, lalu pilih <b>Tambahkan ke Dock</b>.';
    return 'Browser ini belum bisa memasang LLK. Buka <b>leslesanku.com</b> di Chrome atau Edge, lalu klik tombol ini lagi.';
  }
  function pasang(){
    if(window.llkInAppBrowser&&window.llkInAppBrowser()){ llkShowOpenOutside('./'+location.search); return; }
    if(terpasang) return;
    if(!tawaran){ // tawaran bisa datang sedikit terlambat; sesudah 1,5 detik tampilkan langkah manual
      if(siapPasang) return;
      var t=setTimeout(function(){ siapPasang=null; pesan(caraPasang()); },1500);
      siapPasang=function(){ clearTimeout(t); siapPasang=null; pasang(); };
      return;
    }
    var e=tawaran; tawaran=null; pesan('');
    Promise.resolve(e.prompt()).catch(function(){ pesan(caraPasang()); });
  }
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
#llkPick .aw-unduh{display:flex;gap:10px;max-width:420px;margin-top:20px}
#llkPick .aw-unduh>*{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:9px;min-height:58px;padding:9px 10px;border:1.5px solid #2b2420;border-radius:14px;background:#fffcf7;color:#2b2420;text-align:left;text-decoration:none;cursor:pointer;line-height:1.2}
#llkPick .aw-unduh>*:hover{background:#f4ede2}
#llkPick .aw-unduh svg{width:30px;height:30px;flex:none}
#llkPick .aw-unduh small{display:block;font-size:.72rem;white-space:nowrap;color:#51473f}
#llkPick .aw-unduh b{display:block;font-size:1rem;font-weight:800;white-space:nowrap}
#llkPick .aw-info{margin-top:10px;padding:12px 14px;border:1px solid #e4d9c9;border-radius:14px;background:#fffcf7;color:#51473f;font-size:.92rem;max-width:420px}
#llkPick .aw-merek{line-height:1.5;margin-top:12px;font-size:.78rem}
@media(max-width:350px){#llkPick .aw-unduh>*{gap:7px;padding:9px 8px}#llkPick .aw-unduh svg{width:24px;height:24px}#llkPick .aw-unduh b{font-size:.92rem}}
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
    var gbr=function(kotak,isi){ return '<svg viewBox="'+kotak+'" aria-hidden="true">'+isi+'</svg>'; };
    var gbrChrome=gbr('0 0 256 256','<path fill="#fff" d="M128.003 199.216c39.335 0 71.221-31.888 71.221-71.223S167.338 56.77 128.003 56.77S56.78 88.658 56.78 127.993s31.887 71.223 71.222 71.223"/><path fill="#229342" d="M35.89 92.997Q27.92 79.192 17.154 64.02a127.98 127.98 0 0 0 110.857 191.981q17.671-24.785 23.996-35.74q12.148-21.042 31.423-60.251v-.015a63.993 63.993 0 0 1-110.857.017Q46.395 111.19 35.89 92.998"/><path fill="#fbc116" d="M128.008 255.996A127.97 127.97 0 0 0 256 127.997A128 128 0 0 0 238.837 64q-36.372-3.585-53.686-3.585q-19.632 0-57.152 3.585l-.014.01a63.99 63.99 0 0 1 55.444 31.987a63.99 63.99 0 0 1-.001 64.01z"/><path fill="#1a73e8" d="M128.003 178.677c27.984 0 50.669-22.685 50.669-50.67s-22.685-50.67-50.67-50.67c-27.983 0-50.669 22.686-50.669 50.67s22.686 50.67 50.67 50.67"/><path fill="#e33b2e" d="M128.003 64.004H238.84a127.973 127.973 0 0 0-221.685.015l55.419 95.99l.015.008a63.993 63.993 0 0 1 55.415-96.014z"/>');
    var gbrAndroid=gbr('0 0 256 150','<path fill="#3ddc84" d="M255.285 143.47c-.084-.524-.164-1.042-.251-1.56a128.1 128.1 0 0 0-12.794-38.288a128.8 128.8 0 0 0-23.45-31.86a129.2 129.2 0 0 0-22.713-18.005c.049-.08.09-.168.14-.25c2.582-4.461 5.172-8.917 7.755-13.38l7.576-13.068c1.818-3.126 3.632-6.26 5.438-9.386q.643-1.115 1.023-2.297a11.78 11.78 0 0 0-.36-8.188q-.32-.76-.743-1.472a11.7 11.7 0 0 0-4.08-4.064a11.85 11.85 0 0 0-5.005-1.61a12 12 0 0 0-2.218.02q-.912.094-1.814.33a11.74 11.74 0 0 0-7.154 5.467c-1.814 3.127-3.628 6.26-5.438 9.386l-7.576 13.069c-2.583 4.462-5.173 8.918-7.755 13.38c-.282.487-.567.973-.848 1.467q-.586-.237-1.172-.462c-14.24-5.43-29.688-8.4-45.836-8.4c-.442 0-.879 0-1.324.006c-14.357.143-28.152 2.64-41.022 7.12a119 119 0 0 0-4.42 1.642c-.262-.455-.532-.911-.79-1.367c-2.583-4.462-5.173-8.918-7.755-13.38l-7.576-13.07a3915 3915 0 0 1-5.439-9.386A11.74 11.74 0 0 0 48.5.048a11.7 11.7 0 0 0-5.01 1.612a11.7 11.7 0 0 0-4.077 4.063c-.281.474-.532.967-.742 1.473a11.8 11.8 0 0 0-.365 8.188c.259.786.594 1.554 1.023 2.296a3973 3973 0 0 1 5.439 9.386q3.793 6.535 7.58 13.069c2.582 4.462 5.168 8.918 7.75 13.38c.02.038.046.075.065.112A129 129 0 0 0 45.32 64.38a129.7 129.7 0 0 0-22.2 24.015a128 128 0 0 0-9.34 15.24a128.2 128.2 0 0 0-10.843 28.764a131 131 0 0 0-1.951 9.524c-.087.518-.167 1.042-.247 1.56A125 125 0 0 0 0 149.118h256q-.307-2.837-.734-5.636z"/><path fill="#202124" d="M194.59 113.712c5.122-3.41 5.867-11.3 1.661-17.62c-4.203-6.323-11.763-8.682-16.883-5.273c-5.122 3.41-5.868 11.3-1.662 17.621c4.203 6.322 11.764 8.682 16.883 5.272m-116.071-5.25c4.206-6.321 3.46-14.21-1.662-17.62c-5.123-3.41-12.68-1.05-16.886 5.27c-4.203 6.323-3.458 14.212 1.662 17.622c5.122 3.41 12.683 1.05 16.886-5.272"/>');
    el.innerHTML='<div class="aw aw-top"><img src="logo-leslesanku.png" alt="LLK, LesLesanKu"/><button class="aw-link" data-mulai>Masuk</button></div>'+
    '<main><div class="aw aw-hero"><div><h1>Absensi, progres, dan tagihan les dalam satu aplikasi</h1>'+
      '<p class="aw-lead">LesLesanKu (LLK) adalah aplikasi untuk guru les privat. Jadwal, catatan murid, dan pembayaran tersimpan rapi di HP dan laptopmu.</p>'+
      '<button class="aw-cta" id="lpLepas" data-mulai>Coba Gratis 31 Hari</button>'+
      '<p class="aw-note">Semua fitur terbuka, tanpa bayar apa pun. Cukup login dengan akun Google.</p>'+
      '<div class="aw-unduh"><button type="button" id="lpPasang">'+gbrChrome+'<span><small>Download untuk</small> <b>Universal</b></span></button>'+
      '<a id="lpPlay" href="https://play.google.com/store/apps/details?id=com.leslesanku.app" target="_blank" rel="noopener">'+gbrAndroid+'<span><small>Download untuk</small> <b>Play Store</b></span></a></div>'+
      '<p class="aw-info" id="lpPasangInfo" role="status" hidden></p>'+
      '<p class="aw-note">Universal bisa dipasang di Windows, Mac, HP, dan tablet lewat browser.</p></div>'+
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
      tanya('Apakah bisa dipakai untuk semua mata pelajaran?','Bisa. Matematika, Bahasa Inggris, Bahasa Arab, mengaji, musik, dan pelajaran lain bisa kamu tulis sendiri.')+
      '<button class="aw-cta" data-mulai style="margin-top:26px">Coba Gratis 31 Hari</button></section>'+
    (lama?'<section class="aw"><h2>LLK Lembaga</h2><div class="aw-org"><button id="lpLembagaku"><b>Buka lembagaku</b><span>Browser ini pernah masuk ke LLK Lembaga</span></button></div></section>':'')+'</main>'+
    '<footer class="aw aw-foot"><div class="aw-foot-in">Butuh bantuan? Tulis ke <a href="mailto:support@leslesanku.com">support@leslesanku.com</a><br><a href="aplikasi-guru-les.html">Tentang LLK, aplikasi guru les</a> · <a href="https://play.google.com/store/apps/details?id=com.leslesanku.app">LLK di Play Store</a> · <a href="https://www.youtube.com/@leslesanku">YouTube</a><br><a href="privacy-policy.html">Kebijakan Privasi</a> · © 2026 FerTune Studio<p class="aw-merek">Robot Android diproduksi ulang atau dimodifikasi dari karya yang dibuat dan dibagikan oleh Google dan digunakan sesuai persyaratan yang dijelaskan dalam <a href="https://creativecommons.org/licenses/by/3.0/">Lisensi Atribusi Creative Commons 3.0</a>.</p></div></footer>';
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
        try{ sessionStorage.setItem('llk_v1_tab','1'); sessionStorage.setItem('llk_v1_tab_at',Date.now()); localStorage.setItem('llk_v2_choice','lepas'); }catch(e){}
        try{ history.pushState({},''); }catch(e){} // tombol kembali di kartu login → halaman awal ini lagi (llkLoginBack di index.html)
        location.reload();
      });
    }; });
    document.getElementById('lpPasang').onclick=pasang;
    if(lama) document.getElementById('lpLembagaku').onclick=function(){ masuk('lembaga','v2/?dari=web',function(){ location.href='v2/'; }); };
  });
})();
