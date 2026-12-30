'use strict';
// The service holds the current invoice. Voided snapshots retain their own URLs.
function invoices(db){
 return [...db.visits.filter(v=>v.invoiceNo),...(db.voidInvoices||[])];
}
function findInvoice(db,id,no){
 return invoices(db).find(v=>v.id===id&&(!no||encodeURIComponent(v.invoiceNo)===no));
}
function invoiceLink(v){
 return '#invoices/detail/'+encodeURIComponent(v.id)+'/'+encodeURIComponent(v.invoiceNo);
}
function invoiceNumber(db){
 const prefix='INV-'+today().replaceAll('-','')+'-';
 if(db.nextInvoice?.startsWith(prefix))return db.nextInvoice;
 let last=0;
 for(const {invoiceNo} of invoices(db)){
  if(invoiceNo.startsWith(prefix))last=Math.max(last,Number(invoiceNo.slice(prefix.length))||0);
 }
 return prefix+String(last+1).padStart(4,'0');
}
function invoiceMenu(v){
 if(!isAdmin())return '';
 if(v.paymentState==='cancelled'){
  const service=read().visits.find(row=>row.id===v.id);
  const decision=v.invoiceItems.some(item=>item.stockId)&&typeof v.restocked==='boolean'?
   `<span class="text-muted">${v.restocked?tr('Stock returned','已回补库存'):tr('Stock not returned','未回补库存')}</span>`:'';
  return decision+(service?.lastVoid===v.invoiceNo&&canInvoice(service)?`<button class="btn btn-outline-primary" data-stage="invoice" data-kind="visits" data-id="${esc(v.id)}">${icon('file-invoice')} ${register()}</button>`:'');
 }
 return `<div class="dropdown"><button class="btn btn-outline-primary dropdown-toggle w-100" data-bs-toggle="dropdown" data-bs-offset="0,12" aria-expanded="false">
 ${icon('adjustments-horizontal')} ${invoiceStatus(v)==='overdue'?tr('Resolve overdue invoice','处理逾期发票'):tr('Change status','更改状态')}</button>
 <div class="dropdown-menu dropdown-menu-end p-1">
 ${v.paymentState==='paid'||!['cash','transfer','card'].includes(billMethod(v))?'':`<button class="dropdown-item rounded" data-invoice-state="paid" data-number="${esc(v.invoiceNo)}"><i aria-hidden="true" class="ti ti-check text-success"></i> ${invoiceStates.paid}</button>`}
 <button class="dropdown-item rounded" data-invoice-state="cancelled" ${v.paidCents>v.refundedCents?'disabled':''} data-number="${esc(v.invoiceNo)}">${icon('ban')} ${invoiceStates.cancelled}</button>
 ${v.paidCents>v.refundedCents?`<small class="dropdown-item-text text-muted">${tr('Refund the balance before voiding.','请先退清款项再作废。')}</small>`:''}
 </div></div>`;
}
function confirmInvoiceState(btn){
 const {invoiceState:state,number}=btn.dataset;
 const id=location.hash.split('/')[2];
 const v=findInvoice(read(),id,encodeURIComponent(number));
 const voiding=state==='cancelled';
 if(!v||v.paymentState==='cancelled'||(!voiding&&v.paymentState!=='open'))return render();
 const title=voiding?tr('Void invoice?','确认作废发票？'):tr('Mark invoice as paid?','确认已收齐款项？');
 const message=voiding?tr('Voiding is permanent. Payments are not refunded automatically.','发票作废后无法恢复，已收款项不会自动退款。'):
 tr('Confirm you received the outstanding balance of ','请确认已收到剩余款项 ')+money(v.cents-(v.paidCents||0))+tr('.','。');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered"><div class="modal-content">
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${title}</h2><button class="btn-close" aria-label="${cancel}" data-bs-dismiss="modal"></button></div>
 <div class="modal-body"><strong>${esc(number)} · ${money(v.cents)}</strong><p class="mt-2 mb-0">${message}</p>
 ${voiding&&v.invoiceItems.some(line=>line.stockId)?`<div class="mt-3">
  <div class="form-label fw-semibold">${tr('Inventory handling','库存处理方式')} <span class="text-danger">*</span></div>
  <select id="return-stock" required class="form-select" aria-label="${tr('Inventory handling','库存处理方式')}">
   <option value="" disabled selected>${tr('Choose how to handle stock','请选择库存处理方式')}</option>
   <option value="yes">${tr('Return items to stock','回补库存')}</option>
   <option value="no">${tr('Do not return items to stock','不回补库存')}</option>
  </select>
  <small class="text-muted d-block mt-2">${tr('Only return stock if all items are unused.','仅在全部商品均未使用时选择回补库存。')}</small>
 </div>`:''}
 <div class="text-danger"  role="alert"></div></div>
 <div class="modal-footer gap-2"><button class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Go back','返回')}</button>
 <button id="confirm-invoice" class="btn ${voiding?'btn-danger':'btn-secondary'}">${voiding?tr('Void invoice','确认作废'):tr('Confirm payment','确认收款')}</button></div></div></div>`;
 modal=new bootstrap.Modal(editor);
 $('#confirm-invoice').onclick=async e=>{
  const db=read(),current=db.visits.find(x=>x.id===id);
  const fail=msg=>editor.querySelector('[role=alert]').textContent=msg;
  if(!current||current.invoiceNo!==number||current.paymentState!==v.paymentState)return fail(tr('Invoice changed. Reopen it.','发票状态已变化，请重新打开。'));
  const choice=$('#return-stock');
  if(choice&&!choice.value)return fail(tr('Choose how to handle stock.','请选择库存处理方式。'));
  const button=e.currentTarget;
  setButtonBusy(button,true);
  try{await writeLedger('/api/invoices/status',{number,state,expected:v.paymentState,expectedPaid:String(v.paidCents),expectedRefunded:String(v.refundedCents),restock:choice?.value||'no'})}
  catch(err){setButtonBusy(button,false);return fail(err.message)}
  history.replaceState(null,'',invoiceLink(v));
  closeForm();
  render();
  notify(invoiceStates[state]);
 };
 modal.show();
 enhanceSelects(editor);
 const stockChoice=$('#return-stock');
 if(stockChoice){
  const confirm=$('#confirm-invoice');
  confirm.disabled=true;
  jq(stockChoice).on('change.portal',()=>{confirm.disabled=busyButtons.has(confirm)||!stockChoice.value});
 }
}
