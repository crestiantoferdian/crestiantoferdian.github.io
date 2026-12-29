/* LLK — mengukur hasil iklan Facebook/Instagram: akun baru & langganan pertama kali dibayar.
   Skrip Meta (fbevents.js) TIDAK dimuat di dalam aplikasi. Yang dikirim hanya satu permintaan gambar berisi
   nama kejadian, nilai rupiah, dan penanda iklan (_fbp/_fbc). Tidak ada nama, email, nomor order, atau data murid.
   Hanya terkirim bila browser ini punya penanda iklan (pernah membuka halaman pertama atau datang dari iklan).
   Tidak pernah berjalan di aplikasi Android/Play Store. Dijelaskan di privacy-policy.html bagian 4. */
(function(){
  var PIXEL='1587783502657629', KUNCI='llk_iklan_order';
  function dariAplikasi(){ return !!(window.LLKNative||(window.llkIsPlayApp&&window.llkIsPlayApp())); }
  function cookie(n){ var m=document.cookie.match(new RegExp('(?:^|; )'+n+'=([^;]*)')); return m?m[1]:''; }
  // Datang dari iklan langsung ke login (mis. pindah dari Instagram ke Chrome): simpan penanda iklannya, 90 hari
  try{
    var klik=new URLSearchParams(location.search).get('fbclid');
    if(klik&&/^[\w.-]{1,500}$/.test(klik)&&!dariAplikasi()&&cookie('_fbc').split('.').pop()!==klik)
      document.cookie='_fbc=fb.1.'+Date.now()+'.'+klik+';path=/;max-age=7776000;SameSite=Lax'+(location.protocol==='https:'?';Secure':'');
  }catch(e){}
  function kirim(kejadian,nilai){
    if(dariAplikasi()) return false;
    var fbp=cookie('_fbp'), fbc=cookie('_fbc'); if(!fbp&&!fbc) return false;
    var q=new URLSearchParams({id:PIXEL,ev:kejadian,noscript:'1',dl:'https://leslesanku.com/',eid:Date.now()+'.'+Math.random().toString(36).slice(2)});
    if(fbp) q.set('fbp',fbp);
    if(fbc) q.set('fbc',fbc);
    if(nilai){ q.set('cd[value]',String(nilai)); q.set('cd[currency]','IDR'); }
    var g=new Image(); g.referrerPolicy='origin'; g.src='https://www.facebook.com/tr?'+q.toString();
    return true;
  }
  function baca(){ try{ var a=JSON.parse(localStorage.getItem(KUNCI)||'[]'); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
  // Akun baru: sekali per akun
  window.llkIklanDaftar=function(uid){ try{
    var k='llk_iklan_daftar_'+uid; if(localStorage.getItem(k)) return;
    if(kirim('CompleteRegistration')) localStorage.setItem(k,'1');
  }catch(e){} };
  // Pesanan dibuat di browser ini → diingat; baru dihitung setelah server menyatakan pesanan itu lunas
  window.llkIklanPesan=function(orderId,nilai){ try{
    if(!orderId||!(nilai>0)||dariAplikasi()) return;
    localStorage.setItem(KUNCI,JSON.stringify(baca().concat([{id:orderId,n:nilai}]).slice(-5)));
  }catch(e){} };
  window.llkIklanLunas=function(orderId){ try{
    var ada=orderId&&baca().find(function(o){ return o.id===orderId; }); if(!ada) return;
    localStorage.removeItem(KUNCI); kirim('Purchase',ada.n);
  }catch(e){} };
})();
