'use strict';
function staffPhone(){
 return directory.field===true;
}
function loginExpired(){
 location.replace(staffPhone()||new URLSearchParams(location.search).has('field')?fieldLogin():'../login.html');
}
function fieldLogin(){
 return '/field/?lang='+(zh?'zh':'en');
}
function phoneShell(user){
 document.body.classList.toggle('fm-mode',!!window.fieldManagement);
 const tabs=window.fieldManagement?[
 ['home','dashboard','Admin'],['customers','users','Clients'],['inventory','box','Stock'],['visits','clipboard-list','Records'],['invoices','file-invoice','Invoices']
 ]:[
  ['home','dashboard',tr('Home','首页')],['tasks','clipboard-check',tr('Tasks','任务')],
  ['calendar','calendar-event',tr('Calendar','日历')],['visits','clipboard-list',tr('Records','记录')],
  ['invoices','file-invoice',tr('Invoices','发票')]
 ];
 document.title=tabs.find(t=>t[0]===page)?.[2]||labels[page]||'XT Field';
 const bar=$('#bar');
 const canSwitch=directory.canManage===true;
 if(!bar.querySelector('.ph-header')||!!bar.querySelector('.fm-entry')!==canSwitch){
  window.fieldWorkspace(directory,window.fieldManagement?'manage':'1');
  document.querySelector('.ph-tabs')?.remove();
  bar.innerHTML=`<div class="ph-header">
   <a href="#home" class="ph-brand"><img width="29" height="29" alt="X" src="../assets/images/brand/logo-dark.svg"><span>TERMITE<small>&amp; PEST CONTROL</small></span></a>
   ${canSwitch?`<button class="fm-entry" type="button" aria-label="Switch workspace" aria-haspopup="dialog"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16l-4-4M20 17H4l4 4"/></svg></button>`:''}
   <a href="#notifications" class="ph-bell" aria-label="${labels.notifications}">${icon('bell')}<sup id="notification-badge" hidden></sup></a>
   <a href="#personal" aria-label="${labels.settings}"><img width="34" height="34" class="rounded-circle" src="${avatarUrl(user.avatar)}" alt=""></a>
  </div>`;
  bar.querySelector('.fm-entry')?.addEventListener('click',fieldSwitcher);
  document.querySelector('.wrapper').insertAdjacentHTML('beforeend',`<nav class="ph-tabs" aria-label="${tr('Staff services','员工服务')}">${tabs.map(([id,i,title])=>`<a href="#${id}">${icon(i)}${title}</a>`).join('')}</nav>`);
 }
 for(const a of document.querySelectorAll('.ph-tabs a'))a.setAttribute('aria-current',a.hash==='#'+page?'page':'false');
 document.body.dataset.phonePage=page;
}
function phHeading(label,path){
 return `<div class="ph-heading"><h2>${label}</h2><a href="#${path}">${tr('View all','查看全部')} ${icon('chevron-right')}</a></div>`;
}
function phEmpty(text){
 return `<p class="ph-empty">${icon('clipboard-check')} ${text}</p>`;
}
function phContact(v,c){
 const number=dialNumber(c?.phone);
 return `<div class="ph-contact">
 ${number?`<a href="tel:${esc(number)}">${icon('phone')} ${tr('Call','致电')}</a>`:disabledCall()}
 ${v.place?`<a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(v.place)}" target="_blank" rel="noopener noreferrer">${icon('map-pin')} ${tr('Directions','导航')}</a>`:''}</div>`;
}
function phRow(db,v,kind){
 const bill=kind==='invoices',when=bill?v.issuedOn:v.day;
 const date=fmt(when,{day:'numeric',month:'short'});
 const state=bill?invoiceStatus(v):stageOf(v);
 return `<article class="ph-row"><a href="${bill?invoiceLink(v):'#'+kind+'/detail/'+encodeURIComponent(v.id)}">
 <div class="ph-line"><b>${bill?money(v.cents):esc(v.time||'—')}</b><small>${date}</small>${statusDot(state,bill?billingStates:stages)}</div>
 <strong>${esc(owner(db,v))}</strong>
 <span>${esc(bill?v.invoiceNo:fieldPest(v.pest)||v.issue)}</span>
 <small>${bill?dueLabel+' · '+fmt(v.payBy):esc(v.place)}</small>
 ${kind==='visits'?`<small>${esc(v.code)}</small>`:''}
 ${v.plan&&!bill?`<span class="ph-plan">${icon('clock')} ${esc(v.plan)}</span>`:''}
 ${icon('chevron-right')}</a>
 ${kind==='visits'&&documentsAction(v)?`<a class="ph-doc" href="#visits/documents/${encodeURIComponent(v.id)}">${icon('file-text')} ${documentsTitle()}</a>`:''}</article>`;
}
function fieldPest(value){
 if(!value||!staffPhone())return value;
 const {keys,custom}=bookingPests(value);
 return keys.map(k=>k==='other'?custom:pestChoices[k]).join(' · ');
}
function fieldDateLocale(){
 if(!zh)return flatpickr.l10ns.default;
 return {...flatpickr.l10ns.zh,rangeSeparator:' 至 ',yearAriaLabel:'年份',monthAriaLabel:'月份',hourAriaLabel:'小时',minuteAriaLabel:'分钟',toggleTitle:'切换',scrollTitle:'滚动调整'};
}
function phGreeting(day){
 return `<div class="ph-intro"><small>${fmt(day,{weekday:'long',day:'numeric',month:'long'})} · ${tr('Adelaide','阿德莱德')}</small>
 <h1>${tr('Hi, ','你好，')}${esc(myAccount().name)}</h1></div>`;
}
function phHome(db){
 const day=today(),tasks=currentTasks(db),jobs=tasks.filter(v=>v.day===day),follow=pending(db);
 const next=jobs[0]||tasks.find(v=>v.day>day)||tasks[0];
 const bills=invoices(db).filter(v=>['open','overdue'].includes(invoiceStatus(v)));
 const c=next&&db.customers.find(x=>x.id===next.customer);
 return `${phGreeting(day)}
 <section class="ph-hero">
 ${next?`<a href="#tasks/detail/${next.id}"><div class="ph-line"><span>${next.day===day?tr('Today','今天'):fmt(next.day)}</span> <b>${esc(next.time)}</b><span>${stages[stageOf(next)]}</span></div>
 <h2>${esc(owner(db,next))} ${icon('chevron-right')}</h2><p>${esc(fieldPest(next.pest))}</p><small>${esc(next.place)}</small></a>${phContact(next,c)}`:
 `<h2>${tr('No current tasks','暂无当前任务')}</h2><a href="#calendar">${labels.calendar} ${icon('chevron-right')}</a>`}
 </section>
 <div class="ph-counts">${[['tasks',labels.tasks,tasks.length],['visits/pending',tr('Follow-ups','待跟进'),follow.length],['invoices',tr('Unpaid','待收款'),bills.length]].map(([id,label,n])=>`<a href="#${id}"><b>${n}</b>${label}</a>`).join('')}</div>
 ${phHeading(tr('Next seven days','未来七天'),'calendar')}
 <div class="ph-week">${Array.from({length:7},(_,i)=>dayButton(plus(day,i),store.read(db.visits.filter(v=>v.management!=='cancelled')),true)).join('')}</div>${legend()}
 ${phHeading(labels.tasks,'tasks')}${tasks.slice(0,3).map(v=>phRow(db,v,'tasks')).join('')||phEmpty(tr('No tasks assigned','暂无指派任务'))}
 ${phHeading(tr('Follow-ups','待跟进'),'visits/pending')}${follow.slice(0,3).map(v=>phRow(db,v,'visits')).join('')||empty()}
 ${phHeading(tr('Recent services','近期服务'),'visits')}${recent(db).slice(0,3).map(v=>phRow(db,v,'visits')).join('')||empty()}
 ${phHeading(labels.invoices,'invoices')}${bills.slice(0,3).map(v=>phRow(db,v,'invoices')).join('')||phEmpty(tr('No unpaid invoices','暂无待收款发票'))}`;
}
const phoneFilters=new Map();
function clearFieldDates(){
 document.querySelectorAll('.ph-dates input').forEach(input=>input._flatpickr?.destroy());
}
function fieldRecordRows(db,list,bill,limit,profileMode=false){
 const due=v=>['open','overdue'].includes(invoiceStatus(v))?Math.max(0,v.cents-v.paidCents):0;
 const outstanding=list.filter(v=>due(v)>0);
 let lastDay='';
 const rows=list.slice(0,limit).map(v=>{
  const state=bill?invoiceStatus(v):stageOf(v);
  const name=esc(profileMode?fieldPest(v.pest)||v.issue||"Service":owner(db,v));
  const badge=`<span class="fv-status" data-state="${esc(state)}">${esc((bill?billingStates:stages)[state])}</span>`;
  if(bill)return `<article class="fv-card"><a href="${invoiceLink(v)}">
   <div class="fv-line"><small>${esc(v.invoiceNo)}</small>${badge}</div>
   <div class="fv-line"><strong>${name}</strong><b>${money(v.cents)}</b></div>
   <div class="fv-line fv-bottom"><span>Issued ${fmt(v.issuedOn)}</span>${icon('chevron-right')}</div>
   ${due(v)?`<div class="fv-line fv-due"><span>Due ${fmt(v.payBy)}</span><b>${money(due(v))} left</b></div>`:''}
  </a></article>`;
  const date=v.day!==lastDay?`<h2 class="fv-date">${fmt(v.day,{weekday:'short',day:'numeric',month:'long',year:'numeric'})}</h2>`:'';
  lastDay=v.day;
  const locked=orderLocked(v);
  return `${date}<article class="fv-card"${locked?` data-management="${v.management}"`: ""}>${orderMenu(v)}<a href="#visits/detail/${encodeURIComponent(v.id)}">
   <div class="fv-line"><b class="fv-time">${icon('clock')}${esc(v.time||'—')}</b>${locked?orderBadge(v):badge}</div>${locked?"":orderBadge(v)}
   <div class="fv-visit-body"><div class="fv-line"><strong>${name}</strong></div>
   ${profileMode?'':`<div class="fv-info">${icon('bug')}${esc(fieldPest(v.pest)||v.issue||'—')}</div>`}
   <div class="fv-info">${icon('map-pin')}${esc(v.place)}</div>
   ${profileMode?historySummary(v):v.plan?`<div class="ph-plan">${icon('clock')} ${esc(v.plan)}</div>`:''}
   ${icon('chevron-right')}</div>
   </a><div class="fv-line fv-ref"><small>${esc(v.code)}</small>
   ${documentsAction(v)?`<a href="#visits/documents/${encodeURIComponent(v.id)}">${icon('file-text')} ${documentsTitle()}</a>`:''}</div></article>`;
 }).join('');
 return (bill&&list.length?`<section class="fv-summary"><div>Outstanding · AUD<strong>${money(outstanding.reduce((sum,v)=>sum+due(v),0))}</strong></div><div>${outstanding.length} unpaid<br>${list.filter(v=>invoiceStatus(v)==='overdue').length} overdue</div></section>`:'')+rows;
}
function phList(db){
 clearFieldDates();
 const bill=page==='invoices',follow=location.hash==='#visits/pending';
 const source=bill?invoices(db).sort((a,b)=>b.issuedOn.localeCompare(a.issuedOn)):page==='tasks'?currentTasks(db):follow?pending(db):recent(db);
 const key=page+(follow?'/pending':'');
 const f=phoneFilters.get(key)||{q:'',from:'',to:'',states:[],limit:20};
 phoneFilters.set(key,f);
 const choices=bill?billingStates:serviceFilterLabels();
 const root=$('#content');
 root.innerHTML=`<h1>${labels[page]}</h1>
 ${page==='visits'?`<div class="ph-switch fv-tabs"><a href="#visits" aria-pressed="${!follow}">${tr('All records','全部记录')}</a><a href="#visits/pending" aria-pressed="${follow}">${tr('Follow-ups','待跟进')}</a></div>`:''}
 <div class="ph-search">${icon('search')}<input type="search" aria-label="${tr('Search','搜索')}" placeholder="${tr('Name, address or reference','姓名、地址或编号')}" value="${esc(f.q)}"></div>
 <details class="ph-filter"><summary>${icon('filter')} ${tr('Filters','筛选')}<span></span></summary>
 <div class="ph-options">${Object.entries(choices).map(([id,label])=>`<label><input type="checkbox" value="${id}" ${f.states.includes(id)?'checked':''}>${label}</label>`).join('')}</div>
 <div class="ph-dates">${[['from',tr('From','从')],['to',tr('To','至')]].map(([k,l])=>`<label>${l}<span class="ph-date"><input type="text" name="${k}" aria-label="${l}" placeholder="${tr('DD/MM/YYYY','年/月/日')}" readonly>${icon('calendar-event')}</span></label>`).join('')}</div>
 <div class="ph-apply"><button type="button" class="btn btn-light">${tr('Reset','重置')}</button>
 <button type="button" class="btn btn-secondary" data-confirm>${tr('Confirm','确认')}</button></div></details>
 <div id="ph-results"></div>`;
 const useCards=page==='visits'||bill;
 function draw(){
  const term=f.q.toLowerCase().trim();
  const list=source.filter(v=>{
   const date=bill?v.issuedOn:v.day;
   return (!f.from||date>=f.from)&&(!f.to||date<=f.to)&&(!f.states.length||f.states.includes(bill?invoiceStatus(v):serviceFilterState(v)))&&
    [owner(db,v),v.place,v.code,v.invoiceNo,v.pest,fieldPest(v.pest),v.issue,v.plan,v.billTo,v.time,v.legacyInvoiceNo,orderLabels()[v.management],v.cents/100].join(' ').toLowerCase().includes(term);
  });
  $('.ph-filter summary span').textContent=(f.states.length+Number(!!f.from)+Number(!!f.to)||'')+'  ·  '+list.length+tr(list.length===1?' result':' results',' 条');
  $('#ph-results').innerHTML=((useCards?fieldRecordRows(db,list,bill,f.limit):list.slice(0,f.limit).map(v=>phRow(db,v,page)).join(''))||phEmpty(tr('No matching records','暂无匹配记录')))+
    (list.length>f.limit?`<button class="btn btn-light w-100">${tr('Show more','加载更多')}</button>`:'');
  const more=$('#ph-results > button');
  if(more)more.onclick=()=>{f.limit+=20;draw()};
 }
 $('.ph-search input').oninput=e=>{f.q=e.target.value;f.limit=20;draw()};
 const draft={from:f.from,to:f.to};
 $('.ph-filter [data-confirm]').onclick=()=>{
  if(draft.from && draft.to && draft.from>draft.to)return notify(tr('Check the date range.','结束日期不能早于开始日期。'));
  Object.assign(f,draft,{limit:20,states:[...root.querySelectorAll('.ph-options input:checked')].map(i=>i.value)});
  draw();$('.ph-filter').open=false;
 };
 for(const input of root.querySelectorAll('.ph-dates input')){
  const key=input.name;
  flatpickr(input,{
   disableMobile:true,locale:fieldDateLocale(),monthSelectorType:'static',
   dateFormat:zh?'Y/m/d':'d/m/Y',
   defaultDate:f[key]?flatpickr.parseDate(f[key],'Y-m-d'):undefined,
   onChange:([date],_,picker)=>{
    draft[key]=date?picker.formatDate(date,'Y-m-d'):'';
   }
  });
 }
 $('.ph-filter button').onclick=()=>{root.querySelectorAll('.ph-options input').forEach(i=>i.checked=false);root.querySelectorAll('.ph-dates input').forEach(i=>i._flatpickr.clear())};
 draw();
}
function phService(db,v,c,button,history){
 const signed=approved(v),r=v.inspectionReport,done=!!outcomes[v.stage];
 const status=signed?'Signed':r?.expired?'Expired':'Awaiting signature';
 const row=(symbol,label,note,amount)=>`${icon(symbol)}<span>${label}<small>${esc(note)}</small></span>${amount?`<strong>${amount}</strong>`:''}${icon('chevron-right')}`;
 const quote=r?`<a class="job-row" href="${reportLink(v)}">${row('file-text','Service Quote',[status,methods[v.payment]].filter(Boolean).join(' · '),money(Math.round(Number(v.quote??r.quote)*100)))}</a>`:'';
 const invoice=v.invoiceNo?`<a class="job-row" href="${invoiceLink(v)}">${row('file-invoice','Invoice',billingStates[invoiceStatus(v)]+' · '+dueLabel+' '+fmt(v.payBy),money(v.cents))}</a>`:'';
 const final=v.pestIssuedAt?`<button class="job-row" type="button" data-pest-report="${esc(v.id)}">${row('clipboard-check','Final pest report','Issued')}</button>`:'';
 const createFinal=signed&&!v.pestIssuedAt&&!orderLocked(v)?`<button type="button" class="btn btn-secondary" data-pest-report="${esc(v.id)}">${icon('clipboard-check')} Create final report</button>`:'';
 const next=!r?button('inspection','Create quote','plus',true):!signed||!canReview(v)?'':canInvoice(v)?button('invoice','Create invoice','file-invoice',true):'';
 return `<article class="order-detail ph-service">
 <div class="ph-hero"><div class="job-date">${icon('calendar-event')}${fmt(v.day)} · ${esc(v.time)}${orderMenu(v,true)}</div>
 <div class="job-statuses"><span class="job-status">${visitStageLabels(v)[stageOf(v)]}</span>${detailOrderBadge(v)}</div>
 <h2>${esc(c.name)}</h2><p>${esc(fieldPest(v.pest)||v.issue)}</p><small>${esc(v.place)}</small>
 ${phContact(v,c)}<div class="visit-ref">Reference · ${esc(v.code)}<br>Technician · ${esc(window.fieldManagement?db.accounts.find(a=>a.id===v.staff)?.name||'—':myAccount().name)}</div></div>
 ${quote||invoice||final?`<section class="job-docs" aria-label="Service documents">${quote}${invoice}${final}</section>`:''}
 ${next||createFinal||(!done&&canReview(v))?`<div class="ph-actions">${next}${createFinal}${!done&&canReview(v)?button('summary','Visit outcome (optional)','checklist'):''}</div>`:''}
 ${surveyHistory(v)}
 <section class="ph-sheet"><h2>${tr('Visit notes','上门信息')}</h2>
 ${dialNumber(c.phone)?`<a href="tel:${esc(dialNumber(c.phone))}">${icon('phone')} ${esc(c.phone)}</a>`:''}
 ${c.email?`<a href="mailto:${esc(c.email)}">${icon('mail')} ${esc(c.email)}</a>`:''}
 <p>${esc(v.issue||'—')}</p>
 ${history?`<button class="btn btn-light" data-visit-history>${icon('history')} ${tr('Service history','跟进记录')}</button>`:''}</section>
 ${v.legacyCombined||v.surveyPdf?`<section class="ph-sheet"><div class="ph-line"><h2>${v.legacyCombined?'Site notes':surveyTitle()}</h2></div>
 <b>${tr('Pest issues','虫害问题')}</b><p>${esc(v.diagnosis)}</p><b>${tr('Proposed treatment','处理方案')}</b><p>${esc(v.work)}</p>
 </section>`:''}
 ${v.result||v.plan?`<section class="ph-sheet"><div class="ph-line"><h2>${summary}</h2>${canReview(v)?button('summary','Edit','pencil'):''}</div>${v.reviewDetails?`<b>Pest issues</b><p>${esc(v.diagnosis)}</p><b>Areas treated</b><p>${esc(v.reviewDetails.areas)}</p>${activityText(v)?`<b>Pest activity</b><p>${esc(activityText(v))}</p>`:''}<b>Treatment results</b>`:''}<p>${esc(v.result||'—')}</p>${v.plan?`<b>Follow-up</b><p>${esc(v.plan)}</p>`:''}</section>`:''}
 ${Object.values(v.photoUrls||{}).some(list=>list.length)?`<div class="photos">${photoCards(v.photoSet)}</div>`:''}${history}</article>`;
}
function phCalendar(controls,days,db,state,appointments){
 return `<section class="ph-month"><div class="ph-calendar-bar">${controls}</div><div class="grid7">${tr('M T W T F S S','一 二 三 四 五 六 日').split(' ').map(d=>`<b>${d}</b>`).join('')}${days}</div>${legend()}</section>
 <section class="card ph-day"><h2>${fmt(selected,{weekday:'long',day:'numeric',month:'short'})}</h2>${daySchedule(db,state,appointments)}</section>`;
}

function phDocument(v,type){
 const actions=[['view','printer',tr('Print / Save PDF','打印 / 另存 PDF')]];
 if(type!=='invoice'||invoiceStatus(v)!=='cancelled'){
  actions.push(['share','share',tr('Share','分享')],['email','mail',tr('Email',type==='invoice'?'邮件':'邮件发送')]);
 }
 return `<div class="ph-doc-actions d-print-none" data-doc="${type}" data-service="${esc(v.id)}" data-file="${esc(type==='invoice'?v.invoicePdf:v.pdfUrl)}">${actions.map(([action,i,label])=>
  `<button type="button" class="btn btn-${action==='view'?'secondary':'light'}" data-delivery="${action}">${icon(i)}${label}</button>`).join('')}</div>`;
}
async function phDeliver(btn){
 const {service,doc,file}=btn.closest('[data-doc][data-service][data-file]').dataset;
 const db=read(),v=doc==='invoice'?invoices(db).find(x=>x.id===service&&x.invoicePdf===file):db.visits.find(x=>x.id===service);
 const path=doc==='survey'?v?.surveyPdf:doc==='pest'&&v?.pestIssuedAt?pestPreview(v):doc==='invoice'?v?.invoicePdf:v?.pdfUrl;
 if(!path||path!==file)return notify(tr('PDF unavailable','PDF 暂不可用'));
 const action=btn.dataset.delivery;
 async function deliver(recipient){
  let target=path;
  if(doc==='pest'){
   const meta=await fetch(path.split('?')[0],{cache:'no-store'});
   if(!meta.ok)throw Error('unavailable');
   const {issued,version}=await meta.json();
   if(!issued||!version)throw Error('unavailable');
   target='/api/services/'+encodeURIComponent(service)+'/files/'+encodeURIComponent(version);
  }
  const res=await fetch(target+'/deliver',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,recipient})});
  if(!res.ok)throw Error(res.status===400?'invalid_email':'unavailable');
  if(action==='share')return location.origin+(await res.json()).path;
 }
 const customer=db.customers.find(c=>c.id===v.customer)||v.assignedContact;
 if(action==='email')return emailSigningLink(v,customer,deliver,doc);
 if(action==='share')return phShare(v,customer,deliver,doc);
 if(staffPhone()&&action==='view')return viewFieldPDF(path,doc,v);
 const dialog=document.createElement('dialog');
 dialog.className='ph-preview';
 const close=document.createElement('button');
 close.className='btn btn-light';close.textContent=tr('Close','关闭');close.onclick=()=>dialog.close();
 dialog.append(close);
 dialog.onclose=()=>dialog.remove();
 if(action==='view'){
  const frame=document.createElement('iframe');
  let src=path;
  if(doc==='pest'){
   try{
    const response=await fetch(path,{cache:'no-store'});
    if(!response.ok||!response.headers.get('content-type')?.includes('application/pdf'))throw Error();
    src=URL.createObjectURL(await response.blob());
    dialog.addEventListener('close',()=>URL.revokeObjectURL(src),{once:true});
   }catch{return notify('PDF unavailable')}
  }
  frame.src=src;frame.title='PDF';
  const print=document.createElement('button');
  print.className='btn btn-secondary';print.textContent=tr('Print','打印');
  print.onclick=()=>frame.contentWindow.print();
  const save=document.createElement('a');
  save.href=src;save.download=(doc==='pest'?'GP-'+v.code:doc==='invoice'?v.invoiceNo:v.code)+'.pdf';
  save.className='btn btn-light';save.textContent=tr('Save PDF','保存 PDF');
  dialog.append(print,save,frame);
 }
 document.body.append(dialog);dialog.showModal();
}

function documentLabel(v,doc){
 return doc==='survey'?surveyTitle()+' · '+v.survey.number:doc==='pest'?tr('General Pest Report','一般除虫报告')+' · GP-'+v.code:doc==='invoice'?tr('Invoice','发票')+' · '+v.invoiceNo:inspectionTitle()+' · '+v.code;
}
function phShare(visit,customer,deliver,doc){
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
 <div class="modal-content">
 <div class="modal-header bg-light">
 <h2 id="editor-title" class="modal-title d-flex align-items-center gap-2">
 <span class="avatar-sm bg-secondary rounded d-inline-flex align-items-center justify-content-center text-dark fs-20">${icon('share')}</span>
 ${tr('Share PDF','分享 PDF')}</h2>
 <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body">
 <div class="text-break"><strong>${esc(customer?.name||visit.billTo||'—')}</strong> <span class="text-muted"> · ${esc(documentLabel(visit,doc))}</span></div>
 <small class="d-block mt-2 text-muted">${tr('Anyone with this link can view the PDF for 7 days.','持有链接的人可在 7 天内查看此 PDF。')}</small>
 <div role="alert" class="text-danger"></div></div>
 <div class="modal-footer"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button>
 <button type="button" class="btn btn-secondary d-inline-flex align-items-center gap-2" disabled data-copy-pdf>${icon('link')}${tr('Copy link','复制链接')}</button></div>
 </div></div>`;
 const copy=editor.querySelector('[data-copy-pdf]'),error=editor.querySelector('[role=alert]');
 modal=new bootstrap.Modal(editor);
 modal.show();
 // Resolve before the tap so Safari can copy inside the user gesture.
 deliver().then(url=>{
  copy.disabled=false;
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(url)}
   catch{prompt(tr('Copy link','复制链接'),url);return}
   if(copy.isConnected){closeForm();notify(tr('Link copied','链接已复制'))}
  };
 }).catch(()=>{error.textContent=tr('Cannot share this PDF. Reopen to retry.','暂时无法分享，请重新打开后再试。')});
}

function pestPreview(v){return '/api/services/'+encodeURIComponent(v.id)+'/pest-report?pdf=1'}
function fieldDocuments(db,visit){
 const id=encodeURIComponent(visit.id),details='#visits/detail/'+id;
 const files=[];
 function add(row,type,ref,date,state,status,file,href){
  const bill=type==='invoice';
  const title=type==='survey'?'Pest Inspection Report':bill?'Invoice':type==='pest'?'General Pest Report':inspectionTitle();
  const canPreview=file&&state!=='cancelled';
  const pdf='#visits/pdf/'+id+'/'+type+(bill?'/'+encodeURIComponent(ref):'');
  files.push(`<article class="fd-file">
   <div class="fd-top"><span class="fd-symbol">${icon(bill?'file-invoice':'file-text')}</span>
   <div><h3>${esc(title)}</h3><small>${esc(ref)}</small></div>
   <span class="fv-status" data-state="${esc(state)}">${esc(status)}</span></div>
   <div class="fd-meta"><span>Issued ${date}</span>${bill?`<strong>${money(row.cents)}</strong>`:''}</div>
   <div class="fd-actions ph-doc-actions" data-doc="${type}" data-service="${esc(visit.id)}" data-file="${esc(file||'')}">
    ${canPreview?`<button type="button" data-delivery="view">${icon('file-type-pdf')} View PDF</button>`:`<a href="${pdf}" target="_blank" rel="noopener">${icon('file-type-pdf')} View PDF</a>`}
    ${canPreview?pdfDeliveryButtons(true):''}
     ${['survey','pest'].includes(type)?'':`<a class="fd-details" href="${href}">${icon('chevron-right')} ${bill?'Invoice details':'View report'}</a>`}
   </div></article>`);
 }
 const r=visit.inspectionReport;
 if(r)add(visit,'inspection',r.quoteNo||r.code,new Date(r.created).toLocaleDateString('en-AU',{timeZone:'Australia/Adelaide',dateStyle:'medium'}),approved(visit)?'closed':'open',approved(visit)?'Signed':'Awaiting signature',visit.pdfUrl,reportLink(visit));
 if(visit.surveyPdf)add(visit,'survey',visit.survey.number,fmt(visit.survey.date),'closed','Completed',visit.surveyPdf,'');
 if(visit.surveyHistory?.length)files.push(surveyHistory(visit));
 for(const b of invoices(db).filter(x=>x.id===visit.id)){
  const state=invoiceStatus(b);
  add(b,'invoice',b.invoiceNo,fmt(b.issuedOn),state,billingStates[state],b.invoicePdf,invoiceLink(b));
 }
 if(visit.pestIssuedAt)add(visit,'pest','GP-'+visit.code,new Date(visit.pestIssuedAt).toLocaleDateString('en-AU',{timeZone:'Australia/Adelaide',dateStyle:'medium'}),'closed','Issued',pestPreview(visit));
 return `<div class="heading fd-heading"><h1>Documents</h1><a href="#visits">${icon('arrow-left')} Records</a></div>
 <section class="fd-service"><small>${esc(visit.code)}</small><h2>${esc(owner(db,visit))}</h2>
 <div>${icon('calendar-event')} ${fmt(visit.day)} · ${esc(visit.time)}</div>
 <div>${icon('map-pin')} ${esc(visit.place)}</div>
 <a href="${details}">Service details ${icon('chevron-right')}</a></section>
 ${visit.pestIssuedAt?'':pestButton(visit)}
 ${files.length?`<h2 class="fd-label">Service documents <span>${files.length}</span></h2>${files.join('')}`:`
 <section class="fd-empty"><span>${icon('file-text')}</span><h2>No documents yet</h2>
 <p>Service Quotes, general pest reports and invoices will appear here once issued.</p>
 <a href="${details}">Open service ${icon('arrow-right')}</a></section>`}`;
}

function fieldProfile(db,c){
 const visits=recent(db).filter(v=>v.customer===c.id);
 const contact=(glyph,text,url)=>text?`<a href="${esc(url)}">${icon(glyph)}<span>${esc(text)}</span>${icon('chevron-right')}</a>`:'';
 return `<div class="heading fd-heading"><h1>Customer profile</h1><a href="#customers">${icon('arrow-left')} Clients</a></div>
 <section class="fp-contact">
 <header><h2>${esc(c.name)}</h2>${c.archived?'<span class="fm-archived">Archived</span>':''}</header>
 ${contact('phone',dialNumber(c.phone)&&c.phone,'tel:'+dialNumber(c.phone))}
 ${contact('mail',c.email,'mailto:'+c.email)}
 ${contact('map-pin',c.address,'https://maps.apple.com/?q='+encodeURIComponent(c.address))}
 <footer><button data-kind="customers" data-id="${esc(c.id)}">${icon('pencil')} Edit</button>
 <button data-kind="visits" data-customer="${esc(c.id)}">${icon('calendar-plus')} Book service</button></footer></section>
 ${c.notes?`<section class="fp-notes"><b>Customer notes</b><div>${esc(c.notes)}</div></section>`:''}
 <h2 class="fd-label">Service records <span>${visits.length}</span></h2>
 ${visits.length?fieldRecordRows(db,visits,false,visits.length,true):'<section class="fd-empty"><h2>No services yet</h2><p>Bookings for this customer will appear here.</p></section>'}`;
}

async function viewFieldPDF(path,doc,v){
 if(document.querySelector('.field-reader'))return;
 const reader=document.createElement('dialog'),stop=new AbortController();
 reader.className='field-reader';
 reader.setAttribute('aria-label',documentLabel(v,doc));
 reader.innerHTML=`<header><button aria-label="Back">${icon('arrow-left')}</button><a aria-label="Download" hidden>${icon('download')}</a></header><section tabindex="0"><div class="reader-wait" role="status"><div class="launch-mark"></div><progress aria-label="Loading"></progress>Opening PDF…</div></section>`;
 document.body.append(reader);
 const pane=reader.querySelector('section'),download=reader.querySelector('a');
 let task,url,zoom=1,initial,scale;
 reader.querySelector('button').onclick=()=>reader.close();
 const close=()=>reader.close();
 addEventListener('hashchange',close,{once:true,signal:stop.signal});
 reader.onclose=()=>{stop.abort();task?.destroy();if(url)URL.revokeObjectURL(url);reader.remove()};
 reader.showModal();
 const resize=n=>{zoom=Math.max(1,Math.min(n,4));pane.style.setProperty('--sheet',zoom*100+'%')};
 pane.addEventListener('touchstart',e=>{if(e.touches.length===2){initial=Math.hypot(e.touches[1].pageX-e.touches[0].pageX,e.touches[1].pageY-e.touches[0].pageY);scale=zoom}});
 pane.addEventListener('touchmove',e=>{if(initial&&e.touches.length===2){e.preventDefault();resize(scale*Math.hypot(e.touches[1].pageX-e.touches[0].pageX,e.touches[1].pageY-e.touches[0].pageY)/initial)}},{passive:false});
 pane.ondblclick=()=>resize(zoom>1?1:2);
 try{
  const res=await fetch(path,{cache:'no-store',signal:stop.signal});
  if(!res.ok||!res.headers.get('content-type')?.includes('application/pdf'))throw Error();
  const blob=await res.blob();
  if(!reader.open)return;
  download.href=url=URL.createObjectURL(blob);
  download.download=({survey:'Pest-Inspection-Report',inspection:'Service-Quote',invoice:'Invoice',pest:'General-Pest-Report'})[doc]+'_'+v.code+'.pdf';
  download.hidden=false;
  const lib=await import('./vendor/pdfjs/pdf.min.js');
  lib.GlobalWorkerOptions.workerSrc=new URL('js/vendor/pdfjs/pdf.worker.min.js',document.baseURI).href;
  const data=await blob.arrayBuffer();
  if(!reader.open)return;
  task=lib.getDocument({data,isEvalSupported:false});
  const pdf=await task.promise;
  for(let n=1;n<=pdf.numPages&&reader.open;n++){
   const page=await pdf.getPage(n),base=page.getViewport({scale:1});
   const viewport=page.getViewport({scale:Math.min(1250/base.width,1800/base.height,Math.sqrt(24000000/pdf.numPages/base.width/base.height))});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.setAttribute('aria-label','Page '+n+' of '+pdf.numPages);
   await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   if(n===1)pane.replaceChildren();
   pane.append(canvas);page.cleanup();
  }
 }catch{
  if(reader.open)pane.textContent=url?'Preview unavailable. Download the PDF to open it.':'Could not open PDF. Go back and try again.';
 }
}

function fieldClock(input){
 input.type='text';input.readOnly=true;input.dataset.provider='wheel';
 input.placeholder='HH:mm';input.setAttribute('aria-haspopup','dialog');
 const panel=document.createElement('dialog');
 panel.className='time-wheel';panel.setAttribute('aria-label','Time in Adelaide');
 panel.innerHTML='<header><button type="button">Cancel</button>Adelaide<button type="button">Done</button></header><section></section>';
 input.after(panel);
 const cols=[24,12].map((n,i)=>{
  const col=document.createElement('div');
  col.tabIndex=0;col.setAttribute('role','spinbutton');col.setAttribute('aria-label',i?'Minutes':'Hours');
  const step=i?5:1;col.setAttribute('aria-valuemin','0');col.setAttribute('aria-valuemax',(n-1)*step);
  for(let k=0;k<n;k++){
   const item=document.createElement('div');item.textContent=String(k*step).padStart(2,'0');
   item.onclick=()=>col.scrollTop=Array.from(col.children).indexOf(item)*44;col.append(item);
  }
  col.onkeydown=e=>{
   if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();col.scrollTop+=e.key==='ArrowUp'?-44:44}
  };
  col.read=()=>col.children[Math.min(col.children.length-1,Math.max(0,Math.round(col.scrollTop/44)))].textContent;
  col.onscroll=()=>col.setAttribute('aria-valuenow',Number(col.read()));
  panel.querySelector('section').append(col);return col;
 });
 function open(){
  panel.showModal();
  const parts=(input.value||'09:00').split(':');
  // Keep the booked minute selectable even on older, off-step appointments.
  const minutes=cols[1],value=Number(parts[1]);
  minutes.querySelector('[data-original]')?.remove();
  if(value%5){
   const item=document.createElement('div');
   item.dataset.original='';item.textContent=parts[1];
   item.onclick=()=>minutes.scrollTop=Math.ceil(value/5)*44;
   minutes.insertBefore(item,minutes.children[Math.ceil(value/5)]||null);
  }
  minutes.setAttribute('aria-valuemax',Math.max(55,value));
  cols.forEach((c,i)=>{c.scrollTop=(i?Math.ceil(value/5):Number(parts[0]))*44;c.onscroll()});
 }
 input.onclick=open;input.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();open()}};
 const [cancel,done]=panel.querySelectorAll('button');
 cancel.onclick=()=>panel.close();
 done.onclick=()=>{
  input.value=cols.map(c=>c.read()).join(':');panel.close();
  for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
 };
 return {destroy(){panel.remove();input.onclick=input.onkeydown=null}};
}

// Keep the page anchored while iOS resizes the visual viewport for the keyboard.
document.addEventListener('shown.bs.modal',e=>{
 if(!staffPhone())return;
 const box=e.target,y=scrollY,body=document.body,old=body.style.cssText,vv=window.visualViewport;
 Object.assign(body.style,{position:'fixed',top:-y+'px',width:'100%',overflow:'hidden'});
 let frame;
 function fit(){
  const height=vv?.height||innerHeight;
  box.style.setProperty('--keyboard-height',height+'px');
  box.style.setProperty('--keyboard-top',(vv?.offsetTop||0)+'px');
  box.classList.toggle('compact-editor',height<360);
  // Only scroll the form. scrollIntoView can pan the entire iOS layout viewport.
  const field=document.activeElement;
  if(!box.contains(field)||!field.matches('input,textarea,select'))return;
  const pane=field.closest('.modal-body');
  if(!pane)return;
  const area=pane.getBoundingClientRect(),rect=field.getBoundingClientRect();
  const gap=Math.min(12,Math.max(0,(area.height-rect.height)/2));
  if(rect.top<area.top+gap)pane.scrollTop+=rect.top-area.top-gap;
  else if(rect.bottom>area.bottom-gap)pane.scrollTop+=Math.min(rect.top-area.top,rect.bottom-area.bottom+gap);
 }
 function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(fit)}
 fit();
 vv?.addEventListener('resize',schedule);
 vv?.addEventListener('scroll',schedule);
 box.addEventListener('focusin',schedule);
 box.addEventListener('hidden.bs.modal',()=>{
  cancelAnimationFrame(frame);
  vv?.removeEventListener('resize',schedule);
  vv?.removeEventListener('scroll',schedule);
  box.removeEventListener('focusin',schedule);
  box.classList.remove('compact-editor');
  box.style.removeProperty('--keyboard-height');
  box.style.removeProperty('--keyboard-top');
  body.style.cssText=old;body.style.removeProperty('overflow');body.style.removeProperty('padding-right');
  scrollTo(0,y);
 },{once:true});
});
