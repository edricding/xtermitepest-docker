(()=>{
 const work=location.pathname.startsWith('/dashboard/');
 if(work&&!new URLSearchParams(location.search).has('field'))return;
 const url=new URL(location.href);
 if(url.searchParams.get('lang')==='zh'){url.searchParams.set('lang','en');history.replaceState(null,'',url)}
 window.fieldManagement=false;
 window.enableFieldManagement=()=>{
  if(window.fieldManagement)return;
  window.fieldManagement=true;
  const send=window.fetch.bind(window);
  window.fetch=(input,options={})=>{
   const u=new URL(input instanceof Request?input.url:input,location.href);
   if(u.origin!==location.origin||!u.pathname.startsWith('/api/'))return send(input,options);
   const headers=new Headers(options.headers||(input instanceof Request?input.headers:undefined));
   headers.set('X-Field-Workspace','manage');
   return send(input,{...options,headers});
  };
 };
 if(work&&url.searchParams.get('field')==='manage')window.enableFieldManagement();
 window.fieldWorkspace=(account,mode)=>{
  if(account?.field!==true||account.canManage!==true||!account.me)return '1';
  const key='xt.field.workspace.'+account.me;
  try{
   if(mode)localStorage.setItem(key,mode);
   return localStorage.getItem(key)==='manage'?'manage':'1';
  }catch{return '1'}
 };
 document.documentElement.setAttribute('data-field','');
 document.documentElement.style.backgroundColor='#ffffff';
 for(const [rel,href] of [['apple-touch-icon','/field/icon-180.png?v=180'],['manifest','/field/app.webmanifest']]){
  document.head.append(Object.assign(document.createElement('link'),{rel,href}));
 }
 for(const [name,content] of [['apple-mobile-web-app-capable','yes'],['apple-mobile-web-app-title','XTERMITE'],['theme-color','#ffffff']]){
  document.head.append(Object.assign(document.createElement('meta'),{name,content}));
 }
 for(const type of ['gesturestart','touchmove'])document.addEventListener(type,e=>{
  if((type==='gesturestart'||e.touches.length>1)&&!e.target.closest?.('canvas,dialog,img'))e.preventDefault();
 },{passive:false});
 document.addEventListener('DOMContentLoaded',()=>{document.body.style.touchAction='manipulation'});
 if(!work&&'serviceWorker' in navigator)navigator.serviceWorker.register('/field/sw.js',{updateViaCache:'none'}).catch(()=>{});
 // Standalone iOS can reserve a status bar above the viewport.
 function centerLaunch(){
  const inset=screen.height-innerHeight;
  const offset=navigator.standalone&&innerHeight>innerWidth&&inset>0&&inset<=100?inset/2:0;
  document.documentElement.style.setProperty('--launch-offset',offset+'px');
 }
 centerLaunch();
 requestAnimationFrame(centerLaunch);
 window.visualViewport?.addEventListener("resize",centerLaunch);
 addEventListener('resize',centerLaunch);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(!reduced.matches){
  const sheet=new Image();
  sheet.onerror=()=>document.documentElement.classList.add('glass-fallback');
  sheet.src='/field/x-liquid.webp';
 }
 window.fadeFieldLaunch=async (launch,remove)=>{
  if(!reduced.matches){
   const remaining=Math.max(0,launch.started+1650-performance.now());
   await new Promise(resolve=>setTimeout(resolve,remaining));
  }
  document.documentElement.style.removeProperty('background-color');
  if(!remove)document.getElementById('sign-in').hidden=false;
  if(!reduced.matches){
   const exit=launch.animate([{opacity:1},{opacity:0}],{duration:320,easing:'ease-in-out',fill:'forwards'});
   await exit.finished.catch(()=>{});
   exit.cancel();
  }
  if(remove)launch.remove();
  else launch.hidden=true;
 };
 // Paint before navigation, then resume the same frame in the new document.
 window.switchFieldWorkspace=async mode=>{
  if(document.getElementById('launch'))return;
  const layer=document.createElement('div');
  layer.id='launch';
  layer.innerHTML='<div class="launch-mark" role="status" aria-label="Loading"></div>';
  document.body.append(layer);
  const start=Date.now();
  if(!reduced.matches)await layer.animate([{opacity:0},{opacity:1}],{duration:190,easing:'ease-out'}).finished.catch(()=>{});
  try{sessionStorage.setItem('xt.switch.'+mode,String(start))}catch{}
  location.assign('?field='+mode+'#home');
  setTimeout(()=>layer.remove(),30000);
 };
 window.mountFieldLaunch=()=>{
  if(!document.getElementById('launch'))document.body.insertAdjacentHTML('beforeend',`<div id="launch">
   <div class="launch-mark" role="img" aria-label="XTERMITE"></div>
 <div role="status" aria-live="polite"></div>
 <button type="button" hidden></button>
</div>
`);
  const launch=document.getElementById('launch');
  launch.started??=performance.now();
  if(work){
   const key='xt.switch.'+url.searchParams.get('field');
   try{
    const elapsed=Date.now()-Number(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
    if(elapsed>=0&&elapsed<30000){
     launch.started-=elapsed;
     launch.style.setProperty('--glass-delay',-elapsed+'ms');
     launch.dataset.resumed='true';
    }
   }catch{}
  }
  if(work || location.pathname.startsWith('/dashboard/')){
   document.documentElement.dataset.sidenavSize='full';
   installBanner();
   launch.className='field-handoff';
   launch.querySelector('button')?.remove();
   // One screen-level indicator for overlapping photo, form and notification requests.
   const busy=document.createElement('div');
   busy.className='field-busy';
   busy.setAttribute('aria-hidden','true');
   busy.innerHTML='<div class="launch-mark"></div>';
   document.body.append(busy);
   const timeout=setTimeout(()=>{
    document.documentElement.style.removeProperty('background-color');
    launch.remove();
    const retry=document.createElement('button');
    retry.className='btn btn-secondary m-3';
    retry.textContent=new URLSearchParams(location.search).get('lang')==='zh'?'重试':'Try again';
    retry.onclick=()=>location.reload();
    document.getElementById('content')?.replaceChildren(retry);
   },30000);
   window.finishFieldLaunch=()=>{
    clearTimeout(timeout);
    window.fadeFieldLaunch(launch,true);
   };
  }
 };
 function installBanner(){
  const banner=document.createElement('div');
  banner.className='field-network';banner.setAttribute('role','status');document.body.append(banner);
  function update(){
   banner.hidden=navigator.onLine;
   banner.textContent=document.documentElement.lang.startsWith('zh')?'当前离线，联网后再保存。':'Offline. Reconnect before saving.';
  }
  update();addEventListener('offline',update);addEventListener('online',update);
 }
})();
