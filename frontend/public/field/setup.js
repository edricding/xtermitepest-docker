(()=>{
 const work=location.pathname.startsWith('/dashboard/');
 if(work&&!new URLSearchParams(location.search).has('field'))return;
 document.documentElement.setAttribute('data-field','');
 for(const [rel,href] of [['apple-touch-icon','/field/icon-180.png?v=180'],['manifest','/field/app.webmanifest']]){
  document.head.append(Object.assign(document.createElement('link'),{rel,href}));
 }
 for(const [name,content] of [['apple-mobile-web-app-capable','yes'],['apple-mobile-web-app-title','XTERMITE'],['theme-color',work?'#ffffff':'#16283e']]){
  document.head.append(Object.assign(document.createElement('meta'),{name,content}));
 }
 for(const type of ['gesturestart','touchmove'])document.addEventListener(type,e=>{
  if((type==='gesturestart'||e.touches.length>1)&&!e.target.closest?.('canvas,dialog,img'))e.preventDefault();
 },{passive:false});
 document.addEventListener('DOMContentLoaded',()=>{document.body.style.touchAction='manipulation'});
 if(!work&&'serviceWorker' in navigator)navigator.serviceWorker.register('/field/sw.js',{updateViaCache:'none'}).catch(()=>{});
 if(!work)return;
 document.documentElement.dataset.sidenavSize='full';
 addEventListener('DOMContentLoaded',()=>{
  const banner=document.createElement('div');
  banner.className='field-network';banner.setAttribute('role','status');document.body.append(banner);
  function update(){
   banner.hidden=navigator.onLine;
   banner.textContent=document.documentElement.lang.startsWith('zh')?'当前离线，联网后再保存。':'Offline. Reconnect before saving.';
  }
  update();addEventListener('offline',update);addEventListener('online',update);
 });
})();
