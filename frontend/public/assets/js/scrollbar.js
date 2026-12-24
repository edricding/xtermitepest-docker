(()=>{
 if(document.documentElement.hasAttribute('data-field'))return;
 function attach(viewport,host,content){
 const root=viewport===document.documentElement;
 const rail=document.createElement('div');
 rail.className='xt-rail';
 rail.hidden=true;
 rail.setAttribute('aria-hidden','true');
 const thumb=rail.appendChild(document.createElement('div'));
 host.append(rail);
 viewport.classList.add('xt-scroll');
 let grab=0;
 function moveTo(top){
  viewport.scrollTo({top,behavior:'instant'});
 }
 function syncScroll(){
  const range=viewport.scrollHeight-viewport.clientHeight;
  rail.hidden=range<=0;
  if(rail.hidden)return;
  const track=rail.clientHeight;
  if(!track)return;
  const size=Math.min(track,Math.max(32,track*viewport.clientHeight/viewport.scrollHeight));
  thumb.style.height=size+'px';
  thumb.style.transform='translateY('+((track-size)*viewport.scrollTop/range)+'px)';
 }
 function drag(event){
  if(!rail.hasPointerCapture(event.pointerId))return;
  const travel=rail.clientHeight-thumb.offsetHeight;
  if(travel>0)moveTo((event.clientY-rail.getBoundingClientRect().top-grab)
    *(viewport.scrollHeight-viewport.clientHeight)/travel);
 }
 rail.onpointerdown=event=>{
  if(!event.isPrimary||event.button!==0)return;
  grab=event.target===thumb?event.clientY-thumb.getBoundingClientRect().top:thumb.offsetHeight/2;
  rail.setPointerCapture(event.pointerId);
  drag(event);
 };
 rail.onpointermove=drag;
 rail.onwheel=event=>{
  event.preventDefault();
  moveTo(viewport.scrollTop+event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?viewport.clientHeight:1));
 };
 (root?document:viewport).addEventListener('scroll',syncScroll,{passive:true});
 const observer=new ResizeObserver(syncScroll);
 observer.observe(viewport);
 if(content)observer.observe(content);

 if(root){
  window.addEventListener('resize',syncScroll);
  document.addEventListener('close',syncScroll,true);
 }
 if(viewport.tagName==='TEXTAREA')viewport.addEventListener('input',syncScroll);
 syncScroll();
 return syncScroll;
 }
 window.attachSiteScroll=attach;
 attach(document.documentElement,document.body,document.body);
 const dialog=document.querySelector('.password-dialog');
 if(dialog){
  const form=dialog.querySelector('form');
  const pane=document.createElement('div');
  pane.className='xt-password-pane';
  dialog.prepend(pane);
  pane.append(form);
  attach(pane,dialog,form);
 }
})();