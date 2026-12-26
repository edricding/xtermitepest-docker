'use strict';
function inspectionTitle(){return tr('Initial inspection report','初检报告')}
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
  place:v.place,pest:v.pest||v.issue,diagnosis:v.diagnosis,work:v.work,payment:v.payment,quoteMode:v.quoteMode,items:v.quoteItems
 };
}
function consentText(r){return r.terms[Number(zh)]}
function inspectionView(v){
 const r=v.inspectionReport,a=r.approval;
 const stamp=time=>new Date(time).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'});
 const info=(label,text)=>`<div><small>${label}</small><div>${esc(text||'—')}</div></div>`;
 const rows=r.items.map((x,i)=>`<tr><td>${String(i+1).padStart(2,'0')}</td><td>${esc(x.description)}</td><td>${esc(x.qty)}</td><td>${money(Math.round(x.unit*100))}</td><td>${money(itemAmount(x))}</td></tr>`).join('');
 return `<div class="report-shell">
 <div class="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
 <a class="btn btn-outline-primary" href="#visits/detail/${encodeURIComponent(v.id)}">${icon('arrow-left')} ${tr('Service details','服务详情')}</a>
 <div class="${a&&staffPhone()?'ph-signed-actions':'d-flex align-items-center flex-wrap gap-3'}">${approvalStatus(v)}
 ${a?staffPhone()&&v.pdfUrl?phDocument(v,'inspection'):`<button type="button" class="btn btn-secondary" id="print-inspection">${icon('printer')} ${tr('Print / Save PDF','打印 / 另存为 PDF')}</button>`:''}</div></div>
 ${a?'':`<aside class="d-print-none border rounded bg-white p-3 mb-3">
 <strong>${tr('Remote signature','远程签署')}</strong>
 <small class="d-block mt-2">${tr('Each action replaces the previous link. Anyone with the new link can sign for 7 days and view the PDF after signing.','每次操作都会替换旧链接。持有新链接的人可在 7 天内签署，签后可查看 PDF。')}</small>
 <div class="d-flex flex-wrap justify-content-end gap-2 mt-3">
 <button class="btn btn-outline-primary d-inline-flex align-items-center justify-content-center gap-2 flex-grow-1 flex-sm-grow-0 px-2 px-sm-3" data-invite="copy">${icon('link')} ${tr('Copy link','复制链接')}</button>
 <button class="btn btn-secondary d-inline-flex align-items-center justify-content-center gap-2 flex-grow-1 flex-sm-grow-0 px-2 px-sm-3" data-invite="email">${icon('mail')} ${tr('Email link','邮件发送')}</button></div>
 </aside>`}
 <article class="inspection-paper">
 <header class="d-flex align-items-center gap-2"><img width="38" height="38" alt="" src="../assets/images/brand/logo-dark.svg">
 <div><strong>${esc(r.company.name)}</strong><div class="text-muted fs-13">${esc(r.company.phone)} · ${esc(r.company.email)}</div></div>${documentQR(v.inspectionQr,v.capturing)}</header>
 <div class="report-heading"><div><h1>${inspectionTitle()}</h1>
 <strong>${esc(r.code)}</strong>
 <time datetime="${esc(r.created)}">${stamp(r.created)}</time></div>
 <div class="report-value"><small>${tr('Quoted total · AUD','报价合计 · 澳元')}</small><b>${money(itemSubtotal(r.items))}</b></div></div>
 <section class="inspection-meta">${info(client,r.customer)}${info(technician,r.technician)}${info(dateLabel,fmt(r.day)+' '+(r.time||''))}${info(address,r.place)}${info(pestLabel,r.pest)}${info(tr('Payment method','付款方式'),methods[r.payment])}</section>
 <section class="findings"><h2>${tr('Inspection findings','初检结果')}</h2><p>${esc(r.diagnosis)}</p>
 <h2>${tr('Proposed treatment','建议处理方案')}</h2><p>${esc(r.work)}</p>
 <div class="photo-list" data-set="${esc(v.photoSet)}" data-group="before"></div></section>
 <section><h2>${tr('Quote','报价')}</h2>
 <table class="inspection-lines"><thead><tr><th>#</th><th>${itemLabels[0]}</th><th>${itemLabels[1]}</th><th>${tr('Unit price','单价')}</th><th>${tr('Amount','金额')}</th></tr></thead><tbody>${rows}</tbody></table>
 <div class="quote-total"><span>${tr('Quoted total','报价合计')}</span><strong>AUD ${money(itemSubtotal(r.items))}</strong></div></section>
 <section><h2>${tr('Customer approval','客户确认')}</h2>
 ${a?`<p>${esc(a.consent)}</p>`:`<div class="p-3 mb-3 rounded bg-warning-subtle text-dark">
 <p class="mb-2">${esc(r.pricingNotice[Number(zh)])}</p>
 <label class="d-flex align-items-center gap-2 py-2 fw-semibold"><input class="form-check-input flex-shrink-0 m-0" type="checkbox" id="price-ack">${tr('I understand how the final price is determined.','我已知晓并理解以上报价说明。')}</label></div>`}
 ${a?`<img class="signed-mark" src="${esc(a.image)}" alt="${tr('Customer signature','客户签名')}">
 <strong>${esc(a.name)}</strong><div class="text-muted">${stamp(a.at)} · ${tr('Adelaide time','阿德莱德时间')}</div>`:
 `<button id="sign-report" disabled class="btn btn-secondary px-4">${icon('writing-sign')} ${tr('E-sign report','电子签名')}</button>`}</section>
 </article></div>`;
}
function signReport(visit){
 const r=visit.inspectionReport;
 if(r.approval)return;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" novalidate>
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${tr('Sign the report','签署初检报告')}</h2><button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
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
  if(current?.revision!==r.revision||current.approval)return fail(tr('This report has changed. Reopen it to review.','报告已更新，请重新打开核对。'));
  const approval={name,at:new Date().toISOString(),consent:r.pricingNotice[Number(zh)]+' '+consentText(r),image:canvas.toDataURL('image/png')};
  setButtonBusy(button,true);
  const finish=portalBusy.begin(form,tr('Archiving signed report','正在归档签署报告'),0);
  try{
   const page=await openServicePdf({...visit,inspectionReport:{...r,approval}},'inspection',true);
   if(!page)throw Error(tr('Capture interrupted. Please retry.','报告生成中断，请重试。'));
   const body=new FormData();
   body.set('pricingAccepted','yes');body.set('lang',zh?'zh':'en');
   body.set('name',name);body.set('consent',approval.consent);
   body.set('signature',await (await fetch(approval.image)).blob(),'signature.png');
   body.set('qrBox',JSON.stringify(page.qrBox));
   body.set('page',page.blob,'report.jpg');
   await saveArchive('approve',visit,body);
  }catch(err){
   setButtonBusy(button,false);
   return fail(err.message);
  }finally{finish()}
  editor.addEventListener('hidden.bs.modal',()=>{render();notify(tr('Report signed','报告已签署'))},{once:true});
  closeForm();
 };
 modal=new bootstrap.Modal(editor);modal.show();
}
