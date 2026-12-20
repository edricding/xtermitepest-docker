'use strict';
const PAYROLL_STATUS_PAIRS={unpaid:['Unpaid','未支付'],paid:['Paid','已支付'],reversed:['Reversed','已冲销'],voided:['Voided','已作废']};
const PAYROLL_METHOD_PAIRS={cash:['Cash','现金'],transfer:['Bank transfer','银行转账']};
const PAYROLL_KIND_PAIRS={salary:['Salary','工资'],bonus:['Standalone bonus','单独奖金']};
const PAYROLL_COMPONENT_PAIRS={basic:['Basic pay','基本工资'],overtime:['Overtime','加班费'],bonus:['Bonus','奖金'],
 commission:['Commission','佣金'],allowance:['Allowance','补贴'],deduction:['Deduction','扣款'],other:['Other addition','其他收入调整']};
const PAYROLL_STATUSES=['unpaid','paid','reversed','voided'];
const PAYROLL_COMPONENT_FIELDS=['overtime','commission','allowance','deduction','other'];
const PAYROLL_AMOUNT_RE=/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/;
const PAYROLL_HOURS_RE=/^[0-9]{1,4}(?:\.[0-9]{1,2})?$/;
const PAYROLL_MAX_CENTS=9999999999;
const payrollLabel=(pairs,key,fallback)=>pairs[key]?tr(pairs[key][0],pairs[key][1]):(fallback??key);
const payrollStatusLabel=status=>payrollLabel(PAYROLL_STATUS_PAIRS,status,status);
const payrollStatusTone=status=>({unpaid:'warning',paid:'success',reversed:'info',voided:'secondary'})[status]||'secondary';
const payrollMethodLabel=method=>payrollLabel(PAYROLL_METHOD_PAIRS,method,method);
const payrollKindLabel=kind=>payrollLabel(PAYROLL_KIND_PAIRS,kind,kind);
const payrollComponentLabel=kind=>payrollLabel(PAYROLL_COMPONENT_PAIRS,kind,kind);
const payrollEmptyFilters=()=>({q:'',from:'',to:'',employee:'',statuses:[...PAYROLL_STATUSES]});
let payrollFilters=payrollEmptyFilters(),payrollPageNumber=1,payrollData=null,payrollLoading=false,payrollError='';
let payrollSerial=0,payrollCleanup=null,payrollDebounce=null;
const payrollHasFilters=()=>payrollFilters.q||payrollFilters.from||payrollFilters.to||payrollFilters.employee||payrollFilters.statuses.length!==PAYROLL_STATUSES.length;
const payrollTimestamp=value=>value?new Date(value).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'}):'—';
const payrollEmployeeText=record=>record.employeeName+(record.employeeNo?' · '+record.employeeNo:'');
function payrollStatusMarkup(status){return `<span class="fs-14 fw-normal"><i class="ti ti-circle-filled fs-12 text-${payrollStatusTone(status)}" aria-hidden="true"></i> ${esc(payrollStatusLabel(status))}</span>`}
function payrollTeardownPage(){
 payrollSerial++;
 payrollData=null;
 if(payrollDebounce){clearTimeout(payrollDebounce);payrollDebounce=null}
 if(payrollCleanup){const cleanup=payrollCleanup;payrollCleanup=null;try{cleanup()}catch{}}
}
function resetPayrollFilters(){
 payrollTeardownPage();
 payrollFilters=payrollEmptyFilters();payrollPageNumber=1;payrollData=null;payrollError='';payrollLoading=false;
}
function payrollPeriodText(record){
 return record.periodStart===record.periodEnd?fmt(record.periodStart):fmt(record.periodStart)+' – '+fmt(record.periodEnd);
}
function payrollEligible(id){
 return directory.accounts.some(a=>a.id===id&&a.active==='yes'&&['admin','staff'].includes(a.role));
}
function payrollEmployeeChoices(original,editing){
 const selected=original?.employeeId;
 const options=directory.accounts.filter(a=>(!editing||a.id!==selected)&&a.active==='yes'&&['admin','staff'].includes(a.role)).map(a=>
  new Option(a.name+(a.employeeNo?' · XT'+a.employeeNo:''),a.id,a.id===selected).outerHTML);
 if(editing&&original)options.unshift(new Option(payrollEmployeeText(original)+(payrollEligible(selected)?'':' · '+tr('Inactive','已停用')),selected,true,true).outerHTML);
 return `<option value="">${tr('Choose an employee','选择员工')}</option>`+options.join('');
}
function syncHistoricalEmployees(employees){
 const select=$('#payroll-filter-employee');
 if(!select)return;
 const known=new Set(Array.from(select.options,o=>o.value));
 for(const row of employees){
  if(!known.has(row.id))select.add(new Option(payrollEmployeeText(row)+' · '+tr('Archived','已归档'),row.id));
 }
 select.value=payrollFilters.employee;
 jq(select).trigger('change.select2');
}
function payrollFilterEmployeeChoices(){
 const rows=(directory.accounts||[]).filter(account=>['admin','staff'].includes(account.role));
 return `<option value="">${tr('All employees','全部员工')}</option>`+rows.map(account=>
  `<option value="${esc(account.id)}"${payrollFilters.employee===account.id?' selected':''}>${esc(account.name)}${account.employeeNo?' · XT'+esc(account.employeeNo):''}</option>`).join('');
}
function payrollPagination(data){
 if(!data.total)return '';
 const control=(number,content,label)=>`<li class="page-item${number===data.page?' active':''}">
  <button type="button" class="page-link" data-payroll-page="${number}" aria-label="${esc(label)}" ${number===data.page?'aria-current="page"':''} ${number<1||number>data.pages?'disabled':''}>${content}</button></li>`;
 const first=Math.max(1,Math.min(data.page-2,data.pages-4));
 const numbers=Array.from({length:Math.min(5,data.pages)},(_,index)=>control(first+index,first+index,tr('Page '+String(first+index),'第 '+String(first+index)+' 页'))).join('');
 const start=(data.page-1)*data.limit+1,end=Math.min(data.page*data.limit,data.total);
 return `<div class="card-footer notification-pagination payroll-pagination d-flex align-items-center justify-content-between flex-wrap gap-2">
  <small class="text-muted">${start}–${end} ${tr('of '+data.total,'共 '+data.total+' 条')}</small>
  <nav aria-label="${tr('Payroll pages','工资分页')}"><ul class="pagination pagination-sm mb-0">
   ${control(data.page-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(data.page+1,icon('chevron-right'),tr('Next page','下一页'))}
  </ul></nav></div>`;
}
function payrollTable(data){
 if(!data.items.length)return `<section class="card"><div class="card-body"><div class="expense-empty">
  <span class="expense-empty-icon">${icon('user-dollar')}</span><h2>${payrollHasFilters()?tr('No matching payroll records','没有匹配的工资记录'):tr('No payroll records yet','还没有工资记录')}</h2>
  <p class="text-muted mb-0">${payrollHasFilters()?tr('Try clearing or changing the filters.','可以清空或调整筛选条件。'):tr('Use “New payroll” to create the first record.','点击“新增工资”创建第一条工资记录。')}</p>
 </div></div></section>`;
 const headers=[tr('Payroll #','工资编号'),tr('Employee','员工'),tr('Payroll period / type','工资周期 / 类型'),tr('Payable (AUD)','应付工资（澳元）'),tr('Paid (AUD)','实付工资（澳元）'),tr('Status','状态'),tr('Paid on','支付日期'),tr('Actions','操作')];
 const action=(item,op,symbol,label)=>`<button type="button" class="${tableButton}" data-payroll-action="${op}" data-payroll-id="${esc(item.id)}" title="${esc(label)}" aria-label="${esc(label)}">${icon(symbol)}</button>`;
 const rows=data.items.map(item=>{
  let actions=action(item,'view','eye',tr('View payroll','查看工资'));
  if(item.status==='unpaid')actions+=action(item,'edit','pencil',tr('Edit payroll','编辑工资'))+action(item,'pay','cash-banknote',tr('Confirm payment','确认支付'))+action(item,'void','ban',tr('Void payroll','作废工资'));
  else if(item.status==='paid')actions+=action(item,'reverse','arrow-back-up',tr('Reverse and re-record','冲销工资并重录'));
  else if(payrollEligible(item.employeeId))actions+=action(item,'rebook','copy',tr('Re-record','重新录入'));
  return `<tr data-payroll-id="${esc(item.id)}" data-payroll-status="${esc(item.status)}" data-period-end="${esc(item.periodEnd)}">
   <td data-label="${headers[0]}"><strong>${esc(item.number)}</strong></td>
   <td data-label="${headers[1]}"><strong>${esc(item.employeeName)}</strong><small class="d-block text-muted">${esc(item.employeeNo||'—')}</small></td>
   <td data-label="${headers[2]}">${esc(payrollPeriodText(item))}<small class="d-block text-muted">${esc(payrollKindLabel(item.kind))}</small></td>
   <td data-label="${headers[3]}"><strong>${money(item.payableCents)}</strong></td>
   <td data-label="${headers[4]}">${money(item.paidCents)}</td>
   <td data-label="${headers[5]}">${payrollStatusMarkup(item.status)}${item.status==='reversed'&&item.reversedReason?`<small class="d-block text-muted payroll-row-note" title="${esc(item.reversedReason)}">${esc(item.reversedReason)}</small>`:''}${item.status==='voided'&&item.voidReason?`<small class="d-block text-muted payroll-row-note" title="${esc(item.voidReason)}">${esc(item.voidReason)}</small>`:''}</td>
   <td data-label="${headers[6]}">${item.paymentDate?esc(fmt(item.paymentDate)):'—'}</td>
   <td data-label="${headers[7]}" class="text-start"><div class="row-actions text-muted">${actions}</div></td></tr>`;
 }).join('');
 return `<section class="card records payroll-records"><div class="card-header d-flex align-items-center flex-wrap gap-2"><h2 class="card-title mb-0 me-auto">${tr('Payroll records','工资记录')}</h2></div>
  <div class="card-body"><div class="table-responsive"><table class="table table-hover align-middle mb-0 payroll-table" id="payroll-table">
   <thead class="bg-light-subtle"><tr>${headers.map(header=>`<th scope="col">${header}</th>`).join('')}</tr></thead><tbody>${rows}</tbody>
  </table></div></div>${payrollPagination(data)}</section>`;
}
function payrollResultsMarkup(){
 if(payrollLoading)return `<div class="card expense-state"><div class="card-body d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span>${tr('Loading payroll…','正在加载工资…')}</div></div>`;
 if(payrollError)return `<div class="card expense-state"><div class="card-body"><div class="text-danger" role="alert">${esc(payrollError)}</div><button type="button" class="btn btn-outline-primary mt-3" data-payroll-action="retry">${icon('refresh')} ${tr('Try again','重试')}</button></div></div>`;
 if(!payrollData)return '';
 const totals=payrollData.totals;
 const metric=(label,value,kind)=>`<div class="expense-summary-card ${kind}"><span>${label}</span><strong>${money(value)}</strong></div>`;
 return `<div class="expense-summary payroll-summary" aria-label="${tr('Payroll totals','工资汇总')}">
   ${metric(tr('Total payroll','总工资'),totals.totalCents,'total')}${metric(tr('Paid','已支付工资'),totals.paidCents,'paid')}${metric(tr('Outstanding','未支付工资'),totals.outstandingCents,'unpaid')}
  </div>
  <p class="expense-scope-note text-muted">${icon('calendar-event')} ${tr('Totals cover all matching records. Paid and unpaid payroll count once; voided and reversed records and reversal pairs are excluded. Actual cash paid is tracked separately by payment date.','汇总统计全部匹配记录，不含已作废和已冲销记录；冲销与原记录相抵。实际现金支付另按支付日期统计。')}</p>
  ${payrollTable(payrollData)}`;
}
function paintPayrollResults(){
 const box=$('#payroll-results');
 if(!box)return;
 if(payrollLoading)box.setAttribute('aria-busy','true');else box.removeAttribute('aria-busy');
 box.innerHTML=payrollResultsMarkup();
}
async function loadPayroll(){
 if(page!=='payroll'||!isAdmin())return;
 const serial=++payrollSerial;
 payrollLoading=true;payrollError='';payrollData=null;paintPayrollResults();
 const params=new URLSearchParams();
 for(const key of ['q','from','to','employee'])if(payrollFilters[key])params.set(key,payrollFilters[key]);
 for(const status of payrollFilters.statuses)params.append('status',status);
 params.set('page',String(payrollPageNumber));
 let response;
 try{response=await fetch('/api/payroll?'+params.toString(),{cache:'no-store'})}
 catch{if(serial===payrollSerial&&page==='payroll'){payrollLoading=false;payrollError=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');paintPayrollResults()}return}
 if(serial!==payrollSerial||page!=='payroll')return;
 if(response.status===401){location.replace('../login.html');return}
 if(!response.ok){
  payrollLoading=false;payrollError=response.status===403?tr('Only administrators can view payroll.','只有管理员可以查看工资。'):tr('Unable to load payroll. Try again.','无法加载工资，请重试。');
  paintPayrollResults();return;
 }
 let result;
 try{result=await response.json()}catch{if(serial===payrollSerial){payrollLoading=false;payrollError=tr('Unable to load payroll. Try again.','无法加载工资，请重试。');paintPayrollResults()}return}
 if(serial!==payrollSerial||page!=='payroll')return;
 syncHistoricalEmployees(result.employees);
 payrollPageNumber=result.page;
 payrollData=result;payrollLoading=false;payrollError='';paintPayrollResults();
}
function bindPayrollFilters(){
 const search=$('#payroll-filter-q');
 if(search){
  search.value=payrollFilters.q;
  search.oninput=()=>{
   clearTimeout(payrollDebounce);
   const value=search.value;
   payrollDebounce=setTimeout(()=>{
    if(page!=='payroll')return;
    payrollFilters.q=value.trim();payrollPageNumber=1;loadPayroll();
   },260);
  };
 }
 jq('#payroll-filter-employee').on('change.portal',event=>{payrollFilters.employee=event.target.value;payrollPageNumber=1;loadPayroll()});
 jq('#payroll-filter-status').on('change.portal',event=>{
  payrollFilters.statuses=Array.from(event.target.selectedOptions,option=>option.value);
  if(!payrollFilters.statuses.length){
   payrollFilters.statuses=[...PAYROLL_STATUSES];
   jq(event.target).val(payrollFilters.statuses).trigger('change.select2');
  }
  payrollPageNumber=1;loadPayroll();
 });
 const range=$('#payroll-filter-range'),picker=range?flatpickr(range,{
  mode:'range',locale:zh?'zh':'default',disableMobile:true,monthSelectorType:'static',dateFormat:'Y-m-d',
  defaultDate:payrollFilters.from?[payrollFilters.from,payrollFilters.to||payrollFilters.from]:null,
  onChange:(selected,_,instance)=>{
   payrollFilters.from=selected[0]?instance.formatDate(selected[0],'Y-m-d'):'';
   payrollFilters.to=selected[1]?instance.formatDate(selected[1],'Y-m-d'):payrollFilters.from;
   payrollPageNumber=1;loadPayroll();
  }
 }):null;
 const reset=$('#payroll-filter-reset');
 if(reset)reset.onclick=()=>{resetPayrollFilters();payrollPage()};
 payrollCleanup=()=>{if(picker)picker.destroy()};
}
function payrollPage(){
 if(!isAdmin())return;
 releaseSelects($('#content'));
 payrollTeardownPage();
 const statuses=PAYROLL_STATUSES.map(status=>`<option value="${status}"${payrollFilters.statuses.includes(status)?' selected':''}>${esc(payrollStatusLabel(status))}</option>`).join('');
 document.title=labels.payroll+' · X Termite';
 $('#content').innerHTML=`<div class="heading"><h1>${labels.payroll}</h1><button type="button" class="btn btn-secondary" data-payroll-action="new">${icon('plus')} ${tr('New payroll','新增工资')}</button></div>
 <section class="card expense-filter-card"><div class="card-body">
  <div class="payroll-filters" role="search">
   <div class="expense-filter payroll-filter-q"><label for="payroll-filter-q">${tr('Search','搜索')}</label><input type="search" id="payroll-filter-q" class="form-control" placeholder="${tr('Employee name, number or payroll #','员工姓名、编号或工资编号')}" value="${esc(payrollFilters.q)}"></div>
   <div class="expense-filter"><label for="payroll-filter-employee">${tr('Employee','员工')}</label><select id="payroll-filter-employee" class="form-select">${payrollFilterEmployeeChoices()}</select></div>
   <div class="expense-filter"><label for="payroll-filter-range">${tr('Payroll period overlaps','工资周期重叠')}</label><div class="input-group"><span class="input-group-text">${icon('calendar-event')}</span><input id="payroll-filter-range" class="form-control" aria-label="${tr('Payroll period date range','工资周期日期范围')}" placeholder="${tr('Start and end date','起止日期')}"></div></div>
   <div class="expense-filter payroll-status-filter"><label for="payroll-filter-status">${tr('Payment status','支付状态')}</label><select id="payroll-filter-status" class="form-select" multiple data-placeholder="${tr('All statuses','全部状态')}">${statuses}</select></div>
   <button type="button" id="payroll-filter-reset" class="btn btn-outline-primary btn-icon expense-reset" title="${tr('Clear filters','清空筛选')}" aria-label="${tr('Clear filters','清空筛选')}">${icon('refresh')}</button>
  </div>
 </div></section>
 <div id="payroll-results" class="payroll-results">${payrollResultsMarkup()}</div>`;
 enhanceSelects($('#content'));
 bindPayrollFilters();
 payrollLoading=true;paintPayrollResults();
 loadPayroll();
}
function payrollFind(id){return payrollData?.items.find(item=>item.id===String(id))}
function payrollParseAmount(raw){
 const text=String(raw??'').trim();
 if(!text)return {empty:true};
 if(!PAYROLL_AMOUNT_RE.test(text))return {valid:false};
 const [whole,fraction='']=text.split('.');
 const cents=Number(whole)*100+Number((fraction+'00').slice(0,2));
 if(!Number.isSafeInteger(cents)||cents>PAYROLL_MAX_CENTS)return {valid:false};
 return {valid:true,cents};
}
function payrollParseHours(raw){
 const text=String(raw??'').trim();
 if(!text)return {empty:true};
 if(!PAYROLL_HOURS_RE.test(text))return {valid:false};
 const [whole,fraction='']=text.split('.');
 const hundredths=BigInt(whole)*100n+BigInt((fraction+'00').slice(0,2));
 if(hundredths<=0n||hundredths>999999n)return {valid:false};
 return {valid:true,hundredths};
}
function payrollCompute(form,forSubmit){
 const kind=form.querySelector('#payroll-kind').value;
 const result={valid:true,message:'',total:0,lines:[],hours:'',rateCents:null,method:''};
 const fail=message=>{if(forSubmit&&result.valid){result.valid=false;result.message=message}};
 const addAmount=(label,raw,required=false,negative=false,suffix='')=>{
  const parsed=payrollParseAmount(raw);
  if(parsed.empty){if(required)fail(tr('Enter '+label.toLowerCase()+'.','请输入'+label+'。'));return}
  if(parsed.valid&&parsed.cents===0&&!required)return;
  if(!parsed.valid||parsed.cents<=0){fail(tr('Enter a positive amount with up to two decimals for '+label+'.','请为'+label+'输入大于零且最多两位小数的金额。'));return}
  const value=negative?-parsed.cents:parsed.cents;
  result.lines.push({label:label+suffix,cents:value});result.total+=value;
 };
 if(kind==='bonus'){
  addAmount(tr('Bonus','奖金'),form.querySelector('#payroll-bonus').value,true);
 }else{
  const method=form.querySelector('#payroll-method').value;
  result.method=method;
  if(method==='fixed')addAmount(tr('Basic pay','基本工资'),form.querySelector('#payroll-basic-amount').value,true);
  else{
   const hours=payrollParseHours(form.querySelector('#payroll-hours').value);
   const rate=payrollParseAmount(form.querySelector('#payroll-hourly-rate').value);
   result.hours=form.querySelector('#payroll-hours').value.trim();
   if(!hours.valid){fail(tr('Enter hours greater than zero up to two decimals.','请输入大于零且最多两位小数的小时数。'));}
   else if(!rate.valid||rate.cents<=0){fail(tr('Enter an hourly rate greater than zero with up to two decimals.','请输入大于零且最多两位小数的时薪。'));}
   else{
    result.rateCents=rate.cents;
    const cents=(hours.hundredths*BigInt(rate.cents)+50n)/100n;
    if(cents<=0n||cents>BigInt(PAYROLL_MAX_CENTS))fail(tr('The hourly pay is outside the allowed range.','工时工资超出允许范围。'));
    else{
     const value=Number(cents);result.lines.push({label:tr('Basic pay','基本工资')+' · '+result.hours+' h × '+money(rate.cents),cents:value});result.total+=value;
    }
   }
  }
  const labels={overtime:tr('Overtime','加班费'),commission:tr('Commission','佣金'),allowance:tr('Allowance','补贴'),other:tr('Other addition','其他收入调整')};
  for(const key of ['overtime','bonus','commission','allowance','other'])addAmount(labels[key]||payrollComponentLabel(key),form.querySelector('#payroll-'+key).value,false);
  addAmount(tr('Deduction','扣款'),form.querySelector('#payroll-deduction').value,false,true);
 }
 if(result.total<=0&&result.valid)fail(tr('Total payable must be greater than zero. Deductions cannot exceed additions.','应付工资必须大于零，扣款不能超过各项收入合计。'));
 if(result.total>PAYROLL_MAX_CENTS&&result.valid)fail(tr('Total payable is outside the allowed range.','应付工资超出允许范围。'));
 return result;
}
function payrollReadPayload(form){
 const kind=form.querySelector('#payroll-kind').value;
 const start=form.querySelector('#payroll-period-start').value.trim();
 const end=kind==='bonus'?start:form.querySelector('#payroll-period-end').value.trim();
 const payload={kind,employeeId:form.querySelector('#payroll-employee').value,periodStart:start,periodEnd:end,
  notes:form.querySelector('#payroll-notes').value,
  basicMethod:'',basicAmount:'',hours:'',hourlyRate:'',overtime:'',bonus:'',commission:'',allowance:'',deduction:'',other:''};
 if(kind==='bonus')payload.bonus=form.querySelector('#payroll-bonus').value.trim();
 else{
  const method=form.querySelector('#payroll-method').value;payload.basicMethod=method;
  if(method==='fixed')payload.basicAmount=form.querySelector('#payroll-basic-amount').value.trim();
  else{payload.hours=form.querySelector('#payroll-hours').value.trim();payload.hourlyRate=form.querySelector('#payroll-hourly-rate').value.trim();}
  payload.bonus=form.querySelector('#payroll-bonus').value.trim();
  for(const key of PAYROLL_COMPONENT_FIELDS)payload[key]=form.querySelector('#payroll-'+key).value.trim();
 }
 return {start,end,payload};
}
function payrollIsoDate(text){
 if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(text))return false;
 if(text<'1000-01-01')return false;
 const parsed=new Date(text+'T00:00:00Z');
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===text;
}
function payrollPreviewMarkup(form){
 const result=payrollCompute(form,false);
 const lines=result.lines.map(line=>`<div class="payroll-preview-line"><span>${esc(line.label)}</span><span>${money(line.cents)}</span></div>`).join('');
 return `<div class="payroll-preview-head"><span>${tr('Calculated payable','应付工资预览')}</span><strong>${money(result.total)}</strong></div>
  ${lines?`<div class="payroll-preview-lines">${lines}</div>`:''}
  <small class="text-muted">${tr('Preview only. The server recalculates every amount and stores integer cents.','此金额仅供参考，服务器会重新独立计算并以整数澳分保存。')}</small>`;
}
function updatePayrollPreview(form){const box=form.querySelector('#payroll-preview');if(box)box.innerHTML=payrollPreviewMarkup(form)}
function syncPayrollForm(form){
 const kind=form.querySelector('#payroll-kind').value,bonusMode=kind==='bonus';
 for(const field of form.querySelectorAll('.payroll-salary-only'))field.classList.toggle('d-none',bonusMode);
 const method=form.querySelector('#payroll-method').value;
 form.querySelector('#payroll-fixed-field').classList.toggle('d-none',bonusMode||method!=='fixed');
 form.querySelector('#payroll-hours-field').classList.toggle('d-none',bonusMode||method!=='hourly');
 form.querySelector('#payroll-rate-field').classList.toggle('d-none',bonusMode||method!=='hourly');
 const label=form.querySelector('#payroll-bonus-label'),input=form.querySelector('#payroll-bonus');
 label.textContent=bonusMode?tr('Bonus amount','奖金金额'):tr('Bonus (optional)','奖金（选填）');
 input.required=bonusMode;
 updatePayrollPreview(form);
}
function payrollRecordFormValues(record){
 if(!record)return {kind:'salary',employeeId:'',periodStart:'',periodEnd:'',notes:'',method:'fixed',basicAmount:'',hours:'',rate:'',bonus:'',overtime:'',commission:'',allowance:'',deduction:'',other:''};
 const vals={kind:record.kind,employeeId:record.employeeId,periodStart:record.periodStart,periodEnd:record.periodEnd,notes:record.notes||'',method:'fixed',basicAmount:'',hours:'',rate:'',bonus:'',overtime:'',commission:'',allowance:'',deduction:'',other:''};
 for(const item of record.items||[]){
  const text=(Math.abs(item.amountCents)/100).toFixed(2);
  if(item.kind==='basic'){
   if(item.hours!=null){vals.method='hourly';vals.hours=item.hours;vals.rate=(item.hourlyRateCents/100).toFixed(2)}
   else vals.basicAmount=text;
  }else vals[item.kind]=text;
 }
 return vals;
}
function payrollErrorText(status,code,context='save'){
 if(status===413)return tr('The payment voucher is too large. Choose a file up to 10 MiB.','付款凭证过大，请选择不超过 10 MiB 的文件。');
 if(status===409)return tr('This payroll changed, conflicts with another period, or was already processed. The latest records were reloaded; review the record again.','工资记录已变更、与另一工资周期冲突或已经处理。已重新加载最新记录，请重新核对。');
 if(status===503&&code==='receipt_upload_failed')return tr('The payment voucher could not be stored. No payment was recorded. Please try again.','付款凭证保存失败，本次未记为已支付，请重试。');
 if(status===403)return tr('Only administrators can manage payroll.','只有管理员可以管理工资。');
 if(status===400)return context==='pay'?tr('Check the payment date, method and voucher. The date cannot be in the future.','请检查支付日期、支付方式和凭证；支付日期不能晚于今天。'):
  tr('Check the employee, dates, amounts and calculation fields. Invalid or overlapping records cannot be saved.','请检查员工、日期、金额和计薪项目；无效或重叠的记录不能保存。');
 return tr('Unable to complete the payroll request. Try again.','工资操作失败，请重试。');
}
async function payrollSubmit(url,options,errorNode,context='save'){
 let response;
 try{response=await fetch(url,{cache:'no-store',...options})}
 catch{errorNode.textContent=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');return null}
 if(response.status===401){location.replace('../login.html');return null}
 let body=null;
 try{body=await response.json()}catch{}
 if(response.ok)return body||true;
 errorNode.textContent=payrollErrorText(response.status,body?.error,context);
 if(response.status===409)await loadPayroll();
 return null;
}
function openPayrollDialog(mode,record,cloneRecord){
 if(!isAdmin())return;
 const editing=mode==='edit',current=editing?record:null;
 if(editing&&(!current||current.status!=='unpaid'))return;
 const seed=editing?current:cloneRecord||null,initial=payrollRecordFormValues(seed);
 const title=editing?tr('Edit payroll','编辑工资'):tr('New payroll','新增工资');
 const componentField=(key,label)=>PAYROLL_COMPONENT_FIELDS.includes(key)?`<div class="col-sm-6 payroll-salary-only"><label class="form-label" for="payroll-${key}">${label}</label><input class="form-control payroll-amount" id="payroll-${key}" inputmode="decimal" maxlength="11" placeholder="0.00" value="${esc(initial[key]||'')}"></div>`:'';
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" id="payroll-form" novalidate autocomplete="off">
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${title}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><div class="row g-3">
   <div class="col-sm-6"><label class="form-label" for="payroll-kind">${tr('Record type','记录类型')} <span class="text-danger">*</span></label><select id="payroll-kind" class="form-select">${['salary','bonus'].map(key=>`<option value="${key}"${initial.kind===key?' selected':''}>${esc(payrollKindLabel(key))}</option>`).join('')}</select></div>
   <div class="col-sm-6"><label class="form-label" for="payroll-employee">${tr('Employee','员工')} <span class="text-danger">*</span></label><select id="payroll-employee" name="employeeId" class="form-select">${payrollEmployeeChoices(seed,editing)}</select></div>
   <div class="col-sm-6"><label class="form-label" for="payroll-period-start">${tr('Period start','工资周期开始')} <span class="text-danger">*</span></label><input class="form-control" id="payroll-period-start" type="date" value="${esc(initial.periodStart||'')}"></div>
   <div class="col-sm-6 payroll-salary-only"><label class="form-label" for="payroll-period-end">${tr('Period end','工资周期结束')} <span class="text-danger">*</span></label><input class="form-control" id="payroll-period-end" type="date" value="${esc(initial.periodEnd||'')}"></div>
   <div class="col-sm-6 payroll-salary-only"><label class="form-label" for="payroll-method">${tr('Calculation method','计薪方式')} <span class="text-danger">*</span></label><select id="payroll-method" class="form-select"><option value="fixed"${initial.method==='fixed'?' selected':''}>${tr('Fixed amount','固定金额')}</option><option value="hourly"${initial.method==='hourly'?' selected':''}>${tr('Hours × hourly rate','工时 × 时薪')}</option></select></div>
   <div class="col-sm-6 payroll-salary-only" id="payroll-fixed-field"><label class="form-label" for="payroll-basic-amount">${tr('Basic salary (AUD)','基本工资金额（澳元）')} <span class="text-danger">*</span></label><input class="form-control payroll-amount" id="payroll-basic-amount" inputmode="decimal" maxlength="11" placeholder="0.00" value="${esc(initial.basicAmount||'')}"></div>
   <div class="col-sm-6 payroll-salary-only" id="payroll-hours-field"><label class="form-label" for="payroll-hours">${tr('Hours','工时（小时）')} <span class="text-danger">*</span></label><input class="form-control" id="payroll-hours" inputmode="decimal" maxlength="7" placeholder="0.00" value="${esc(initial.hours||'')}"></div>
   <div class="col-sm-6 payroll-salary-only" id="payroll-rate-field"><label class="form-label" for="payroll-hourly-rate">${tr('Hourly rate (AUD)','时薪（澳元）')} <span class="text-danger">*</span></label><input class="form-control payroll-amount" id="payroll-hourly-rate" inputmode="decimal" maxlength="11" placeholder="0.00" value="${esc(initial.rate||'')}"></div>
   ${componentField('overtime',tr('Overtime (optional)','加班费（选填）'))}
   <div class="col-sm-6"><label class="form-label" id="payroll-bonus-label" for="payroll-bonus">${tr('Bonus (optional)','奖金（选填）')}</label><input class="form-control payroll-amount" id="payroll-bonus" inputmode="decimal" maxlength="11" placeholder="0.00" value="${esc(initial.bonus||'')}"></div>
   ${componentField('commission',tr('Commission (optional)','佣金（选填）'))}
   ${componentField('allowance',tr('Allowance (optional)','补贴（选填）'))}
   ${componentField('deduction',tr('Deduction (optional)','扣款（选填）'))}
   ${componentField('other',tr('Other addition (optional)','其他收入调整（选填）'))}
   <div class="col-12"><label class="form-label" for="payroll-notes">${tr('Notes (optional)','备注（选填）')}</label><textarea class="form-control" id="payroll-notes" rows="2" maxlength="2000">${esc(initial.notes||'')}</textarea></div>
   <div class="col-12"><div class="payroll-preview" id="payroll-preview" aria-live="polite"></div></div>
  </div><div class="text-danger mt-2" role="alert" data-payroll-error></div></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button><button type="submit" class="btn btn-secondary">${save}</button></div>
 </form></div>`;
 const form=editor.querySelector('#payroll-form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-payroll-error]');
 const requestId=crypto.randomUUID();
 modal=new bootstrap.Modal(editor);modal.show();enhanceSelects(editor);releasePickers=attachPickers(editor,form);
 form.addEventListener('input',()=>updatePayrollPreview(form));
 form.addEventListener('change',event=>{if(event.target.matches('#payroll-kind,#payroll-method'))syncPayrollForm(form)});
 syncPayrollForm(form);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  error.textContent='';
  const {start,end,payload}=payrollReadPayload(form);
  const computed=payrollCompute(form,true);
  if(!payload.employeeId){error.textContent=tr('Choose an employee.','请选择员工。');form.querySelector('#payroll-employee').focus();return}
  if(!payrollIsoDate(start)){error.textContent=tr('Enter a valid payroll period start.','请输入有效的工资周期开始日期。');form.querySelector('#payroll-period-start').focus();return}
  if(payload.kind==='salary'&&!payrollIsoDate(end)){error.textContent=tr('Enter a valid payroll period end.','请输入有效的工资周期结束日期。');form.querySelector('#payroll-period-end').focus();return}
  if(payload.kind==='salary'&&end<start){error.textContent=tr('The payroll period end cannot be before its start.','工资周期结束日期不能早于开始日期。');return}
  if(!computed.valid){error.textContent=computed.message;return}
  if(editing)payload.version=String(current.version);else payload.requestId=requestId;
  setButtonBusy(submit,true);
  try{
   const result=await payrollSubmit(editing?'/api/payroll/'+current.id:'/api/payroll',{method:editing?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)},error);
   if(!result)return;
   if(form.isConnected)closeForm();
   await loadPayroll();
   notify(editing?tr('Payroll updated.','工资已更新。'):tr('Payroll saved.','工资已保存。'));
  }finally{if(form.isConnected)setButtonBusy(submit,false)}
 };
}
function payrollDetailRow(label,value){return `<div><dt>${label}</dt><dd>${value}</dd></div>`}
function openPayrollView(record){
 if(!record||!isAdmin())return;
 const items=(record.items||[]).map(item=>{
  let label=payrollComponentLabel(item.kind);
  if(item.kind==='basic'&&item.hours!=null)label+=' · '+esc(item.hours)+' h × '+money(item.hourlyRateCents);
  return `<tr><td>${label}</td><td class="text-end">${money(item.amountCents)}</td></tr>`;
 }).join('');
 const attachment=record.attachment;
 const receipt=attachment?`<div class="payroll-voucher-links"><small>${esc(attachment.name)} · ${esc(attachment.mime)} · ${Math.max(1,Math.round(attachment.size/1024))} KB</small>
  <div class="d-flex flex-wrap gap-2 mt-2"><a class="btn btn-outline-primary btn-sm" href="${esc(attachment.url)}" target="_blank" rel="noopener">${icon('eye')} ${tr('Preview','预览')}</a>
  <a class="btn btn-outline-primary btn-sm" href="${esc(attachment.downloadUrl)}">${icon('download')} ${tr('Download','下载')}</a></div></div>`:'—';
 const audit=payrollDetailRow(tr('Created by','创建人'),esc(record.createdBy?.name||'—'))+
  payrollDetailRow(tr('Created at','创建时间'),esc(payrollTimestamp(record.createdAt)))+
  payrollDetailRow(tr('Last updated by','最后修改人'),esc(record.updatedBy?.name||'—'))+
  payrollDetailRow(tr('Last updated at','最后修改时间'),esc(payrollTimestamp(record.updatedAt)))+
  payrollDetailRow(tr('Version','版本'),esc(String(record.version)));
 const payment=record.paidAt?payrollDetailRow(tr('Payment date','实际支付日期'),esc(record.paymentDate?fmt(record.paymentDate):'—'))+
  payrollDetailRow(tr('Payment method','支付方式'),esc(payrollMethodLabel(record.paymentMethod)))+
  payrollDetailRow(tr('Payment reference','交易参考号'),esc(record.paymentReference||'—'))+
  payrollDetailRow(tr('Recorded by','确认支付人'),esc(record.paidBy?.name||'—'))+
  payrollDetailRow(tr('Recorded at','确认支付时间'),esc(payrollTimestamp(record.paidAt)))+
  payrollDetailRow(tr('Payment voucher','付款凭证'),receipt):'';
 const correction=record.status==='voided'?payrollDetailRow(tr('Voided by','作废人'),esc(record.voidedBy?.name||'—'))+
  payrollDetailRow(tr('Voided at','作废时间'),esc(payrollTimestamp(record.voidedAt)))+payrollDetailRow(tr('Void reason','作废原因'),esc(record.voidReason||'—')):'';
 const reversed=record.status==='reversed'?payrollDetailRow(tr('Reversed by','冲销人'),esc(record.reversedBy?.name||'—'))+
  payrollDetailRow(tr('Reversed at','冲销时间'),esc(payrollTimestamp(record.reversedAt)))+
  payrollDetailRow(tr('Reversal adjustment','冲销调整金额'),record.reversal?money(record.reversal.amountCents):'—')+
  payrollDetailRow(tr('Reversal reason','冲销原因'),esc(record.reversedReason||'—')):'';
 const rebook=['reversed','voided'].includes(record.status)&&payrollEligible(record.employeeId)?`<button type="button" class="btn btn-outline-primary" data-payroll-action="rebook" data-payroll-id="${esc(record.id)}">${icon('copy')} ${tr('Re-record','重新录入')}</button>`:'';
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content">
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${esc(record.number)}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><div class="mb-3">${payrollStatusMarkup(record.status)} <span class="text-muted ms-2">${esc(payrollKindLabel(record.kind))}</span></div>
   <dl class="facts payroll-details">
    ${payrollDetailRow(tr('Employee','员工'),esc(payrollEmployeeText(record)))}
    ${payrollDetailRow(tr('Payroll period','工资周期'),esc(payrollPeriodText(record)))}
    ${payrollDetailRow(tr('Payable','应付工资'),`<strong>${money(record.payableCents)}</strong>`)}
    ${payrollDetailRow(tr('Paid','实付工资'),esc(money(record.paidCents)))}
    ${payrollDetailRow(tr('Notes','备注'),record.notes?esc(record.notes).replaceAll('\n','<br>'):'—')}
    ${audit}${payment}${correction}${reversed}
   </dl>
   <h3 class="h6 mt-4">${tr('Confirmed payroll components','已确认的工资组成')}</h3>
   <div class="table-responsive"><table class="table table-sm payroll-components"><tbody>${items}</tbody><tfoot><tr><th>${tr('Total payable','应付合计')}</th><th class="text-end">${money(record.payableCents)}</th></tr></tfoot></table></div>
   ${record.status==='reversed'?`<p class="text-muted small">${tr('The original payment and cash flow remain in history. The negative reversal adjustment removes this record from payroll cost; create a corrected record separately.','原支付和实际现金流仍保留在历史中；负数冲销调整使本记录不再计入工资费用，请另行重新录入正确记录。')}</p>`:''}
  </div><div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Close','关闭')}</button>${rebook}</div>
 </div></div>`;
 modal=new bootstrap.Modal(editor);modal.show();
}
function openPayrollPay(record){
 if(!record||!isAdmin()||record.status!=='unpaid')return;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" id="payroll-pay-form" novalidate>
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${tr('Confirm payroll payment','确认支付工资')}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><div class="payroll-payment-summary"><strong>${esc(record.number)} · ${esc(record.employeeName)} · ${esc(record.employeeNo||'')}</strong>
   <span>${tr('Payroll period','工资周期')}: ${esc(payrollPeriodText(record))} · ${tr('Payable','应付工资')}: <strong>${money(record.payableCents)}</strong></span></div>
   <p class="text-muted small mt-2">${tr('This records only the actual payment in the payroll ledger. It does not call a bank or transfer money. Paid records are locked.','这里只登记实际发生的工资支付，不调用银行也不发起转账；确认后已付记录将锁定。')}</p>
   <div class="row g-3 mt-1">
    <div class="col-sm-6"><label class="form-label" for="payroll-payment-date">${tr('Payment date','实际支付日期')} <span class="text-danger">*</span></label><input class="form-control" id="payroll-payment-date" name="paymentDate" type="date" value="${today()}"></div>
    <div class="col-sm-6"><label class="form-label" for="payroll-payment-method">${tr('Payment method','支付方式')} <span class="text-danger">*</span></label><select id="payroll-payment-method" name="method" class="form-select"><option value="">${tr('Choose payment method','选择支付方式')}</option>${Object.keys(PAYROLL_METHOD_PAIRS).map(key=>`<option value="${key}">${esc(payrollMethodLabel(key))}</option>`).join('')}</select></div>
    <div class="col-12"><label class="form-label" for="payroll-payment-reference">${tr('Transaction reference (optional)','交易参考号（选填）')}</label><input class="form-control" id="payroll-payment-reference" name="reference" maxlength="160"></div>
    <div class="col-12"><label class="form-label" for="payroll-voucher">${tr('Payment voucher (optional)','付款凭证（选填）')}</label><input class="form-control expense-file" id="payroll-voucher" name="voucher" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"><small class="form-text">${tr('One JPEG, PNG, WebP or PDF, up to 10 MiB, stored privately. Only administrators can preview or download it.','可选一张 JPEG、PNG、WebP 或 PDF，最大 10 MiB，存入私有存储，仅管理员可预览或下载。')}</small></div>
   </div><div class="text-danger mt-2" role="alert" data-payroll-error></div></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Go back','返回')}</button><button type="submit" class="btn btn-secondary">${tr('Confirm payment','确认支付')}</button></div>
 </form></div>`;
 const form=editor.querySelector('#payroll-pay-form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-payroll-error]');
 modal=new bootstrap.Modal(editor);modal.show();enhanceSelects(editor);releasePickers=attachPickers(editor,form);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  error.textContent='';
  const date=form.querySelector('#payroll-payment-date').value.trim();
  const method=form.querySelector('#payroll-payment-method').value;
  if(!payrollIsoDate(date)||date>today()){error.textContent=tr('Enter a valid payment date that is not in the future.','请输入不晚于今天的有效支付日期。');return}
  if(!method){error.textContent=tr('Choose a payment method.','请选择支付方式。');return}
  const file=form.querySelector('#payroll-voucher').files?.[0];
  if(file){
   const ext=file.name.includes('.')?file.name.split('.').pop().toLowerCase():'';
   if(file.size>10*1024*1024){error.textContent=payrollErrorText(413);return}
   if(!['jpg','jpeg','png','webp','pdf'].includes(ext)){error.textContent=payrollErrorText(400,'','pay');return}
  }
  const body=new FormData(form);body.set('version',String(record.version));body.set('paymentDate',date);body.set('method',method);
  setButtonBusy(submit,true);
  try{
   const result=await payrollSubmit('/api/payroll/'+record.id+'/pay',{method:'POST',body},error,'pay');
   if(!result)return;
   if(form.isConnected)closeForm();
   await loadPayroll();
   notify(tr('Payroll payment recorded.','工资已确认支付。'));
  }finally{if(form.isConnected)setButtonBusy(submit,false)}
 };
}
function openPayrollCorrection(kind,record){
 if(!record||!isAdmin())return;
 if(kind==='void'&&record.status!=='unpaid')return;
 if(kind==='reverse'&&record.status!=='paid')return;
 const reverse=kind==='reverse',title=reverse?tr('Reverse paid payroll?','确认冲销已付工资？'):tr('Void payroll?','确认作废工资？');
 const note=reverse?tr('The original record and actual payment remain in history. A negative reversal adjustment is posted, the record becomes read-only, and you can re-record the corrected payroll separately.','原工资记录和实际支付信息会保留在历史中，将写入一笔负数冲销调整并锁定本记录；请另行重新录入正确的工资记录。'):
  tr('Voiding keeps this unpaid record in history but excludes it from totals and locks it permanently.','作废后该未支付记录仍保留用于历史查询，但不再计入汇总并永久锁定。');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered"><form class="modal-content" id="payroll-correction-form" novalidate>
  <div class="modal-header bg-light"><h2 class="modal-title" id="editor-title">${title}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
  <div class="modal-body"><p><strong>${esc(record.number)} · ${esc(record.employeeName)} · ${esc(payrollPeriodText(record))} · ${money(record.payableCents)}</strong></p>
   <p class="text-muted">${note}</p>
   <label class="form-label" for="payroll-correction-reason">${tr('Reason','原因')} <span class="text-danger">*</span></label>
   <textarea class="form-control" id="payroll-correction-reason" rows="3" maxlength="500" required></textarea>
   <div class="text-danger mt-2" role="alert" data-payroll-error></div></div>
  <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Go back','返回')}</button><button type="submit" class="btn ${reverse?'btn-warning':'btn-danger'}">${reverse?tr('Confirm reversal','确认冲销'):tr('Void payroll','确认作废')}</button></div>
 </form></div>`;
 const form=editor.querySelector('#payroll-correction-form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-payroll-error]');
 modal=new bootstrap.Modal(editor);modal.show();
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  error.textContent='';
  const reason=form.querySelector('#payroll-correction-reason').value.trim();
  if(!reason){error.textContent=tr('Enter a reason.','请填写原因。');form.querySelector('#payroll-correction-reason').focus();return}
  setButtonBusy(submit,true);
  try{
   const result=await payrollSubmit('/api/payroll/'+record.id+'/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:String(record.version),reason})},error);
   if(!result)return;
   if(form.isConnected)closeForm();
   await loadPayroll();
   notify(reverse?tr('Payroll reversed. Use Re-record to add the corrected payroll.','工资已冲销。可使用“重新录入”添加正确工资。'):tr('Payroll voided.','工资已作废。'));
  }finally{if(form.isConnected)setButtonBusy(submit,false)}
 };
}
document.addEventListener('click',event=>{
 const pageButton=event.target.closest('[data-payroll-page]');
 if(pageButton){
  const number=Number(pageButton.dataset.payrollPage);
 if(Number.isInteger(number)&&number>=1&&number!==payrollPageNumber){payrollPageNumber=number;loadPayroll();window.scrollTo({top:0,behavior:'instant'})}
  return;
 }
 const button=event.target.closest('[data-payroll-action]');
 if(!button)return;
 const operation=button.dataset.payrollAction,record=payrollFind(button.dataset.payrollId||'');
 if(operation==='new')return openPayrollDialog('create');
 if(operation==='retry')return loadPayroll();
 if(!record)return;
 if(operation==='view')openPayrollView(record);
 else if(operation==='edit')openPayrollDialog('edit',record);
 else if(operation==='pay')openPayrollPay(record);
 else if(operation==='void')openPayrollCorrection('void',record);
 else if(operation==='reverse')openPayrollCorrection('reverse',record);
 else if(operation==='rebook'){
  if(editor.classList.contains('show')){
   editor.addEventListener('hidden.bs.modal',()=>openPayrollDialog('create',null,record),{once:true});
   closeForm();
  }else openPayrollDialog('create',null,record);
 }
});
