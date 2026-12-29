/* LLK — petunjuk "Buka di Chrome / Safari".
   Google menolak login di browser bawaan aplikasi lain (Instagram, Facebook, TikTok, …), padahal
   tautan iklan terbuka di sana. Berkas ini mengenali browser seperti itu lalu menampilkan petunjuk.
   Dipasang di <head> V1 (index.html) dan V2 (v2/index.html). Berdiri sendiri, TIDAK membaca data murid.
     llkInAppBrowser()      → nama aplikasinya ('Instagram', …, 'aplikasi ini') atau '' kalau browser biasa
     llkShowOpenOutside(u)  → tampilkan petunjuk; u = alamat yang harus dibuka di Chrome/Safari
   Android: tombol membuka Chrome lewat alamat intent://. iPhone: Instagram memblokir tombol semacam
   itu, jadi yang tersedia tombol salin alamat + langkah lewat menu titik tiga. */
(function(){
  if(window.llkShowOpenOutside) return;
  var ua=navigator.userAgent||'';
  function native(){ // aplikasi LLK sendiri (Capacitor / Play Store) punya cara login sendiri
    try{ return !!(window.LLKNative&&window.LLKNative.isNative)||sessionStorage.getItem('llk_play_app')==='1'; }catch(e){ return false; }
  }
  window.llkInAppBrowser=function(){
    if(native()) return '';
    if(/Barcelona/i.test(ua)) return 'Threads';
    if(/Instagram/i.test(ua)) return 'Instagram';
    if(/FB_IAB|FBAN|FBAV|FBIOS/i.test(ua)) return 'Facebook';
    if(/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)) return 'TikTok';
    if(/\bLine\/\d/i.test(ua)) return 'LINE';
    if(/Snapchat|LinkedInApp|MicroMessenger|Twitter(Android| for)/i.test(ua)) return 'aplikasi ini';
    // WebView Android tanpa nama: "; wv)" di UA, atau Chrome tanpa token Safari
    if(/; ?wv\)/i.test(ua)||(/\bChrome\/[\d.]+\b/.test(ua)&&!/Safari\//.test(ua))) return 'aplikasi ini';
    return '';
  };
  function chromeIntent(u){
    return 'intent://'+u.replace(/^https?:\/\//,'').replace(/#.*$/,'')+'#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.android.chrome;end';
  }
  function copy(text,cb){
    function manual(){
      var i=document.getElementById('llkLuarUrl'), ok=false;
      try{ i.focus(); i.select(); i.setSelectionRange(0,9999); ok=document.execCommand('copy'); }catch(e){}
      cb(ok);
    }
    try{ if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(text).then(function(){ cb(true); },manual); return; } }catch(e){}
    manual();
  }
  var CSS='#llkLuar{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:flex-end;justify-content:center;background:rgba(43,36,32,.55);font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",sans-serif;color:#2b2420}'+
    'html.llk-pick body>#llkLuar{display:flex!important}'+
    '#llkLuar *{box-sizing:border-box}'+
    '#llkLuar .lu-card{background:#fffcf7;border-radius:22px 22px 0 0;width:100%;max-width:480px;max-height:92vh;overflow-y:auto;padding:24px 20px calc(20px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.25)}'+
    '#llkLuar h2{font-size:1.2rem;font-weight:800;line-height:1.3;margin:0 0 8px}'+
    '#llkLuar p{font-size:.92rem;line-height:1.55;color:#51473f;margin:0 0 16px}'+
    '#llkLuar .lu-btn{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;border:0;border-radius:14px;background:#a8372a;color:#fff;font:inherit;font-weight:800;font-size:1rem;text-decoration:none;cursor:pointer;padding:12px 16px}'+
    '#llkLuar .lu-btn.lu-2{background:#fff;color:#2b2420;border:1.5px solid #2b2420;margin-top:10px}'+
    '#llkLuar .lu-sub{font-size:.9rem;font-weight:800;margin:20px 0 6px}'+
    '#llkLuar ol{margin:0;padding-left:22px;font-size:.92rem;line-height:1.7;color:#51473f}#llkLuar ol b{color:#2b2420}'+
    '#llkLuar input{width:100%;margin-top:12px;border:1px solid #e4d9c9;border-radius:12px;background:#f4ede2;color:#51473f;font:inherit;font-size:.86rem;padding:11px 12px}'+
    '#llkLuar .lu-x{display:block;margin:14px auto 0;background:none;border:0;color:#6f6459;font:inherit;font-size:.88rem;font-weight:600;text-decoration:underline;text-underline-offset:3px;padding:10px 14px;cursor:pointer}';
  window.llkShowOpenOutside=function(url){
    var old=document.getElementById('llkLuar'); if(old) old.remove();
    if(!document.getElementById('llkLuarCss')){ var st=document.createElement('style'); st.id='llkLuarCss'; st.textContent=CSS; document.head.appendChild(st); }
    url=new URL(url||location.href,location.href).href;
    var app=window.llkInAppBrowser()||'aplikasi ini', android=/Android/i.test(ua), br=android?'Chrome':'Safari';
    var el=document.createElement('div'); el.id='llkLuar'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-labelledby','llkLuarT');
    el.innerHTML='<div class="lu-card"><h2 id="llkLuarT">Satu langkah lagi: buka di '+br+'</h2>'+
      '<p>Kamu sedang membuka LesLesanKu dari dalam '+app+'. Demi keamanan, Google hanya mengizinkan login lewat browser seperti '+br+'.</p>'+
      (android?'<a class="lu-btn" id="llkLuarBuka">Buka di Chrome</a>':'')+
      '<button type="button" class="lu-btn'+(android?' lu-2':'')+'" id="llkLuarSalin">Salin alamat</button>'+
      '<div class="lu-sub">'+(android?'Kalau Chrome tidak terbuka':'Lalu ikuti langkah ini')+'</div>'+
      '<ol>'+(android?'<li>Tekan <b>Salin alamat</b></li>':'')+'<li>Buka aplikasi <b>'+br+'</b></li><li>Tempel di kolom alamat, lalu buka</li></ol>'+
      '<input id="llkLuarUrl" readonly aria-label="Alamat LesLesanKu"/>'+
      '<p style="margin:14px 0 0;font-size:.86rem">Bisa juga lewat tombol titik tiga (⋯ atau ⋮) di pojok layar, lalu pilih buka di browser.</p>'+
      '<button type="button" class="lu-x" id="llkLuarTutup">Tutup</button></div>';
    document.body.appendChild(el);
    document.getElementById('llkLuarUrl').value=url;
    if(android) document.getElementById('llkLuarBuka').href=chromeIntent(url);
    document.getElementById('llkLuarSalin').onclick=function(){ var b=this; copy(url,function(ok){ b.textContent=ok?'Alamat tersalin. Tempel di '+br:'Tekan lama alamat di bawah untuk menyalin'; }); };
    document.getElementById('llkLuarTutup').onclick=function(){ el.remove(); };
    el.onclick=function(e){ if(e.target===el) el.remove(); };
  };
})();
