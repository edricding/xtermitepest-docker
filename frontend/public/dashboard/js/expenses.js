'use strict';
const expenseCategoryLabels={
 fuel:['Fuel','汽油'],travel:['Travel','差旅'],advertising:['Advertising','广告宣传'],
 office:['Office','办公'],repairs:['Repairs','维修'],insurance:['Insurance','保险'],other:['Other','其他']
};
const expenseStatusLabels={unpaid:['Unpaid','未支付'],paid:['Paid','已支付'],voided:['Voided','已作废']};
const expenseEmptyFilters=()=>({q:'',from:'',to:'',category:'',status:'',employee:''});
let expenseFilters=expenseEmptyFilters(),expensePage=1,expenseData=null,expenseLoading=false,expenseError='';
let expenseSerial=0,expenseCleanup=null,expenseDebounce=null;
const expenseCategoryLabel=code=>expenseCategoryLabels[code]?tr(expenseCategoryLabels[code][0],expenseCategoryLabels[code][1]):(code||tr('Other','其他'));
const expenseStatusLabel=status=>expenseStatusLabels[status]?tr(expenseStatusLabels[status][0],expenseStatusLabels[status][1]):status;
const expenseStatusOptions=()=>({all:tr('All statuses','全部状态'),...Object.fromEntries(Object.entries(expenseStatusLabels).map(([key,value])=>[key,tr(value[0],value[1])]))});
const expenseHasFilters=()=>Object.values(expenseFilters).some(Boolean);
const expenseTimestamp=value=>value?new Date(value).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'}):'—';
const expenseBytes=bytes=>bytes>=1048576?(bytes/1048576).toFixed(1)+' MB':Math.max(1,Math.round((bytes||0)/1024))+' KB';
function expensePersonName(person){return person?.name||'—'}
function expenseTeardownPage(){
 expenseSerial++;
 if(expenseDebounce){clearTimeout(expenseDebounce);expenseDebounce=null}
 if(expenseCleanup){const cleanup=expenseCleanup;expenseCleanup=null;try{cleanup()}catch{}}
}
function resetExpenseFilters(){
 expenseTeardownPage();
 expenseFilters=expenseEmptyFilters();expensePage=1;expenseData=null;expenseError='';expenseLoading=false;
}
function financeMenu(){
 const current=page==='expenses',open=['payments','expenses','payroll'].includes(page);
 return `<li class="side-nav-item ${open?'active':''}">
  <a class="side-nav-link" data-bs-toggle="collapse" href="#sidebarFinance" role="button" aria-controls="sidebarFinance" aria-expanded="${open}">
   <span class="menu-icon">${icon('report-money')}</span><span class="menu-text">${tr('Finance','财务管理')}</span><span class="menu-arrow"></span>
  </a>
  <div class="collapse${open?' show':''}" id="sidebarFinance"><ul class="sub-menu"><li class="side-nav-item ${page==='payments'?'active':''}">
   <a class="side-nav-link ${page==='payments'?'active':''}" href="#payments" ${page==='payments'?'aria-current="page"':''}><span class="menu-text">${labels.payments}</span></a>
  </li><li class="side-nav-item ${current?'active':''}">
   <a class="side-nav-link ${current?'active':''}" href="#expenses" ${current?'aria-current="page"':''}><span class="menu-text">${labels.expenses}</span></a>
  </li><li class="side-nav-item ${page==='payroll'?'active':''}">
   <a class="side-nav-link ${page==='payroll'?'active':''}" href="#payroll" ${page==='payroll'?'aria-current="page"':''}><span class="menu-text">${labels.payroll}</span></a>
  </li></ul></div>
 </li>`;
}
function expenseCategoryOptions(selected=''){
 return Object.entries(expenseCategoryLabels).map(([key,label])=>`<option value="${key}"${selected===key?' selected':''}>${esc(tr(label[0],label[1]))}</option>`).join('');
}
function expenseEmployeeChoices(selected=''){
 const rows=(directory.accounts||[]).filter(account=>['admin','staff'].includes(account.role));
 return `<option value="">${tr('No employee linked','不关联员工')}</option>`+rows.map(account=>
  `<option value="${esc(account.id)}"${selected===account.id?' selected':''}>${esc(account.name)}${account.employeeNo?' · XT'+esc(account.employeeNo):''}</option>`).join('');
}
function expenseServiceChoices(selected=''){
 const rows=[...(serviceList||[])].sort((a,b)=>(b.day||'').localeCompare(a.day||'')||(b.time||'').localeCompare(a.time||''));
 const known=rows.some(service=>service.id===selected);
 return `<option value="">${tr('No service linked','不关联工单')}</option>`+(!selected||known?'':`<option value="${esc(selected)}" selected>${esc(selected)}</option>`)+
  rows.map(service=>{
   const customer=customerList.find(row=>row.id===service.customer);
   return `<option value="${esc(service.id)}"${selected===service.id?' selected':''}>${esc(service.code)} · ${esc(customer?.name||'')}${service.day?' · '+esc(fmt(service.day)):''}</option>`;
  }).join('');
}
function expensePagination(data,finance=false){
 if(!data.total)return '';
 const control=(number,content,label)=>`<li class="page-item${number===data.page?' active':''}">
  <button type="button" class="page-link" data-${finance?"payment":"expense"}-page="${number}" aria-label="${esc(label)}" ${number===data.page?'aria-current="page"':''} ${number<1||number>data.pages?'disabled':''}>${content}</button></li>`;
 const first=Math.max(1,Math.min(data.page-2,data.pages-4));
 const numbers=Array.from({length:Math.min(5,data.pages)},(_,index)=>control(first+index,first+index,tr('Page '+String(first+index),'第 '+String(first+index)+' 页'))).join('');
 const start=(data.page-1)*data.limit+1,end=Math.min(data.page*data.limit,data.total);
 return `<div class="card-footer notification-pagination expense-pagination d-flex align-items-center justify-content-between flex-wrap gap-2">
  <small class="text-muted">${start}–${end} ${tr('of '+data.total,'共 '+data.total+' 条')}</small>
  <nav aria-label="${finance?tr('Payment pages','流水分页'):tr('Expense pages','支出分页')}"><ul class="pagination pagination-sm mb-0">
   ${control(data.page-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(data.page+1,icon('chevron-right'),tr('Next page','下一页'))}
  </ul></nav></div>`;
}
function expenseTable(data){
 if(!data.items.length)return `<section class="card"><div class="card-body"><div class="expense-empty">
  <span class="expense-empty-icon">${icon('receipt')}</span><h2>${expenseHasFilters()?tr('No matching expenses','没有匹配的支出'):tr('No expenses yet','还没有支出记录')}</h2>
  <p class="text-muted mb-0">${expenseHasFilters()?tr('Try clearing or changing the filters.','可以清空或调整筛选条件。'):tr('Use “New expense” to record the first operating expense.','点击“新增支出”记录第一笔日常经营支出。')}</p>
 </div></div></section>`;
 const headers=[tr('Incurred date','发生日期'),tr('Category','类别'),tr('Amount (AUD)','金额（澳元）'),tr('Payment status','支付状态'),tr('Paid on','支付日期'),tr('Employee / service','关联人员 / 工单'),tr('Receipt','凭证'),tr('Actions','操作')];
 const action=(item,op,symbol,label)=>`<button type="button" class="${tableButton}" data-expense-action="${op}" data-expense-id="${esc(item.id)}" title="${esc(label)}" aria-label="${esc(label)}">${icon(symbol)}</button>`;
 const rows=data.items.map(item=>{
  const active=item.status!=='voided';
  const association=[
   item.employeeName?`<span>${esc(item.employeeName)}</span>`:'',
   item.serviceCode?`<a class="link-primary" href="#visits/detail/${encodeURIComponent(item.serviceId)}">${esc(item.serviceCode)}</a>`:''
  ].filter(Boolean).join('<br>')||'—';
  const attachment=item.attachment?`<div class="expense-receipt">
   <span class="expense-receipt-name" title="${esc(item.attachment.name)}">${esc(item.attachment.name)}</span>
   <div class="row-actions text-muted">
    <a class="${tableButton}" href="${esc(item.attachment.url)}" target="_blank" rel="noopener" title="${tr('Preview receipt','预览凭证')}" aria-label="${tr('Preview receipt','预览凭证')}">${icon('eye')}</a>
    <a class="${tableButton}" href="${esc(item.attachment.downloadUrl)}" title="${tr('Download receipt','下载凭证')}" aria-label="${tr('Download receipt','下载凭证')}">${icon('download')}</a>
   </div></div>`:'—';
  const tone=item.status==='voided'?'dark':item.status==='paid'?'success':'warning';
  const voidNote=item.status==='voided'&&item.voidReason?`<small class="d-block text-muted expense-void-reason" title="${esc(item.voidReason)}">${esc(item.voidReason)}</small>`:'';
  return `<tr data-expense-id="${esc(item.id)}" data-incurred="${esc(item.incurred)}" data-status="${esc(item.status)}">
   <td data-label="${headers[0]}">${item.incurred?esc(fmt(item.incurred)):'—'}</td>
   <td data-label="${headers[1]}">${esc(expenseCategoryLabel(item.category))}</td>
   <td data-label="${headers[2]}"><strong>${money(item.amountCents)}</strong></td>
   <td data-label="${headers[3]}"><span class="fs-14 fw-normal"><i class="ti ti-circle-filled fs-12 text-${tone}" aria-hidden="true"></i> ${esc(expenseStatusLabel(item.status))}</span>${voidNote}</td>
   <td data-label="${headers[4]}">${item.paid?esc(fmt(item.paid)):'—'}</td>
   <td data-label="${headers[5]}">${association}</td>
   <td data-label="${headers[6]}">${attachment}</td>
   <td data-label="${headers[7]}" class="text-start"><div class="row-actions text-muted">
    ${action(item,'view','eye',tr('View expense','查看支出'))}${active?action(item,'edit','pencil',edit)+action(item,'void','ban',tr('Void expense','作废支出')):''}
   </div></td></tr>`;
 }).join('');
 return `<section class="card records expense-records"><div class="card-header d-flex align-items-center flex-wrap gap-2"><h2 class="card-title mb-0 me-auto">${tr('Expense records','支出记录')}</h2></div>
  <div class="card-body"><div class="table-responsive"><table class="table table-hover align-middle mb-0 expense-table" id="expense-table">
   <thead class="bg-light-subtle"><tr>${headers.map(header=>`<th scope="col">${header}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>
  </table></div></div>${expensePagination(data)}</section>`;
}
function expenseResultsMarkup(){
 if(expenseLoading)return `<div class="card expense-state"><div class="card-body d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span>${tr('Loading expenses…','正在加载支出…')}</div></div>`;
 if(expenseError)return `<div class="card expense-state"><div class="card-body"><div class="text-danger" role="alert">${esc(expenseError)}</div><button type="button" class="btn btn-outline-primary mt-3" data-expense-action="retry">${icon('refresh')} ${tr('Try again','重试')}</button></div></div>`;
 if(!expenseData)return '';
 const totals=expenseData.totals;
 const metric=(label,value,kind)=>`<div class="expense-summary-card ${kind}"><span>${label}</span><strong>${money(value)}</strong></div>`;
 return `<div class="expense-summary" aria-label="${tr('Expense totals','支出汇总')}">
   ${metric(tr('Total','总额'),totals.totalCents,'total')}${metric(tr('Paid','已付'),totals.paidCents,'paid')}${metric(tr('Unpaid','未付'),totals.unpaidCents,'unpaid')}
  </div>
  <p class="expense-scope-note text-muted">${icon('calendar-event')} ${tr('Totals cover all matching records by incurred date, not only this page. Voided records are excluded.','汇总按发生日期筛选，统计全部匹配结果而非当前页，并排除已作废记录。')}</p>
  ${expenseTable(expenseData)}`;
}
function paintExpenseResults(){
 const box=$('#expense-results');
 if(!box)return;
 if(expenseLoading)box.setAttribute('aria-busy','true');else box.removeAttribute('aria-busy');
 box.innerHTML=expenseResultsMarkup();
}
async function loadExpenses(){
 if(!document.getElementById("expense-filter-search"))return;
 const serial=++expenseSerial;
 expenseLoading=true;expenseError='';expenseData=null;paintExpenseResults();
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(expenseFilters))if(value)params.set(key,value);
 params.set('page',String(expensePage));
 let response;
 try{response=await fetch('/api/expenses?'+params.toString(),{cache:'no-store'})}
 catch{if(serial===expenseSerial&&page==='expenses'){expenseLoading=false;expenseError=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');paintExpenseResults()}return}
 if(serial!==expenseSerial||page!=='expenses')return;
 if(response.status===401){location.replace('../login.html');return}
 if(!response.ok){
  expenseLoading=false;
  expenseError=response.status===403?tr('Only administrators can view expenses.','只有管理员可以查看支出。'):
   tr('Unable to load expenses. Try again.','无法加载支出，请重试。');
  paintExpenseResults();return;
 }
 let result;
 try{result=await response.json()}catch{if(serial===expenseSerial){expenseLoading=false;expenseError=tr('Unable to load expenses. Try again.','无法加载支出，请重试。');paintExpenseResults()}return}
 if(serial!==expenseSerial||page!=='expenses')return;
 if(result.page>result.pages){expensePage=result.pages;loadExpenses();return}
 expenseData=result;expenseLoading=false;expenseError='';paintExpenseResults();
}
function bindExpenseFilters(){
 const search=$('#expense-filter-search');
 if(search){
  search.value=expenseFilters.q;
  search.oninput=()=>{
   clearTimeout(expenseDebounce);
   const value=search.value;
   expenseDebounce=setTimeout(()=>{
    if(page!=='expenses')return;
    expenseFilters.q=value.trim();expensePage=1;loadExpenses();
   },260);
  };
 }
 const change=(id,key)=>jq('#'+id).on('change.portal',event=>{
  expenseFilters[key]=event.target.value;expensePage=1;loadExpenses();
 });
 change('expense-filter-category','category');change('expense-filter-status','status');change('expense-filter-employee','employee');
 const range=$('#expense-filter-date'),picker=range?flatpickr(range,{
  mode:'range',locale:zh?'zh':'default',disableMobile:true,monthSelectorType:'static',dateFormat:'Y-m-d',
  defaultDate:expenseFilters.from?[expenseFilters.from,expenseFilters.to||expenseFilters.from]:null,
  onChange:(selected,_,instance)=>{
   expenseFilters.from=selected[0]?instance.formatDate(selected[0],'Y-m-d'):'';
   expenseFilters.to=selected[1]?instance.formatDate(selected[1],'Y-m-d'):expenseFilters.from;
   expensePage=1;loadExpenses();
  }
 }):null;
 const reset=$('#expense-filter-reset');
 if(reset)reset.onclick=()=>{resetExpenseFilters();expensesPage()};
 expenseCleanup=()=>{if(picker)picker.destroy()};
}
function expensesPage(){
 if(!isAdmin())return;
 releaseSelects($('#content'));
 expenseTeardownPage();
 const employeeChoices=`<option value="">${tr('All employees','全部员工')}</option>`+(directory.accounts||[]).filter(account=>['admin','staff'].includes(account.role)).map(account=>
  `<option value="${esc(account.id)}"${expenseFilters.employee===account.id?' selected':''}>${esc(account.name)}${account.employeeNo?' · XT'+esc(account.employeeNo):''}</option>`).join('');
 const statusChoices=Object.entries(expenseStatusOptions()).map(([key,label])=>`<option value="${key}"${expenseFilters.status===key?' selected':''}>${esc(label)}</option>`).join('');
 const categoryChoices=`<option value="">${tr('All categories','全部类别')}</option>`+expenseCategoryOptions(expenseFilters.category);
 document.title=labels.expenses+' · X Termite';
 $('#content').innerHTML=`<div class="heading"><h1>${labels.expenses}</h1><button type="button" class="btn btn-secondary" data-expense-action="new">${icon('plus')} ${add.expenses}</button></div>
 <section class="card expense-filter-card"><div class="card-body">
  <div class="expense-filters" role="search">
   <div class="expense-filter expense-search-field"><label for="expense-filter-search">${tr('Keyword','关键词')}</label><input type="search" id="expense-filter-search" class="form-control" placeholder="${tr('Notes, employee, service or receipt','备注、员工、工单或凭证')}" value="${esc(expenseFilters.q)}"></div>
   <div class="expense-filter"><label for="expense-filter-category">${tr('Category','类别')}</label><select id="expense-filter-category" class="form-select">${categoryChoices}</select></div>
   <div class="expense-filter"><label for="expense-filter-status">${tr('Payment status','支付状态')}</label><select id="expense-filter-status" class="form-select">${statusChoices}</select></div>
   <div class="expense-filter"><label for="expense-filter-employee">${tr('Employee','员工')}</label><select id="expense-filter-employee" class="form-select">${employeeChoices}</select></div>
   <div class="expense-filter expense-date-field"><label for="expense-filter-date">${tr('Incurred date','发生日期')}</label><div class="input-group"><span class="input-group-text">${icon('calendar-event')}</span><input id="expense-filter-date" class="form-control" aria-label="${tr('Incurred date range','发生日期范围')}" placeholder="${tr('Start and end date','起止日期')}"></div></div>
   <button type="button" id="expense-filter-reset" class="btn btn-outline-primary btn-icon expense-reset" title="${tr('Clear filters','清空筛选')}" aria-label="${tr('Clear filters','清空筛选')}">${icon('refresh')}</button>
  </div>
 </div></section>
 <div id="expense-results" class="expense-results">${expenseResultsMarkup()}</div>`;
 enhanceSelects($('#content'));
 bindExpenseFilters();
 expenseLoading=true;paintExpenseResults();
 loadExpenses();
}
function expenseFind(id){return expenseData?.items.find(item=>item.id===String(id))}
function expenseFormValues(form){
 const values=Object.fromEntries(new FormData(form));
 return {
  incurred:String(values.incurred||'').trim(),paid:String(values.paid||'').trim(),
  category:String(values.category||''),amount:String(values.amount||'').trim(),
  employeeId:String(values.employeeId||''),serviceId:String(values.serviceId||''),notes:String(values.notes||'')
 };
}
function expenseAmountCents(text){
 if(!/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/.test(text))return null;
 const [whole,fraction='']=text.split('.');
 const cents=Number(whole)*100+Number((fraction+'00').slice(0,2));
 return cents>0&&cents<=9999999999?cents:null;
}
function expenseIsoDate(text){
 if(!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(text))return false;
 const parsed=new Date(text+'T00:00:00Z');
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===text;
}
function expenseErrorText(status,code){
 if(status===413)return tr('The receipt is too large. Choose a file up to 10 MiB.','凭证过大，请选择不超过 10 MiB 的文件。');
 if(status===409)return tr('This expense changed or was already voided. The latest record has been loaded; review it again.','这笔支出已变更或已作废。已读取最新记录，请重新核对。');
 if(status===503&&code==='receipt_upload_failed')return tr('The receipt could not be stored. No changes were saved. Please try again.','凭证保存失败，本次未写入或修改支出，请重试。');
 if(status===403)return tr('Only administrators can manage expenses.','只有管理员可以管理支出。');
 if(status===400)return tr('Check the fields and receipt. Amount must be positive with up to two decimals; receipts must be a valid JPEG, PNG, WebP or PDF.','请检查字段和凭证。金额须大于零且最多两位小数；凭证须为有效且扩展名一致的 JPEG、PNG、WebP 或 PDF。');
 return tr('Unable to save the expense. Try again.','无法保存支出，请重试。');
}
async function submitExpenseRequest(url,options,errorNode,afterConflict){
 let response;
 try{response=await fetch(url,{cache:'no-store',...options})}
 catch{errorNode.textContent=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');return null}
 if(response.status===401){location.replace('../login.html');return null}
 let body=null,code='';
 try{body=await response.json()}catch{}
 if(response.ok)return body||true;
 if(body?.error)code=body.error;
 errorNode.textContent=expenseErrorText(response.status,code);
 if(response.status===409&&afterConflict)await afterConflict();
 return null;
}
function openExpenseView(record){
 if(!record||!isAdmin())return;
 const item=record,attachment=item.attachment;
 const row=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
 const receipt=attachment?`<div class="expense-receipt-detail"><small>${esc(attachment.name)} · ${esc(attachment.mime)} · ${expenseBytes(attachment.size)}</small>
  <div class="d-flex flex-wrap gap-2 mt-2"><a class="btn btn-outline-primary btn-sm" href="${esc(attachment.url)}" target="_blank" rel="noopener">${icon('eye')} ${tr('Preview','预览')}</a>
  <a class="btn btn-outline-primary btn-sm" href="${esc(attachment.downloadUrl)}">${icon('download')} ${tr('Download','下载')}</a></div></div>`:'—';
 const voidInfo=item.status==='voided'?row(tr('Voided by','作废人'),esc(expensePersonName(item.voidedBy)))+
  row(tr('Voided at','作废时间'),esc(expenseTimestamp(item.voidedAt)))+row(tr('Void reason','作废原因'),esc(item.voidReason||'—')):'';
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content">
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${tr('Expense details','支出详情')}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><dl class="facts expense-details">
   ${row(tr('Amount','金额'),`<strong>${money(item.amountCents)}</strong>`)}
   ${row(tr('Category','类别'),esc(expenseCategoryLabel(item.category)))}
   ${row(tr('Payment status','支付状态'),`<span class="badge bg-${item.status==='voided'?'dark':item.status==='paid'?'success':'warning'}-subtle text-${item.status==='voided'?'dark':item.status==='paid'?'success':'warning'}">${expenseStatusLabel(item.status)}</span>`)}
   ${row(tr('Incurred date','发生日期'),esc(item.incurred?fmt(item.incurred):'—'))}
   ${row(tr('Paid on','支付日期'),esc(item.paid?fmt(item.paid):'—'))}
   ${row(tr('Employee','员工'),esc(item.employeeName||'—'))}
   ${row(tr('Service record','关联工单'),esc(item.serviceCode||'—'))}
   ${row(tr('Receipt','凭证'),receipt)}
   ${row(tr('Notes','备注'),item.notes?esc(item.notes).replaceAll('\n','<br>'):'—')}
   ${row(tr('Created by','创建人'),esc(expensePersonName(item.createdBy)))}
   ${row(tr('Created at','创建时间'),esc(expenseTimestamp(item.createdAt)))}
   ${row(tr('Last updated by','最后修改人'),esc(expensePersonName(item.updatedBy)))}
   ${row(tr('Last updated at','最后修改时间'),esc(expenseTimestamp(item.updatedAt)))}
   ${row(tr('Version','版本'),esc(String(item.version)))}
   ${voidInfo}
  </dl></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Close','关闭')}</button></div>
 </div></div>`;
 modal=new bootstrap.Modal(editor);modal.show();
}
function openExpenseDialog(mode,record){
 if(!isAdmin())return;
 const editing=mode==='edit',current=editing?record:null;
 if(editing&&(!current||current.status==='voided'))return;
 const title=editing?tr('Edit expense','编辑支出'):tr('New expense','新增支出');
 const currentAttachment=current?.attachment;
 const attachmentHint=editing&&currentAttachment?`<div class="expense-current-receipt mt-2"><span>${icon('paperclip')} ${tr('Current receipt:','当前凭证：')} ${esc(currentAttachment.name)}</span>
   <div class="form-check mt-1"><input type="checkbox" class="form-check-input" id="expense-remove-receipt"><label class="form-check-label" for="expense-remove-receipt">${tr('Remove the current receipt','移除当前凭证')}</label></div></div>`:'';
 const requestId=crypto.randomUUID?crypto.randomUUID():([1e7]+'-'+1e3+'-'+1e3+'-'+1e3+'-'+1e11).replace(/[018]/g,character=>
  (character^crypto.getRandomValues(new Uint8Array(1))[0]&15>>character/4).toString(16));
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" id="expense-form" novalidate autocomplete="off">
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${title}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><div class="row g-3">
   <div class="col-sm-6"><label class="form-label" for="expense-incurred">${tr('Incurred date','发生日期')} <span class="text-danger">*</span></label><input required class="form-control" id="expense-incurred" name="incurred" type="date" value="${esc(current?.incurred||'')}"></div>
   <div class="col-sm-6"><label class="form-label" for="expense-category">${tr('Category','类别')} <span class="text-danger">*</span></label><select required class="form-select" id="expense-category" name="category">${expenseCategoryOptions(current?.category||'')}</select></div>
   <div class="col-sm-6"><label class="form-label" for="expense-amount">${tr('Amount (AUD)','金额（澳元）')} <span class="text-danger">*</span></label><input required class="form-control" id="expense-amount" name="amount" inputmode="decimal" maxlength="11" placeholder="0.00" value="${current?esc((current.amountCents/100).toFixed(2)):''}"><small class="form-text">${tr('Greater than zero, up to two decimals.','必须大于零，最多两位小数。')}</small></div>
   <div class="col-sm-6"><label class="form-label" for="expense-paid">${tr('Paid on (optional)','实际支付日期（选填）')}</label><input class="form-control" id="expense-paid" name="paid" type="date" value="${esc(current?.paid||'')}"><small class="form-text">${tr('Leave blank when unpaid.','未支付请留空。')}</small></div>
   <div class="col-sm-6"><label class="form-label" for="expense-employee">${tr('Employee (optional)','员工（选填）')}</label><select class="form-select" id="expense-employee" name="employeeId">${expenseEmployeeChoices(current?.employeeId||'')}</select></div>
   <div class="col-sm-6"><label class="form-label" for="expense-service">${tr('Service record (optional)','关联服务单（选填）')}</label><select class="form-select" id="expense-service" name="serviceId">${expenseServiceChoices(current?.serviceId||'')}</select></div>
   <div class="col-12"><label class="form-label" for="expense-notes">${tr('Notes (optional)','备注（选填）')}</label><textarea class="form-control" id="expense-notes" name="notes" rows="3" maxlength="2000">${esc(current?.notes||'')}</textarea></div>
   <div class="col-12"><label class="form-label" for="expense-receipt">${tr('Receipt (optional)','凭证（选填）')}</label>
    <input class="form-control expense-file" id="expense-receipt" name="receipt" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf">
    <small class="form-text">${tr('One JPEG, PNG, WebP or PDF, up to 10 MiB. The filename must match the real file type. Stored privately.','可选一张 JPEG、PNG、WebP 或 PDF，最大 10 MiB。文件名扩展名须与真实类型一致，存入私有存储。')}</small>
    ${attachmentHint}
   </div>
  </div><div class="text-danger mt-2" role="alert" data-expense-error></div></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button><button type="submit" class="btn btn-secondary">${save}</button></div>
 </form></div>`;
 const form=editor.querySelector('#expense-form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-expense-error]');
 const fileInput=form.querySelector('#expense-receipt'),remove=form.querySelector('#expense-remove-receipt');
 if(fileInput&&remove){
  fileInput.onchange=()=>{if(fileInput.files?.length){remove.checked=false}};
  remove.onchange=()=>{if(remove.checked&&fileInput){fileInput.value=''}};
 }
 modal=new bootstrap.Modal(editor);modal.show();enhanceSelects(editor);releasePickers=attachPickers(editor,form);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  error.textContent='';
  const values=expenseFormValues(form);
  if(!values.incurred||!expenseIsoDate(values.incurred)){error.textContent=tr('Enter a valid incurred date.','请输入有效的发生日期。');form.querySelector('#expense-incurred').focus();return}
  if(values.paid&&!expenseIsoDate(values.paid)){error.textContent=tr('Enter a valid payment date or leave it blank.','请输入有效的支付日期，或留空。');form.querySelector('#expense-paid').focus();return}
  if(expenseAmountCents(values.amount)===null){error.textContent=tr('Enter an amount greater than zero with up to two decimals.','请输入大于零且最多两位小数的金额。');form.querySelector('#expense-amount').focus();return}
  if(values.notes.length>2000){error.textContent=tr('Notes can contain up to 2,000 characters.','备注最多 2,000 个字符。');return}
  const file=fileInput?.files?.[0];
  if(file){
   const extension=file.name.includes('.')?file.name.split('.').pop().toLowerCase():'';
   const allowed=['jpg','jpeg','png','webp','pdf'];
   if(file.size>10*1024*1024){error.textContent=expenseErrorText(413);return}
   if(!allowed.includes(extension)){error.textContent=expenseErrorText(400);return}
  }
  const body=new FormData(form);
  body.set('incurred',values.incurred);body.set('paid',values.paid);body.set('category',values.category);
  body.set('amount',values.amount);body.set('employeeId',values.employeeId);body.set('serviceId',values.serviceId);body.set('notes',values.notes);
  if(editing){body.set('version',String(current.version));body.set('removeReceipt',remove?.checked?'1':'0');if(file&&remove?.checked)remove.checked=false}
  else body.set('requestId',requestId);
  submit.disabled=true;
  try{
   const result=await submitExpenseRequest(editing?'/api/expenses/'+current.id:'/api/expenses',{method:editing?'PUT':'POST',body},error,
    async()=>{await loadExpenses()});
   if(!result)return;
   if(form.isConnected)closeForm();
   await loadExpenses();
   notify(editing?tr('Expense updated.','支出已修改。'):tr('Expense added.','支出已新增。'));
  }finally{if(form.isConnected)submit.disabled=false}
 };
}
function openExpenseVoid(record){
 if(!record||!isAdmin()||record.status==='voided')return;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="expense-void-form" novalidate>
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${tr('Void expense?','确认作废支出？')}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><p><strong>${esc(expenseCategoryLabel(record.category))} · ${money(record.amountCents)} · ${esc(fmt(record.incurred))}</strong></p>
   <p class="text-muted">${tr('Voiding is permanent. The record stays in history but is excluded from totals and can no longer be edited.','作废后无法恢复。记录仍保留用于历史查询，但不再计入汇总，也不能继续修改。')}</p>
   <label class="form-label" for="expense-void-reason">${tr('Reason for voiding','作废原因')} <span class="text-danger">*</span></label>
   <textarea class="form-control" id="expense-void-reason" rows="3" maxlength="500" required></textarea>
   <div class="text-danger mt-2" role="alert" data-expense-error></div></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Go back','返回')}</button><button type="submit" class="btn btn-danger">${tr('Void expense','确认作废')}</button></div>
 </form></div>`;
 const form=editor.querySelector('#expense-void-form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-expense-error]');
 modal=new bootstrap.Modal(editor);modal.show();
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  error.textContent='';
  const reason=form.querySelector('#expense-void-reason').value.trim();
  if(!reason){error.textContent=tr('Enter a reason for voiding this expense.','请填写作废原因。');form.querySelector('#expense-void-reason').focus();return}
  submit.disabled=true;
  try{
   const result=await submitExpenseRequest('/api/expenses/'+record.id+'/void',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:String(record.version),reason})},error,
    async()=>{await loadExpenses()});
   if(result===null)return;
   if(form.isConnected)closeForm();
   await loadExpenses();notify(tr('Expense voided.','支出已作废。'));
  }finally{if(form.isConnected)submit.disabled=false}
 };
}
document.addEventListener('click',event=>{
 const pageButton=event.target.closest('[data-expense-page]');
 if(pageButton){
  const pageNumber=Number(pageButton.dataset.expensePage);
  if(Number.isInteger(pageNumber)&&pageNumber>=1&&pageNumber!==expensePage){expensePage=pageNumber;loadExpenses();window.scrollTo({top:0,behavior:'instant'})}
  return;
 }
 const action=event.target.closest('[data-expense-action]');
 if(!action||page!=='expenses'&&!action.dataset.expenseAction?.match(/^(view|edit|void)$/))return;
 const operation=action.dataset.expenseAction,record=expenseFind(action.dataset.expenseId||'');
 if(operation==='new')return openExpenseDialog('create');
 if(operation==='retry')return loadExpenses();
 if(!record)return;
 if(operation==='view')openExpenseView(record);
 else if(operation==='edit')openExpenseDialog('edit',record);
 else if(operation==='void')openExpenseVoid(record);
});
