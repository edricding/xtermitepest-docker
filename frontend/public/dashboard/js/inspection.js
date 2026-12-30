'use strict';
function inspectionTitle(){return tr('Service Quote','服务报价单')}
function approvalStatus(v){
 const signed=v.inspectionReport?.approval;
 return `<span class="d-inline-flex align-items-center gap-1 fw-normal"><i class="ti ti-circle-filled fs-12 text-${signed?'success':'warning'}"></i>${signed?tr('Signed','已签署'):tr('Awaiting signature','待客户签署')}</span>`;
}
function reportLink(v){
 return `#visits/inspection/${encodeURIComponent(v.id)}`;
}
function makeReport(db,v){
 return {
  revision:crypto.randomUUID(),created:new Date().toISOString(),
  company:db.company||originalIssuer,customer:db.customers.find(c=>c.id===v.customer)?.name,
  technician:db.accounts.find(a=>a.id===v.staff)?.name,code:v.code,day:v.day,time:v.time,
  place:v.place,pest:v.pest||v.issue,diagnosis:v.diagnosis,work:v.work,payment:v.payment,validUntil:v.validUntil,quoteMode:v.quoteMode,items:v.quoteItems,
  discount:Number(v.quoteDiscount||0).toFixed(2),discountReason:v.discountReason||''
 };
}
function consentText(r){return r.terms[Number(zh)]}
// Screen only. The PDF capture path still uses the original paper template.
function quoteScreen(v){
 const r=v.inspectionReport,a=r.approval;
 if(!a||!r.quoteNo||!v.pdfUrl)return inspectionView(v);
 const sub=itemSubtotal(r.items),discount=Math.round((r.discount||0)*100),total=money(sub-discount);
 const pair=(label,value)=>`<div><dt>${label}</dt><dd>${esc(value||'—')}</dd></div>`;
 const stamp=new Date(a.at).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'});
 const service='#visits/detail/'+encodeURIComponent(v.id);
 const from=fieldOrigins.get(reportLink(v))?.from||service;
 const label=from===service?tr('Service details','服务详情'):from.startsWith('#visits/documents/')?documentsTitle():tr('Back','返回');
 const back=`<a class="quote-back btn btn-outline-primary" href="${esc(from)}">${icon('arrow-left')} ${label}</a>`;
 return `<div class="quote-screen">
 <div class="heading"><h1>${inspectionTitle()}</h1>
 <div class="tools invoice-actions"><a class="btn btn-outline-primary" href="${service}">${icon('clipboard-check')} ${esc(v.code)}</a>
 ${staffPhone()?phDocument(v,'inspection'):`<button id="print-inspection" class="btn btn-secondary">${icon('printer')}${tr('Print / Save PDF','打印 / 另存为 PDF')}</button>${desktopPdfDelivery(v,'inspection')}`}${back}</div></div>
 <div class="invoice-ledger">
 <header class="ledger-head"><div><div class="ledger-id"><h2>${esc(r.quoteNo)}</h2>${approvalStatus(v)}</div>
 <p>${esc(r.customer)} · ${esc(r.place)}</p></div>
 <div class="ledger-total"><span>${tr('Quoted total · AUD','报价合计 · 澳元')}</span><strong>${total}</strong></div></header>
 <section class="card ledger-lines"><h3>${tr('Quote items','报价明细')}</h3>
 ${documentLicenses(r.company)}
 <dl class="ledger-info">${pair(tr('Quote date','报价日期'),fmt(r.quoteDate))}${pair(tr('Valid until','有效期至'),fmt(r.validUntil))}${pair(tr('Payment method','付款方式'),methods[r.payment])}</dl>
 <table><thead><tr>${[...itemLabels,tr('Amount','金额')].map(x=>`<th scope="col">${x}</th>`).join('')}</tr></thead>
 <tbody>${r.items.map(x=>`<tr><td>${esc(x.description)}</td><td>${esc(x.qty)}</td><td>${money(Math.round(x.unit*100))}</td><td>${money(itemAmount(x))}</td></tr>`).join('')}</tbody></table>
 <dl class="ledger-sums">${pair(tr('Subtotal','小计'),money(sub))}${discount?pair(tr('Discount','折扣')+' · '+r.discountReason,'−'+money(discount)):''}${pair(tr('Quoted total','报价合计'),total)}</dl>
 <small class="text-end px-3 pb-3">${esc(r.gstNote||r.company.gstNote||'')}</small>
 <h3>${tr('Service details','服务详情')}</h3>
 <dl class="ledger-info">${pair(tr('Reference','服务编号'),r.code)}${pair(tr('Service date','服务日期'),fmt(r.day)+' · '+r.time)}${pair(tr('Technician','技师'),r.technician)}${pair(tr('Pest type','虫害类型'),r.pest)}</dl></section>
 <aside class="card ledger-account"><h3>${tr('Customer approval','客户确认')}</h3>
 <div class="quote-proof"><strong>${esc(a.name)}</strong><small>${stamp} · ${tr('Adelaide time','阿德莱德时间')}</small>
 <img class="signed-mark" src="${esc(a.image)}" alt="${tr('Customer signature','客户签名')}">
 <details><summary>${tr('Signed terms','签署条款')}</summary>${esc(a.consent)}</details></div>
 ${quoteControls(v)}</aside></div></div>`;
}
function inspectionView(v){
 const r=v.inspectionReport,a=r.approval;
 const stamp=time=>new Date(time).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'});
 const info=(label,text)=>`<div><small>${label}</small><div>${esc(text||'—')}</div></div>`;
 const rows=r.items.map((x,i)=>`<tr><td>${String(i+1).padStart(2,'0')}</td><td>${esc(x.description)}</td><td>${esc(x.qty)}</td><td>${money(Math.round(x.unit*100))}</td><td>${money(itemAmount(x))}</td></tr>`).join('');
 return `<div class="report-shell">
 <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
 ${staffPhone()?`<a class="quote-back" aria-label="Back" href="#visits/detail/${esc(v.id)}">${icon('arrow-left')}</a>`:` <a class="btn btn-outline-primary" href="#visits/detail/${encodeURIComponent(v.id)}">${icon('arrow-left')} ${tr('Service details','服务详情')}</a>`}
 <div class="${a&&staffPhone()?'ph-signed-actions':'d-flex align-items-center flex-wrap gap-3'}">${approvalStatus(v)}
 ${a?staffPhone()&&v.pdfUrl?phDocument(v,'inspection'):`<button type="button" class="btn btn-secondary d-inline-flex align-items-center gap-2" id="print-inspection">${icon('printer')} ${tr('Print / Save PDF','打印 / 另存为 PDF')}</button>${desktopPdfDelivery(v,'inspection')}`:''}</div></div>
 ${quoteControls(v)}
 ${r.expired?`<p class="alert alert-warning">${tr('Quote expired. Void and reissue to collect a signature.','报价已过期，请作废后重新报价。')}</p>`:''}
 ${a||orderLocked(v)||r.expired?'':`<aside class="d-print-none border rounded bg-white p-3 mb-3">
 <strong>${tr('Remote signature','远程签署')}</strong>
 <small class="d-block mt-2">${tr('Each action replaces the previous link. Anyone with the new link can sign for up to 7 days or until the quote expires, whichever comes first, and view the PDF after signing.','每次操作都会替换旧链接。签署期限最长 7 天，且不超过报价有效期，签后可查看 PDF。')}</small>
 <div class="d-flex flex-wrap justify-content-end gap-2 mt-3">
 <button class="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 flex-grow-1 flex-sm-grow-0 px-2 px-sm-3" data-invite="copy">${icon('link')} ${tr('Copy link','复制链接')}</button>
 <button class="btn btn-secondary d-inline-flex align-items-center justify-content-center gap-2 flex-grow-1 flex-sm-grow-0 px-2 px-sm-3" data-invite="email">${icon('mail')} ${tr('Email link','邮件发送')}</button></div>
 </aside>`}
 <article class="inspection-paper">
 <header class="d-flex align-items-center gap-2"><img width="38" height="38" alt="" src="../assets/images/brand/logo-dark.svg">
 <div><strong>${esc(r.company.name)}</strong><div class="text-muted fs-13">${esc(r.company.phone)} · ${esc(r.company.email)}</div></div>${documentQR(v.inspectionQr,v.capturing)}</header>
 <div class="report-heading"><div><h1>${inspectionTitle()}</h1>
 <strong>${esc(r.quoteNo||r.code)}</strong>
 <time datetime="${esc(r.created)}">${stamp(r.created)}</time></div>
 <div class="report-value"><small>${tr('Quoted total · AUD','报价合计 · 澳元')}</small><b>${money(itemSubtotal(r.items)-Math.round((r.discount||0)*100))}</b></div></div>
 <section class="inspection-meta">${info(client,r.customer)}${info(technician,r.technician)}${info(dateLabel,fmt(r.day)+' '+(r.time||''))}${info(address,r.place)}${info(pestLabel,r.pest)}${info(tr('Payment method','付款方式'),methods[r.payment])}</section>
 ${r.quoteNo?`<section class="inspection-meta">${info(tr('Service ID','服务编号'),r.code)}${info(tr('Customer email','客户邮箱'),r.customerEmail)}${info(tr('Valid until','有效期至'),fmt(r.validUntil))}${info('ABN',r.company.abn)}</section>`:`<section class="findings"><h2>${tr('Pest issues','虫害问题')}</h2><p>${esc(r.diagnosis)}</p>
 <h2>${tr('Proposed treatment','建议处理方案')}</h2><p>${esc(r.work)}</p>
 <div class="photo-list" data-set="${esc(v.photoSet)}" data-group="before"></div></section>`}
 <section><h2>${tr('Quote','报价')}</h2>
 <table class="inspection-lines"><thead><tr><th>#</th><th>${itemLabels[0]}</th><th>${itemLabels[1]}</th><th>${tr('Unit price','单价')}</th><th>${tr('Amount','金额')}</th></tr></thead><tbody>${rows}</tbody></table>
 ${Number(r.discount)>0?`<div class="d-flex justify-content-between py-2"><span>${tr('Subtotal','小计')}</span><span>${money(itemSubtotal(r.items))}</span></div>
 <div class="d-flex justify-content-between gap-2 pb-2"><span class="text-break">${tr('Discount','折扣')} · ${esc(r.discountReason)}</span><strong class="text-nowrap">−${money(Math.round(r.discount*100))}</strong></div>`:''}
 <div class="quote-total"><span>${tr('Quoted total','报价合计')}</span><strong>AUD ${money(itemSubtotal(r.items)-Math.round((r.discount||0)*100))}</strong></div></section>
 ${r.quoteNo&&(r.gstNote||r.company.gstNote)?`<p class="quote-gst">${esc(r.gstNote||r.company.gstNote)}</p>`:''}
 <section><h2>${tr('Customer approval','客户确认')}</h2>
 ${a?`<p>${esc(a.consent)}</p>`:r.expired?'':orderLocked(v)?orderBadge(v):`<div class="p-3 mb-3 rounded bg-warning-subtle text-dark">
 <p class="mb-2">${r.termsVersion===2&&r.quoteMode==='remote'?'<strong>'+tr('Remote quote','远程报价')+'</strong><br>':''}${esc(r.pricingNotice[Number(zh)])}</p>
 <label class="d-flex align-items-center gap-2 py-2 fw-semibold"><input class="form-check-input flex-shrink-0 m-0" type="checkbox" id="price-ack">${tr('I understand how the final price is determined.','我已知晓并理解以上报价说明。')}</label></div>`}
 ${a?`<img class="signed-mark" src="${esc(a.image)}" alt="${tr('Customer signature','客户签名')}">
 <strong>${esc(a.name)}</strong><div class="text-muted">${stamp(a.at)} · ${tr('Adelaide time','阿德莱德时间')}</div>`:
 orderLocked(v)||r.expired?'':`<button id="sign-report" disabled class="btn btn-secondary px-4">${icon('writing-sign')} ${tr('Sign Service Quote','电子签名')}</button>`}</section>
 </article></div>`;
}
function signReport(visit){
 const r=visit.inspectionReport;
 if(r.approval)return;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" novalidate>
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${tr('Sign Service Quote','签署服务报价单')}</h2><button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body">
 <p class="text-muted">${esc(r.code)} · ${esc(r.customer)}</p>
 <label for="signer" class="form-label">${tr('Your full name','签署人姓名')}</label>
 <input class="form-control" id="signer" maxlength="120" autocomplete="off" required>
 <div class="d-flex justify-content-between align-items-center mt-2">
 <strong>${tr('Sign below','请在下方签名')}</strong>
 <div><button type="button" id="undo-stroke" class="btn btn-link">${tr('Undo','撤销')}</button><button type="button" class="btn btn-link" id="erase">${tr('Clear','清空')}</button></div></div>
 <canvas id="signature-pad" width="960" height="480" aria-label="${tr('Signature','签名区')}"></canvas>
 <label class="d-flex gap-2 mt-3"><input type="checkbox" class="form-check-input flex-shrink-0" required>${esc(consentText(r))}</label>
 <div role="alert" class="text-danger mt-2"></div></div>
 <div class="modal-footer"><button class="btn btn-secondary w-100">${tr('Confirm and sign','确认签署')}</button></div></form></div>`;
 const canvas=$('#signature-pad'),ctx=canvas.getContext('2d'),form=editor.querySelector('form');
 const strokes=[];
 let pointer=null;
 function draw(){
  ctx.clearRect(0,0,960,480);
  ctx.lineWidth=5;ctx.strokeStyle='#18202e';ctx.lineCap=ctx.lineJoin='round';
  for(const points of strokes){
   ctx.beginPath();
   for(const [x,y] of points)ctx.lineTo(x,y);
   ctx.stroke();
  }
 }
 function point(e){
  if(pointer!==e.pointerId||!strokes.length)return;
  const rect=canvas.getBoundingClientRect();
  strokes.at(-1).push([(e.clientX-rect.left)*960/rect.width,(e.clientY-rect.top)*480/rect.height]);
  draw();
 }
 canvas.onpointerdown=e=>{
  if(pointer!==null||e.button!==0)return;
  $('#signer').blur();
  pointer=e.pointerId;
  canvas.setPointerCapture(pointer);
  strokes.push([]);point(e);
 };
 canvas.onpointermove=point;
 canvas.onlostpointercapture=e=>{if(pointer===e.pointerId)pointer=null};
 $('#undo-stroke').onclick=()=>{strokes.pop();draw()};
 $('#erase').onclick=()=>{strokes.length=0;draw()};
 form.onsubmit=async e=>{
  e.preventDefault();
  const button=form.querySelector('.modal-footer button');
  if(button.disabled)return;
  const fail=text=>form.querySelector('[role=alert]').textContent=text;
  const name=$('#signer').value.trim();
  if(!name||!form.checkValidity())return fail(tr('Enter your name and confirm your agreement.','请填写姓名并勾选同意。'));
  if(!strokes.some(s=>s.some(([x,y])=>Math.hypot(x-s[0][0],y-s[0][1])>14)))return fail(tr('Please sign in the box.','请在签名区手写签名。'));
  const db=read(),current=db.visits.find(x=>x.id===visit.id)?.inspectionReport;
  if(current?.revision!==r.revision||current.approval)return fail(tr('This Service Quote has changed. Reopen it to review.','报告已更新，请重新打开核对。'));
  const approval={name,at:new Date().toISOString(),consent:r.pricingNotice[Number(zh)]+' '+consentText(r),image:canvas.toDataURL('image/png')};
  setButtonBusy(button,true);
  const finish=portalBusy.begin(form,tr('Archiving signed quote','正在归档签署服务报价单'),0);
  try{
   const page=r.quoteNo?null:await openServicePdf({...visit,inspectionReport:{...r,approval}},'inspection',true);
   if(!page&&!r.quoteNo)throw Error(tr('Capture interrupted. Please retry.','报告生成中断，请重试。'));
   const body=new FormData();
   body.set('pricingAccepted','yes');body.set('lang',zh?'zh':'en');
   body.set('name',name);body.set('consent',approval.consent);
   body.set('signature',await (await fetch(approval.image)).blob(),'signature.png');
   if(page)body.set('qrBox',JSON.stringify(page.qrBox));
   if(page)body.set('page',page.blob,'report.jpg');
   await saveArchive('approve',visit,body);
  }catch(err){
   setButtonBusy(button,false);
   return fail(err.message);
  }finally{finish()}
  editor.addEventListener('hidden.bs.modal',()=>{render();notify(tr('Service Quote signed','服务报价单已签署'))},{once:true});
  closeForm();
 };
 modal=new bootstrap.Modal(editor);modal.show();
}

function quoteControls(v,menu=false){
 const active=!orderLocked(v)&&v.inspectionReport&&['unsigned','inspected'].includes(v.stage);
 if(!active&&!v.voidCount)return '';
 return `<div class="${menu?'sv-quote-items':'quote-tools d-print-none'}">
 ${v.voidCount?`<button type="button" class="${menu?'dropdown-item':'btn btn-outline-primary'}" data-quote-history="${esc(v.id)}">${icon('history')} ${tr('Voided quotes','作废记录')} (${v.voidCount})</button>`:''}
 ${active?`<button type="button" class="${menu?'dropdown-item':'btn btn-outline-danger'}" data-quote-void="${esc(v.id)}" data-quote-version="${esc(v.revision)}">${icon('circle-x')} ${tr('Void quote','作废报价单')}</button>`:''}</div>`;
}
document.addEventListener('click',async event=>{
 const btn=event.target.closest('[data-quote-void],[data-quote-history]');
 if(!btn||editor.classList.contains('show'))return;
 const history=!!btn.dataset.quoteHistory;
 const id=btn.dataset.quoteHistory||btn.dataset.quoteVoid;
 const v=read().visits.find(x=>x.id===id);
 if(!v||(!history&&v.revision!==btn.dataset.quoteVersion))return notify(tr('Reopen the service to see the latest quote.','请重新打开服务详情查看最新报价。'));
 const url='/api/services/'+encodeURIComponent(id)+'/quote-voids';
 const r=v.inspectionReport;
 const title=history?tr('Voided quotes','作废记录'):tr('Void Service Quote','作废服务报价单');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content quote-modal">
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${icon(history?'history':'file-x')} ${title}</h2>
 <button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body">
 <div class="quote-who"><div><strong>${esc(owner(read(),v))}</strong><small>${esc(v.code)}</small></div>${history?'':`<strong>AUD ${money(itemSubtotal(r.items)-Math.round((r.discount||0)*100))}</strong>`}</div>
 ${history?`<div class="quote-list" role="status">${tr('Loading…','加载中…')}</div>`:`
 <p class="quote-impact">${tr('The current signing and sharing links will stop working. The original stays in the archive. Issue a new quote and get a fresh signature before Final review.','当前签署和分享链接将失效，原件保留在作废记录中。请重新出具报价单并让客户签字，再进行验收。')}
 ${v.invoiceNo?tr('The existing invoice will not change.','已开发票不受影响。'):''}</p>
 <label class="form-label" for="quote-reason">${tr('Reason for voiding','作废原因')} <span class="text-danger">*</span></label>
 <textarea id="quote-reason" class="form-control" rows="3" required maxlength="500" placeholder="${tr('For example, the treatment area changed on site.','例如：现场确认的施工范围有变化。')}"></textarea>
 <label class="quote-check"><input class="form-check-input" type="checkbox" required><span>${tr('I confirm this quote should be voided. This cannot be undone.','我确认作废这份报价单，并知晓此操作无法撤销。')}</span></label>
 <div class="text-danger" role="alert"></div>`}</div>
 ${history?'':`<div class="modal-footer"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button><button type="submit" class="btn btn-danger" disabled>${tr('Void quote','确认作废')}</button></div>`}
 </form></div>`;
 modal=new bootstrap.Modal(editor);
 const form=editor.querySelector('form');
 modal.show();
 if(history){
  const list=form.querySelector('.quote-list');
  try{
   const res=await fetch(url,{cache:'no-store'});
   if(!res.ok)throw Error();
   const rows=(await res.json()).history;
   list.innerHTML=rows.map(x=>`<article><div class="quote-who"><strong>${tr('Version','版本')} ${x.version} · ${money(x.cents)}</strong><span>${x.signed?tr('Signed','已签署'):tr('Unsigned','未签署')}</span></div>
   <small>${esc(new Date(x.at).toLocaleString(lang,{dateStyle:'medium',timeStyle:'short',timeZone:'Australia/Adelaide'}))} · ${esc(x.operator)}</small>
   <p>${esc(x.reason)}</p><a class="btn btn-outline-primary" target="_blank" rel="noopener" href="${esc(x.pdf)}">${icon('file-text')} ${tr('View voided PDF','查看作废原件')}</a></article>`).join('');
  }catch{list.textContent=tr('Could not load history. Reopen to retry.','读取失败，请重新打开。')}
  return;
 }
 const reason=form.querySelector('textarea'),check=form.querySelector('input'),submit=form.querySelector('[type=submit]');
 let busy=false;
 const guard=e=>{if(busy)e.preventDefault()};
 editor.addEventListener('hide.bs.modal',guard);
 editor.addEventListener('hidden.bs.modal',()=>editor.removeEventListener('hide.bs.modal',guard),{once:true});
 form.oninput=()=>{submit.disabled=busy||!reason.value.trim()||!check.checked};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy||!reason.value.trim()||!check.checked)return;
  busy=true;
  form.inert=true;
  submit.textContent=tr('Voiding…','作废中…');
  try{
   const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reason:reason.value.trim(),confirmed:'yes',revision:v.revision})});
   if(!res.ok)throw Error();
   await loadServices();
   busy=false;
   closeForm();
   location.hash='visits/detail/'+id;
   render();
   notify(tr('Quote voided. Create a new Service Quote.','已作废，请重新出具服务报价单。'));
  }catch{
   busy=false;form.inert=false;submit.disabled=true;
   submit.textContent=tr('Void quote','确认作废');
   form.querySelector('[role=alert]').textContent=tr('Refresh the service and check the quote status before retrying.','请刷新服务详情，核对报价状态后再试。');
  }
 };
});
