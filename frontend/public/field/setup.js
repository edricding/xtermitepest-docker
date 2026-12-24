(()=>{
 const work=location.pathname.startsWith('/dashboard/');
 if(work&&!new URLSearchParams(location.search).has('field'))return;
 document.documentElement.setAttribute('data-field','');
 document.documentElement.style.backgroundColor='#16283e';
 for(const [rel,href] of [['apple-touch-icon','/field/icon-180.png?v=180'],['manifest','/field/app.webmanifest']]){
  document.head.append(Object.assign(document.createElement('link'),{rel,href}));
 }
 for(const [name,content] of [['apple-mobile-web-app-capable','yes'],['apple-mobile-web-app-title','XTERMITE'],['theme-color','#16283e']]){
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
 addEventListener('resize',centerLaunch);
 window.mountFieldLaunch=()=>{
  const paths=`
   <path style="--length:1188" d="M0,0 259,0 388,250.66667 288,384Z"/>
   <path style="--length:2593" d="M315,420 375,420 430,493.33331 800,0 595,0 25,800 165,800 400,533.33337Z"/>
   <path style="--length:1359" d="M390,380 450,380 494.5,439.33334 512,416 800,800 627,800 412,549.33331 464.5,479.33334Z"/>
  `;
  document.body.insertAdjacentHTML('beforeend',`<div id="launch">
 <svg class="launch-mark" viewBox="-24 -24 848 848" role="img" aria-label="X Termite">
  <!-- Original contours from assets/images/brand/logo-light.svg. -->
  <g class="launch-track">${paths}</g>
  <g class="launch-trace">${paths}</g>
  <g class="launch-spark">${paths}</g>
 </svg>
 <progress aria-label="Loading"></progress>
 <div role="status" aria-live="polite"></div>
 <button type="button" hidden></button>
</div>
`);
  const launch=document.getElementById('launch');
  if(work){
   launch.className='field-handoff';
   launch.querySelector('[role=status]').textContent=new URLSearchParams(location.search).get('lang')==='zh'?'正在进入外勤版…':'Opening XTERMITE…';
   launch.querySelector('button').remove();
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
    document.querySelector('meta[name=theme-color]').content='#ffffff';
    document.documentElement.style.removeProperty('background-color');
    launch.remove();
   };
  }
 };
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
