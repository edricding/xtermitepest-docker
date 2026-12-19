'use strict';

async function showHandbook(){
 const root=$('#content');
 document.title=labels.document+' · X Termite';
 root.innerHTML=`<div class="heading"><h1>${labels.document}</h1><span id="guide-release" class="badge bg-dark"></span></div>
  <section id="guide" aria-busy="true"><div class="p-4 text-center" role="status">${tr('Loading guide…','正在加载手册…')}</div></section>`;
 const guide=$('#guide');
 let data;
 try{
  const response=await fetch('/api/document?lang='+(zh?'zh':'en'),{cache:'no-store'});
  if(!guide.isConnected)return;
  if(response.status===401){location.replace('../login.html');return}
  if(response.status===403){guide.textContent=tr('Administrators only.','仅限管理员查看。');return}
  if(!response.ok)throw Error();
  data=await response.json();
  if(!guide.isConnected)return;
 }catch{
  if(!guide.isConnected)return;
  guide.innerHTML=`<div class="alert alert-warning" role="alert">${tr('Could not load the guide.','手册加载失败。')} <button class="btn btn-sm btn-light">${tr('Retry','重试')}</button></div>`;
  guide.querySelector('button').onclick=showHandbook;
  return;
 }finally{guide.setAttribute('aria-busy','false')}
 const chapters=data.chapters;
 const groups=new Map([[0,tr('Getting started','开始使用')],[2,tr('Customers and visits','客户与上门服务')],[8,tr('Billing and stock','开票与库存')],[12,tr('Finance','财务管理')],[16,tr('Settings','系统设置')],[20,tr('Support','问题排查')]]);
 $('#guide-release').textContent=data.version||tr('Development','开发版');
 const search=tr('Search by task, topic or error','搜索操作、功能或问题');
 guide.innerHTML=`<div class="row g-3">
  <aside class="col-lg-4 col-xxl-3"><div class="card">
   <div class="card-header d-block"><label class="card-title mb-2" for="guide-query">${tr('Find a topic','查阅手册')}</label>
   <div class="input-group"><span class="input-group-text">${icon('search')}</span><input id="guide-query" type="search" class="form-control" placeholder="${search}"></div>
   <small class="d-block text-muted mt-2" role="status" id="guide-count"></small></div>
   <nav id="guide-topics" aria-label="${tr('Contents','目录')}" class="list-group list-group-flush overflow-auto"></nav>
  </div></aside>
  <article id="guide-reader" class="col-lg-8 col-xxl-9"></article></div>`;
 const query=$('#guide-query'),nav=$('#guide-topics'),reader=$('#guide-reader');
 const normalize=s=>s.toLowerCase().replace(/[\s-]+/g,'');
 const number=i=>String(i+1).padStart(2,'0');
 const initial=Number(new URLSearchParams(location.hash.split('?')[1]).get('chapter'))-1;
 let index=Number.isInteger(initial)&&chapters[initial]?initial:0;
 function draw(focus=false){
  const q=normalize(query.value);
  const hits=chapters.map((c,i)=>i).filter(i=>[chapters[i].title,...chapters[i].steps].some(s=>normalize(s).includes(q)));
  if(!hits.includes(index))index=hits[0]??0;
  $('#guide-count').textContent=zh?`找到 ${hits.length} 个章节`:`${hits.length} ${hits.length===1?'topic':'topics'}`;
  nav.innerHTML=hits.map(i=>`${!q&&groups.has(i)?`<div class="bg-light small fw-semibold px-3 py-2">${groups.get(i)}</div>`:''}
   <button type="button" data-topic="${i}" class="list-group-item list-group-item-action d-flex gap-2 text-start ${index===i?'bg-dark text-white':''}" ${index===i?'aria-current="true"':''}><span class="opacity-75">${number(i)}</span>${esc(chapters[i].title)}</button>`).join('');
  if(!hits.length){
   reader.innerHTML=`<div class="card card-body">${tr('No matching topic. Try a shorter term such as “refund”.','没有匹配的章节。试试更短的关键词，例如“退款”。')}<button class="btn btn-light mt-3 align-self-start" data-clear>${tr('Show all topics','查看全部章节')}</button></div>`;
   return;
  }
  const c=chapters[index],pos=hits.indexOf(index);
  const link=(i,dir)=>i===undefined?'':`<button class="btn btn-sm btn-outline-primary text-wrap" data-topic="${i}">${dir<0?'← ':''}${esc(chapters[i].title)}${dir>0?' →':''}</button>`;
  const module=c.route.split('/')[0];
  const name=module==='settings'?settingsPages[c.route.split('/')[1]]:module==='inventory'?stockPages()[c.route.split('/')[1]]:labels[module];
  reader.innerHTML=`<div class="card">
   <div class="card-header d-flex flex-wrap gap-2 justify-content-between"><div>
    <small class="text-muted">${tr('Chapter','章节')} ${number(index)} / ${chapters.length}</small>
    <h2 class="h4 mt-1 mb-0" tabindex="-1">${esc(c.title)}</h2></div>
    <a class="btn btn-secondary" href="#${esc(c.route)}">${esc(name)} ${icon('arrow-up-right')}</a></div>
   <ol class="list-group list-group-flush list-unstyled mb-0">${c.steps.map((s,j)=>`<li class="list-group-item d-flex align-items-start gap-3 p-3 p-md-4 ${q&&normalize(s).includes(q)?'bg-warning-subtle':''}"><span class="badge bg-light text-dark border rounded-circle p-2">${number(j)}</span><p class="mb-0 lh-lg">${esc(s)}</p></li>`).join('')}</ol>
   <div class="card-footer d-flex flex-wrap gap-2 justify-content-between">${link(hits[pos-1],-1)}${link(hits[pos+1],1)}</div></div>`;
  history.replaceState(null,'','#document?chapter='+(index+1));
  const current=nav.querySelector('[aria-current]');
  if(current.offsetTop<nav.scrollTop||current.offsetTop+current.offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=current.offsetTop-nav.clientHeight/2;
  if(focus){
   reader.querySelector('h2').focus({preventScroll:true});
   reader.scrollIntoView({block:'nearest'});
  }
 }
 query.oninput=()=>draw();
 guide.onclick=e=>{
  const button=e.target.closest('[data-topic]');
  if(button){index=Number(button.dataset.topic);draw(true)}
  if(e.target.closest('[data-clear]')){query.value='';draw();query.focus()}
 };
 draw();
}
