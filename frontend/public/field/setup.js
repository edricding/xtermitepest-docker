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
  document.body.insertAdjacentHTML('beforeend',`<div id="launch">
   <canvas class="launch-mark" width="288" height="288" role="img" aria-label="XTERMITE"></canvas>
 <progress aria-label="Loading"></progress>
 <div role="status" aria-live="polite"></div>
 <button type="button" hidden></button>
</div>
`);
  const launch=document.getElementById('launch');
  const canvas=launch.querySelector('canvas');
  const motion=matchMedia('(prefers-reduced-motion: no-preference)');
  const context=canvas.getContext('2d');
  let timer;
  function play(){
   clearTimeout(timer);
   if(!motion.matches || !context || launch.hidden || !launch.isConnected)return;
   // Both documents sample the same 4.8 s loop across the navigation.
   const atlas=new Image();
   atlas.onload=()=>{
    let last=-1;
    function tick(){
     if(!launch.isConnected || !motion.matches || launch.hidden)return;
     const index=Math.floor(Date.now()/50)%96;
     if(index!==last){
      context.drawImage(atlas,index%12*288,Math.floor(index/12)*288,288,288,0,0,288,288);
      last=index;
     }
     timer=setTimeout(tick,50-Date.now()%50);
    }
    tick();
   };
   atlas.src='/field/glass-181.webp';
  }
  launch.startGlass=play;
  play();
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
