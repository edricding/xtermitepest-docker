'use strict';
const paymentKind=k=>k==='refund'?tr('Refund','退款'):tr('Payment','收款');
const paymentTitle=k=>k==='refund'?tr('Record refund','登记退款'):tr('Record payment','登记收款');
let paymentCleanup;

function paymentsPage(){
 document.title=labels.payments+' · X Termite';
 const root=$('#content');
 const options=entries=>Object.entries(entries).map(([key,label])=>`<option value="${key}">${esc(label)}</option>`).join('');
 root.innerHTML=`<div class="heading"><h1>${labels.payments}</h1>
 <a class="btn btn-outline-primary" href="#invoices">${icon('file-invoice')} ${labels.invoices}</a></div>
 <div class="card"><div class="card-body">
 <form class="row g-2 align-items-end" id="payment-filters">
 <div class="col-md-6 col-xl-4"><label for="pay-q" class="form-label">${tr('Invoice, service, customer or reference','发票、工单、客户或交易参考号')}</label>
 <input id="pay-q" class="form-control" name="q" type="search" maxlength="160"></div>
 <div class="col-md-6 col-xl-3"><label for="pay-date" class="form-label">${tr('Transaction dates','交易日期')}</label>
 <input class="form-control" id="pay-date" placeholder="${tr('All dates','全部日期')}"></div>
 <div class="col-5 col-xl-2"><label for="pay-kind" class="form-label">${tr('Type','类型')}</label>
 <select id="pay-kind" name="kind" class="form-select">${options({'':tr('All','全部'),receipt:paymentKind('receipt'),refund:paymentKind('refund')})}</select></div>
 <div class="col-5 col-xl-2"><label for="pay-method" class="form-label">${tr('Method','方式')}</label>
 <select id="pay-method" name="method" class="form-select">${options({'':tr('All','全部'),...methods})}</select></div>
 <div class="col-2 col-xl-1"><button class="btn btn-outline-primary" type="reset" aria-label="${tr('Reset filters','重置筛选')}">${icon('refresh')}</button></div>
 </form></div></div>
 <div id="payment-results" aria-live="polite"></div>`;
 const form=$('#payment-filters'),box=$('#payment-results');
 let seq=0,timer;
 const exactNumber=journalInvoice;form.elements.q.value=exactNumber;journalInvoice='';
 const picker=flatpickr($('#pay-date'),{mode:'range',dateFormat:'Y-m-d',locale:zh?'zh':'default',maxDate:today(),disableMobile:true,onChange:()=>load()});
 paymentCleanup=()=>{picker.destroy();clearTimeout(timer);seq++};
 enhanceSelects(form);
 jq(form).find('select').on('change.portal',()=>load());
 form.onsubmit=e=>{e.preventDefault();load()};
 form.onreset=()=>setTimeout(()=>{if(form.isConnected){picker.clear(false);jq(form).find('select').trigger('change.select2');load()}});
 form.elements.q.oninput=()=>{clearTimeout(timer);timer=setTimeout(load,300)};
 box.onclick=e=>{
  const button=e.target.closest('[data-payment-page]');
  if(button)load(Number(button.dataset.paymentPage));
 };
 async function load(num=1){
  clearTimeout(timer);
  const ticket=++seq,params=new URLSearchParams(new FormData(form));
  params.set('page',num);
  if(exactNumber&&params.get('q')===exactNumber){params.delete('q');params.set('number',exactNumber)}
  const dates=picker.selectedDates.map(d=>picker.formatDate(d,'Y-m-d'));
  if(dates.length){params.set('from',dates[0]);params.set('to',dates.at(-1))}
  box.setAttribute('aria-busy','true');
  try{
   const response=await fetch('/api/payments?'+params,{cache:'no-store'});
   if(response.status===401)return location.replace('../login.html');
   if(!response.ok)throw Error();
   const data=await response.json();
   if(ticket!==seq)return;
   const cards=[[tr('Payments received','实收总额'),data.receipts,'arrow-down-left'],[tr('Refunds','退款总额'),data.refunds,'arrow-up-right'],[tr('Net receipts','净收款'),data.receipts-data.refunds,'wallet']];
   const headers=[tr('Date','交易日期'),tr('Invoice','发票'),tr('Customer','客户'),tr('Type','类型'),tr('Method','方式'),tr('Amount (AUD)','金额 (AUD)'),tr('Recorded by','登记人'),tr('Reference / Notes','交易参考号 / 备注'),tr('Actions','操作')];
   const rows=data.items.map(row=>{
    const url=invoiceLink({id:row.serviceId,invoiceNo:row.number});
    return `<tr><td class="text-nowrap">${esc(fmt(row.date))}</td>
     <td><a href="${url}">${esc(row.number)}</a><small class="d-block text-muted">${esc(row.code)} ${row.status==='cancelled'?invoiceStates.cancelled:''}</small></td>
     <td>${esc(row.customer)}</td><td class="text-nowrap"><i class="ti ti-circle-filled fs-12 text-${row.kind==='refund'?'danger':'success'}"></i> ${paymentKind(row.kind)}</td>
     <td>${esc(methods[row.method]||row.method||'—')}</td><td class="text-nowrap fw-semibold">${row.kind==='refund'?'−':''}${money(row.cents)}</td>
     <td>${esc(row.operator||'—')}<small class="d-block text-muted">${esc(expenseTimestamp(row.recorded))}</small></td>
     <td class="text-break">${esc(row.reference||'—')}<small class="d-block text-muted">${esc(row.memo||'')}</small></td>
     <td><a class="${tableButton}" href="${url}" aria-label="${tr('View invoice','查看发票')}">${icon('eye')}</a></td></tr>`;
   }).join('');
   box.innerHTML=`<div class="row gx-2">${cards.map(([label,value,symbol])=>`<div class="col-md-4"><div class="card metric"><div class="card-body pair"><div>${label}<strong>${money(value)}</strong></div>${icon(symbol)}</div></div></div>`).join('')}</div>
   <section class="card"><div class="card-header"><h2 class="card-title mb-0">${tr('Transactions','交易流水')}</h2></div>
   <div class="card-body table-responsive"><table class="table table-striped align-middle mb-0"><thead><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
   <tbody>${rows||`<tr><td colspan="9" class="text-center py-4">${tr('No transactions found. Record a payment or refund from an invoice.','没有匹配的流水。请在发票详情中登记收款或退款。')}</td></tr>`}</tbody></table></div>${expensePagination(data,true)}</section>`;
  }catch{if(ticket===seq)box.innerHTML=`<button class="btn btn-outline-primary" data-payment-page="${num}">${tr('Unable to load. Retry','读取失败，点击重试')}</button>`}
  finally{if(ticket===seq)box.removeAttribute('aria-busy')}
 }
 load();
}

// Keep payment activity outside the archived invoice and print surface.
function paymentPanel(v){
 if(!isAdmin())return '';
 const net=v.paidCents-v.refundedCents;
 const action=(kind,symbol)=>`<button type="button" class="btn btn-outline-primary" data-cash-kind="${kind}" data-number="${esc(v.invoiceNo)}">${icon(symbol)} ${paymentTitle(kind)}</button>`;
 return `<section class="card d-print-none"><div class="card-body d-flex flex-wrap align-items-center gap-3">
 ${[[tr('Received','累计收款'),v.paidCents],[tr('Refunded','累计退款'),v.refundedCents],[tr('Net receipts','净收款'),net]].map(([label,n])=>`<div class="me-3"><small class="text-muted d-block">${label}</small><strong>${money(n)}</strong></div>`).join('')}
 <div class="tools ms-auto"><a href="#payments" data-journal="${esc(v.invoiceNo)}" class="btn btn-outline-primary">${icon('list')} ${tr('History','收付流水')}</a>
 ${v.paymentState==='open'?action('receipt','cash'):''}${net>0?action('refund','arrow-back-up'):''}</div></div></section>`;
}
let journalInvoice='';
document.addEventListener('click',event=>{
 const link=event.target.closest('[data-journal]');
 if(link)journalInvoice=link.dataset.journal;
 const btn=event.target.closest('[data-cash-kind]');
 if(!btn||!isAdmin())return;
 const v=invoices(read()).find(row=>row.invoiceNo===btn.dataset.number);
 if(v)cashForm(v,btn.dataset.cashKind);
});
function cashForm(v,kind){
 const refund=kind==='refund',limit=refund?v.paidCents-v.refundedCents:v.cents-v.paidCents;
 const key=crypto.randomUUID();
 const tip=refund?tr('Record money already returned. This does not transfer funds, reopen the balance or return stock.','仅登记已退给客户的款项。系统不会转账、重新追收退款或回补库存。'):tr('Only record funds you have received.','请只登记实际到账的款项。');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content">
 <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${paymentTitle(kind)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body"><div class="d-flex justify-content-between flex-wrap gap-2"><strong>${esc(v.invoiceNo)}</strong><span>${refund?tr('Refundable','可退款'):tr('Outstanding','待收款')} <b>${money(limit)}</b></span></div>
 <p class="text-muted mt-1">${tip}</p><div class="row g-3">
 <div class="col-sm-6"><label class="form-label" for="cash-amount">${tr('Amount (AUD)','金额（澳元）')} *</label><input required class="form-control" type="text" inputmode="decimal" name="amount" id="cash-amount" placeholder="0.00" maxlength="11"></div>
 <div class="col-sm-6"><label class="form-label" for="cash-date">${tr('Transaction date','交易日期')} *</label><input class="form-control" type="date" id="cash-date" name="date" required value="${today()}"></div>
 <div class="col-sm-6"><label class="form-label" for="cash-method">${tr('Method','方式')} *</label><select class="form-select" name="method" id="cash-method">${['cash','transfer'].map(m=>`<option value="${m}" ${m===billMethod(v)?'selected':''}>${methods[m]}</option>`).join('')}</select></div>
 <div class="col-sm-6"><label class="form-label" for="cash-reference">${tr('Reference','交易参考号')}</label><input class="form-control" id="cash-reference" name="reference" maxlength="160"></div>
 <div class="col-12"><label class="form-label" for="cash-memo">${refund?tr('Refund reason *','退款原因 *'):tr('Notes','备注')}</label><textarea class="form-control" id="cash-memo" name="memo" maxlength="500" rows="2" ${refund?'required':''}></textarea></div></div>
 <div class="text-danger mt-2" role="alert"></div><div data-review class="fw-semibold"></div></div>
 <div class="modal-footer"><button class="btn btn-outline-primary" type="button" data-bs-dismiss="modal">${cancel}</button><button type="submit" class="btn btn-secondary">${tr('Review','核对')}</button></div></form></div>`;
 const form=editor.querySelector('form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]'),review=form.querySelector('[data-review]');
 let reviewed='';
 modal=new bootstrap.Modal(editor);modal.show();enhanceSelects(editor);releasePickers=attachPickers(editor,form);
 const picker=form.elements.date._flatpickr;
 picker.set('minDate',v.issuedOn);picker.set('maxDate',today());
 function reset(){reviewed='';review.textContent='';submit.textContent=tr('Review','核对');error.textContent=''}
 form.oninput=reset;jq(form).on('change',reset);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const data=Object.fromEntries(new FormData(form)),amount=expenseAmountCents(data.amount);
  if(!amount||amount>limit||!data.date||data.date<v.issuedOn||data.date>today()||(refund&&!data.memo.trim())){error.textContent=tr('Check the amount, date and required fields.','请核对金额、日期和必填项。');return}
  if(reviewed!==JSON.stringify(data)){
   reviewed=JSON.stringify(data);error.textContent='';
   review.textContent=[paymentKind(kind),money(amount),methods[data.method],fmt(data.date)].join(' · ');
   submit.textContent=tr('Confirm','确认登记');return;
  }
  setButtonBusy(submit,true);
  try{
   await writeLedger('/api/payments',{...data,kind,requestId:key,number:v.invoiceNo,expected:v.paymentState,expectedPaid:String(v.paidCents),expectedRefunded:String(v.refundedCents)});
   if(form.isConnected)closeForm();
   render();notify(tr('Transaction recorded.','流水已登记。'));
  }catch(err){error.textContent=err.message;setButtonBusy(submit,false)}
 };
}
