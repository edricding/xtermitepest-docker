'use strict';

const auditModuleDefs={
 accounts:['Accounts','账号管理'],customers:['Customers','客户管理'],enquiries:['Customer enquiries','客户留言'],
 services:['Service records','服务记录'],invoices:['Invoices','发票管理'],inventory:['Inventory','库存'],
 expenses:['Expenses','支出'],payroll:['Payroll','工资管理'],settings:['Settings','设置']
};
const auditActionDefs={
 accounts:{logged_in:['Signed in','登录'],logged_out:['Signed out','退出登录'],created:['Created','创建'],updated:['Updated','修改'],enabled:['Enabled','启用'],disabled:['Disabled','停用'],deleted:['Deleted','删除'],password_reset:['Password reset','重置密码'],password_changed:['Password changed','修改密码']},
 customers:{unarchived:['Unarchived','取消归档'],archived:['Archived','归档'],created:['Created','创建'],updated:['Updated','修改']},
 enquiries:{received:['Received','收到'],handled:['Marked handled','标记已处理'],reopened:['Reopened','重新打开'],customer_created:['Customer created','从留言创建客户'],customer_linked:['Linked customer','关联已有客户']},
 services:{quote_voided:['Service Quote voided','服务报价单已作废'],created:['Created','创建'],follow_up_created:['Follow-up created','创建后续订单'],updated:['Updated','修改'],rescheduled:['Rescheduled','修改预约'],reassigned:['Reassigned','改派'],inspection_saved:['Service Quote saved','保存服务报价单'],inspection_signed:['Service Quote signed','客户签署'],pest_draft:['Pest report draft','除虫报告草稿'],pest_issued:['Pest report issued','出具除虫报告'],review_saved:['Final review saved','保存最终验收']},
 invoices:{created:['Issued','开具'],payment_received:['Payment received','收款'],payment_refunded:['Refund recorded','退款'],voided:['Voided','作废']},
 inventory:{created:['Product created','创建商品'],updated:['Product updated','修改商品'],deleted:['Product deleted','删除商品'],stock_received:['Stock received','入库'],stock_issued:['Stock issued','出库'],stock_returned:['Stock returned','退回库存'],stock_consumed:['Stock consumed','库存耗用'],stock_written_off:['Stock written off','库存作废'],stock_adjusted:['Stock adjusted','库存调整']},
 expenses:{created:['Created','创建'],updated:['Updated','修改'],voided:['Voided','作废']},
 payroll:{created:['Created','创建'],updated:['Updated','修改'],voided:['Voided','作废'],paid:['Paid','确认支付'],reversed:['Reversed','冲销']},
 settings:{homepage_updated:['Homepage updated','更新官网模块'],company_updated:['Company settings updated','更新公司与开票设置'],bank_updated:['Bank settings updated','更新银行收款设置'],email_updated:['Email settings updated','更新邮箱设置']}
};
const auditFieldDefs={
 login_name:['Login name','登录名称'],name:['Name','姓名 / 名称'],email:['Email','邮箱'],role:['Role','角色'],employee_no:['Employee ID','员工编号'],active:['Status','状态'],deleted:['Deleted','已删除'],avatar:['Avatar','头像'],password_mode:['Password setup','密码设置方式'],password_changed:['Password changed','密码已变更'],must_change_password:['Must change password','须修改密码'],sessions_revoked:['Sessions revoked','已撤销会话'],target_name:['Target account','目标账号'],target_role:['Target role','目标角色'],target_employee_no:['Target employee ID','目标员工编号'],password_email_sent:['Temporary password email sent','已发送临时密码邮件'],
 phone:['Phone','电话'],address:['Address','地址'],notes_recorded:['Notes recorded','已填写备注'],notes_changed:['Notes updated','备注已更新（不记录内容）'],duplicate_confirmed:['Duplicate confirmed','已确认重复'],matched_customer_ids:['Matched customer IDs','匹配客户编号'],source_enquiry_id:['Source enquiry','来源留言编号'],
 title:['Enquiry title','留言称呼'],handled:['Handled','处理状态'],customer_id:['Customer ID','客户编号'],customer_name:['Customer name','客户名称'],phone_provided:['Phone provided','已提供电话'],email_provided:['Email provided','已提供邮箱'],address_provided:['Address provided','已提供地址'],message_length:['Message length','留言长度'],delivery:['Email delivery','邮件投递'],source:['Source','来源'],
 code:['Service code','服务编号'],staff_id:['Technician ID','技术人员编号'],staff_name:['Technician','技术人员'],staff_employee_no:['Technician employee ID','技术人员员工编号'],day:['Service date','服务日期'],time:['Service time','服务时间'],place:['Service location','服务地点'],pest:['Pest type','虫害类型'],stage:['Stage','订单状态'],parent_id:['Previous service ID','前序订单编号'],parent_code:['Previous service','前序订单'],diagnosis:['Pest issues','虫害问题'],work:['Proposed treatment','建议处理方案'],payment_method:['Payment method','付款方式'],quote_cents:['Quotation','报价'],items:['Line items / components','项目明细 / 工资组成'],'item.description':['Description','收费项目'],'item.qty':['Quantity','数量'],'item.unit_price_cents':['Unit price','单价'],'item.stock_id':['Stock item','库存商品'],'item.kind':['Component','组成'],'item.amount_cents':['Amount','金额'],'item.hours':['Hours','工时'],'item.hourly_rate_cents':['Hourly rate','时薪'],signer_name:['Actual signer','实际签署人'],signer_role:['Signer identity','签署人身份'],signed_at:['Signed at','签署时间'],outcome:['Outcome','处理结果'],result:['Treatment results','结果报告'],next_steps:['Next steps','后续安排'],photo_count:['Photo count','照片数量'],before_photos:['Before photos','处理前照片'],after_photos:['After photos','处理后照片'],before_photos_updated:['Before photos updated','已更新处理前照片'],after_photos_updated:['After photos updated','已更新处理后照片'],unsigned_report_invalidated:['Unsigned report invalidated','未签署报告已失效'],
 invoice_id:['Invoice ID','发票内部编号'],invoice_number:['Invoice number','发票编号'],service_id:['Service ID','服务订单编号'],service_code:['Service code','服务编号'],issued_on:['Issue date','开票日期'],pay_by:['Due date','付款截止日'],status:['Status','状态'],total_cents:['Total','合计'],paid_cents:['Amount paid','已收金额'],refunded_cents:['Amount refunded','已退金额'],discount_cents:['Discount','折扣金额'],amount_cents:['Amount','金额'],business_date:['Transaction date','交易日期'],restocked:['Stock returned','回补库存'],initial_paid:['Paid at issue','开票时已收款'],
 product_id:['Product ID','商品编号'],brand:['Brand','品牌'],category:['Category / type','类别 / 类型'],unit:['Unit','单位'],sale_price_cents:['Selling price','销售价'],unit_cost_cents:['Unit cost','平均成本'],stock_value_cents:['Stock value','库存价值'],quantity:['Quantity','数量'],low_stock_threshold:['Low-stock threshold','库存预警阈值'],archived:['Archived','已归档'],movement_type:['Movement type','流水类型'],quantity_delta:['Quantity change','数量变动'],quantity_balance:['Balance after','变动后数量'],cost_cents:['Cost','成本金额'],stock_value_change_cents:['Stock value change','库存价值变动'],sale_unit_cents:['Sale unit price','销售单价'],revenue_cents:['Net revenue','净销售额'],movement_id:['Movement ID','流水编号'],unit_price_cents:['Unit price','单价'],
 expense_id:['Expense ID','支出编号'],incurred:['Incurred date','发生日期'],paid:['Paid on','支付日期'],employee_id:['Employee ID','员工编号'],employee_name:['Employee','员工'],notes_recorded:['Notes recorded','已填写备注'],attachment_present:['Receipt attached','有凭证'],attachment_changed:['Receipt updated','凭证已更新'],void_reason:['Void reason','作废原因'],
 payroll_id:['Payroll ID','工资记录编号'],number:['Payroll number','工资金额编号'],kind:['Record type','记录类型'],period_start:['Period start','周期开始'],period_end:['Period end','周期结束'],payable_cents:['Payable','应付金额'],notes_recorded:['Notes recorded','已填写备注'],payment_date:['Payment date','支付日期'],payment_method:['Payment method','付款方式'],payment_reference_recorded:['Reference recorded','已填写参考号（不记录内容）'],voucher_present:['Voucher attached','有支付凭证'],adjustment_amount_cents:['Reversal adjustment','冲销调整金额'],
 module:['Homepage module','官网模块'],enabled:['Visible','显示状态'],abn:['ABN','ABN'],invoice_terms:['Payment term (days)','付款期限（天）'],bank_name:['Account name','账户名称'],bsb:['BSB','BSB'],bank_number_last4:['Account number ending','银行账号尾号'],bank_account_changed:['Bank account changed','银行账号已更新'],smtp_name:['Sender name','发件人名称'],smtp_reply:['Reply-To','回复邮箱'],smtp_recipient:['Internal recipient','内部收件邮箱'],smtp_host:['SMTP host','SMTP 主机'],smtp_port:['SMTP port','SMTP 端口'],smtp_username:['SMTP username','SMTP 用户名'],smtp_sender:['Sender address','发件地址'],smtp_credentials_updated:['SMTP credentials','SMTP 凭据']
};
const auditSettingsLabels={home:['Homepage','首页设置'],company:['Company details','公司资料'],bank:['Bank account details','银行收款账户'],email:['Email & SMTP','邮箱与 SMTP']};
const auditEntityDefs={customer:['Customer','客户'],enquiry:['Customer enquiry','客户留言'],service:['Service order','服务订单'],invoice:['Invoice','发票'],product:['Product','商品'],user:['Account','账号'],session:['Sign-in session','登录会话'],expense:['Expense','支出'],payroll:['Payroll record','工资记录'],settings:['Setting','设置']};
const auditEnumDefs={
 role:{admin:['Administrator','管理员'],staff:['Staff','普通员工'],system:['System','系统']},
 status:{open:['Pending','待付款'],paid:['Paid','已付款'],cancelled:['Cancelled','已作废'],unpaid:['Unpaid','未支付'],reversed:['Reversed','已冲销'],voided:['Voided','已作废']},
 stage:{booked:['Awaiting quote','待报价'],unsigned:['Awaiting signature','待客户签署'],inspected:['Awaiting review','待验收'],followup:['Follow-up needed','待跟进'],revisit:['Return visit needed','需再次上门'],closed:['Completed','已完结']},
 payment_method:{cash:['Cash','现金'],transfer:['Bank transfer','银行转账']},paymentMethod:{cash:['Cash','现金'],transfer:['Bank transfer','银行转账']},
 category:{consumable:['Consumable','耗材'],equipment:['Equipment','设备'],asset:['Asset','资产']},
 kind:{salary:['Salary','工资'],bonus:['Bonus / standalone bonus','奖金 / 独立单日奖金'],basic:['Basic pay','基本工资'],overtime:['Overtime','加班费'],commission:['Commission','佣金'],allowance:['Allowance','补贴'],deduction:['Deduction','扣款'],other:['Other','其他']},
 source:{website:['Website','官网']},delivery:{pending:['Pending','待发送'],accepted:['Accepted','已接受'],failed:['Failed','失败']},movement_type:{receive:['Receive','入库'],issue:['Issue','出库'],reverse:['Return','退回库存'],consumed:['Consumed','耗用'],archive:['Written off','作废'],adjust:['Adjust','调整']},
 signer_role:{customer:['Customer (on device)','客户（现场设备签署）']},password_mode:{temporary_email:['Temporary email','邮件临时密码'],custom:['Custom password','自定义密码']}
};
let auditState=null,auditSerial=0,auditController=null,auditCleanup=null,auditDebounce=null,auditDetailSerial=0;

function auditModuleLabel(key){return auditModuleDefs[key]?tr(auditModuleDefs[key][0],auditModuleDefs[key][1]):key}
function auditActionLabel(module,action){const def=auditActionDefs[module]?.[action];return def?tr(def[0],def[1]):action}
function auditEntityLabel(key){const def=auditEntityDefs[key];return def?tr(def[0],def[1]):key||'—'}
function auditFieldLabel(key){const def=auditFieldDefs[key];return def?tr(def[0],def[1]):key.replaceAll('_',' ')}
function auditValue(key,value){
 if(value===null||value===undefined||value==='')return '—';
 if(Array.isArray(value)){
  if(!value.length)return '—';
  return value.map(part=>{
   if(part&&typeof part==='object'){
    if('description' in part)return esc(part.description)+' × '+esc(String(part.qty))+' @ '+money(Number(part.unit_price_cents||0));
    if('kind' in part&&'amount_cents' in part){const kind=auditEnumDefs.kind[part.kind]?tr(auditEnumDefs.kind[part.kind][0],auditEnumDefs.kind[part.kind][1]):part.kind;let detail='';if(part.hours)detail+=' · '+esc(part.hours)+' h';if(part.hourly_rate_cents)detail+=' @ '+money(Number(part.hourly_rate_cents));return esc(kind)+' · '+money(Number(part.amount_cents))+detail}
   }
   return esc(typeof part==='object'?JSON.stringify(part):String(part));
  }).join('<br>');
 }
 if(typeof value==='boolean'){
  if(key==='active')return tr(value?'Active':'Disabled',value?'正常':'已停用');
  return tr(value?'Yes':'No',value?'是':'否');
 }
 if(typeof value==='number'){
  if(key.endsWith('_cents'))return money(value);
  return esc(String(value));
 }
 if(key==='signed_at'&&typeof value==='string')return esc(auditTimestamp(/[zZ]|[+-]\d\d:\d\d$/.test(value)?value:value+'Z'));
 const enumValue=auditEnumDefs[key]?.[value];
 return esc(enumValue?tr(enumValue[0],enumValue[1]):String(value));
}
function auditTarget(item){
 if(item.module==='settings'&&auditSettingsLabels[item.entityLabel])return tr(auditSettingsLabels[item.entityLabel][0],auditSettingsLabels[item.entityLabel][1]);
 return item.actor?.role==='system'&&item.entityType==='session'?tr('System','系统'):item.entityLabel||item.entityId||'—';
}
function auditObjectLink(item){
 const id=item.entityId,after=item.afterData||{},before=item.beforeData||{};
 if(!id)return null;
 if(item.entityType==='customer')return '#customers/'+encodeURIComponent(id);
 if(item.entityType==='enquiry')return '#enquiries/'+encodeURIComponent(id);
 if(item.entityType==='service')return '#visits/detail/'+encodeURIComponent(id);
 if(item.entityType==='invoice'){
  const service=after.service_id||before.service_id,number=after.invoice_number||before.invoice_number||item.entityLabel;
  return service&&number?'#invoices/detail/'+encodeURIComponent(service)+'/'+encodeURIComponent(number):null;
 }
 if(item.entityType==='product')return after.archived===true||before.archived===true?null:'#inventory/item/'+encodeURIComponent(id);
 if(item.entityType==='user')return after.deleted===true||before.deleted===true?null:'#accounts';
 if(item.entityType==='expense')return '#expenses';
 if(item.entityType==='payroll')return '#payroll';
 if(item.entityType==='settings')return '#settings/'+encodeURIComponent(id);
 return null;
}
function auditOperator(item){
 const actor=item.actor||{};
 if(actor.role==='system')return `<div class="audit-operator"><span class="avatar-sm rounded-circle bg-secondary-subtle d-inline-flex align-items-center justify-content-center">${icon('settings-automation')}</span><div><strong>${tr('System','系统')}</strong><small>${tr('Automatic event','系统自动操作')}</small></div></div>`;
 return `<div class="audit-operator"><img class="avatar-sm rounded-circle" width="32" height="32" src="${avatarUrl(actor.avatar)}" alt=""><div><strong>${esc(actor.name||'—')}</strong><small>${esc(actor.employeeNumber||'—')} · ${esc(auditEnumDefs.role[actor.role]?tr(auditEnumDefs.role[actor.role][0],auditEnumDefs.role[actor.role][1]):actor.role)}</small></div></div>`;
}
function auditTimestamp(value){return value?new Date(value).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'medium'}):'—'}
function auditRow(item){
 const viewLabel=tr('View audit details','查看操作详情');
 return `<tr data-audit-id="${item.id}">
  <td data-label="${tr('Date & time','操作时间')}"><span class="audit-when">${esc(auditTimestamp(item.occurredAt))}</span></td>
  <td data-label="${tr('Operator','操作人')}">${auditOperator(item)}</td>
  <td data-label="${tr('Module','所属模块')}">${esc(auditModuleLabel(item.module))}</td>
  <td data-label="${tr('Action','操作类型')}"><span class="badge bg-light text-dark border fw-normal">${esc(auditActionLabel(item.module,item.action))}</span></td>
  <td data-label="${tr('Target','操作对象')}"><strong class="audit-target text-break">${esc(auditTarget(item))}</strong>${item.entityId?`<small class="d-block text-muted audit-target-id">${esc(item.entityId)}</small>`:''}</td>
  <td data-label="${tr('Summary','操作摘要')}" class="audit-summary">${esc(zh?(item.summaryZh||item.summary):item.summary)}</td>
  <td data-label="${tr('Actions','操作')}" class="text-start"><button type="button" class="${tableButton}" data-audit-view="${item.id}" title="${viewLabel}" aria-label="${esc(viewLabel)} · ${esc(auditActionLabel(item.module,item.action))}">${icon('eye')}</button></td>
 </tr>`;
}
function auditPagination(data){
 if(!data.total)return '';
 const control=(number,content,label)=>`<li class="page-item${number===data.page?' active':''}"><button type="button" class="page-link" data-audit-page="${number}" aria-label="${esc(label)}" ${number===data.page?'aria-current="page"':''} ${number<1||number>data.pages?'disabled':''}>${content}</button></li>`;
 const first=Math.max(1,Math.min(data.page-2,data.pages-4));
 const numbers=Array.from({length:Math.min(5,data.pages)},(_,i)=>control(first+i,first+i,tr('Page '+String(first+i),'第 '+String(first+i)+' 页'))).join('');
 const start=(data.page-1)*data.limit+1,end=Math.min(data.page*data.limit,data.total);
 return `<div class="card-footer notification-pagination expense-pagination d-flex align-items-center justify-content-between flex-wrap gap-2"><small class="text-muted">${start}–${end} ${tr('of '+data.total,'共 '+data.total+' 条')}</small><nav aria-label="${tr('Audit log pages','操作日志分页')}"><ul class="pagination pagination-sm mb-0">${control(data.page-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(data.page+1,icon('chevron-right'),tr('Next page','下一页'))}</ul></nav></div>`;
}
function auditResultsMarkup(){
 const state=auditState;
 if(state.loading)return `<div class="card expense-state"><div class="card-body d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span>${tr('Loading audit logs…','正在加载操作日志…')}</div></div>`;
 if(state.error)return `<div class="card expense-state"><div class="card-body"><div class="text-danger" role="alert">${esc(state.error)}</div><button type="button" class="btn btn-outline-primary mt-3" data-audit-retry>${icon('refresh')} ${tr('Try again','重试')}</button></div></div>`;
 const data=state.data;if(!data)return '';
 if(!data.items.length)return `<div class="card"><div class="card-body"><div class="expense-empty"><span class="expense-empty-icon">${icon('history')}</span><h2>${tr('No audit logs found','没有符合条件的操作日志')}</h2><p class="text-muted mb-0">${tr('Try changing the search or clearing the filters.','可以修改搜索或清空筛选条件。')}</p></div></div></div>`;
 const headers=[tr('Date & time','操作时间'),tr('Operator','操作人'),tr('Module','所属模块'),tr('Action','操作类型'),tr('Target','操作对象'),tr('Summary','操作摘要'),tr('Actions','操作')];
 return `<section class="card records expense-records audit-records"><div class="card-header d-flex align-items-center flex-wrap gap-2"><div class="me-auto"><h2 class="card-title mb-0">${tr('Audit log records','操作日志记录')}</h2><small class="text-muted">${tr('Newest first · times shown in Australia/Adelaide','按时间倒序 · 时间均为澳大利亚阿德莱德时区')}</small></div></div><div class="card-body"><div class="table-responsive"><table class="table table-hover align-middle mb-0 expense-table audit-table" id="audit-table"><thead class="bg-light-subtle"><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${data.items.map(auditRow).join('')}</tbody></table></div></div>${auditPagination(data)}</section>`;
}
function auditPaintResults(){
 const box=$('#audit-results');if(!box)return;
 if(auditState.loading)box.setAttribute('aria-busy','true');else box.removeAttribute('aria-busy');
 box.innerHTML=auditResultsMarkup();
}
function auditReadState(){
 const query=location.hash.includes('?')?location.hash.slice(location.hash.indexOf('?')+1):'';
 const p=new URLSearchParams(query),list=key=>(p.get(key)||'').split(',').filter(Boolean);
 const limit=['20','50','100'].includes(p.get('limit'))?Number(p.get('limit')):20;
 const pageValue=/^[1-9][0-9]{0,7}$/.test(p.get('page')||'')?Number(p.get('page')):1;
 return {q:p.get('q')||'',actor:p.get('actor')||'',modules:list('modules').filter(x=>auditModuleDefs[x]),actions:list('actions').filter(x=>Object.values(auditActionDefs).some(def=>Object.hasOwn(def,x))),from:/^\d{4}-\d{2}-\d{2}$/.test(p.get('from')||'')?p.get('from'):'',to:/^\d{4}-\d{2}-\d{2}$/.test(p.get('to')||'')?p.get('to'):'',page:pageValue,limit,loading:true,error:'',data:null,facetsLoaded:false};
}
function auditSyncUrl(){
 const state=auditState,p=new URLSearchParams();
 if(state.q.trim())p.set('q',state.q.trim());if(state.actor)p.set('actor',state.actor);
 if(state.modules.length)p.set('modules',state.modules.join(','));if(state.actions.length)p.set('actions',state.actions.join(','));
 if(state.from){p.set('from',state.from);p.set('to',state.to||state.from)}
 if(state.page>1)p.set('page',String(state.page));if(state.limit!==20)p.set('limit',String(state.limit));
 const q=p.toString();history.replaceState(null,'','#audit-logs'+(q?'?'+q:''));
}
async function auditLoad(){
 if(!document.getElementById('audit-filter-q')||!auditState)return;
 const serial=++auditSerial;auditController?.abort();const controller=new AbortController();auditController=controller;
 auditState.loading=true;auditState.error='';auditState.data=null;auditPaintResults();
 const state=auditState,p=new URLSearchParams();
 if(state.q.trim())p.set('q',state.q.trim());if(state.actor)p.set('actor',state.actor);
 if(state.modules.length)p.set('modules',state.modules.join(','));if(state.actions.length)p.set('actions',state.actions.join(','));
 if(state.from){p.set('from',state.from);if(state.to)p.set('to',state.to)}
 p.set('page',String(state.page));p.set('limit',String(state.limit));
 let response;try{response=await fetch('/api/audit-logs?'+p.toString(),{cache:'no-store',signal:controller.signal})}
 catch(error){if(error?.name==='AbortError'||serial!==auditSerial||page!=='audit-logs')return;state.loading=false;state.error=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');auditPaintResults();return}
 if(serial!==auditSerial||page!=='audit-logs')return;
 if(response.status===401){location.replace('../login.html');return}
 if(!response.ok){state.loading=false;state.error=response.status===403?tr('Only administrators can view audit logs.','只有管理员可以查看操作日志。'):tr('Unable to load audit logs. Try again.','无法加载操作日志，请重试。');auditPaintResults();return}
 let result;try{result=await response.json()}catch{if(serial===auditSerial){state.loading=false;state.error=tr('Unable to load audit logs. Try again.','无法加载操作日志，请重试。');auditPaintResults()}return}
 if(serial!==auditSerial||page!=='audit-logs')return;
 if(!state.facetsLoaded){
  const actorSelect=$('#audit-filter-actor');
  if(actorSelect){
   actorSelect.innerHTML=`<option value="">${tr('All operators','全部操作员工')}</option>`+result.actors.map(actor=>`<option value="${esc(actor.id||'system')}"${state.actor===(actor.id||'system')?' selected':''}>${esc(actor.role==='system'?tr('System','系统'):actor.name)}${actor.employeeNumber?' · '+esc(actor.employeeNumber):''}</option>`).join('');
   jq(actorSelect).trigger('change.select2');
  }
  state.facetsLoaded=true;
 }
 state.data=result;state.loading=false;state.error='';
 if(result.page!==state.page){state.page=result.page;auditSyncUrl()}
 auditPaintResults();
}
function auditTeardownPage(){
 auditSerial++;auditDetailSerial++;if(auditDebounce){clearTimeout(auditDebounce);auditDebounce=null}
 if(auditController){auditController.abort();auditController=null}
 if(auditCleanup){const cleanup=auditCleanup;auditCleanup=null;try{cleanup()}catch{}}
 try{if(editor?.classList.contains('show')&&modal)modal.hide()}catch{}
 auditState=null;
}
function auditLogsPage(){
 auditTeardownPage();
 releaseSelects($('#content'));
 auditState=auditReadState();const state=auditState;
 const moduleOptions=Object.keys(auditModuleDefs).map(key=>`<option value="${key}"${state.modules.includes(key)?' selected':''}>${esc(auditModuleLabel(key))}</option>`).join('');
 const actionKeys=[...new Set(Object.values(auditActionDefs).flatMap(def=>Object.keys(def)))];
 const actionOptions=actionKeys.map(key=>{const def=Object.values(auditActionDefs).map(d=>d[key]).find(Boolean);return `<option value="${key}"${state.actions.includes(key)?' selected':''}>${esc(tr(def[0],def[1]))}</option>`}).join('');
 document.title=labels['audit-logs']+' · X Termite';
 $('#content').innerHTML=`<div class="heading"><h1>${labels['audit-logs']}</h1></div><section class="card expense-filter-card"><div class="card-body"><div class="audit-filters" role="search">
  <div class="expense-filter"><label for="audit-filter-q">${tr('Keyword','关键字')}</label><input type="search" id="audit-filter-q" class="form-control" placeholder="${tr('Operator, action, target or summary','操作人、操作类型、对象或摘要')}" value="${esc(state.q)}"></div>
  <div class="expense-filter"><label for="audit-filter-actor">${tr('Operator','操作员工')}</label><select id="audit-filter-actor" class="form-select"><option value="">${tr('All operators','全部操作员工')}</option></select></div>
  <div class="expense-filter"><label for="audit-filter-modules">${tr('Modules','所属模块')}</label><select id="audit-filter-modules" class="form-select" multiple data-placeholder="${tr('All modules','全部模块')}">${moduleOptions}</select></div>
  <div class="expense-filter"><label for="audit-filter-actions">${tr('Actions','操作类型')}</label><select id="audit-filter-actions" class="form-select" multiple data-placeholder="${tr('All actions','全部操作类型')}">${actionOptions}</select></div>
  <div class="expense-filter"><label for="audit-filter-date">${tr('Date range','日期范围')}</label><div class="input-group"><span class="input-group-text">${icon('calendar-event')}</span><input id="audit-filter-date" class="form-control" aria-label="${tr('Audit date range · Adelaide','操作日期范围 · 阿德莱德')}" placeholder="${tr('Start and end date','起止日期')}"></div></div>
  <div class="expense-filter"><label for="audit-filter-limit">${tr('Rows per page','每页条数')}</label><select id="audit-filter-limit" class="form-select">${['20','50','100'].map(n=>`<option value="${n}"${state.limit===Number(n)?' selected':''}>${n}</option>`).join('')}</select></div>
  <button type="button" id="audit-filter-reset" class="btn btn-outline-primary btn-icon expense-reset" title="${tr('Clear filters','清空筛选')}" aria-label="${tr('Clear filters','清空筛选')}">${icon('refresh')}</button>
 </div></div></section><p class="expense-scope-note text-muted">${icon('shield-lock')} ${tr('Administrators only · read-only · dates and times use Australia/Adelaide','仅管理员可查看 · 只读 · 日期与时间按澳大利亚阿德莱德时区显示')}</p><div id="audit-results" class="expense-results">${auditResultsMarkup()}</div>`;
 enhanceSelects($('#content'));
 const search=$('#audit-filter-q');
 search.oninput=()=>{if(auditDebounce)clearTimeout(auditDebounce);auditDebounce=setTimeout(()=>{if(page!=='audit-logs'||!auditState)return;auditState.q=search.value;auditState.page=1;auditSyncUrl();auditLoad()},300)};
 jq('#audit-filter-actor').on('change.portal',event=>{if(!auditState)return;auditState.actor=event.target.value;auditState.page=1;auditSyncUrl();auditLoad()});
 jq('#audit-filter-modules').on('change.portal',event=>{if(!auditState)return;auditState.modules=Array.from(event.target.selectedOptions,o=>o.value);auditState.page=1;auditSyncUrl();auditLoad()});
 jq('#audit-filter-actions').on('change.portal',event=>{if(!auditState)return;auditState.actions=Array.from(event.target.selectedOptions,o=>o.value);auditState.page=1;auditSyncUrl();auditLoad()});
 jq('#audit-filter-limit').on('change.portal',event=>{if(!auditState)return;auditState.limit=Number(event.target.value);auditState.page=1;auditSyncUrl();auditLoad()});
 const range=$('#audit-filter-date'),picker=range?flatpickr(range,{mode:'range',locale:zh?'zh':'default',disableMobile:true,monthSelectorType:'static',dateFormat:'Y-m-d',maxDate:today(),defaultDate:state.from?[state.from,state.to||state.from]:null,onChange:(selected,_,instance)=>{if(!auditState)return;auditState.from=selected[0]?instance.formatDate(selected[0],'Y-m-d'):'';auditState.to=selected[1]?instance.formatDate(selected[1],'Y-m-d'):auditState.from;auditState.page=1;auditSyncUrl();auditLoad()}}):null;
 $('#audit-filter-reset').onclick=()=>{if(page!=='audit-logs')return;history.replaceState(null,'','#audit-logs');auditLogsPage()};
 const content=$('#content');
 const click=event=>{
  const pageButton=event.target.closest('[data-audit-page]');if(pageButton&&auditState){const next=Number(pageButton.dataset.auditPage);if(!Number.isInteger(next)||next<1||next===auditState.page)return;auditState.page=next;auditSyncUrl();auditLoad();window.scrollTo({top:0,behavior:'instant'});return}
  if(event.target.closest('[data-audit-retry]')){auditLoad();return}
  const view=event.target.closest('[data-audit-view]');if(view)auditOpenDetail(view.dataset.auditView);
 };
 content.addEventListener('click',click);
 auditCleanup=()=>{if(picker)picker.destroy();content.removeEventListener('click',click)};
 auditLoad();
}
function auditDetailMarkup(item){
 const before=item.beforeData||{},after=item.afterData||{},keys=[...new Set([...Object.keys(before),...Object.keys(after)])];
 const objectLink=auditObjectLink(item);
 const changes=keys.length?`<div class="table-responsive"><table class="table table-striped audit-diff-table mb-0"><thead class="bg-light-subtle"><tr><th scope="col">${tr('Field','字段')}</th><th scope="col">${tr('Before','修改前')}</th><th scope="col">${tr('After','修改后')}</th></tr></thead><tbody>${keys.map(key=>`<tr><td data-label="${tr('Field','字段')}"><strong>${esc(auditFieldLabel(key))}</strong><small class="d-block text-muted audit-key">${esc(key)}</small></td><td data-label="${tr('Before','修改前')}">${Object.hasOwn(before,key)?auditValue(key,before[key]):'—'}</td><td data-label="${tr('After','修改后')}">${Object.hasOwn(after,key)?auditValue(key,after[key]):'—'}</td></tr>`).join('')}</tbody></table></div>`:`<p class="text-muted mb-0">${tr('This event records an account activity without copying any credential or secret content.','此事件仅记录账号活动，不保存任何凭据或秘密内容。')}</p>`;
 const actor=item.actor||{};const operator=actor.role==='system'?tr('System','系统'):actor.name;
 return `<div class="audit-detail-lead"><div><small>${tr('Summary','操作摘要')}</small><h3>${esc(zh?(item.summaryZh||item.summary):item.summary)}</h3></div><span class="badge bg-light text-dark border">${esc(auditModuleLabel(item.module))} · ${esc(auditActionLabel(item.module,item.action))}</span></div>
 <dl class="audit-detail-facts"><div><dt>${tr('Date & time · Adelaide','操作时间 · 阿德莱德')}</dt><dd>${esc(auditTimestamp(item.occurredAt))}</dd></div><div><dt>${tr('Operator','操作人')}</dt><dd>${esc(operator)}${actor.role==='system'?'':` · ${esc(actor.employeeNumber||'—')} · ${esc(actor.role==='admin'?tr('Administrator','管理员'):auditEnumDefs.role[actor.role]?tr(auditEnumDefs.role[actor.role][0],auditEnumDefs.role[actor.role][1]):actor.role)}`}</dd></div><div><dt>${tr('Target','操作对象')}</dt><dd><span class="badge bg-light text-dark border fw-normal me-1">${esc(auditEntityLabel(item.entityType))}</span>${esc(auditTarget(item))}${item.entityId?` · <span class="audit-target-id">${esc(item.entityId)}</span>`:''}${objectLink?` <a class="btn btn-sm btn-outline-primary audit-object-link" href="${objectLink}">${icon('arrow-up-right')} ${tr('Open target','打开对象')}</a>`:''}</dd></div>${item.reason?`<div class="audit-reason"><dt>${tr('Reason','操作原因')}</dt><dd>${esc(item.reason)}</dd></div>`:''}<div><dt>${tr('Correlation ID','关联编号')}</dt><dd class="audit-target-id">${esc(item.correlationId||'—')}</dd></div></dl>
 <h3 class="audit-diff-title">${keys.length?tr('Changes recorded','变更内容'):tr('Recorded event','记录的事件')}</h3>${changes}`;
}
async function auditOpenDetail(id){
 if(!editor)return;
 const serial=++auditDetailSerial;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-xl"><div class="modal-content audit-detail-modal"><div class="modal-header bg-light"><h2 id="editor-title" class="modal-title d-flex align-items-center gap-2"><span class="avatar-sm bg-secondary rounded d-inline-flex align-items-center justify-content-center text-dark fs-20">${icon('history')}</span>${tr('Audit log detail','操作日志详情')}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div><div class="modal-body"><div class="d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span>${tr('Loading audit log…','正在加载操作日志…')}</div></div></div></div>`;
 // A retry stays in the open dialog. Invalidate pending reads when it closes.
 if(!editor.classList.contains('show')){
  editor.addEventListener('hide.bs.modal',()=>{auditDetailSerial++},{once:true});
  modal=new bootstrap.Modal(editor);
  modal.show();
 }
 let response;try{response=await fetch('/api/audit-logs/'+encodeURIComponent(id),{cache:'no-store'})}catch{if(serial!==auditDetailSerial||!editor.classList.contains('show'))return;editor.querySelector('.modal-body').innerHTML=`<div class="text-danger" role="alert">${tr('Unable to connect. Try again.','网络连接失败，请重试。')}</div><button type="button" class="btn btn-outline-primary mt-3" data-audit-detail-retry="${esc(id)}">${icon('refresh')} ${tr('Try again','重试')}</button>`;editor.querySelector('[data-audit-detail-retry]')?.addEventListener('click',()=>auditOpenDetail(id));return}
 if(serial!==auditDetailSerial)return;
 if(response.status===401){location.replace('../login.html');return}
 if(!response.ok){editor.querySelector('.modal-body').innerHTML=`<div class="text-danger" role="alert">${response.status===403?tr('Only administrators can view audit logs.','只有管理员可以查看操作日志。'):response.status===404?tr('This audit event no longer exists.','该操作日志不存在。'):tr('Unable to load audit log. Try again.','无法加载操作日志，请重试。')}</div>`;return}
 let item;try{item=await response.json()}catch{item=null}if(serial!==auditDetailSerial)return;
 if(!item){editor.querySelector('.modal-body').innerHTML=`<div class="text-danger" role="alert">${tr('Unable to load audit log. Try again.','无法加载操作日志，请重试。')}</div>`;return}
 editor.querySelector('.modal-body').innerHTML=auditDetailMarkup(item);
}
