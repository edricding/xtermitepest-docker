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
 let last=0;
 for(const {invoiceNo} of invoices(db)){
  if(invoiceNo.startsWith(prefix))last=Math.max(last,Number(invoiceNo.slice(prefix.length))||0);
 }
 return prefix+String(last+1).padStart(4,'0');
}
function archiveInvoice(db,v){
 const snapshot={id:v.id,customer:v.customer,code:v.code,payment:v.payment};
 for(const k of ['invoiceNo','legacyInvoiceNo','invoicePayment','issuer','paymentState','issuedOn','payBy',
  'billTo','jobLocation','invoiceItems','description','qty','unit','discount','reason','received','paidCents',
  'cents','paidAt','voidedAt','invoiceCreatedAt',...Object.keys(bankFields)]){
  if(Object.hasOwn(v,k)){snapshot[k]=v[k];delete v[k]}
 }
 (db.voidInvoices??=[]).unshift(snapshot);
 v.lastVoid=snapshot.invoiceNo;
}
function invoiceMenu(v){
 if(v.paymentState==='cancelled'){
  const service=read().visits.find(row=>row.id===v.id);
  return service?.lastVoid===v.invoiceNo&&canInvoice(service)?`<button class="btn btn-outline-primary" data-stage="invoice" data-kind="visits" data-id="${esc(v.id)}">${icon('file-invoice')} ${register()}</button>`:'';
 }
 return `<div class="dropdown"><button class="btn btn-outline-primary dropdown-toggle w-100" data-bs-toggle="dropdown" data-bs-offset="0,12" aria-expanded="false">
 ${icon('adjustments-horizontal')} ${tr('Change status','更改状态')}</button>
 <div class="dropdown-menu dropdown-menu-end p-1">
 ${v.paymentState==='paid'?'':`<button class="dropdown-item rounded" data-invoice-state="paid" data-number="${esc(v.invoiceNo)}"><i aria-hidden="true" class="ti ti-check text-success"></i> ${invoiceStates.paid}</button>`}
 <button class="dropdown-item rounded" data-invoice-state="cancelled" data-number="${esc(v.invoiceNo)}">${icon('ban')} ${invoiceStates.cancelled}</button>
 </div></div>`;
}
function confirmInvoiceState(btn){
 const {invoiceState:state,number}=btn.dataset;
 const id=location.hash.split('/')[2];
 const v=findInvoice(read(),id,encodeURIComponent(number));
 const voiding=state==='cancelled';
 if(!v||v.paymentState==='cancelled'||(!voiding&&v.paymentState!=='open'))return render();
 const title=voiding?tr('Void invoice?','确认作废发票？'):tr('Mark invoice as paid?','确认已收齐款项？');
 const message=voiding?tr('This permanently voids the invoice and returns the listed stock. It does not refund any payments.','发票作废后无法恢复，库存商品将按原数量退回。已收款项不会自动退款。'):
 tr('Confirm you received the outstanding balance of ','请确认已收到剩余款项 ')+money(v.cents-(v.paidCents||0))+tr('.','。');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered"><div class="modal-content">
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${title}</h2><button class="btn-close" aria-label="${cancel}" data-bs-dismiss="modal"></button></div>
 <div class="modal-body"><strong>${esc(number)} · ${money(v.cents)}</strong><p class="mt-2 mb-0">${message}</p><div class="text-danger" role="alert"></div></div>
 <div class="modal-footer gap-2"><button class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Go back','返回')}</button>
 <button id="confirm-invoice" class="btn ${voiding?'btn-danger':'btn-secondary'}">${voiding?tr('Void invoice','确认作废'):tr('Confirm payment','确认收款')}</button></div></div></div>`;
 modal=new bootstrap.Modal(editor);
 $('#confirm-invoice').onclick=()=>{
  const db=read(),current=db.visits.find(x=>x.id===id);
  const fail=msg=>editor.querySelector('[role=alert]').textContent=msg;
  if(!current||current.invoiceNo!==number||current.paymentState!==v.paymentState)return fail(tr('Invoice changed. Reopen it.','发票状态已变化，请重新打开。'));
  try{
   const now=new Date().toISOString();
   if(voiding){
    const old={...current};
    current.paymentState='cancelled';
    current.voidedAt=now;
    reconcileStock(db,old,current);
    archiveInvoice(db,current);
   }else{
    current.paymentState='paid';
    current.paidCents=current.cents;
    current.received=(current.cents/100).toFixed(2);
    current.paidAt=now;
   }
   localStorage.setItem(key,JSON.stringify(db));
  }catch(err){return fail(err.message)}
  history.replaceState(null,'',invoiceLink(v));
  closeForm();
  render();
  notify(invoiceStates[state]);
 };
 modal.show();
}
