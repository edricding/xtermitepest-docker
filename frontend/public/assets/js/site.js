// Only public company data and section visibility are returned by /api/site.
(()=>{
 const original='X Termite & Pest Control';
 const templates=new Map();
 function remember(node,prop){
  if(node)templates.set(node,{prop,value:node[prop]});
 }
 remember(document.querySelector('title'),'textContent');
 for(const el of document.querySelectorAll('meta[property="og:title"],meta[property="og:image:alt"]'))remember(el,'content');
 for(const img of document.querySelectorAll('img[alt*="X Termite"]'))remember(img,'alt');
 for(const el of document.querySelectorAll('footer p,.login-box>p,.section-label')){
  if(el.textContent.includes('X Termite'))remember(el,'textContent');
 }
 for(const link of document.querySelectorAll('a[href^="tel:"],a[href^="mailto:"]')){
  if(link.hasAttribute('aria-label'))remember(link.getAttributeNode('aria-label'),'value');
  const walker=document.createTreeWalker(link,NodeFilter.SHOW_TEXT);
  while(walker.nextNode())remember(walker.currentNode,'nodeValue');
 }
 let busy=false,last='';
 async function sync(){
  if(busy||document.hidden)return;
  busy=true;
  try{
   const response=await fetch('/api/site',{cache:'no-store'});
   if(!response.ok)return;
   const config=await response.json();
   const serialized=JSON.stringify(config);
   if(last===serialized)return;
   const {name,phone,email}=config.company;
   const number=phone.replace(/[^0-9+]/g,'');
   const display=phone.replace(/^(0\d{3})(\d{3})(\d{3})$/,'$1 $2 $3');
   for(const [el,{value,prop}] of templates){
    el[prop]=value.replace(/X Termite & Pest Control|X Termite|0433 458 491|xtermiteandpest@gmail.com/g,
     key=>key==='0433 458 491'?display:key.includes('@')?email:key==='X Termite'&&name===original?key:name);
   }
   for(const a of document.querySelectorAll('a[href^="tel:"],a[href^="sms:"],a[href^="mailto:"]')){
    a.href=a.protocol+(a.protocol==='mailto:'?email:number)+a.search;
   }
   if(window.availabilityStore){
    availabilityStore.config=config;
    availabilityStore.phone=number;
    window.dispatchEvent(new Event('site-settings'));
   }
   last=serialized;
  }catch(err){console.warn('Site settings unavailable')}
  finally{busy=false}
 }
 window.addEventListener('focus',sync);
 window.addEventListener('pageshow',sync);
 document.addEventListener('visibilitychange',sync);
 setInterval(sync,30000);
 sync();
})();

// Resolve the web session on the dashboard host, including restored tabs.
(() => {
 const link = document.querySelector('a.account');
 if (!link) return;
 const zh = link.pathname.endsWith('login-zh.html');
 const host = ['xtermitepest.com.au','www.xtermitepest.com.au'].includes(location.hostname)
   ? 'https://db.xtermitepest.com.au' : location.origin;
 const login = host + link.pathname;
 const dashboard = host + '/dashboard/?lang=' + (zh ? 'zh' : 'en');
 const icon = link.querySelector('svg');
 const avatar = new Image(32,32);
 avatar.alt = '';
 avatar.style.cssText = 'display:block;border-radius:50%;object-fit:cover';
 avatar.onerror = () => avatar.replaceWith(icon);
 let pending, navigating = false;
 function show(key) {
   const active = typeof key === 'string' && /^(default|boar|(male|female)-(young|middle|senior))$/.test(key);
   link.href = active ? dashboard : login;
   link.setAttribute('aria-label',active ? (zh?'进入后台':'Open dashboard') : (zh?'登录':'Log in'));
   if (!active) return link.replaceChildren(icon);
   const src = host + '/dashboard/images/avatars/' + key + '.png';
   if (avatar.src !== src || !avatar.isConnected) avatar.src = src;
   link.replaceChildren(avatar);
 }
 function refresh() {
   if (pending) return pending;
   const controller = new AbortController();
   const timer = setTimeout(() => controller.abort(), 3500);
   pending = fetch(host + '/api/web-entry', {
     credentials:'include', cache:'no-store', signal:controller.signal
   }).then(res => res.ok ? res.json() : {}).then(data => show(data.avatar))
     .catch(() => show(null)).finally(() => {clearTimeout(timer);pending=null});
   return pending;
 }
 show(null);
 refresh();
 window.addEventListener('pageshow', event => {
   navigating=false;
   if (event.persisted) refresh();
 });
 window.addEventListener('focus',refresh);
 document.addEventListener('visibilitychange',() => {if (!document.hidden) refresh()});
 link.addEventListener('click',async event => {
   if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
   event.preventDefault();
   if (navigating) return;
   navigating=true;
   await refresh();
   location.assign(link.href);
 });
})();
