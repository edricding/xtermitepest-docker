'use strict';
(() => {
 const TYPES=document.documentElement.hasAttribute("data-field")?["service.assigned","inspection.signed","followup.required"]:['service.assigned','inspection.signed','followup.required','invoice.overdue','stock.low','contact.new','ops.server','ops.backup','ops.disk','ops.recovered'];
 const META={
  'ops.server':{icon:'server',tone:'stock',en:'Service check failed',zh:'服务器检查异常'},
  'ops.backup':{icon:'database',tone:'stock',en:'Backup failed or overdue',zh:'备份失败或超期'},
  'ops.disk':{icon:'alert-triangle',tone:'stock',en:'Low disk space',zh:'磁盘空间不足'},
  'ops.recovered':{icon:'circle-check',tone:'assigned',en:'System recovery',zh:'系统恢复'},
  'contact.new':{icon:'message-circle',tone:'assigned',en:'New website enquiry',zh:'官网新留言',shortEn:'Enquiry',shortZh:'客户留言'},
  'service.assigned':{icon:'clipboard-plus',tone:'assigned',en:'New service assigned',zh:'新订单指派',shortEn:'Assignment',shortZh:'订单指派'},
  'inspection.signed':{icon:'writing-sign',tone:'signed',en:'Inspection report signed',zh:'初检报告已签署',shortEn:'Signature',shortZh:'客户签名'},
  'followup.required':{icon:'clock-exclamation',tone:'followup',en:'Follow-up required',zh:'需要跟进',shortEn:'Follow-up',shortZh:'待跟进'},
  'invoice.overdue':{icon:'receipt',tone:'overdue',en:'Invoice overdue',zh:'发票已逾期',shortEn:'Overdue',shortZh:'逾期发票'},
  'stock.low':{icon:'alert-triangle',tone:'stock',en:'Low stock alert',zh:'库存不足',shortEn:'Low stock',shortZh:'库存预警'}
 };
 const infoTypes=new Set(['service.assigned','inspection.signed','ops.recovered']);
 const state={
  summary:{unread:0,recent:[]},summaryLoaded:false,summaryLoading:true,summaryError:false,
  page:{items:[],page:1,pages:1,limit:10,total:0,unread:0,loading:false,loaded:false,error:false},
  filters:{q:'',types:new Set(TYPES),read:'all',state:'all',from:'',to:''}
 };
 let started=false,summarySequence=0,listSequence=0,summaryBusy=false,summaryQueued=false,searchTimer=null;
 let datePicker=null,silentDate=false,actionBusy=false;
 const pendingReads=new Set();

 const text=value=>value==null?'':String(value);
 const typeMeta=type=>META[type]||{icon:'bell',tone:'assigned',en:'Notification',zh:'通知'};
 const typeLabel=type=>{const meta=typeMeta(type);return zh?meta.zh:meta.en};
 const shortTypeLabel=type=>{const meta=typeMeta(type);return zh?(meta.shortZh||meta.zh):(meta.shortEn||meta.en);};
 const plural=(n,singular,pluralWord)=>zh?`${n} ${singular}`:`${n} ${n===1?singular:pluralWord}`;

 function stamp(value){
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'—':date.toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'});
 }
 function relativeTime(value){
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return '—';
  const seconds=Math.max(0,Math.floor((Date.now()-date.getTime())/1000));
  if(seconds<60)return tr('Just now','刚刚');
  const minutes=Math.floor(seconds/60);
  if(minutes<60)return plural(minutes,zh?'分钟前':'minute ago',zh?'分钟前':'minutes ago');
  const hours=Math.floor(minutes/60);
  if(hours<24)return plural(hours,zh?'小时前':'hour ago',zh?'小时前':'hours ago');
  const days=Math.floor(hours/24);
  if(days<30)return plural(days,zh?'天前':'day ago',zh?'天前':'days ago');
  if(days<365){const months=Math.floor(days/30);return plural(months,zh?'个月前':'month ago',zh?'个月前':'months ago');}
  const years=Math.floor(days/365);
  return plural(years,zh?'年前':'year ago',zh?'年前':'years ago');
 }
 function serviceWhen(day,time){
  if(!day)return time||'—';
  let label=day;
  try{label=fmt(String(day)+'T00:00:00Z',{weekday:'short',day:'numeric',month:'short'});}catch{}
  return label+(time?' · '+time:'');
 }
 function overdueDays(item){
  if(Number.isFinite(Number(item.overdueDays)))return Number(item.overdueDays);
  const due=Date.parse(text(item.payload?.dueDate)+'T00:00:00Z');
  const current=Date.parse(today()+'T00:00:00Z');
  return Number.isFinite(due)&&Number.isFinite(current)?Math.max(0,Math.round((current-due)/86400000)):0;
 }
 function summaryFor(item){
  const p=item.payload||{};
  if(item.type.startsWith('ops.')){
   const since=stamp(p.startedAt);
   const label={disk:tr('Disk space','磁盘空间'),server:tr('Website and API','网站及接口'),backup:tr('Database backup','数据库备份')}[p.issue];
   if(p.monitorGap)return since+' – '+stamp(p.endedAt);
   if(p.endedAt)return [label,since+' – '+stamp(p.endedAt)].join(' · ');
   const help={
    disk:tr(p.usedPercent+'% used. Check disk usage.', '磁盘已用 '+p.usedPercent+'%，请检查空间占用。'),
    server:tr('Check HTTPS, the API and MySQL.', '请检查 HTTPS、接口和数据库。'),
    backup:tr('Check the backup job and Cloud Storage.', '请检查备份任务和云存储。')
   };
   return [since,help[p.issue]].join(' · ');
  }
  if(item.type==='service.assigned'){
   return [p.code,p.customerName,serviceWhen(p.day,p.time),p.pest].map(text).filter(Boolean).join(' · ');
  }
  if(item.type==='inspection.signed'){
   return (zh?[p.code,p.customerName,'签署于 '+stamp(p.signedAt),'报价 '+money(Number(p.quoteCents)||0)]:
    [p.code,p.customerName,'Signed '+stamp(p.signedAt),'Quote '+money(Number(p.quoteCents)||0)]).map(text).join(' · ');
  }
  if(item.type==='followup.required'){
   return [p.code,p.customerName,p.pest,text(p.plan)].map(text).filter(Boolean).join(' · ');
  }
  if(item.type==='invoice.overdue'){
   const days=overdueDays(item);
   return (zh?[p.invoiceNo,p.serviceCode,p.customerName,'未收 '+money(Number(p.outstandingCents)||0),
    '到期 '+text(p.dueDate),'逾期 '+days+' 天']:
    [p.invoiceNo,p.serviceCode,p.customerName,money(Number(p.outstandingCents)||0)+' outstanding',
     'Due '+text(p.dueDate),plural(days,'day overdue','days overdue')]).map(text).join(' · ');
  }
  if(item.type==='contact.new')return zh?'查看客户留言并联系客户':'Open the enquiry to contact the visitor';
  if(item.type==='stock.low'){
   const label=[text(p.brand),text(p.name)].filter(Boolean).join(' · ');
   return (zh?[label,'剩余 '+text(p.qty)+' '+text(p.unit),'预警数量 '+text(p.threshold)]:
    [label,text(p.qty)+' '+text(p.unit)+' remaining','Alert at '+text(p.threshold)]).map(text).join(' · ');
  }
  return '';
 }
 function notificationLink(item){
  const p=item?.payload||{};
  const path=(prefix,value)=>value?prefix+encodeURIComponent(value):'#notifications';
  switch(item?.type){
   case 'service.assigned':return path('#visits/detail/',p.serviceId);
   case 'inspection.signed':return path('#visits/inspection/',p.serviceId);
   case 'followup.required':return path('#visits/detail/',p.serviceId);
   case 'invoice.overdue':return p.serviceId&&p.invoiceNo?
    '#invoices/detail/'+encodeURIComponent(p.serviceId)+'/'+encodeURIComponent(p.invoiceNo):'#notifications';
   case 'contact.new':return path('#enquiries/',p.enquiryId);
   case 'stock.low':return path('#inventory/item/',p.productId);
   default:return '#notifications';
  }
 }
 function iconMarkup(item){
  const meta=typeMeta(item.type);
  return `<span class="notification-type-icon notification-tone-${meta.tone}" aria-hidden="true">${icon(meta.icon)}</span>`;
 }
 function badgeText(count){return count>99?'99+':String(count||0);}
 function badgeLabel(count){
  if(!count)return tr('Notifications','通知');
  return tr('Notifications, '+count+' unread','通知，'+count+' 条未读');
 }

 function compactItem(item){
  const unread=!item.readAt;
  const data=item.payload||{};
  const title=data.monitorGap?tr('Monitoring gap','监控中断'):typeLabel(item.type);
  let subject='',detail='',ref='';
  if(['service.assigned','inspection.signed','followup.required','invoice.overdue'].includes(item.type)){
   subject=data.customerName;
   ref=data.invoiceNo||data.code;
   if(item.type==='followup.required'){
    subject=[subject,data.pest].filter(Boolean).join(' · ');
    detail=data.plan;
   }else if(item.type==='inspection.signed'){
    detail=[tr('Quote ','报价 ')+money(Number(data.quoteCents)||0),stamp(data.signedAt)].join(' · ');
   }else if(item.type==='service.assigned'){
    detail=[serviceWhen(data.day,data.time),data.pest].filter(Boolean).join(' · ');
   }else{
    const days=overdueDays(item);
    detail=[tr('Outstanding ','未收 ')+money(Number(data.outstandingCents)||0),tr('Due ','到期 ')+text(data.dueDate),zh?'逾期 '+days+' 天':plural(days,'day overdue','days overdue')].join(' · ');
    ref=[ref,data.serviceCode].filter(Boolean).join(' · ');
   }
  }else detail=summaryFor(item);
  return `<a href="${esc(notificationLink(item))}" class="dropdown-item notification-item notification-menu-item${unread?' notification-unread':''}" data-notification-open="${esc(item.id)}">
   ${iconMarkup(item)}
   <span class="notification-compact-copy">
    <span class="notice-heading"><span class="notification-title">${unread?`<span class="notification-unread-dot"><span class="visually-hidden">${tr('Unread','未读')}</span></span>`:''}${esc(title)}</span>
     <time title="${esc(stamp(item.createdAt))}">${esc(relativeTime(item.createdAt))}</time></span>
    ${subject?`<strong class="notice-subject">${esc(subject)}</strong>`:''}
    ${detail?`<span class="notification-summary">${esc(detail)}</span>`:''}
    ${ref?`<span class="notice-ref">${esc(ref)}</span>`:''}
   </span></a>`;
 }
 function compactList(){
  if(state.summaryError&&!state.summaryLoaded)return `<div class="notification-menu-message">${icon('alert-circle')}<span>${tr('Notifications are unavailable. Try again.','通知暂时无法加载，请重试。')}</span><button type="button" class="btn btn-sm btn-outline-primary" data-notification-retry>${tr('Try again','重试')}</button></div>`;
  if(!state.summaryLoaded)return `<div class="notification-menu-message"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span><span>${tr('Loading notifications…','正在加载通知…')}</span></div>`;
  const warning=state.summaryError?`<div class="notification-menu-warning text-muted">${tr('Could not refresh notifications.','通知刷新失败。')} <button type="button" class="btn btn-link p-0 align-baseline" data-notification-retry>${tr('Retry','重试')}</button></div>`:'';
  if(!state.summary.recent.length)return warning+`<div class="notification-menu-message notification-menu-empty">${icon('inbox')}<span>${tr('No new notifications. You’re all caught up.','暂无新通知，一切已处理完毕。')}</span></div>`;
  return warning+state.summary.recent.map(compactItem).join('');
 }
 function bell(){
  const unread=state.summary.unread||0;
  return `<div class="topbar-item notification-topbar"><div class="dropdown">
   <button type="button" class="topbar-link btn btn-outline-primary btn-icon drop-arrow-none notification-bell" data-pop="alerts" aria-label="${esc(badgeLabel(unread))}" title="${tr('Notifications','通知')}" aria-haspopup="true" aria-expanded="false">
    ${icon('bell')}<span class="noti-icon-badge" id="notification-badge" ${unread?'':'hidden'}>${badgeText(unread)}</span>
   </button>
   <div class="dropdown-menu p-0 dropdown-menu-end dropdown-menu-lg notification-menu" id="alerts">
    <div class="p-3 border-bottom d-flex align-items-center gap-2 notification-menu-header">
     <h6 class="m-0 fs-16 fw-semibold me-auto">${tr('Notifications','通知')}</h6>
     <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none notification-read-all" id="notification-mark-all" data-notification-read-all ${unread?'':'disabled'}>${icon('checks')} ${tr('Mark all as read','全部标为已读')}</button>
    </div>
    <div class="notification-menu-list" id="notification-list" aria-live="polite">${compactList()}</div>
    <a href="#notifications" class="dropdown-item notification-item notify-item notification-view-all text-center border-top py-2" data-notification-view-all>${tr('View all notifications','查看全部通知')} ${icon('arrow-right')}</a>
   </div></div></div>`;
 }
 function updateReadAllButtons(){
  const empty=!(state.summary.unread>0);
  for(const button of document.querySelectorAll('[data-notification-read-all]'))button.disabled=empty||actionBusy;
 }
 function updateBellDom(){
  const unread=state.summary.unread||0;
  const badge=document.getElementById('notification-badge');
  if(badge){badge.hidden=!unread;badge.textContent=badgeText(unread);}
  const label=document.querySelector('.notification-bell');
  if(label)label.setAttribute('aria-label',badgeLabel(unread));
  const list=document.getElementById('notification-list');
  if(list)list.innerHTML=compactList();
  updateReadAllButtons();
 }
 function showActionError(message){
  if(typeof notify==='function')notify(message);
  else console.warn(message);
 }
 function syncLocalRead(id,readAt){
  let changed=false;
  const update=item=>{
   if(!item||item.id!==id||item.readAt)return item;
   changed=true;
   return {...item,readAt,unread:false};
  };
  state.summary.recent=state.summary.recent.map(update);
  state.page.items=state.page.items.map(update);
  if(changed&&state.summary.unread>0)state.summary.unread-=1;
  return changed;
 }
 async function refreshSummary(){
  if(document.hidden)return;
  if(summaryBusy){summaryQueued=true;return;}
  summaryBusy=true;
  const serial=++summarySequence;
  try{
   const response=await fetch('/api/notifications/summary',{cache:'no-store'});
   if(response.status===401){loginExpired();return;}
   if(!response.ok)throw Error('Summary unavailable');
   const data=await response.json();
   if(serial!==summarySequence)return;
   const next={unread:Number(data.unread)||0,recent:Array.isArray(data.recent)?data.recent:[]};
   const changed=JSON.stringify(next)!==JSON.stringify(state.summary)||state.summaryError||!state.summaryLoaded;
   state.summary=next;
   state.summaryLoaded=true;state.summaryLoading=false;state.summaryError=false;
   if(changed)updateBellDom();else updateReadAllButtons();
  }catch{
   if(serial!==summarySequence)return;
   state.summaryLoading=false;state.summaryError=true;
   updateBellDom();
  }finally{
   summaryBusy=false;
   if(summaryQueued){summaryQueued=false;refreshSummary();}
  }
 }
 function hasFilters(){
  return Boolean(state.filters.q||state.filters.read!=='all'||state.filters.state!=='all'||
   state.filters.from||state.filters.to||state.filters.types.size!==TYPES.length);
 }
 function typeFilterText(){
  const selected=TYPES.filter(type=>state.filters.types.has(type));
  if(selected.length===TYPES.length)return tr('All types','全部类型');
  if(!selected.length)return tr('Select notification types','请选择通知类型');
  if(selected.length===1)return typeLabel(selected[0]);
  return tr(selected.length+' types selected','已选 '+selected.length+' 种类型');
 }
 function options(entries,selected){
  return entries.map(([value,label])=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`).join('');
 }
 function typeFilterMarkup(){
  return `<div class="dropdown" id="notification-type-filter">
   <button type="button" class="btn btn-outline-primary dropdown-toggle notification-filter-toggle" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false">
    ${icon('filter')}<span class="text-truncate notification-filter-label">${esc(typeFilterText())}</span>
   </button>
   <div class="dropdown-menu p-1" role="group" aria-label="${tr('Notification type','通知类型')}">
    ${TYPES.map(type=>`<label class="dropdown-item d-flex gap-2 align-items-center py-2">
     <input type="checkbox" class="form-check-input m-0" data-notification-type value="${esc(type)}" ${state.filters.types.has(type)?'checked':''}>
     ${iconMarkup({type})}<span>${esc(typeLabel(type))}</span></label>`).join('')}
   </div></div>`;
 }
 function pageShell(){
  return `<div class="heading"><h1>${tr('Notifications','通知')}</h1>
   <button type="button" class="btn btn-secondary" data-notification-read-all ${state.summary.unread?'':'disabled'}>${icon('check')} ${tr('Mark all as read','全部标为已读')}</button></div>
   <section class="card records notification-center">
    <div class="card-header notification-tools">
     <h2 class="mb-0 notification-tools-title">${tr('Notification history','通知记录')}</h2>
     <input type="search" id="notification-search" class="form-control" value="${esc(state.filters.q)}" placeholder="${tr('Search notifications','搜索通知')}" aria-label="${tr('Search notifications','搜索通知')}" autocomplete="off">
     <div class="notification-filter-group">
      ${typeFilterMarkup()}
      <select id="notification-read-filter" class="form-select" aria-label="${tr('Read status','阅读状态')}">
       ${options([['all',tr('All read states','全部阅读状态')],['unread',tr('Unread','未读')],['read',tr('Read','已读')]],state.filters.read)}
      </select>
      <select id="notification-state-filter" class="form-select" aria-label="${tr('Processing status','处理状态')}">
       ${options([['all',tr('All statuses','全部状态')],['pending',tr('Pending','待处理')],['resolved',tr('Resolved','已解除')],['info',tr('Information','信息通知')]],state.filters.state)}
      </select>
      <div class="input-group notification-date">
       <span class="input-group-text">${icon('calendar-event')}</span>
       <input id="notification-range" class="form-control" value="${esc(state.filters.from?state.filters.from+(state.filters.to&&state.filters.to!==state.filters.from?' to '+state.filters.to:''):'')}" placeholder="${tr('Received date range','接收日期范围')}" aria-label="${tr('Received date range','接收日期范围')}" autocomplete="off">
      </div>
      <button type="button" id="notification-reset-filters" class="btn btn-outline-primary btn-icon" title="${tr('Reset filters','重置筛选')}" aria-label="${tr('Reset filters','重置筛选')}">${icon('refresh')}</button>
     </div>
    </div>
    <div class="card-body p-0"><div id="notification-results" aria-live="polite">${resultsMarkup()}</div></div>
   </section>`;
 }
 function emptyMarkup(message,detail=''){
  return `<div class="notification-empty-state text-center text-muted">
   <span class="notification-empty-icon">${icon('inbox')}</span>
   <p class="mb-1 fw-semibold text-body">${esc(message)}</p>
   ${detail?`<small>${esc(detail)}</small>`:''}
  </div>`;
 }
 function statusMarkup(item){
  const key=item.state==='resolved'?'resolved':item.state==='pending'?'pending':'info';
  const labels={pending:tr('Pending','待处理'),resolved:tr('Resolved','已解除'),info:tr('Information','信息通知')};
  return `<span class="notification-status notification-status-${key}"><i class="notification-status-dot" aria-hidden="true"></i>${labels[key]}</span>`;
 }
 function paginationMarkup(){
  const {page,pages,total,limit}=state.page;
  if(!total)return '';
  const start=(page-1)*limit+1,end=Math.min(total,page*limit);
  if(document.body.classList.contains('staff-phone')){
   if(pages<=1)return '';
   return `<nav class="ph-pages" aria-label="${tr('Notification pages','通知分页')}">
    <small>${start===end?start:start+"–"+end} ${tr('of '+total,'共 '+total+' 条')}</small>
    <span>
     <button type="button" data-notification-page="${page-1}" aria-label="${tr('Previous page','上一页')}" ${page<=1?'disabled':''}>${icon('chevron-left')}</button>
     <b aria-current="page">${page} / ${pages}</b>
     <button type="button" data-notification-page="${page+1}" aria-label="${tr('Next page','下一页')}" ${page>=pages?'disabled':''}>${icon('chevron-right')}</button>
    </span>
   </nav>`;
  }
  const control=(number,content,label)=>`<li class="page-item${number===page?' active':''}">
   <button type="button" class="page-link" data-notification-page="${number}" aria-label="${esc(label)}" ${number===page?'aria-current="page"':''} ${number<1||number>pages?'disabled':''}>${content}</button></li>`;
  const first=Math.max(1,Math.min(page-2,pages-4));
  const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>{
   const number=first+i;
   return control(number,number,tr('Page '+number,'第 '+number+' 页'));
  }).join('');
  return `<div class="card-footer notification-pagination d-flex align-items-center justify-content-between flex-wrap gap-2">
   <small class="text-muted">${start}–${end} ${tr('of '+total,'共 '+total+' 条')}</small>
   <nav aria-label="${tr('Notification pages','通知分页')}"><ul class="pagination pagination-sm mb-0">
    ${control(page-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(page+1,icon('chevron-right'),tr('Next page','下一页'))}
   </ul></nav></div>`;
 }
 function fieldNotice(item){
  const data=item.payload||{};
  const unread=!item.readAt;
  const lines=[];
  const line=(symbol,value)=>{if(value)lines.push(`<span>${icon(symbol)}${esc(value)}</span>`)};
  if(item.type==='service.assigned'){
   line('calendar-event',serviceWhen(data.day,data.time));
   line('bug',data.pest);
  }else if(item.type==='inspection.signed'){
   line('writing-sign',stamp(data.signedAt));
   line('receipt',tr('Quote ','报价 ')+money(Number(data.quoteCents)||0));
  }else if(item.type==='followup.required'){
   line('bug',data.pest);
   line('clock',data.plan);
  }else line('info-circle',summaryFor(item));
  return `<article class="ph-message">
   <a class="ph-event" href="${esc(notificationLink(item))}" data-notification-open="${esc(item.id)}">
    <div class="ph-event-head">
     <b>${esc(typeLabel(item.type))}</b>
     <time title="${esc(stamp(item.createdAt))}">${esc(relativeTime(item.createdAt))}</time>
    </div>
    <div class="ph-event-body">
     <div class="ph-event-name">${unread?`<span class="ph-unread"><span class="visually-hidden">${tr('Unread','未读')}</span></span>`:''}<strong>${esc(data.customerName||'—')}</strong>${icon('chevron-right')}</div>
     <div class="ph-event-lines">${lines.join('')}</div>
     ${data.code?`<small>${tr('Service','服务编号')} <bdi>${esc(data.code)}</bdi></small>`:''}
    </div>
   </a>
   <div>${statusMarkup(item)}
    ${unread?`<button class="btn btn-light" data-notification-read="${esc(item.id)}">${icon('check')} ${tr('Mark as read','标为已读')}</button>`:''}</div>
  </article>`;
 }
 function tableMarkup(){
  if(document.body.classList.contains('staff-phone')){
   return state.page.items.map(fieldNotice).join('')+paginationMarkup();
  }
  const headers=[tr('Type','类型'),tr('Notification','通知'),tr('Received','接收时间'),tr('Status','状态'),tr('Actions','操作')];
  const rows=state.page.items.map(item=>{
   const unread=!item.readAt,link=notificationLink(item),title=item.payload?.monitorGap?tr('Monitoring gap','监控中断'):typeLabel(item.type);
   const viewLabel=tr('View details','查看详情');
   return `<tr class="notification-row${unread?' notification-unread':''}">
    <td data-label="${headers[0]}"><span class="notification-type-label">${iconMarkup(item)}<span class="notification-type-text">${esc(item.payload?.monitorGap?tr('Monitoring gap','监控中断'):shortTypeLabel(item.type))}</span></span></td>
    <td data-label="${headers[1]}" class="wrap"><div class="notification-copy">${unread?'<span class="notification-unread-dot" aria-hidden="true"></span>':''}<div><strong class="notification-title">${esc(title)}</strong><div class="notification-summary">${esc(summaryFor(item))}</div></div></div></td>
    <td data-label="${headers[2]}"><span>${esc(relativeTime(item.createdAt))}</span><small>${esc(stamp(item.createdAt))}</small></td>
    <td data-label="${headers[3]}">${statusMarkup(item)}</td>
    <td data-label="${headers[4]}" class="text-start justify-content-start"><div class="row-actions text-muted">
     <a class="${tableLink}" href="${esc(link)}" data-notification-open="${item.id}" title="${viewLabel}" aria-label="${viewLabel} · ${esc(title)}">${icon('eye')}</a>
     ${unread?`<button type="button" class="${tableButton}" data-notification-read="${item.id}" title="${tr('Mark as read','标为已读')}" aria-label="${tr('Mark as read','标为已读')} · ${esc(title)}">${icon('check')}</button>`:''}
    </div></td></tr>`;
  }).join('');
  return `<div class="table-responsive"><table class="table table-hover align-middle mb-0 notification-table">
   <thead class="bg-light-subtle"><tr>${headers.map(header=>`<th scope="col">${header}</th>`).join('')}</tr></thead>
   <tbody>${rows}</tbody></table></div>${paginationMarkup()}`;
 }
 function resultsMarkup(){
  if(!state.filters.types.size)return emptyMarkup(tr('Select at least one notification type.','请至少选择一种通知类型。'));
  if(state.page.error)return `<div class="alert alert-danger d-flex flex-wrap align-items-center gap-2 notification-error" role="alert"><span>${tr('Could not load notifications. Try again.','无法加载通知，请重试。')}</span><button type="button" class="btn btn-sm btn-outline-primary" data-notification-retry>${tr('Try again','重试')}</button></div>`;
  if(state.page.loading&&!state.page.loaded)return `<div class="notification-loading text-center text-muted"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span><span>${tr('Loading notifications…','正在加载通知…')}</span></div>`;
  if(!state.page.items.length){
   return hasFilters()?emptyMarkup(tr('No notifications match these filters.','没有符合条件的通知。'),tr('Try changing or clearing the filters.','请调整或清除筛选条件。')):
    emptyMarkup(tr('You have no notifications yet.','暂时没有通知。'),tr('New alerts and updates will appear here.','新的提醒和动态会显示在这里。'));
  }
  return tableMarkup();
 }
 function renderResults(){
  const root=document.getElementById('notification-results');
  if(root)root.innerHTML=resultsMarkup();
  updateReadAllButtons();
 }
 function updateFilterControls(){
  const label=document.querySelector('#notification-type-filter .notification-filter-label');
  if(label)label.textContent=typeFilterText();
  syncFilterTags(document.querySelector('#notification-type-filter'));
 }
 function bindDatePicker(){
  if(typeof flatpickr!=='function')return;
  if(datePicker){datePicker.destroy();datePicker=null;}
  const input=document.getElementById('notification-range');
  if(!input)return;
  datePicker=flatpickr(input,{
   mode:'range',locale:zh?'zh':'default',disableMobile:true,monthSelectorType:'static',dateFormat:'Y-m-d',
   defaultDate:state.filters.from?[state.filters.from,state.filters.to||state.filters.from]:[],
   onChange:(dates)=>{
    if(silentDate)return;
    state.filters.from=dates[0]?datePicker.formatDate(dates[0],'Y-m-d'):'';
    state.filters.to=dates[1]?datePicker.formatDate(dates[1],'Y-m-d'):state.filters.from;
    state.page.page=1;
    loadList();
   }
  });
 }
 function queryForPage(pageNumber){
  const params=new URLSearchParams();
  if(state.filters.q)params.set('q',state.filters.q);
  if(state.filters.types.size!==TYPES.length)params.set('types',TYPES.filter(type=>state.filters.types.has(type)).join(','));
  if(state.filters.read!=='all')params.set('read',state.filters.read);
  if(state.filters.state!=='all')params.set('state',state.filters.state);
  if(state.filters.from)params.set('from',state.filters.from);
  if(state.filters.to)params.set('to',state.filters.to);
  params.set('page',String(pageNumber));
  params.set('limit','10');
  return params;
 }
 async function loadList({quiet=false,page:nextPage}={}){
  if(!document.getElementById('notification-results'))return;
  const serial=++listSequence;
  if(!state.filters.types.size){
   state.page={...state.page,items:[],total:0,page:1,pages:1,loading:false,loaded:true,error:false};
   renderResults();return;
  }
  if(!quiet){
   state.page.loading=true;state.page.error=false;
   renderResults();
  }
  try{
   const response=await fetch('/api/notifications?'+queryForPage(nextPage||state.page.page),{cache:'no-store'});
   if(response.status===401){loginExpired();return;}
   if(!response.ok)throw Error('List unavailable');
   const data=await response.json();
   if(serial!==listSequence)return;
   state.page={items:Array.isArray(data.items)?data.items:[],page:Number(data.page)||1,pages:Number(data.pages)||1,
    limit:Number(data.limit)||10,total:Number(data.total)||0,unread:Number(data.unread)||0,loading:false,loaded:true,error:false};
   state.summary.unread=state.page.unread;
   updateBellDom();renderResults();
  }catch{
   if(serial!==listSequence)return;
   state.page.loading=false;state.page.loaded=true;state.page.error=true;
   renderResults();
  }
 }
 function resetFilters(){
  clearTimeout(searchTimer);
  state.filters.q='';state.filters.types=new Set(TYPES);state.filters.read='all';state.filters.state='all';
  state.filters.from='';state.filters.to='';state.page.page=1;
  const search=document.getElementById('notification-search');if(search)search.value='';
  const read=document.getElementById('notification-read-filter');if(read)read.value='all';
  const processing=document.getElementById('notification-state-filter');if(processing)processing.value='all';
  for(const box of document.querySelectorAll('[data-notification-type]'))box.checked=true;
  const input=document.getElementById('notification-range');if(input)input.value='';
  if(datePicker){silentDate=true;datePicker.clear(false);silentDate=false;}
  updateFilterControls();loadList();
 }
 function openPage(){
  const content=document.getElementById('content');
  content.innerHTML=pageShell();
  enhanceSelects(content);
  updateFilterControls();
  jq(content).find('#notification-read-filter,#notification-state-filter').on('change.portal',e=>{
   state.filters[e.target.id==='notification-read-filter'?'read':'state']=e.target.value;
   state.page.page=1;loadList();
  });
  bindDatePicker();
  updateReadAllButtons();
  loadList();
 }
 function findLocal(id){
  return [...state.summary.recent,...state.page.items].find(item=>item.id===id)||null;
 }
 async function markRead(id){
  if(!Number.isFinite(id)||pendingReads.has(id))return false;
  pendingReads.add(id);
  try{
   const response=await fetch('/api/notifications/'+id+'/read',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   if(response.status===401){loginExpired();return false;}
   if(response.status===404){showActionError(tr('This notification is no longer available.','该通知已不可用。'));await refresh({list:page==='notifications'});return false;}
   if(!response.ok)throw Error('Read failed');
   const changed=syncLocalRead(id,new Date().toISOString());
   if(changed){
    ++listSequence;++summarySequence;
    updateBellDom();
    if(page==='notifications'){
     loadList({quiet:true});
    }
   }
   refreshSummary();
   return true;
  }catch{
   showActionError(tr('Could not mark the notification as read. Try again.','无法将通知标为已读，请重试。'));
   return false;
  }finally{pendingReads.delete(id);}
 }
 async function markAllRead(){
  if(actionBusy||!(state.summary.unread>0))return;
  actionBusy=true;updateReadAllButtons();
  const now=new Date().toISOString();
  try{
   const response=await fetch('/api/notifications/read-all',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   if(response.status===401){loginExpired();return;}
   if(!response.ok)throw Error('Read all failed');
   ++listSequence;++summarySequence;
   const mark=item=>item.readAt?item:{...item,readAt:now,unread:false};
   state.summary.recent=state.summary.recent.map(mark);state.summary.unread=0;
   state.page.items=state.page.items.map(mark);state.page.unread=0;
   updateBellDom();
   if(page==='notifications'){await loadList({quiet:true});}
   await refreshSummary();
   if(typeof notify==='function')notify(tr('All notifications marked as read','已全部标为已读'));
  }catch{showActionError(tr('Could not mark all notifications as read. Try again.','无法将全部通知标为已读，请重试。'));}
  finally{actionBusy=false;updateReadAllButtons();}
 }
 function refresh({list=false}={}){
  if(document.hidden)return Promise.resolve();
  const tasks=[refreshSummary()];
  if(list&&document.getElementById('notification-results'))tasks.push(loadList({quiet:true}));
  return Promise.all(tasks).catch(()=>{});
 }
 function init(){
  if(started)return;
  started=true;
  refresh();
 }

 document.addEventListener('click',async event=>{
  const bellButton=event.target.closest('.notification-bell');
  if(bellButton){
   if(bellButton.getAttribute('aria-expanded')==='false')refresh();
  }
  const viewAll=event.target.closest('[data-notification-view-all]');
  if(viewAll){if(typeof closePop==='function')closePop();return;}
  const open=event.target.closest('[data-notification-open]');
  if(open){
   const id=Number(open.dataset.notificationOpen);
   const item=findLocal(id);
   if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey){return;}
   event.preventDefault();
   // Recheck ownership even for read notices, then refresh the SPA data
   // so a just-assigned order can open before the next directory poll.
   const origin=location.hash;
   if(!item||!await withBusyButton(open,()=>markRead(id)))return;
   try{
    if(item.type==='stock.low')await loadLedger();
    else await Promise.all([loadServices(),loadCustomers(),loadLedger()]);
   }catch(error){showActionError(error.message);return;}
   if(origin!==location.hash)return;
   const target=notificationLink(item)||open.getAttribute('href');
   if(target===location.hash)render();
   else if(target&&target!=='#notifications')location.hash=target;
   return;
  }
  const read=event.target.closest('[data-notification-read]');
  if(read){event.preventDefault();await withBusyButton(read,()=>markRead(Number(read.dataset.notificationRead)));return;}
  const all=event.target.closest('[data-notification-read-all]');
  if(all){event.preventDefault();await withBusyButton(all,markAllRead);return;}
  const retry=event.target.closest('[data-notification-retry]');
  if(retry){
   event.preventDefault();
   if(document.getElementById('notification-results'))loadList();else refreshSummary();
   return;
  }
  const pageButton=event.target.closest('[data-notification-page]');
  if(pageButton){
   event.preventDefault();
   const field=pageButton.closest('.ph-pages');
   await loadList({page:Number(pageButton.dataset.notificationPage)});
   if(field)document.querySelector('#notification-results')?.scrollIntoView({block:'start'});
   return;
  }
  if(event.target.closest('#notification-reset-filters')){event.preventDefault();resetFilters();}
 });
 document.addEventListener('change',event=>{
  const target=event.target;
  if(target.matches('[data-notification-type]')){
   if(target.checked)state.filters.types.add(target.value);else state.filters.types.delete(target.value);
   state.page.page=1;updateFilterControls();loadList();

  }
 });
 document.addEventListener('input',event=>{
  if(event.target.id!=='notification-search')return;
  clearTimeout(searchTimer);
  const value=event.target.value;
  searchTimer=setTimeout(()=>{state.filters.q=value.trim();state.page.page=1;loadList();},280);
 });

 function leavePage(){
  ++listSequence;clearTimeout(searchTimer);
  if(datePicker){datePicker.destroy();datePicker=null;}
 }
 window.xtNotifications={bell,init,refresh,openPage,leavePage,updateReadAllButtons};
})();
