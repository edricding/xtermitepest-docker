'use strict';
const $=s=>document.querySelector(s);
const zh=new URLSearchParams(location.search).get('lang')==='zh';
const tr=(a,b)=>zh?b:a;
const lang=tr('en-AU','zh-Hans');
document.documentElement.lang=lang;
const site=tr('../index.html','../zh.html');
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon=n=>'<i aria-hidden="true" class="ti ti-'+n+'"></i>';
const store=window.availabilityStore;
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Adelaide'}).format(new Date());
const iso=d=>d.toISOString().slice(0,10);
function plus(day,n){
  const d=new Date(day); d.setUTCDate(d.getUTCDate()+n);return iso(d);
}
function month(n){
  const [y,m]=today().split('-').map(Number);
  return iso(new Date(Date.UTC(y,m-1+n,1)));
}
const fmt=(day,options={day:'numeric',month:'short',year:'numeric'})=>new Date(day).toLocaleDateString(lang,{timeZone:'UTC',...options});
let settings={},settingsRequest=0;
function applySettings(cfg){
 settings=cfg;
 store.config=cfg;
}
async function fetchSettings(url='/api/settings',options={}){
 const response=await fetch(url,{cache:'no-store',...options});
 if(response.status===401)loginExpired();
 if(response.status===502&&url==='/api/settings/email')throw Error(tr('SMTP verification failed. Check your server, username and app password. No changes were saved.','SMTP 验证失败，请核对服务器、账号和应用专用密码。原配置未变。'));
 if(response.status===409)throw Error(tr('Settings changed. Reload before saving.','设置已变更，请刷新后再保存。'));
 if(response.status===403)throw Error(tr('You do not have permission.','当前账号无权操作。'));
 if(!response.ok)throw Error(tr('Check your settings and try again.','请检查设置后重试。'));
 return response.json();
}
async function loadSettings(){
 const request=++settingsRequest;
 const cfg=await fetchSettings();
 if(request===settingsRequest)applySettings(cfg);
}
async function updateSettings(section,values){
 const cfg=await fetchSettings('/api/settings/'+section,{
  method:'PUT',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...values,revision:settings.revision})
 });
 ++settingsRequest;
 applySettings(cfg);
}
let directory={accounts:[]}, customerList=[], customerRequest=0;
async function loadCustomers(){
 if(!isAdmin())return;
 const serial=++customerRequest;
 const response=await readList('/api/customers');
 if(response.status===401)loginExpired();
 if(!response.ok)throw Error(tr('Could not load customers.','无法加载客户列表。'));
 const rows=await response.json();
 if(serial===customerRequest)customerList=rows;
}
async function persistCustomer(id,data,fields){
 const response=await fetch('/api/customers'+(id?'/'+encodeURIComponent(id):''),{
  method:id?'PUT':'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...fields,revision:data.revision})
 });
 if(response.status===401)loginExpired();
 if(response.status===409){
  const body=await response.clone().json().catch(()=>null);
  if(body?.error==='duplicate_customers'){
   const error=Error(tr('Possible duplicate customer. Review the latest matches and confirm again.','发现可能的重复客户，请核对最新匹配结果后重新确认。'));
   error.duplicate=body;
   throw error;
  }
  if(body?.error==='enquiry_already_linked'){
   await loadCustomers();
   throw Error(tr('This enquiry has already been linked to a customer. Reload the enquiry list to view it.','该条留言已关联客户，请刷新留言列表查看。'));
  }
  await loadCustomers();
  throw Error(tr('Another person updated this customer. Copy your changes and reopen the form.','客户资料已更新，请复制你的修改后重新打开表单。'));
 }
 if(response.status===400){
  const body=await response.clone().json().catch(()=>null);
  if(body?.error==='duplicate_reason_required')throw Error(tr('Enter a short reason for creating a separate customer record.','请填写保留独立客户档案的简短原因。'));
 }
 if(response.status===422)throw Error(tr('A field is too long. Notes can contain up to 2,000 characters.','字段过长，备注最多可填 2000 个字符。'));
 if(!response.ok)throw Error(tr('Could not save. Check the required fields and email address.','保存失败，请检查必填项和邮箱地址。'));
 const saved=await response.json();
 ++customerRequest;
 customerList=[saved,...customerList.filter(c=>c.id!==saved.id)];
 return saved;
}

async function linkEnquiryToCustomer(enquiryId,customerId){
 let response;
 try{
  response=await fetch('/api/enquiries/'+encodeURIComponent(enquiryId)+'/link',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({customerId,confirm:'yes'})
  });
 }catch{throw Error(tr('Could not link this enquiry. Check the connection and try again.','无法关联该留言，请检查网络后重试。'))}
 if(response.status===401){loginExpired();return}
 const body=await response.json().catch(()=>null);
 if(response.ok){
  closeForm();render();
  notify(tr('Enquiry linked to existing customer','留言已关联至已有客户'));
  return;
 }
 if(response.status===403)throw Error(tr('Only administrators can link customer enquiries.','只有管理员可以关联客户留言。'));
 if(body?.error==='enquiry_already_linked'){
  const message=tr('This enquiry has already been linked to a customer. Reload the enquiry list to view it.','该条留言已关联客户，请刷新留言列表查看。');
  closeForm();render();notify(message);
  throw Error(message);
 }
 if(body?.error==='enquiry_match_changed'){
  const error=Error(tr('Matching customers changed. Review the latest list before linking.','匹配客户已变化，请核对最新列表后再关联。'));
  error.matches=Array.isArray(body.matches)?body.matches:[];throw error;
 }
 if(response.status===404)throw Error(tr('This enquiry no longer exists. Reload the list.','该条留言不存在，请刷新列表。'));
 throw Error(tr('Could not link this enquiry. Try again or reload the list.','无法关联该留言，请重试或刷新列表。'));
}

let serviceList=[], serviceRequest=0;
function setServices(rows){
 serviceList=rows;
 if(!isAdmin()){
  const contacts=new Map(customerList.map(c=>[c.id,c]));
  for(const row of rows)if(row.assignedContact)contacts.set(row.customer,row.assignedContact);
  customerList=[...new Set(rows.map(v=>v.customer))].map(id=>contacts.get(id)).filter(Boolean);
 }
 store.services=rows.filter(v=>v.management!=="cancelled"&&v.staff===directory.me);
 document.getElementById('booking-conflict')?.dispatchEvent(new Event('schedulechange'));
}
async function loadServices(){
 const serial=++serviceRequest;
 const response=await readList('/api/services');
 if(response.status===401)loginExpired();
 if(!response.ok)throw Error(tr('Could not load services.','无法加载服务记录。'));
 const rows=await response.json();
 if(serial===serviceRequest)setServices(rows);
}
const clockChangeMessage=()=>tr('Clocks change in Adelaide at this time. Choose a time before 02:00 or from 03:00.','阿德莱德当天切换夏令时，请选择 02:00 前或 03:00 起的时间。');
const bookingKeys=['customer','staff','day','time','place','pest','issue','parentVisitId'];
async function persistService(action,v,original){
 const fields=action==='booking'?bookingKeys:action==='summary'?['stage','plan','result']:[];
 const body={action,revision:original?.revision};
 if(action==='booking'&&!original)body.bookingType=v.bookingType;
 for(const field of fields)body[field]=v[field]||'';
 const response=await fetch('/api/services'+(original?'/'+original.id:''),{
  method:original?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
 });
 if(response.status===401)loginExpired();
 if(response.status===409){
  await loadServices();
  throw Error(tr('This booking changed or is locked. Reopen the service to check it.','预约已变更或锁定，请重新打开订单核对。'));
 }
 if(response.status===403)throw Error(tr('Only the assigned technician or an administrator can do this.','仅指派的技术员或管理员可以操作。'));
 if(response.status===400&&(await response.json().catch(()=>null))?.error==='adelaide_clock_change')
  throw Error(clockChangeMessage());
 if(!response.ok)throw Error(tr('Could not save the service. Check the booking details.','订单保存失败，请核对预约信息。'));
 const saved=await response.json();
 window.xtNotifications?.refresh({list:true});
 if(!isAdmin()&&saved.staff!==directory.me){await Promise.all([loadServices(),loadLedger()]);return saved}
 ++serviceRequest;
 setServices([saved,...serviceList.filter(x=>x.id!==saved.id)]);
 Object.assign(v,saved);
}
// Only repeat these read-only lists. Never replay a signature, invoice or payment.
async function readList(url){
 const response=await fetch(url,{cache:'no-store'});
 if(![502,503,504].includes(response.status))return response;
 await new Promise(resolve=>setTimeout(resolve,600+Math.random()*400));
 return fetch(url,{cache:'no-store'});
}
async function submitDocument(url,options){
 let response;
 const uncertain=()=>Error(tr('Could not confirm the save. Check Documents before trying again.','暂时无法确认是否保存成功，请先查看订单文件再决定是否重试。'));
 try{response=await fetch(url,options)}catch{throw uncertain()}
 if(response.status===503&&(await response.clone().json().catch(()=>null))?.error==='document_busy')
  throw Error(tr('Another document is being processed. Wait a few seconds and try again.','正在处理其他文件，请稍等几秒再试。'));
 if(response.status>=500||response.status===408)throw uncertain();
 return response;
}
async function saveArchive(action,service,body){
 body.set('revision',service.revision);
 const response=await submitDocument('/api/services/'+service.id+'/archive/'+action,{method:'POST',body});
 if(response.status===401)loginExpired();
 if(response.status===409)throw Error(tr('Service changed. Reload the page.','订单已变更，请刷新页面。'));
 if(response.status===403)throw Error(tr('Only the assigned technician or administrator can save this report.','仅指派技术员或管理员可保存报告。'));
 if(response.status===413)throw Error(tr('Reduce the file size and try again.','文件过大，请压缩后重试。'));
 if(!response.ok)throw Error(tr('Could not archive the report. Check the files and retry.','归档失败，请检查文件后重试。'));
 const saved=await response.json();
 window.xtNotifications?.refresh({list:true});
 ++serviceRequest;
 setServices([saved,...serviceList.filter(x=>x.id!==saved.id)]);
}
let ledgerData={inventory:[],movements:[],bills:[]}, ledgerSerial=0;
async function loadLedger(){
 const serial=++ledgerSerial;
 const response=await readList('/api/ledger');
 if(response.status===401)loginExpired();
 if(!response.ok)throw Error(tr('Unable to load invoices and inventory.','无法读取发票与库存。'));
 const rows=await response.json();
 if(serial===ledgerSerial){ledgerData=rows}
}
async function writeLedger(url,data){
 const options=data instanceof FormData?{body:data}:{body:JSON.stringify(data),headers:{'Content-Type':'application/json'}};
 const response=await (url.endsWith('/invoice')?submitDocument:fetch)(url,{method:'POST',...options});
 if(response.status===401)loginExpired();
 if(response.status===403)throw Error(tr('You do not have permission for this action.','当前账号无权执行此操作。'));
 if(response.status===409){
  await loadLedger();
  if(url.endsWith('/invoice')&&(await response.json().catch(()=>null))?.error==='invoice_number_taken')
   throw Object.assign(Error('invoice_number_taken'),{numberTaken:true});
  if(url==='/api/payments'||url==='/api/invoices/status')throw Error(tr('Check the latest balance and transaction date. Close this form and refresh before retrying.','请核对最新余额和交易日期，关闭窗口并刷新后再试。'));
  throw Error(tr('Check stock levels, prices and the latest record. Reopen the form.','请核对库存、价格及最新记录，重新打开表单。'));
 }
 if(!response.ok)throw Error(tr('Unable to save. Check the details and try again.','保存失败，请检查填写内容后重试。'));
 try{await loadLedger()}catch{location.reload();throw Error(tr('Saved. Refreshing records.','已保存，正在刷新记录。'))}
 window.xtNotifications?.refresh({list:true});
}
function read(){

 const {inventory,movements,bills}=ledgerData;
 const voidInvoices=bills.filter(b=>b.paymentState==='cancelled');
 const active=new Map(bills.filter(b=>b.paymentState!=='cancelled').map(b=>[b.id,b]));
 const lastVoid=new Map([...voidInvoices].reverse().map(b=>[b.id,b.invoiceNo]));
 const visits=serviceList.map(row=>({...row,...active.get(row.id),lastVoid:lastVoid.get(row.id)}));
 return {...settings,nextInvoice:ledgerData.nextInvoice,inventory,movements,voidInvoices,accounts:directory.accounts,customers:customerList,visits};
}
const labels={inventory:tr('Inventory','库存'),
 document:tr('Document','操作手册'),enquiries:tr('Customer enquiries','客户留言'),home:tr('Dashboard','工作台'),notifications:tr('Notifications','通知'),accounts:tr('Accounts','账号管理'),'audit-logs':tr('Audit logs','操作日志'),customers:tr('Customers','客户管理'),
 invoices:tr('Invoices','发票管理'),personal:tr('Change password','修改密码'),tasks:tr('Current tasks','当前任务'),visits:tr('Service records','服务记录'),calendar:tr('Availability','预约日历'),settings:tr('Settings','设置'),expenses:tr('Expenses','支出'),payments:tr('Payments & refunds','收款与退款'),payroll:tr('Payroll','工资管理'),'finance-overview':tr('Financial overview','财务概览'),'finance-reports':tr('Financial reports','财务报表')
};
const roles={admin:tr('Administrator','管理员'),staff:tr('Staff','普通员工'),customer:tr('Customer','客户')};
const add={accounts:tr('New account','新建账号'),customers:tr('New customer','新增客户'),visits:tr('Book service','预约派单'),expenses:tr('New expense','新增支出')};
const edit=tr('Edit','编辑'), save=tr('Save','保存'),cancel=tr('Cancel','取消');
const periods={am:tr('Morning','上午'),pm:tr('Afternoon','下午')};
const states={true:tr('Available','可预约'),false:tr('Unavailable','不可预约'),null:tr('Unconfirmed','待确认')};
let taskStaff=sessionStorage.getItem('xt.taskStaff')||'';
let page='home',selected=today(),filter='',query='',timer;
const editor=$('#editor');
function notify(text){
  const n=$('#notice');n.textContent=text;n.hidden=false;clearTimeout(timer);timer=setTimeout(()=>n.hidden=true,2200);
}
function menu(show){
  const root=document.documentElement,small=innerWidth<992;
  root.dataset.sidenavSize=small||!show?'full':'default';
  root.classList.toggle('sidebar-enable',small&&show);
  $('#shade').hidden=!(small&&show);
}
function resetMenu(){menu(innerWidth>=992)}
function mountDesktopNavigation(){
 if($('#nav'))return;
 $('.page-content').insertAdjacentHTML('beforebegin',`<div id="shade" hidden></div>
<aside class="sidenav-menu">
<a href="#home" class="brand"><img width="39" height="39" src="../assets/images/brand/logo-light.svg" alt="X"><span>TERMITE<small>&amp; PEST CONTROL</small></span></a>
<nav id="nav"></nav>
</aside>`);
 resetMenu();
 matchMedia('(min-width:992px)').onchange=resetMenu;
 $('#shade').onclick=resetMenu;
 document.addEventListener('keydown',e=>{if(e.key==='Escape')resetMenu()});
}
const flag=code=>`<img src="images/flags/${code}.svg" height="18" width="19" alt="">`;
const outline='btn btn-outline-primary';
const drop=(key,title,trigger,body,wide=false)=>`<div class="topbar-item dropdown">
 <button class="topbar-link ${outline} ${wide?'profile':'btn-icon'}" data-pop="${key}" aria-label="${title}" title="${title}" aria-expanded="false">${trigger}</button>
 <div class="dropdown-menu dropdown-menu-end" id="${key}">${body}</div></div>`;
const item=(url,label,i)=>`<a class="dropdown-item" href="${url}">${icon(i)} ${label}</a>`;
function closePop(){
 document.querySelectorAll('[data-pop][aria-expanded=true]').forEach(btn=>{
  btn.setAttribute('aria-expanded','false');
  btn.nextElementSibling.classList.remove('show');
 });
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-pop]');
 const show=btn?.getAttribute('aria-expanded')==='false';
 closePop();
 if(!show)return;
 const pop=btn.nextElementSibling;
 // The top bar persists across routes, including filters set via replaceState.
 if(pop.id==='languages'){
  for(const link of pop.querySelectorAll('a[data-lang]')){
   const target=new URL(location.href);
   target.searchParams.set('lang',link.dataset.lang);
   link.href=target.href;
  }
 }
 btn.setAttribute('aria-expanded','true');
 pop.classList.add('show');
 pop.style.right='0px';
 pop.style.right=Math.min(0,pop.getBoundingClientRect().left-10)+'px';
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closePop()});
window.addEventListener('resize',closePop);
function quickbar(db,user){
 const links=[['tasks','clipboard-check'],['visits','clipboard-list'],['customers','users'],['calendar','calendar-event'],['accounts','users-group'],['personal','key']];
 const actions=isAdmin()?`<button type="button" class="dropdown-item" id="record">${icon('calendar-plus')} ${add.visits}</button>
  <button type="button" class="dropdown-item" id="quick-customer">${icon('user-plus')} ${add.customers}</button>
  <hr class="dropdown-divider">`:'';
 const pages=links.filter(([id])=>isAdmin()||!['customers','accounts'].includes(id));
 return `<div class="quickbar">
 ${drop('languages',tr('Language','语言'),flag(zh?'cn':'us'),['en','zh'].map((l,i)=>`<a class="dropdown-item" data-lang="${l}" href="?lang=${l}">${flag(i?'cn':'us')} ${i?'简体中文':'English'}</a>`).join(''))}
 ${isAdmin()?`<div class="topbar-item"><a class="topbar-link ${outline} btn-icon" href="#document" aria-label="${labels.document}" title="${labels.document}">${icon('book')}</a></div>`:''}
 <div class="topbar-item"><button type="button" class="topbar-link ${outline} btn-icon" id="install-field" title="${tr('Install XTERMITE','安装 XTERMITE')}" aria-label="${tr('Install XTERMITE','安装 XTERMITE')}">${icon('download')}</button></div>
 ${window.xtNotifications.bell()}
 ${drop('shortcuts',tr('Shortcuts','快捷操作'),icon('apps'),actions+pages.map(([id,i])=>item('#'+id,id==='personal'?accountLabel:labels[id],i)).join(''))}
 ${isAdmin()?drop('settingsQuick',labels.settings,icon('settings'),
   item('#settings/home',settingsPages.home,'home')+
   item('#settings/company',settingsPages.company,'building')+
   item('#settings/bank',settingsPages.bank,'building-bank')+item('#settings/email',settingsPages.email,'mail')+item('#personal',accountLabel,'key')):''}
 ${drop('profileMenu',esc(user.name),`<img src="${avatarUrl(user?.avatar)}" width="24" height="24" class="rounded-circle" alt=""><span>${esc(user.name)}</span>${icon('chevron-down')}`,item(site,tr('Website','官网'),'external-link')+item('../'+(zh?'login-zh':'login')+'.html',tr('Log out','退出登录'),'logout'),true)}
 </div>`;
}
function showFieldInstall(){
 const url='/field/?lang='+(zh?'zh':'en');
 const steps=[
  tr('Open the link below in Safari on your iPhone.','在 iPhone 上用 Safari 打开下方链接。'),
  tr('Tap Share, then Add to Home Screen. If needed, open More first.','轻点“分享”，选择“添加到主屏幕”。找不到时先点“更多”。'),
  tr('Turn on Open as Web App if shown, then tap Add.','如有“作为网页 App 打开”选项，请开启，再点“添加”。'),
  tr('Open XTERMITE from your Home Screen and sign in with your work account.','从主屏幕打开 XTERMITE，用工作账号登录。')
 ];
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
 <div class="modal-content">
 <div class="modal-header bg-light gap-2"><img src="/assets/images/icons/favicon.svg" alt="" width="36" height="36">
 <h2 id="editor-title" class="modal-title">${tr('Install XTERMITE','安装 XTERMITE')}</h2>
 <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body">
 <ol class="install-steps">${steps.map(step=>`<li>${step}</li>`).join('')}</ol>
 <div class="d-flex gap-3 align-items-center border-top pt-3">
 ${location.hostname==='db.xtermitepest.com.au'?'<img width="112" height="112" src="/field/install.png" alt="XTERMITE QR">':''}
 <div class="text-break"><a href="${url}" target="_blank" rel="noopener noreferrer" class="fw-semibold">${esc(location.host)}/field/ ${icon("external-link")}</a>
 <small class="d-block text-muted mt-2">${tr('Both staff and admins see only their own jobs in the app.','员工和管理员在应用内都只能查看自己的任务。')}</small></div></div></div>
 <div class="modal-footer"><button class="btn btn-outline-primary" data-bs-dismiss="modal">${tr('Close','关闭')}</button>
 <button type="button" class="btn btn-secondary" data-copy-install>${tr('Copy','复制')}</button></div></div></div>`;
 const copy=editor.querySelector('[data-copy-install]');
 copy.onclick=async()=>{
  const link=new URL(url,location.origin).href;
  try{
   await navigator.clipboard.writeText(link);
   copy.textContent=tr('Copied','已复制');
  }catch{prompt(tr('Copy link','复制链接'),link)}
 };
 modal=new bootstrap.Modal(editor);
 modal.show();
}
let topbarKey;
function shell(db){
 const user=myAccount();
 const phone=staffPhone();
 document.body.classList.toggle('staff-phone',phone);
 if(phone)return phoneShell(user);
 mountDesktopNavigation();
 // Keep open menus and keyboard focus during polling. Notifications update independently.
 const key=JSON.stringify([directory.me,isAdmin(),user.name,user.avatar]);
 if(key!==topbarKey||!$('#bar .quickbar')){
   $('#bar').innerHTML=`<button class="btn btn-secondary btn-icon" id="toggle" aria-label="${tr('Menu','菜单')}">${icon('menu-deep')}</button>${quickbar(db,user)}`;
   if(isAdmin()){
     $('#record').onclick=()=>openForm('visits');
     $('#quick-customer').onclick=()=>openForm('customers');
   }
   $('#install-field').onclick=showFieldInstall;
   $('#toggle').onclick=()=>menu(innerWidth<992?$('#shade').hidden:document.documentElement.dataset.sidenavSize==='full');
   topbarKey=key;
 }
 const link=(id,i)=>`<li class="side-nav-item ${page===id?'active':''}"><a href="#${id}" class="side-nav-link ${page===id?'active':''}"><span class="menu-icon">${icon(i)}</span><span class="menu-text">${labels[id]}</span></a></li>`;
 $('#nav').innerHTML=`<ul class="side-nav"><li class="side-nav-title">${tr('All users','所有用户')}</li>${link('home','dashboard')}${link('notifications','bell')}
 ${settingsMenu()}
 ${isAdmin()?`<li class="side-nav-title">${tr('Admin','管理员')}</li>
 ${link('accounts','users-group')}${link('audit-logs','history')}${link('customers','address-book')}${link('enquiries','message-circle')}
 ${financeMenu()}${inventoryMenu()}`:''}
 <li class="side-nav-title">${isAdmin()?tr('Staff','员工'):tr('Staff services','员工服务')}</li>
 ${link('tasks','clipboard-check')}${link('visits','clipboard-list')}${link('invoices','file-invoice')}${link('calendar','calendar-event')}
 ${isAdmin()?`<li class="side-nav-title">${tr('Help','帮助')}</li>${link('document','book')}`:''}
 </ul>`;
 $('#nav').onclick=e=>{
  if(e.target.closest('a:not([data-bs-toggle])'))resetMenu();
 };
}
const card=(title,body,action='')=>`<section class="card"><div class="card-header"><h2>${title}</h2>${action}</div><div class="card-body">${body}</div></section>`;
const go=(id,label)=>`<a href="#${id}">${label} ${icon('arrow-up-right')}</a>`;
const create=(kind,id='')=>`<button class="btn btn-outline-primary" data-kind="${kind}" data-customer="${id}">${icon('plus')} ${add[kind]}</button>`;
const tableLink='link-reset fs-20 py-1 px-0 justify-content-start';
const tableButton=tableLink+' bg-transparent border-0';
function rowAction(kind,id,adding=false,inTable=false){
 if(kind==='visits'&&!adding&&orderLocked(serviceList.find(x=>x.id===id)||{}))return '';
 const label=adding?add[kind]:edit;
 return `<button type="button" class="${inTable?tableButton:`btn btn-soft-${adding?'success':'warning'} btn-icon btn-sm rounded-circle`}" data-kind="${kind}" data-${adding?'customer':'id'}="${esc(id)}" title="${label}" aria-label="${label}">${icon(adding?'plus':'pencil')}</button>`;
}
const owner=(db,v)=>db.customers.find(c=>c.id===v.customer)?.name||'—';
function pending(db){
 const scheduled=new Set(db.visits.filter(v=>v.management!=='cancelled').map(v=>v.parentVisitId));
 return db.visits.filter(v=>['followup','revisit'].includes(stageOf(v))&&!v.scheduledElsewhere&&!scheduled.has(v.id))
  .sort((a,b)=>a.day.localeCompare(b.day));
}
const recent=db=>[...db.visits].sort((a,b)=>b.day.localeCompare(a.day)||(b.time||"").localeCompare(a.time||""));
const empty=()=>`<div class="text-muted py-3">${tr('No records found','暂无记录')}</div>`;
const status=v=>`<span class="badge ${v?'bg-success-subtle text-success':'bg-warning-subtle text-dark'}">${v?tr('Visible','已显示'):tr('Hidden','已隐藏')}</span>`;
const legend=()=>`<div class="legend">${Object.entries(states).map(([k,v])=>`<span><i class="dot ${k==='true'?'open':k==='false'?'full':''}"></i>${v}</span>`).join('')}</div><small class="text-muted">${tr('Left dot: morning · Right dot: afternoon · Adelaide time','左点为上午，右点为下午，均为阿德莱德时间')}</small>`;
function dayButton(day,state,week=false){
 const past=day<today(),s=store.get(day,state);
 const marks=Object.keys(periods).map(k=>`<i class="dot ${s[k]===true?'open':s[k]===false?'full':''}"></i>`).join('');
 const desc=fmt(day)+' '+Object.keys(periods).map(k=>periods[k]+' '+states[s[k]]).join(', ');
 return `<button class="day" data-day="${day}" aria-label="${desc}" title="${desc}" ${past?'data-past':''} ${day===today()?'aria-current="date"':''} aria-pressed="${!week&&day===selected}">
 ${week?'<small>'+fmt(day,{weekday:'short'})+'</small>':''}${Number(day.slice(-2))}${past&&!state.days[day]?'':'<span class="marks">'+marks+'</span>'}</button>`;
}
function homeMenu(path,title){
 return `<div class="dropdown">
  <button type="button" class="dropdown-toggle drop-arrow-none card-drop p-0 border-0 bg-transparent" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${title} · ${tr('Options','选项')}">${icon('dots-vertical')}</button>
  <div class="dropdown-menu dropdown-menu-end"><a class="dropdown-item" href="#${path}">${tr('View all','查看全部')}</a></div>
 </div>`;
}
const currentTasks=db=>recent(db).filter(v=>!orderLocked(v)&&v.staff&&!outcomes[v.stage]).reverse();
function dashboard(db,state){
 const todo=pending(db),week=Array.from({length:7},(_,i)=>plus(today(),i));
 const stats=[['customers',labels.customers,db.customers.length,'users'],['visits',labels.visits,db.visits.length,'clipboard-list'],['visits/pending',tr('Follow-ups','待跟进'),todo.length,'clock'],['calendar',tr('Open slots · 7 days','近七天可约时段'),week.flatMap(d=>Object.values(store.get(d,state))).filter(Boolean).length,'calendar-event']];
 if(!isAdmin())stats[0]=['tasks',labels.tasks,currentTasks(db).length,'clipboard-check'];
 const weekTitle=tr('Next seven days','未来七天');
 const colors=['primary','info','warning','success'];
 return `<div class="row gx-3">${stats.map(([id,title,count,i],index)=>`<div class="col-6 col-xl-3 d-flex">
 <a href="#${id}" class="card w-100 text-center link-reset"><div class="card-body d-flex flex-column justify-content-between">
 <h5 class="text-muted fs-13 text-uppercase mb-2">${title}</h5>
 <div class="d-flex align-items-center justify-content-center gap-2 py-1">
 <span class="avatar-sm flex-shrink-0"><span class="avatar-title text-bg-${colors[index]} rounded-circle fs-22">${icon(i)}</span></span>
 <strong class="h3 mb-0 fw-bold">${count}</strong></div></div></a></div>`).join('')}</div>
 <div class="row home-overview"><div class="col-xl-6">
 <section class="card"><div class="card-header border-bottom border-dashed"><h2 class="header-title mb-0">${weekTitle}</h2>${homeMenu('calendar',weekTitle)}</div>
 <div class="card-body"><div class="grid7">${week.map(d=>dayButton(d,state,true)).join('')}</div>${legend()}</div></section>
 ${serviceTable(db,'tasks')}
 ${serviceTable(db,'recent')}</div>
 <div class="col-xl-6">${serviceTable(db,'follow')}${homeInvoices(db)}</div></div>`;
}
function tableStatus(stage,labels=stages){
 return `<td>${statusDot(stage,labels)}</td>`;
}
function statusDot(stage,labels=stages){
 return `<span class="fs-14 fw-normal"><i class="ti ti-circle-filled fs-12 text-${tones[stage][0]}" aria-hidden="true"></i> ${esc(labels[stage])}</span>`;
}
const homePages={tasks:1,recent:1,follow:1,invoices:1};
const homeInvoiceStates=new Set(['open','overdue']);
function statusFilterText(selected,labels,home){
 const count=selected.size;
 if(!count)return tr('Select status','选择状态');
 if(count===Object.keys(labels).length)return tr('All statuses','全部状态');
 if(count>(home?2:1))return tr(count+' selected','已选 '+count+' 项');
 return Object.keys(labels).filter(k=>selected.has(k)).map(k=>labels[k]).join(' · ');
}
// Retain the checkboxes as the single source of truth for filter state.
function syncFilterTags(group,showAll=false){
 if(!group)return;
 const boxes=[...group.querySelectorAll('input[type=checkbox]')];
 const selected=boxes.filter(box=>box.checked);
 const toggle=group.querySelector('.dropdown-toggle');
 group.querySelector('.filter-tags')?.remove();
 group.classList.add('multi-filter');
 if(!selected.length||(!showAll&&selected.length===boxes.length))return;
 const tags=document.createElement('div');
 tags.className='filter-tags';
 tags.onclick=e=>{if(!e.target.closest('button'))toggle.click()};
 for(const box of selected){
  const label=box.closest('label').textContent.trim();
  const tag=document.createElement('span');
  tag.className='filter-tag';
  tag.textContent=label;
  const remove=document.createElement('button');
  remove.type='button';
  remove.setAttribute('aria-label',tr('Remove ','移除')+label);
  remove.textContent='×';
  remove.onclick=()=>{box.click();toggle.focus({preventScroll:true})};
  tag.append(remove);
  tags.append(tag);
 }
 toggle.before(tags);
}
const customerStates={active:tr('Active customers','未归档客户'),archived:tr('Archived customers','归档客户')};
function statusFilter(home=false){
 const labels=home||page==='invoices'?billingStates:page==='customers'?customerStates:serviceFilterLabels();
 const keys=labels===billingStates?['open','overdue','paid','cancelled']:Object.keys(labels);
 const selected=home?homeInvoiceStates:(stageFilter??=new Set(labels===customerStates?['active']:keys));
 return `<div class="dropdown" id="${home?'home-invoice-status':'stage-filter'}" >
 <button class="btn ${home?'btn-sm':'w-100 d-flex align-items-center gap-1'} btn-outline-primary dropdown-toggle" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false">
 ${icon('filter')} <span class="text-truncate">${statusFilterText(selected,labels,home)}</span></button>
 <div class="dropdown-menu dropdown-menu-end p-1" role="group" aria-label="${tr('Status','状态')}">
 ${keys.map(k=>`<label class="dropdown-item d-flex gap-2 align-items-center py-2">
 <input type="checkbox" class="form-check-input m-0" value="${k}" ${selected.has(k)?'checked':''}>${labels===customerStates?labels[k]:statusDot(k,labels)}</label>`).join('')}
 </div></div>`;
}
function homePagination(group,list,title){
 const size=10;
 const pages=Math.max(1,Math.ceil(list.length/size));
 const current=homePages[group]=Math.min(homePages[group],pages);
 const start=(current-1)*size;
 const control=(n,text,label)=>`<li class="page-item${n===current?' active':''}">
  <button type="button" class="page-link" data-home-page="${n}" aria-label="${label}" ${n===current?'aria-current="page"':''} ${n<1||n>pages?'disabled':''}>${text}</button></li>`;
 const first=Math.max(1,Math.min(current-2,pages-4));
 const numbers=Array.from({length:Math.min(5,pages)},(_,i)=>control(first+i,first+i,tr('Page '+(first+i),'第 '+(first+i)+' 页'))).join('');
 const footer=list.length?`<div class="card-footer d-flex align-items-center justify-content-between flex-wrap gap-2">
   <small class="text-muted">${start+1}–${Math.min(start+size,list.length)} ${tr('of '+list.length,'共 '+list.length+' 条')}</small>
   <nav aria-label="${title}"><ul class="pagination pagination-sm mb-0">
    ${control(current-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(current+1,icon('chevron-right'),tr('Next page','下一页'))}
   </ul></nav></div>`:'';
 return {items:list.slice(start,start+size),footer};
}
function homeInvoices(db){
 const title=labels.invoices;
 const list=invoices(db).filter(v=>homeInvoiceStates.has(invoiceStatus(v)))
  .sort((a,b)=>b.issuedOn.localeCompare(a.issuedOn)||b.invoiceNo.localeCompare(a.invoiceNo));
 const {items,footer}=homePagination('invoices',list,title);
 const headers=[invoiceLabel,client,tr('Amount','金额'),tr('Status','状态'),tr('Actions','操作')];
 const rows=items.map(v=>{
  const label=tr('View invoice','查看发票')+' · '+esc(v.invoiceNo);
  return `<tr>
   <td class="text-wrap text-break"><strong>${esc(v.invoiceNo)}</strong><small class="d-block text-muted">${fmt(v.issuedOn)}</small></td>
   <td class="text-wrap text-break">${esc(v.billTo||owner(db,v))}</td>
   <td>${money(v.cents)}</td>${tableStatus(invoiceStatus(v),billingStates)}
   <td><div class="row-actions text-muted"><a href="${invoiceLink(v)}" class="${tableLink}" title="${label}" aria-label="${label}">${icon('eye')}</a></div></td>
  </tr>`;
 }).join('');
 return `<section class="card" data-home-list="invoices">
  <div class="card-header d-flex flex-wrap align-items-center gap-2 border-bottom border-dashed">
   <h2 class="header-title mb-0 me-auto">${title}</h2>
   ${statusFilter(true)}
  </div>
  <div class="card-body p-0"><div class="table-responsive">
   <table class="table table-custom table-sm align-middle table-nowrap table-hover mb-0" aria-label="${title}">
    <thead class="bg-light-subtle"><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows||`<tr><td colspan="5" class="text-center text-muted py-3">${homeInvoiceStates.size?tr("No matching invoices","没有符合条件的发票"):tr("Select at least one status","请至少选择一种状态")}</td></tr>`}</tbody>
   </table>
  </div></div>${footer}</section>`;
}
function refreshHomeInvoices(section,db){
 const next=document.createElement('template');
 next.innerHTML=homeInvoices(db);
 section.querySelector('.card-body').replaceWith(next.content.querySelector('.card-body'));
 section.querySelector('.card-footer')?.remove();
 const footer=next.content.querySelector('.card-footer');
 if(footer)section.append(footer);
}
function serviceTable(db,group){
 const follow=group==='follow',tasks=group==='tasks';
 const list=tasks?currentTasks(db):follow?pending(db):recent(db);
 const title=tasks?labels.tasks:follow?tr('Follow-ups','待跟进'):tr('Recent services','最近服务');
 const headers=[client,follow?tr('Follow-up plan','跟进计划'):pestLabel,dateLabel];
 if(!follow)headers.push(tr('Status','状态'));
 const actions=tr('Actions','操作');
 headers.push(actions);
 const {items,footer}=homePagination(group,list,title);
 const rows=items.map(v=>{
  const day=v.day;
  const description=follow?v.plan||v.pest||v.issue:v.pest||v.issue;
  return `<tr>
   <td class="text-wrap" data-label="${client}">${person(db.customers.find(c=>c.id===v.customer))}</td>
   <td class="text-wrap text-break" data-label="${headers[1]}">${esc(description||'—')}</td>
   <td data-label="${headers[2]}" class="text-wrap">${day?fmt(day):'—'}${tasks&&v.time?`<small class="d-block text-muted">${esc(v.time)}</small>`:''}</td>
   ${follow?'':tableStatus(stageOf(v))}
   <td class="text-start justify-content-start">
    <div class="row-actions text-muted">
     <a class="${tableLink}" href="#${tasks?'tasks':'visits'}/detail/${encodeURIComponent(v.id)}" title="${tr('View details','查看详情')}" aria-label="${tr('View details','查看详情')} · ${esc(v.code)}">${icon('eye')}</a>
     ${follow&&isAdmin()?`<a class="${tableLink}" href="#customers/${encodeURIComponent(v.customer)}" title="${tr('History list','服务历史')}" aria-label="${tr('History list','服务历史')} · ${esc(owner(db,v))}">${icon('list')}</a>`:''}
    </div>
   </td>
  </tr>`;
 }).join('');
 return `<section class="card" data-home-list="${group}">
  <div class="card-header border-bottom border-dashed"><h2 class="header-title mb-0">${title}</h2>${homeMenu(tasks?'tasks':follow?'visits/pending':'visits',title)}</div>
  <div class="card-body p-0"><div class="table-responsive">
   <table class="table table-custom table-centered table-sm align-middle table-nowrap table-hover mb-0" aria-label="${title}">
   <thead class="bg-light-subtle"><tr>${headers.map(h=>`<th class="text-wrap" scope="col">${h}</th>`).join('')}</tr></thead>
   <tbody>${rows||`<tr><td colspan="${headers.length}" class="text-center">${empty()}</td></tr>`}</tbody>
   </table>
  </div></div>
  ${footer}</section>`;
}
const nameLabel=tr('Name','姓名'),email=tr('Email','邮箱'),phone=tr('Phone','电话'),address=tr('Address','地址'),role=tr('Role','角色'),issue=tr('Pest issue','虫害问题'),client=tr('Customer','客户'),dateLabel=tr('Service date','服务日期');
const hasAdmin=accounts=>accounts.some(a=>a.active==='yes'&&a.role==='admin');
const keepAdmin=tr('Keep at least one active administrator.','请至少保留一个启用中的管理员账号。');
function boolSwitch(type,id,label,on){
 const key=type+'-'+esc(id);
 return `<input type="checkbox" id="${key}" data-${type}="${esc(id)}" data-switch="bool" aria-label="${esc(label)}" ${on?'checked':''}>
 <label for="${key}" data-on-label="${tr('On','开')}" data-off-label="${tr('Off','关')}"></label>`;
}
const activeLabels={yes:tr('Active','正常'),no:tr('Disabled','已停用')};
// Keep employee numbers and issued codes stable across later edits.
const employeeCode=a=>a.employeeNo?'XT'+a.employeeNo:'—';
function assignNumbers(db){
 let last=Math.max(0,...db.accounts.map(a=>Number(a.employeeNo)||0));
 for(const a of [...db.accounts].reverse()){
  if(!a.employeeNo&&a.role!=='customer')a.employeeNo=String(++last).padStart(3,'0');
 }
}
// Private media URLs are scoped to the service and require an active session.
const photoLabels={before:tr('Before treatment','处理前'),after:tr('After treatment','处理后')};
async function photoData(id,only){
 const urls=serviceList.find(v=>v.id===id)?.photoUrls;
 if(!urls)throw Error('Missing photo set');
 const files={before:[],after:[]};
 for(const phase of only?[only]:['before','after']){
  files[phase]=await Promise.all(urls[phase].map(async url=>{
   const response=await fetch(url);
   if(!response.ok)throw Error('Photo unavailable');
   return response.blob();
  }));
 }
 return files;
}
function photoFields(side){
 return Object.entries(photoLabels).filter(([key])=>key===side).map(([group,label])=>`<div class="col-12 photo-field">
 <div class="form-label fw-semibold">${label} <small class="text-muted fw-normal">${tr("(optional)","（选填）")}</small></div>
 <div class="dropzone photo-drop" data-group="${group}" role="button" tabindex="0" aria-label="${label}">
 <div class="dz-message">${icon('cloud-upload')} ${tr('Choose photos or drop them here','选择照片或拖放到此处')}</div></div>
 <div class="photo-list"></div><small class="text-danger" role="status"></small></div>`).join('');
}
function photoCards(id){
 return Object.entries(photoLabels).map(([group,label])=>`<figure><figcaption>${label}</figcaption>
 <div class="photo-list" data-set="${esc(id)}" data-group="${group}"><div class="placeholder-photo">${icon('photo')}${tr('No photo yet','暂无图片')}</div></div></figure>`).join('');
}
function clearImages(el){
 el.querySelectorAll('img[src^="blob:"]').forEach(img=>URL.revokeObjectURL(img.src));
}
function thumbnails(el,files,label,remove){
 clearImages(el);
 el.replaceChildren();
 files.forEach((file,i)=>{
  const tile=document.createElement('div');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(file);
  link.onclick=e=>{
   e.preventDefault();
   const viewer=document.createElement('dialog');
   viewer.className='photo-viewer';
   viewer.innerHTML=`<div class="d-flex align-items-center justify-content-between p-2"><strong></strong><button class="btn-close m-1" aria-label="${tr('Close','关闭')}"></button></div>`;
   viewer.querySelector('strong').textContent=img.alt;
   viewer.append(img.cloneNode());
   (el.closest('.modal')||document.body).append(viewer);
   viewer.onclick=event=>{if(event.target===viewer||event.target.closest('button'))viewer.close()};
   viewer.onclose=()=>viewer.remove();
   viewer.showModal();
  };
  const img=new Image();
  img.src=link.href;img.alt=label+' '+(i+1);
  link.append(img);tile.append(link);
  if(remove){
   const btn=document.createElement('button');
   btn.type='button';btn.className='btn-close';
   btn.setAttribute('aria-label',tr('Remove ','移除')+img.alt);
   btn.onclick=()=>remove(i);
   tile.append(btn);
  }
  el.append(tile);
 });
}
async function showPhotos(){
 const cache=new Map();
 for(const el of document.querySelectorAll('.photo-list[data-set]')){
  const {set,group}=el.dataset;
  if(!set||!el.isConnected)continue;
  const end=staffPhone()?()=>{}:portalBusy.begin(el.closest('.photos')||el,tr('Loading photos','正在加载照片'));
  try{
   if(!cache.has(set))cache.set(set,await photoData(set));
   const files=cache.get(set)[group];
   if(el.isConnected&&files.length)thumbnails(el,files,photoLabels[group]);
   await Promise.all([...el.querySelectorAll('img')].map(img=>img.decode().catch(()=>{})));
  }catch{if(el.isConnected)displayedService='';el.textContent=tr('Photos unavailable on this device','本机无法读取照片')}finally{end()}
 }
}
function editPhotos(form,set){
 const zones=[],submit=form.querySelector('.btn-secondary');
 let files={before:[],after:[]},pending=0;
 let finishPhotos;
 function busy(n){
  pending+=n;
  setButtonBusy(submit,pending>0);
  if(n>0&&pending===1)finishPhotos=portalBusy.begin(form,tr('Preparing photos','正在处理照片'));
  if(!pending)finishPhotos?.();
 }
 function mount(){
  if(!form.isConnected)return;
  for(const area of form.querySelectorAll('.photo-drop')){
   const group=area.dataset.group;
   const list=area.nextElementSibling,warning=list.nextElementSibling;
   const refresh=()=>thumbnails(list,files[group],photoLabels[group],i=>{
    files[group].splice(i,1);refresh();
   });
   refresh();
   const dz=new Dropzone(area,{
    url:'/',autoQueue:false,autoProcessQueue:false,disablePreviews:true,createImageThumbnails:false,
    acceptedFiles:'image/jpeg,image/png,image/webp,image/avif',maxFilesize:20,
    dictInvalidFileType:tr('Choose a JPG, PNG, WebP or AVIF image.','请使用 JPG、PNG、WebP 或 AVIF 图片。'),
    dictFileTooBig:tr('Each photo must be 20 MB or smaller.','单张照片不能超过 20 MB。'),
    accept(file,done){
     busy(1);warning.textContent='';
     createImageBitmap(file).then(bitmap=>{
      bitmap.close();
      if(form.isConnected){files[group].push(file);refresh()}
      done();
     },()=>done(tr('Cannot read this photo.','无法读取这张图片。'))).finally(()=>busy(-1));
    }
   });
   dz.on('error',(_,message)=>warning.textContent=message);
   area.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dz.hiddenFileInput.click()}};
   zones.push(dz);
  }
 }
 if(set){
  busy(1);
  photoData(set).then(data=>{
   if(!data)throw Error();
   files=data;mount();busy(-1);
  }).catch(()=>{finishPhotos?.();form.querySelector('[role=alert]').classList.add('d-block');form.querySelector('[role=alert]').textContent=tr('Could not load saved photos.','无法读取已保存的照片。')});
 }else mount();
 editor.addEventListener('hidden.bs.modal',()=>{zones.forEach(z=>z.destroy());clearImages(form)},{once:true});
 return async ()=>{
  if(pending)throw Error('Photos not ready');
  return files;
 };
}

function viewCustomer(id,inTable=false){
 if(!isAdmin())return '';
 const title=tr('View customer profile','查看客户档案');
 return `<a class="${inTable?tableLink:`btn btn-soft-warning btn-icon btn-sm rounded-circle`}" href="#customers/${encodeURIComponent(id)}" aria-label="${title}" title="${title}">${icon('eye')}</a>`;
}
function detail(label,value,symbol=''){
 return `<div><dt>${symbol?icon(symbol):''}${label}</dt><dd>${esc(value||'—')}</dd></div>`;
}
const inspection=tr('Service Quote','服务报价单'),summary=tr('Visit outcome','服务结果');
const pestTypes=[
 ['Termites','白蚁','termite'],['Spiders','蜘蛛','spider'],
 ['Rodents (rats and mice)','鼠类（大鼠和小鼠）','老鼠','鼠类','rodents','rats','mice'],
 ['Moths','飞蛾','moth'],['Cockroaches','蟑螂','cockroach'],['Ants','蚂蚁','ant'],
 ['Wasps','黄蜂','wasp'],['Bed bugs','臭虫','床虱','bed bug'],
 ['Fleas','跳蚤','flea'],['Silverfish','衣鱼','蠹鱼']
];
const pestChoices={
 ...Object.fromEntries(pestTypes.map(([en,cn])=>[en,tr(en,cn)])),other:tr('Other pest','其他虫害')};
function pestSelection(value){
 const key=value.trim().toLowerCase();
 return key?pestTypes.find(names=>names.some(name=>name.toLowerCase()===key))?.[0]||'other':'';
}
// Keep the existing human-readable pest field used by reports and invoices.
function bookingPests(value){
 const parts=value.split(' · '),keys=[];
 while(parts.length){
  const key=pestSelection(parts[0]);
  if(!key||key==='other'||keys.includes(key))break;
  keys.push(key);
  parts.shift();
 }
 const custom=parts.join(' · ');
 if(custom)keys.push('other');
 return {keys,custom};
}
function bookingPestText(keys,custom,original){
 const before=bookingPests(original);
 if(before.custom===custom&&keys.length===before.keys.length&&keys.every(key=>before.keys.includes(key)))return original;
 return keys.map(key=>key==='other'?custom:pestChoices[key]).join(' · ');
}
const pestLabel=tr('Pest type','虫害类型'),technician=tr('Technician','技术人员');
const methods={cash:tr('Cash','现金'),card:tr('Card (pay on the day)','现场刷卡'),transfer:tr('Bank transfer','银行转账'),other:tr('Other','其他')};
const outcomes={closed:tr('Completed','已完结'),followup:tr('Follow-up needed','待跟进'),revisit:tr('Return visit needed','需再次上门')};
const stages={unsigned:tr('Awaiting signature','待客户签署'),booked:tr('Awaiting quote','待报价'),inspected:tr('Quote signed','报价已签署'),...outcomes};
const stageOf=v=>v.inspectionReport&&!v.inspectionReport.approval?'unsigned':v.stage||(v.done==='yes'?'closed':'followup');
function serviceFilterLabels(){
 if(page!=='visits')return stages;
 const {held,cancelled}=orderLabels();
 return {...stages,held,cancelled};
}
const serviceFilterState=v=>page==='visits'&&orderLocked(v)?v.management:stageOf(v);
const tones={held:['warning','player-pause'],unsigned:['warning','pencil'],paid:['success','check'],overdue:['danger','clock'],open:['warning','clock'],cancelled:['dark','x'],booked:['info','calendar-event'],inspected:['primary','clipboard-check'],closed:['success','check'],followup:['warning','clock'],revisit:['danger','calendar-event'],yes:['success','check'],no:['danger','x']};
function badge(key,label){
 const [tone,symbol]=tones[key];
 return `<span class="badge badge-soft-${tone} fs-12 p-1">${icon(symbol)} ${esc(label)}</span>`;
}
const progress=v=>badge(stageOf(v),stages[stageOf(v)]);
function visitHistory(db,current){
 const visits=db.visits.filter(v=>v.customer===current.customer);
 const byId=new Map(visits.map(v=>[v.id,v]));
 const next=new Map(),cancelled=new Map();
 for(const v of visits.filter(v=>v.parentVisitId)){
  if(v.management!=='cancelled')next.set(v.parentVisitId,v);
  else{
   if(!cancelled.has(v.parentVisitId))cancelled.set(v.parentVisitId,[]);
   cancelled.get(v.parentVisitId).push(v);
  }
 }
 const seen=new Set();
 let root=current;
 while(byId.has(root.parentVisitId)&&!seen.has(root.id)){
  seen.add(root.id);
  root=byId.get(root.parentVisitId);
 }
 seen.clear();
 const chain=[];
 for(let v=root;v&&!seen.has(v.id);v=next.get(v.id)){
  seen.add(v.id);
  chain.push(v,...(cancelled.get(v.id)||[]));
 }
 if(chain.length<2)return '';
 const rows=chain.map((v,i)=>{
  const active=v.id===current.id;
  const code=active?`<strong>${esc(v.code)}</strong> <small class="text-muted">${tr('Current','当前')}</small>`:
   `<a class="link-primary text-decoration-underline" href="#visits/detail/${encodeURIComponent(v.id)}">${esc(v.code)}</a>`;
  return `<li class="list-group-item px-0 py-3">
   <div class="d-flex flex-wrap align-items-center gap-2">
    <span class="text-muted">${i?tr('Follow-up ','第 ')+i+(zh?' 次跟进':''):tr('Original service','首次服务')}</span>
    ${code} ${v.management==='cancelled'?tr('Cancelled','已取消'):statusDot(stageOf(v))}</div>
   <div class="text-muted mt-1">${fmt(v.day)} ${esc(v.time)} · ${esc(fieldPest(v.pest)||v.issue)} · ${esc(db.accounts.find(a=>a.id===v.staff)?.name||'—')}</div>
   ${[v.result||v.work,v.plan].filter(Boolean).map(text=>`<p class="mt-1 mb-0 text-break">${esc(text)}</p>`).join('')}
  </li>`;
 }).join('');
 return card(tr('Service history','跟进记录'),`<ol class="list-group list-group-flush" id="visit-history">${rows}</ol>`);
}
function quoteSummary(v){
 if(!v.quoteItems?.length)return '';
 return `<ul class="list-group list-group-flush mt-2">${v.quoteItems.map(x=>`<li class="list-group-item px-0 d-flex gap-2 justify-content-between"><span class="text-break">${esc(x.description)}</span><span class="text-nowrap">${esc(x.qty)} × ${money(Math.round(x.unit*100))}</span></li>`).join('')}</ul>`;
}
function orderDetails(db,v,c){
 const tech=db.accounts.find(a=>a.id===v.staff);
 const signed=approved(v),report=v.inspectionReport,reviewed=!!outcomes[v.stage]||(!v.stage&&v.done==='yes');
 const history=visitHistory(db,v);
 const button=(stage,label,symbol,primary=false,disabled=false)=>orderLocked(v)?"":`<button type="button" class="btn ${primary?'btn-secondary':'btn-outline-primary'}" data-kind="visits" data-id="${esc(v.id)}" data-stage="${stage}" ${disabled?'disabled':''}>${icon(symbol)} ${label}</button>`;
 if(staffPhone())return phService(db,v,c,button,history);
 const quote=report&&v.quote!=null?money(Math.round(Number(v.quote)*100)):'';
 const next=!report?button('inspection',tr('Create quote','创建报价'),'plus',true):
  canInvoice(v)?button('invoice',register(v),'file-invoice',true):'';
 const contact=(label,glyph,text,href)=>text?`<div>${icon(glyph)}<span class="visually-hidden">${label}</span>${href?`<a href="${esc(href)}">${esc(text)}</a>`:esc(text)}</div>`:'';
 const contacts=(dialNumber(c.phone)?contact(phone,'phone',c.phone,'tel:'+dialNumber(c.phone)):disabledCall())+
  contact(email,'mail',c.email,'mailto:'+c.email)+contact(address,'map-pin',c.address!==v.place?c.address:'');
 const row=(glyph,title,note,status,amount)=>`${icon(glyph)}<span class="sd-name">${title}<small>${esc(note)}</small></span><span class="sd-state">${status}</span><strong>${amount}</strong>${icon('chevron-right')}`;
 const docs=[
  report?`<a href="${reportLink(v)}" class="sd-file">${row('file-text',inspection,[report.quoteNo,methods[v.payment]].filter(Boolean).join(' · '),report.expired?tr('Expired','已过期'):approvalStatus(v),quote)}</a>`:'',
  v.surveyPdf?`<a class="sd-file" href="${esc(v.surveyPdf)}" target="_blank" rel="noopener">${row('clipboard-search',surveyTitle(),v.survey.number,tr('Archived','已归档'),'')}</a>`:'',
  v.invoiceNo?`<a class="sd-file" href="${invoiceLink(v)}">${row('file-invoice',tr('Invoice','发票'),v.invoiceNo+' · '+dueLabel+' '+fmt(v.payBy),statusDot(invoiceStatus(v),billingStates),money(v.cents))}</a>`:'',
  signed&&(!orderLocked(v)||v.pestIssuedAt)?`<button type="button" class="sd-file" data-pest-report="${esc(v.id)}">${row('clipboard-check',v.pestIssuedAt?tr('Final pest report','最终除虫报告'):tr('Create final report','创建最终报告'),v.pestIssuedAt?'GP-'+v.code:tr('Upload a PDF or use the report editor','上传 PDF 或在线填写'),v.pestIssuedAt?tr('Issued','已出具'):'','')}</button>`:''
 ].join('');
 const breakdown=report&&v.quoteItems?.length?`<details class="sd-items"><summary>${tr('Quote breakdown','报价明细')}${Number(report.discount)>0?' · '+tr('Discount','折扣')+' '+money(Math.round(report.discount*100)):''}</summary>
 ${quoteSummary(v)}${Number(report.discount)>0?`<div class="d-flex justify-content-between gap-2 py-2">${esc(report.discountReason)}<strong>−${money(Math.round(report.discount*100))}</strong></div>`:''}</details>`:'';
 const reviewFields=[
  v.diagnosis&&detail(tr('Pest issues','虫害问题'),v.diagnosis),
  v.reviewDetails?.areas&&detail(tr('Areas treated','处理区域'),v.reviewDetails.areas),
  activityText(v)&&detail(tr('Pest activity','虫害程度'),activityText(v)),
  v.work&&detail(tr('Proposed treatment','初步处理方案'),v.work),
  v.result&&detail(tr('Treatment results','处理结果'),v.result),
  v.plan&&detail(tr('Follow-up','后续跟进'),v.plan)
 ].filter(Boolean).join('');
 const photos=Object.values(v.photoUrls||{}).some(list=>list.length)?`<div class="photos mt-3">${photoCards(v.photoSet)}</div>`:'';
 const notes=v.issue&&v.pest?card(tr('Booking notes','预约备注'),`<p class="sd-note">${esc(v.issue)}</p>`):'';
 const link=`<a href="#visits/documents/${encodeURIComponent(v.id)}" class="sd-link">${tr('All documents','全部文档')} ${icon('arrow-up-right')}</a>`;
 return `<div class="order-detail sd-desktop">
 <section class="card sd-overview">
 <div class="sd-banner"><div><div class="sd-ref">${esc(v.code)} <span>${visitStageLabels(v)[stageOf(v)]}</span>${detailOrderBadge(v)}</div><h2>${esc(c.name)}</h2></div>
 <div class="tools">${history?`<button class="btn btn-light" type="button" data-visit-history>${icon('history')} ${tr('Service history','跟进记录')}</button>`:''}
 ${isAdmin()&&!report&&!v.surveyPdf?button('booking',edit,'pencil'):''}${next}${!reviewed&&canReview(v)?button('summary',tr('Visit outcome (optional)','服务结果（选填）'),'checklist'):''}${orderMenu(v,true)}</div></div>
 <dl class="visit-facts">${detail(dateLabel,fmt(v.day)+' · '+(v.time||'—'),'calendar-event')}
 ${detail(tr('Service location','上门地址'),v.place,'map-pin')}${detail(technician,tech?.name,'user')}${detail(pestLabel,v.pest||v.issue,'bug')}</dl></section>
 <div class="sd-columns"><div>
 ${docs||v.surveyHistory?.length||v.voidCount?card(documentsTitle(),docs+breakdown+surveyHistory(v),link):''}
 ${reviewFields||photos||reviewed?card(reviewed?summary:tr('Site notes','现场记录'),`<dl class="visit-fields">${reviewFields}</dl>`+photos,reviewed&&canReview(v)?button('summary',edit,'pencil'):''):''}
 ${docs?'':notes}
 </div><aside>${card(tr('Customer contact','客户联系方式'),`<div class="visit-contact">${contacts||'—'}</div>`,`<div class="row-actions flex-shrink-0">${viewCustomer(c.id)}</div>`)}${docs?notes:''}</aside></div>
 ${history}</div>`;
}
const invoiceStates={open:tr('Pending','待付款'),paid:tr('Paid','已付款'),cancelled:tr('Cancelled','已作废')};
const billingStates={...invoiceStates,overdue:tr('Overdue','已逾期')};
const invoiceStatus=v=>v.paymentState==='open'&&v.payBy<today()?'overdue':v.paymentState;
const money=cents=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(cents/100);
const invoiceLabel=tr('Invoice ID','发票编号'),issuedLabel=tr('Issue date','开票日期'),dueLabel=tr('Due date','付款截止日');
const register=()=>tr('Create invoice','开具发票');
const originalIssuer={name:'X Termite & Pest Control',abn:'38144022175',phone:'0433458491',email:'xtermiteandpest@gmail.com'};
function documentLicenses(company,print=false){
 if(!company?.controllerLicense)return '';
 return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:10px 18px;background:#f1f5f8;color:#51647a;padding:10px 16px;font-size:${print?'12':'14'}px;line-height:1.45;break-inside:avoid">
 ${[["SA Pest Controller's License No.","南澳公司虫害防治执照号",company.controllerLicense],["SA Pest Management Technician's License No.","南澳虫害管理技师执照号",company.technicianLicense]].map(([en,cn,no])=>`<div>${print?en:tr(en,cn)}<br><strong style="color:#16283b;font-size:1.14em">${esc(no||(print?'Not provided':tr('Not provided','未填写')))}</strong></div>`).join('')}</div>`;
}
const companyFields={name:tr('Company name','公司名称'),abn:'ABN',phone,email,controllerLicense:tr("SA Pest Controller's License No.",'南澳公司虫害防治执照号')};
const settingsPages={
 home:tr('Homepage','首页设置'),
 company:tr('Company details','公司资料'),
 email:tr('Email settings','邮件设置'),
 bank:tr('Bank account details','银行收款账户')
};
const modules=[
 ['top','layout-dashboard',tr('Hero','首页首屏'),tr('Main headline and quote buttons.','主标题、电话和报价按钮。')],
 ['services','bug',tr('Our services','服务项目'),tr('Termite inspections and pest treatments.','白蚁检查和虫害处理项目。')],
 ['availability','calendar-event',labels.calendar,tr('Show appointment times. Hiding this keeps all bookings.','展示上午和下午的档期。隐藏后仍保留所有预约。')],
 ['why-us','shield-check',tr('Why choose X Termite?','选择我们的理由'),tr('Licensing, reports, pricing and languages.','执照、检查报告、报价和语言服务。')],
 ['agents','building-store',tr('Who we help','中介与商家'),tr('Real estate and commercial services.','房产中介、物业和商业除虫服务。')],
 ['contact','phone',tr('Contact us','联系我们'),tr('Phone, email and WeChat QR code.','电话、邮箱及微信二维码。')]
];
function enquiryHint(m){
 if(m.enquiries===false)return tr('New messages are off. Existing enquiries are kept.','已停止接收新留言，历史留言保留。');
 if(m.contact===false&&m.availability===false)return tr('No entry point is visible. Show Contact us or Availability to receive messages.','官网没有留言入口。请显示联系我们或预约日历，才能接收留言。');
 if(m.contact===false)return tr('Visitors can send a message from Availability only.','访客只能从预约日历留言。');
 if(m.availability===false)return tr('Visitors can send a message from Contact us only.','访客只能从联系我们留言。');
 return tr('Visitors can send a message from Contact us and Availability.','访客可以通过联系我们和预约日历留言。');
}
function homepageList(state){
 const m={...state.modules,availability:state.visible};
 const row=([id,symbol,title,description])=>{
  const section=id!=='enquiries',on=m[id]!==false;
  return `<li class="hp-row">
   <span class="hp-symbol" aria-hidden="true">${icon(symbol)}</span>
   <div class="hp-copy"><strong>${title}</strong><span ${section?'':'id="hp-hint" role="status"'}>${description}</span></div>
   ${section?`<a class="hp-link" href="${site}#${id}" target="_blank" rel="noopener" ${on?'':'hidden'} aria-label="${tr('View section','查看版块')} · ${title}">${icon('external-link')}</a>`:''}
   <div class="hp-switch">${boolSwitch('module',id,title,on)}</div></li>`;
 };
 return `<section class="card hp-list">
  <header class="card-header"><div><h2>${tr('Homepage sections','首页版块')} <span id="hp-count" class="badge bg-light text-dark">${modules.filter(([id])=>m[id]!==false).length} / ${modules.length}</span></h2>
  <p>${tr('Changes save automatically on both language versions.','修改自动保存，中英文首页同步生效。')}</p></div>
  <div class="d-flex gap-2">${[['../index.html','English'],['../zh.html','中文']].map(([url,label])=>`<a class="btn btn-sm btn-outline-primary" href="${url}" target="_blank" rel="noopener">${label} ${icon('external-link')}</a>`).join('')}</div></header>
  <ol>${modules.map(row).join('')}</ol>
  <div class="hp-tools"><h2>${tr('Visitor messages','访客互动')}</h2>
  <ul>${row(['enquiries','message-circle',tr('Website enquiries','官网留言'),enquiryHint(m)])}</ul></div></section>`;
}
function settingsSection(){
 const key=location.hash.split('/')[1];
 return Object.hasOwn(settingsPages,key)?key:'home';
}
function inventoryMenu(){
 const open=page==='inventory';
 const items=Object.entries(stockPages()).map(([id,label])=>{
  const current=open&&id===stockSection();
  return `<li class="side-nav-item ${current?'active':''}">
   <a class="side-nav-link ${current?'active':''}" href="#inventory/${id}" ${current?'aria-current="page"':''}><span class="menu-text">${label}</span></a>
  </li>`;
 }).join('');
 return `<li class="side-nav-item ${open?'active':''}">
  <a class="side-nav-link" data-bs-toggle="collapse" href="#sidebarInventory" role="button" aria-controls="sidebarInventory" aria-expanded="${open}">
   <span class="menu-icon">${icon('package')}</span><span class="menu-text">${labels.inventory}</span><span class="menu-arrow"></span>
  </a>
  <div class="collapse${open?' show':''}" id="sidebarInventory"><ul class="sub-menu">${items}</ul></div>
 </li>`;
}
function settingsMenu(){
 const open=page==='personal'||page==='settings';
 const sections={...(isAdmin()?settingsPages:{}),personal:accountLabel};
 const items=Object.entries(sections).map(([id,label])=>{
  const current=id==='personal'?page==='personal':page==='settings'&&id===settingsSection();
  return `<li class="side-nav-item ${current?'active':''}">
   <a class="side-nav-link ${current?'active':''}" href="#${id==='personal'?id:'settings/'+id}" ${current?'aria-current="page"':''}><span class="menu-text">${label}</span></a>
  </li>`;
 }).join('');
 return `<li class="side-nav-item ${open?'active':''}">
  <a class="side-nav-link" data-bs-toggle="collapse" href="#sidebarSettings" role="button" aria-controls="sidebarSettings" aria-expanded="${open}">
   <span class="menu-icon">${icon('settings')}</span><span class="menu-text">${labels.settings}</span><span class="menu-arrow"></span>
  </a>
  <div class="collapse${open?' show':''}" id="sidebarSettings"><ul class="sub-menu">${items}</ul></div>
 </li>`;
}
function settingsView(db,state){
 if(!isAdmin())return `<p>${tr('Only administrators can manage settings.','只有管理员可以管理设置。')}</p>`;
 const section=settingsSection();
 if(section==='home')return homepageList(state);
 if(section==='email')return emailSettings();
 return `<div class="row"><div class="col-xl-8 col-xxl-7">${section==='bank'?bankSettings(db):companySettings(db)}</div></div>`;
}
function emailSettings(){
 const m=settings.emailSettings||{};
 const input=(key,label,type='email')=>`<div class="col-12"><label for="mail-${key}" class="form-label">${label}</label>
 <input class="form-control" id="mail-${key}" type="${type}" name="${key}" value="${esc(m[key]||'')}" maxlength="${type==='email'?200:100}" required></div>`;
 return `<div class="row"><div class="col-xl-7"><form class="card" id="email-form">
 <div class="card-header"><h4 class="header-title">${tr('Outgoing email','发件设置')}</h4></div>
 <div class="card-body row g-3">
 <div class="col-md-7"><label class="form-label" for="mail-host">${tr("SMTP server","SMTP 服务器")}</label>
 <select class="form-select" id="mail-host" name="host" required>${(m.providers||[]).map(h=>`<option ${h===m.host?'selected':''}>${esc(h)}</option>`).join('')}</select></div>
 <div class="col-md-5"><label class="form-label" for="mail-port">${tr('Port and encryption','端口与加密')}</label>
 <select class="form-select" id="mail-port" name="port"><option value="587">587 · STARTTLS</option><option value="465" ${m.port==='465'?'selected':''}>465 · TLS</option></select></div>
 ${input('username',tr('SMTP username','SMTP 登录账号'),'text')}
 <div class="col-12"><label class="form-label" for="mail-password">${tr('App password','应用专用密码')}</label>
 <input id="mail-password" name="password" type="password" autocomplete="new-password" maxlength="512" class="form-control" ${m.hasPassword?'':'required'}>
 <small class="text-muted">${tr('Leave blank to keep the password for this server and account.','服务器和账号不变时，留空即可保留原密码。')}</small></div>
 ${input('sender',tr('Sender email','发件邮箱'))}
  ${input('name',tr('Sender name','发件人名称'),'text')}
 ${input('reply',tr('Reply-to email','回复邮箱'))}
 ${input('recipient',tr('Internal inbox','内部收件邮箱'))}
 <div role="alert" class="text-danger"></div></div>
 <div class="card-footer"><button class="btn btn-primary" type="submit">${icon('check')} ${tr('Save','保存')}</button></div></form></div>
 <div class="col-xl-5"><section class="card"><div class="card-header"><h4 class="header-title">SMTP</h4>
 <span class="badge bg-${m.configured?'success':'warning'}-subtle text-${m.configured?'success':'warning'}">${m.configured?tr('Configured','已配置'):tr('Not configured','未配置')}</span></div>
 <div class="card-body"><p>${tr('Test the company template using the saved internal inbox. Account passwords go only to the account holder.','使用已保存的内部收件邮箱测试公司模板。临时密码仅发送给账号本人。')}</p>
 <p class="text-break fw-semibold">${esc(m.recipient||'—')}</p>
 <button id="mail-test" class="btn btn-outline-primary" ${m.configured?'':'disabled'}>${icon('send')} ${tr('Send test email','发送测试邮件')}</button>
 <div class="mt-2" id="mail-result" role="status"></div></div></section></div></div>`;
}
async function sendMailTest(e){
 const button=e.currentTarget,result=$('#mail-result');
 setButtonBusy(button,true);
 result.textContent=tr('Sending…','正在发送…');
 try{
  await fetchSettings('/api/settings/email/test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:settings.revision})});
  result.textContent=tr('SMTP accepted the message. Check your inbox.','邮件服务器已接受，请检查收件箱。');
 }catch(error){result.textContent=error.message}
 finally{setButtonBusy(button,false)}
}
function companySettings(db){
 const company=db.company||originalIssuer;
 const inputs=Object.entries(companyFields).map(([k,label])=>`<div class="col-sm-6">
 <label class="form-label" for="company-${k}">${label} <span class="text-danger">*</span></label>
 <input required class="form-control" type="${k==='email'?'email':k==='phone'?'tel':'text'}" id="company-${k}" ${k==='controllerLicense'?'maxlength="24" pattern="[A-Za-z0-9][A-Za-z0-9\\/\\-]{0,23}"':''} name="${k}" value="${esc(company[k])}"></div>`).join('');
 return card(tr('Invoice issuer','开票公司'),`<form id="company-form" class="row g-3" autocomplete="off" novalidate>
 <p class="col-12 text-muted mb-0">${tr('New invoices use these details. Existing invoices keep the original issuer.','新发票自动使用以下资料。已开具的发票保留原开票资料。')}</p>
 ${inputs}
 <div class="col-12"><h2 class="border-top pt-3">${tr('Invoice defaults','开票默认值')}</h2></div>
 <div class="col-sm-6"><label for="payment-days" class="form-label">${tr('Payment terms (days)','付款期限（天）')}</label>
 <input class="form-control" id="payment-days" name="terms" type="number" required min="0" step="1" max="365" value="${db.invoiceTerms??7}"></div>
 <div class="col-sm-6"><label class="form-label" for="quote-days">${tr('Quote validity (days)','报价有效天数')}</label>
 <input class="form-control" id="quote-days" name="quoteDays" type="number" required min="1" max="365" value="${company.quoteDays??14}"></div>
 <div class="col-12"><label class="form-label" for="gst-note">${tr('GST statement on quotes and invoices','报价及发票 GST 声明')}</label>
 <input class="form-control" id="gst-note" name="gstNote" maxlength="120" value="${esc(company.gstNote||'')}" placeholder="${tr('No GST has been charged.','留空沿用发票的未收 GST 声明')}"></div>
 <div class="col-12 text-danger" role="alert"></div><div class="col-12"><button class="btn btn-secondary">${icon('check')} ${save}</button></div></form>`);
}
const bankFields={bankName:tr('Account name','银行账户名'),bsb:'BSB',bankNumber:tr('Account number','银行账号')};
const validBank=b=>!!b?.bankName?.trim()&&/^[0-9]{6}$/.test(b.bsb)&&/^[0-9]{5,12}$/.test(b.bankNumber);
function dialNumber(raw){
 const number=String(raw||'').replace(/[.()\s-]/g,'');
 return /^(?:\+?[0-9]{8,15}|13[0-9]{4}|0061[0-9]{9,10})$/.test(number)?number:'';
}
function disabledCall(){
 return `<button type="button" disabled class="no-call" title="${tr('No phone number','暂无电话')}">${icon('phone')} ${tr('Call','致电')}</button>`;
}
const paymentNames={cash:'Cash',card:'Card (pay on the day)',transfer:'Bank transfer',other:'Other'};
const billMethod=v=>v.invoicePayment||v.payment||(v.invoiceNo&&validBank(v)?'transfer':'');
const bankPrompt=tr('Set up the bank account under Settings → Bank account details before issuing this invoice.','请先在设置中的银行收款账户中配置银行账户，再开具转账发票。');
function bankSettings(db){
 const inputs=Object.entries(bankFields).map(([k,label])=>`<div class="${k==='bankName'?'col-12':'col-sm-6'}">
 <label class="form-label" for="bank-${k}">${label} <span class="text-danger">*</span></label>
 <input type="text" required class="form-control" id="bank-${k}" name="${k}" value="${esc(db.bank?.[k])}" ${k==='bankName'?'':`inputmode="numeric" maxlength="${k==='bsb'?6:12}"`}></div>`).join('');
 return card(tr('Bank transfer details','银行转账账户'),`<form id="bank-form" class="row g-3" autocomplete="off" novalidate>
 <p class="col-12 text-muted mb-0">${tr('All new invoices show this account, even when the customer prefers cash. Existing invoices stay unchanged.','所有新发票都会显示此账户，包括首选现金的发票。已开具的发票保留原收款信息。')}</p>
 ${inputs}<div class="col-12 text-danger" role="alert"></div><div class="col-12"><button class="btn btn-secondary">${icon('check')} ${save}</button></div></form>`);
}
async function saveSettings(e){
 e.preventDefault();
 const form=e.currentTarget;
 const values=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
 const alert=form.querySelector('[role=alert]');

 if(form.id==='company-form'){
  if(!form.elements.quoteDays.validity.valid){alert.textContent=tr('Enter 1 to 365 days.','有效期为 1 至 365 天。');return}
  if(!form.elements.terms.validity.valid){alert.textContent=tr('Enter 0 to 365 whole days.','请输入 0 到 365 之间的整数天数。');return}
  values.abn=values.abn.replace(/\s/g,'');
  if(!values.name||!/^\d{11}$/.test(values.abn)||!/^\+?[0-9 ()-]+$/.test(values.phone)||values.phone.replace(/\D/g,'').length<8||!form.checkValidity()){
   alert.textContent=tr('Check the company details, license number and 11-digit ABN.','请核对公司资料、执照号及 11 位 ABN。');
   return;
  }

 }else if(form.id==='bank-form'&&!validBank(values)){
  alert.textContent=tr('Enter the account name, six-digit BSB and a 5–12 digit account number.','请填写账户名、六位 BSB 和 5 至 12 位银行账号。');
  return;
 }
 const button=form.querySelector('button');
 setButtonBusy(button,true);
 try{
  if(form.id==='email-form'){
   values.password=form.elements.password.value;
   const m=settings.emailSettings;
   if(!values.password&&(values.host!==m.host||values.username!==m.username))throw Error(tr('Enter the app password for this account.','更换服务器或账号后，请输入应用专用密码。'));
   alert.textContent=tr('Verifying SMTP…','正在验证 SMTP…');
  }
  await updateSettings(form.id.split('-')[0],values);
  render();notify(tr('Settings saved','设置已保存'));
 }catch(err){alert.textContent=err.message}
 finally{setButtonBusy(button,false)}
}
function paymentPreview(v,db){
 const method=billMethod(v);
 const bank=v.invoiceNo&&validBank(v)?v:db.bank;
 if(!method)return tr('Choose a payment method in the Service Quote.','请先在服务报价单中选择付款方式。');
 const heading=`<strong>${tr('Payment method','付款方式')} · ${methods[method]}</strong>`;
 if(method!=='transfer'&&!validBank(bank))return heading;
 if(!validBank(bank))return heading+`<p class="text-danger mb-0">${bankPrompt}</p>`;
 return heading+`<dl class="facts mt-2 mb-0">${Object.entries(bankFields).map(([k,label])=>detail(label,bank[k])).join('')}</dl>`;
}
function invoiceReady(v){
 return !!methods[billMethod(v)]&&(billMethod(v)!=='transfer'||validBank(v))&&invoiceItems(v).every(item=>item.description?.trim()&&item.qty>0&&String(item.unit??'').trim())&&['billTo','jobLocation','discount','received','invoiceNo','issuedOn','payBy'].every(k=>String(v[k]??'').trim())&&(!Number(v.discount)||v.reason);
}
function invoicePage(v,back){
 const tools=`<div class="tools invoice-actions"><a class="btn btn-outline-primary" href="#visits/detail/${encodeURIComponent(v.id)}">${icon('clipboard-check')} ${esc(v.code)}</a>
 ${v.invoicePdf?staffPhone()?phDocument(v,'invoice'):`<a class="btn btn-secondary" target="_blank" rel="noopener" href="${esc(v.invoicePdf)}">${icon('file-type-pdf')} ${tr('View original PDF','查看原始 PDF')}</a>${desktopPdfDelivery(v,'invoice')}`:''}${invoiceMenu(v)}${back}</div>`;
 document.title=v.invoiceNo+' - '+(v.issuer||originalIssuer).name;
 const state=invoiceStatus(v),discount=Math.round(v.discount*100);
 const balance=state==='cancelled'?null:Math.max(0,v.cents-v.paidCents);
 const summary=`<header class="ledger-head">
 <div><div class="ledger-id"><h2>${esc(v.invoiceNo)}</h2>${statusDot(state,billingStates)}</div>
 <p>${esc(v.billTo)} · ${esc(v.jobLocation)}</p></div>
 <div class="ledger-total"><span>${tr('Original invoice total · AUD','原开票金额 · 澳元')}</span><strong>${money(v.cents)}</strong></div></header>`;
 const line=(key,val)=>`<div><dt>${key}</dt><dd>${val}</dd></div>`;
 const items=`<section class="card ledger-lines"><h3>${tr('Invoice items','开票明细')}</h3>
 <dl class="ledger-info">${line(issuedLabel,fmt(v.issuedOn))}${line(dueLabel,fmt(v.payBy))}${line(tr('Invoice payment method','开票付款方式'),methods[billMethod(v)]||'—')}</dl>
 <table><thead><tr>${[...itemLabels,tr('Amount','金额')].map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead>
 <tbody>${invoiceItems(v).map(item=>`<tr><td>${esc(item.description)}</td><td>${esc(item.qty)}</td><td>${money(Math.round(item.unit*100))}</td><td>${money(itemAmount(item))}</td></tr>`).join('')}</tbody></table>
 <dl class="ledger-sums">${line(tr('Subtotal','小计'),money(v.cents+discount))}
 ${discount?line(tr('Discount','折扣')+' · '+esc(v.reason),'−'+money(discount)):''}
 ${line(tr('Invoice total','开票金额'),money(v.cents))}</dl></section>`;
 const note=state==='cancelled'?tr('Voided. No payment is due.','发票已作废，无需收款。'):
 state==='paid'?tr('Paid in full. No payment is due.','发票已结清，无需继续收款。'):
 tr('Remaining balance after payments.','剩余应收已扣除累计收款。');
 const account=`<aside class="card ledger-account"><h3>${tr('Payment status','收款进度')}</h3>
 <dl class="ledger-sums">${line(tr('Outstanding balance','剩余应收'),balance===null?'—':money(balance))}</dl>
 <p>${note}</p>${v.quoteChangeReason?`<div class="mb-3 text-break"><strong>${tr('Reason for changing the quote','修改报价原因')}</strong><div style="white-space:pre-wrap">${esc(v.quoteChangeReason)}</div></div>`:''}${paymentPanel(v)}
 <div class="ledger-notice">${icon('file-text')}<span>${v.invoicePdf?tr('Open the original PDF to print or save the invoice as issued. Later payments and refunds do not change the PDF.','查看原始 PDF 可打印或保存开票时的原件。后续收退款不会改写原件。'):tr('Original PDF unavailable.','原始 PDF 暂不可用。')}</span></div></aside>`;
 return {action:tools,view:`<div class="invoice-ledger">${summary}${staffPhone()?account+items:items+account}</div>`};
}
function documentQR(src,capturing){
 if(capturing)return '<span class="document-qr" data-qr-box aria-hidden="true"></span>';
 if(!src)return '';
 const label=tr('Scan to view PDF','扫码查看 PDF');
 return `<img class="document-qr" src="${esc(src)}" width="100" height="100" alt="${label}" title="${label}">`;
}
function invoiceSheet(v){
 const issuer=v.issuer||originalIssuer;
 const companyName=esc(issuer.name),companyEmail=esc(issuer.email);
 const companyPhone=esc(issuer.phone.replace(/^(0\d{3})(\d{3})(\d{3})$/,'$1 $2 $3'));
 const abn=esc(issuer.abn.replace(/^(\d{2})(\d{3})(\d{3})(\d{3})$/,'$1 $2 $3 $4'));
 const date=s=>new Date(s).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const line=(a,b)=>`<div><span>${a}</span><b>${b}</b></div>`;
 const discount=Math.round(v.discount*100),subtotal=v.cents+discount;
 const cancelled=v.paymentState==='cancelled',paid=v.paymentState==='paid';
 const method=billMethod(v),transfer=method==='transfer';
 const balance=money(cancelled?0:v.cents-v.paidCents);
 return `<article class="bill" lang="en">
 <header><div class="bill-brand"><img src="../assets/images/brand/logo-dark.svg" alt="X"><b>TERMITE<small>&amp; PEST CONTROL</small></b></div>
 <div class="bill-title">Invoice <b>${esc(v.invoiceNo)}</b></div></header>
 <section class="bill-meta">
 <div><small>Invoice from</small><b>${companyName}</b>ABN ${abn}<br>${companyPhone}<br>${companyEmail}${issuer.controllerLicense?`<br>SA Pest Controller's License No. <span style="white-space:nowrap">${esc(issuer.controllerLicense)}</span>`:''}</div>
 <div><small>Bill to</small><b>${esc(v.billTo)}</b>Job location<br>${esc(v.jobLocation)}</div>
 <div class="bill-due"><small>${cancelled?'Cancelled':paid?'Paid in full':'Amount due · AUD'}</small><strong>${balance}</strong></div>
 <div><small>Invoice date</small><b>${date(v.issuedOn)}</b></div>
 <div><small>Due date</small><b>${date(v.payBy)}</b></div>
 </section>
 <table><thead><tr><th>#</th><th>Service description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead>
   <tbody>${invoiceItems(v).map((item,i)=>`<tr><td>${String(i+1).padStart(2,'0')}</td><td>${esc(item.description)}</td><td>${esc(item.qty)}</td><td>${money(Math.round(item.unit*100))}</td><td>${money(itemAmount(item))}</td></tr>`).join('')}</tbody></table>
 <section class="bill-breakdown">
 <div class="bill-transfer">
 <small>Payment methods</small>
 ${['cash','transfer','card'].map(key=>`<section class="bill-option${method===key?' preferred':''}">
 <div><strong>${paymentNames[key]}</strong>${method===key?'<span>Preferred</span>':''}</div>
 ${key!=='transfer'?'':validBank(v)?`${line('Account name',esc(v.bankName))}${line('BSB',esc(v.bsb))}${line('Account no.',esc(v.bankNumber))}
 ${line('Reference',esc(v.invoiceNo))}`:'<p>Contact us for bank details.</p>'}</section>`).join('')}
 ${cancelled?'This invoice has been cancelled.':paid?'Payment received.':!['cash','transfer','card'].includes(method)?paymentNames[method]:''}
 </div>
 <div class="bill-totals">${line('Subtotal',money(subtotal))}${discount?line('Discount ('+esc(v.reason)+')','−'+money(discount)):''}
 ${line('Total',money(v.cents))}${line('Amount paid',money(v.paidCents))}
 ${line('Amount due',balance)}<p>${esc(issuer.gstNote||'No GST has been charged.')}</p></div></section>
 <footer><div class="bill-note"><div><b>Thank you for your business.</b>
 ${!transfer||cancelled||paid?'':`<div>Please use <b>${esc(v.invoiceNo)}</b> as your bank transfer reference.</div>`}
 </div>${documentQR(cancelled?null:v.invoiceQr,v.capturing)}</div>
 <div class="bill-end"><span>${companyName}</span><span>${companyPhone}</span><span>${companyEmail}</span></div></footer></article>`;
}
function invoiceSummary(){
 const stats=[[tr('No. of invoices','发票总数'),'file-invoice'],[isAdmin()?tr('Net receipts','净收款'):tr('Paid','已收款'),'circle-check'],[tr('Outstanding','待收款'),'clock'],[tr('Cancelled','已作废'),'circle-x']];
 return `<div class="row gx-3">${stats.map(([label,symbol],i)=>`<div class="col-6 col-xl-3"><div class="card metric"><div class="card-body pair"><div>${label}<strong class="invoice-total" id="total-${i}"></strong></div>${icon(symbol)}</div></div></div>`).join('')}</div>`;
}
function updateTotals(){
 const rows=[...document.querySelectorAll('tr[data-cents]:not([hidden])')];
 const active=rows.filter(row=>row.dataset.stage!=='cancelled');
 const paid=active.reduce((n,row)=>n+Number(row.dataset.paid),0);
 const total=active.reduce((n,row)=>n+Number(row.dataset.cents),0);
 const net=rows.reduce((n,row)=>n+Number(row.dataset.paid)-Number(row.dataset.refunded||0),0);
 const values=[rows.length,money(isAdmin()?net:paid),money(total-paid),rows.length-active.length];
 values.forEach((value,i)=>$('#total-'+i).textContent=value);
}
function invoiceRow(db,v,headers){
 const state=invoiceStatus(v);
 const cells=[`<strong>${esc(v.invoiceNo)}</strong>`,esc(v.code),fmt(v.issuedOn),person(db.customers.find(c=>c.id===v.customer)),money(v.cents),fmt(v.payBy)];
 const keywords=[v.invoiceNo,v.legacyInvoiceNo,v.code,owner(db,v),v.pest,v.cents/100,billingStates[state]].join(' ');
 return `<tr data-search="${esc(keywords)}" data-date="${v.issuedOn}" data-stage="${state}" data-refunded="${v.refundedCents||0}" data-paid="${v.paidCents??(state==='paid'?v.cents:0)}" data-cents="${v.cents}">
 ${cells.map((cell,i)=>`<td data-label="${headers[i]}">${cell}</td>`).join('')}${tableStatus(state,billingStates)}
 <td class="text-start justify-content-start"><div class="row-actions text-muted">
 <a class="${tableLink}" href="${invoiceLink(v)}" title="${tr('View invoice','查看发票')}" aria-label="${tr('View invoice','查看发票')}">${icon('eye')}</a>
 ${isAdmin()&&state==='overdue'?`<a class="btn btn-sm btn-outline-danger" href="${invoiceLink(v)}">${tr('Resolve','处理')}</a>`:''}
 </div></td></tr>`;
}
// Keep legacy invoices accessible even if the original inspection was not imported.
const approved=v=>Boolean(v?.stage!=='booked'&&v?.inspectionReport?.approval);
const canInvoice=v=>Boolean(v&&!v.invoiceNo&&approved(v)&&v.pdfUrl&&!orderLocked(v)&&(v.stage==='inspected'||outcomes[v.stage]));
function activityLabels(){return {'':'—','None observed':tr('None observed','未发现'),Low:tr('Low','轻微'),Moderate:tr('Moderate','中等'),High:tr('High','严重'),Severe:tr('Severe','非常严重')}}
function activityText(v){
 const value=v.reviewDetails?.activity;
 return value&&Object.hasOwn(activityLabels(),value)?activityLabels()[value]:'';
}
function historySummary(v){
 const r=v.inspectionReport;
 const line=(title,state,amount)=>`<div><span>${title}</span><small>${state}</small><strong>${amount}</strong></div>`;
 const amount=r&&v.quote!=null?money(Math.round(Number(v.quote)*100)):'';
 const facts=[[tr('Pest issues','虫害问题'),v.diagnosis],[tr('Areas treated','处理区域'),v.reviewDetails?.areas],
  [tr('Pest activity','虫害程度'),activityText(v)],[tr('Proposed treatment','处理方案'),v.work],[tr('Treatment results','处理结果'),v.result],
  [tr('Follow-up','后续跟进'),v.plan]].filter(([,value])=>value);
 return `<div class="visit-recap">
 ${r||v.invoiceNo?`<div class="visit-totals">
 ${r?line(inspection,r.expired&&!r.approval?tr('Expired','已过期'):approvalStatus(v),amount):''}
 ${v.invoiceNo?line(tr('Invoice','发票'),statusDot(invoiceStatus(v),billingStates),money(v.cents)):''}</div>`:''}
 ${facts.length?`<dl>${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`:''}</div>`;
}
function workflow(v){
 const action=(stage,label)=>orderLocked(v)?'':`<button class="btn btn-sm btn-secondary" data-kind="visits" data-id="${esc(v.id)}" data-stage="${stage}">${label}</button>`;
 return `<footer class="card-footer d-flex flex-wrap align-items-center gap-2">
 ${v.inspectionReport?`<a class="btn btn-sm btn-outline-primary" href="${reportLink(v)}">${icon('eye')} ${tr('View quote','查看报价')}</a>`:action('inspection',tr('Create quote','创建报价'))}
 ${canReview(v)?action('summary',summary):''}
 ${v.invoiceNo?`<a class="btn btn-sm btn-outline-primary" href="${invoiceLink(v)}">${tr('View invoice','查看发票')}</a>`:canInvoice(v)?action('invoice',register(v)):''}
 ${v.pestIssuedAt||(!orderLocked(v)&&approved(v))?pestButton(v):''}
 <a class="btn btn-sm btn-light ms-auto" href="#visits/documents/${encodeURIComponent(v.id)}">${icon('file-text')} ${documentsTitle()}</a>
 </footer>`;
}
function serviceCard(db,v){
 const tech=db.accounts.find(a=>a.id===v.staff);
 const techName=tech?tech.name+' · '+employeeCode(tech):tr('Unassigned','未指派');
 const images=photoCards(v.photoSet);
 return `<article class="card service-card">
 <header class="card-header">
 <div class="tools"><h3>${esc(fmt(v.day))} · ${esc(v.time||tr('Time not recorded','时间未记录'))}</h3>
 ${statusDot(stageOf(v))}
 <a class="history-code" href="#visits/detail/${encodeURIComponent(v.id)}">${esc(v.code)} ${icon('arrow-up-right')}</a></div>
 <div class="row-actions text-muted">${orderBadge(v)}${orderMenu(v)}${rowAction('visits',v.id)}</div></header>
 <div class="card-body">
 <dl class="facts">
 ${detail(pestLabel,v.pest||v.issue,'bug')}
 ${detail(tr('Service location','服务地点'),v.place,'map-pin')}
 ${detail(tr('Assigned technician','指派员工'),techName,'user')}
 ${v.payment?detail(tr('Payment method','付款方式'),methods[v.payment],'receipt'):''}
 </dl>
 ${v.issue&&v.pest?`<div class="mt-3 text-break"><b>${tr('Booking notes','预约备注')}</b> · ${esc(v.issue)}</div>`:''}
 ${historySummary(v)}
 ${v.invoiceNo?`<small class="d-block mt-3">${esc(v.invoiceNo)} · ${dueLabel} ${fmt(v.payBy)}</small>`:''}
 ${Object.values(v.photoUrls||{}).some(list=>list.length)?`<div class="photos mt-3">${images}</div>`:''}
 </div>${workflow(v)}</article>`;
}
function profile(db,c){
 const visits=recent(db).filter(v=>v.customer===c.id);
 document.title=c.name+' · X Termite';
 return `<div class="customer-profile col-12">
 <section class="card"><header class="card-header"><h2>${person(c)}</h2>
 <div class="row-actions text-muted">${rowAction('customers',c.id)}</div></header>
 <div class="card-body"><dl class="facts">${detail(phone,c.phone,'phone')}${detail(email,c.email,'mail')}${detail(address,c.address,'map-pin')}</dl>
 <dl class="col-12 report customer-notes border-top pt-3 mt-3">${detail(tr('Notes','备注'),c.notes||tr('No notes yet','暂无备注'),'notes')}</dl></div></section>
 <div class="pair mb-3"><h2>${labels.visits} (${visits.length})</h2>${create('visits',c.id)}</div>
 ${visits.map(v=>serviceCard(db,v)).join('')||empty()}</div>`;
}

const avatars={
 default:tr('Default','默认'),
 'male-young':tr('Young man','青年男性'),
 'male-middle':tr('Middle-aged man','中年男性'),
 'male-senior':tr('Older man','老年男性'),
 'female-young':tr('Young woman','青年女性'),
 'female-middle':tr('Middle-aged woman','中年女性'),
 'female-senior':tr('Older woman','老年女性'),
 boar:tr('Wild boar','野猪')
};
const avatarKey=key=>Object.hasOwn(avatars,key)?key:'default';
const avatarUrl=key=>`images/avatars/${avatarKey(key)}.png`;
function avatarPicker(value,builtInAdmin=false){
 const choices=Object.entries(avatars).filter(([key])=>builtInAdmin||key!=='boar');
 if(!builtInAdmin&&value==='boar')value='default';
 return `<fieldset class="col-12"><legend class="form-label fs-14">${tr('Avatar','头像')}</legend>
 <div class="d-flex flex-wrap gap-2">${choices.map(([key,label])=>`
 <input class="btn-check" type="radio" name="avatar" id="avatar-${key}" value="${key}" ${key===avatarKey(value)?'checked':''}>
 <label class="avatar-choice rounded-circle" for="avatar-${key}" title="${label}">
  <img class="rounded-circle" width="44" height="44" src="${avatarUrl(key)}" alt="${label}">
 </label>`).join('')}</div></fieldset>`;
}
function person(record){
 return `<span class="person"><img class="me-2 avatar-sm rounded-circle" alt="" src="${avatarUrl(record?.avatar)}">${esc(record?.name||'—')}</span>`;
}

let stageFilter=null,dates=[],rangePicker;
function roleBadge(role){
 const tone={admin:'danger',staff:'success',customer:'primary'}[role];
 return `<h5 class="mb-0"><span class="badge border border-${tone}-subtle text-${tone} fs-11 p-1">${roles[role]}</span></h5>`;
}
function archiveAction(c){
 if(!isAdmin()||c.archived)return '';
 const title=tr('Archive customer','归档客户');
 return `<button type="button" class="${tableButton}" data-archive-customer="${esc(c.id)}" title="${title}" aria-label="${title} · ${esc(c.name)}">${icon('archive')}</button>`;
}
async function archiveCustomer(id,restore=false){
 const c=customerList.find(item=>item.id===id);
 if(!isAdmin()||!c||Boolean(c.archived)!==restore)return;
 const who=c.name+(c.phone?' · '+c.phone:'');
 if(restore){
  if(!window.confirm(tr('Unarchive '+who+'?', '取消归档 '+who+'？')))return;
 }else{
 if(!window.confirm(tr('Archive '+who+'? This hides the customer from the default list.','归档 '+who+'？归档后，默认客户列表将隐藏该客户。')))return;
 if(!window.confirm(tr('Confirm archive for '+who+'? You can still book services and open past orders and invoices.','再次确认归档 '+who+'？仍可预约服务、查看历史订单和发票。')))return;
 }
 try{
  const res=await fetch('/api/customers/'+encodeURIComponent(id)+(restore?'/unarchive':'/archive'),{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true,revision:c.revision})
  });
  if(res.status===401)return loginExpired();
  if(!res.ok&&res.status!==409)throw Error(restore?tr('Could not unarchive this customer.','取消归档失败。'):tr('Could not archive this customer.','客户归档失败。'));
  await loadCustomers();
  if(page==='customers')render();
  notify(res.ok?restore?tr('Customer unarchived.','已取消归档。'):tr('Customer archived.','客户已归档。'):tr('Customer details changed. Review them and try again.','客户资料已变更，请核对后重试。'));
 }catch(err){notify(err.message)}
}
function table(db){
 const tasks=page==='tasks',billing=page==='invoices';
 let list=billing?invoices(db).sort((a,b)=>b.issuedOn.localeCompare(a.issuedOn)):tasks?currentTasks(db):page==='visits'?recent(db):db[page];
 if(page==='customers')list=[...list].sort((a,b)=>Number(a.archived)-Number(b.archived));
 if(page==='accounts'&&!isAdmin())list=[myAccount()];
 if(tasks&&!isAdmin())filter=directory.me;
 if(tasks&&!db.accounts.some(a=>a.id===filter))filter='';
 if(filter==='pending') list=pending(db);
 else if(filter) list=list.filter(v=>(tasks?v.staff:v.customer)===filter);
 const nextDates=new Map(db.visits.filter(v=>v.parentVisitId&&v.management!=='cancelled').map(v=>[v.parentVisitId,v.day]));
 const cols={accounts:[nameLabel,tr('Employee ID','员工编号'),email,role,tr('Status','状态')],customers:[client,phone,email,address,labels.visits],visits:[tr('Code','服务编号'),client,dateLabel,pestLabel,tr('Next visit','下次上门'),tr('Status','状态')]};
 cols.invoices=[invoiceLabel,tr('Service code','服务编号'),issuedLabel,client,tr('Amount (AUD)','金额（澳元）'),dueLabel,tr('Status','状态')];
 cols.tasks=[...cols.visits];
 cols.tasks[4]=technician;
 const staffNames=Object.fromEntries(db.accounts.filter(a=>a.role!=='customer'||db.visits.some(v=>v.staff===a.id)).map(a=>[a.id,a.name]));
 const rows=list.map(v=>{
 if(billing)return invoiceRow(db,v,cols.invoices);
 const locked=page==='visits'&&orderLocked(v);
 const cells=page==='accounts'?[person(v),esc(employeeCode(v)),esc(v.email),roleBadge(v.role),isAdmin()&&v.role==='staff'?boolSwitch('account',v.id,tr('Account status','账号状态')+' · '+v.name,v.active==='yes'):activeLabels[v.active]]:
 page==='customers'?[person(v)+(v.archived?` <span class="badge bg-light text-dark">${tr('Archived','已归档')}</span>`:''),esc(v.phone),esc(v.email),esc(v.address),`<span class="badge badge-soft-primary px-2">${db.visits.filter(r=>r.customer===v.id).length}</span>`]:
 [`<strong>${esc(v.code)}</strong> ${locked?"":orderBadge(v)}`,person(db.customers.find(c=>c.id===v.customer)),fmt(v.day)+' '+esc(v.time||''),esc(v.pest||v.issue),tasks?esc(staffNames[v.staff]):nextDates.has(v.id)?fmt(nextDates.get(v.id)):'—'];
 const viewLabel=tasks?tr('View details','查看详情'):tr('View service','查看服务详情');
 return `<tr${locked?` data-management="${v.management}"`:""} data-stage="${page==='customers'?(v.archived?'archived':'active'):serviceFilterState(v)}" data-date="${esc(v.day||'')}" data-search="${esc(employeeCode(v)+' '+Object.values(v).join(' ')+' '+owner(db,v)+' '+(staffNames[v.staff]||''))}">${cells.map((c,i)=>`<td data-label="${cols[page][i]}" class="${i===(page==='visits'?3:2)?'wrap':''}">${c||'—'}</td>`).join('')}${locked?`<td>${orderBadge(v)}</td>`:tasks||page==='visits'?tableStatus(stageOf(v)):''}<td class="text-start justify-content-start"><div class="row-actions text-muted">${tasks||page==='visits'?`<a href="#${page}/detail/${v.id}" class="${tableLink}" title="${viewLabel}" aria-label="${viewLabel}">${icon('eye')}</a>`:page==='accounts'?'':viewCustomer(v.id,true)}${tasks||!isAdmin()?'':page==='accounts'?accountActions(v):rowAction(page,v.id,false,true)}${page==='visits'?documentsAction(v)+orderMenu(v):''}${page==='customers'?rowAction('visits',v.id,true,true)+archiveAction(v):''}</div></td></tr>`;
 }).join('');
 return `${billing?invoiceSummary():''}<div class="card records"><div class="card-header record-tools"><h2 class="card-title mb-0 me-auto">${labels[page]}</h2><input type="text" role="searchbox" aria-label="${tr('Search records','搜索记录')}" class="form-control w-auto mw-100" id="search" placeholder="${tr('Search records','搜索记录')}" value="${esc(query)}">
 ${page==='customers'?`<div style="width:15rem;max-width:100%">${statusFilter()}</div>`:''}
 ${billing||tasks||page==='visits'?`<div class="order-filters">
 <div><select id="filter" aria-label="${tasks?technician:client}"  class="form-select w-auto mw-100">${options(tasks?(isAdmin()?{'':tr('All technicians','全部技术人员'),...staffNames}:{[directory.me]:myAccount().name}):{'':billing?tr('All customers','全部客户'):tr('All records','全部记录'),...(billing?{}:{pending:tr('Follow-ups','待跟进')}),...(isAdmin()?Object.fromEntries(db.customers.map(c=>[c.id,c.name])):{})},filter)}</select></div>
 ${statusFilter()}
 <div class="input-group"><span class="input-group-text">${icon('calendar-event')}</span><input id="range" class="form-control" aria-label="${billing?issuedLabel:dateLabel}" placeholder="${billing?tr('Issue date range','开票日期范围'):tr('Service date range','服务日期范围')}"></div>
 <button id="reset-filters" class="btn btn-outline-primary btn-icon" title="${tr('Reset filters','重置筛选')}" aria-label="${tr('Reset filters','重置筛选')}">${icon('refresh')}</button></div>`:''}</div>
 <div class="card-body"><div class="table-responsive"><table class="table table-nowrap table-hover mb-0"><thead class="bg-light-subtle"><tr>${cols[page].map(c=>'<th scope="col">'+c+'</th>').join('')}<th>${tr('Actions','操作')}</th></tr></thead><tbody>${rows}</tbody></table></div><div id="empty" class="text-center">${billing&&!invoices(db).length?`<p class="text-muted my-3">${tr('Get the quote signed, then select Create invoice in the service record.','报价签署后，在服务详情中点击「开具发票」。')}</p>${go('visits',labels.visits)}`:empty()}</div></div></div>`;
}
function search(){
 const empty=$('#empty'),term=query.trim().toLowerCase();
 portalBusy.filter(document.querySelectorAll('[data-search]'),row=>{
   const {stage,date}=row.dataset;
   return !!(stageFilter&&!stageFilter.has(stage))||!!(dates.length&&(date<dates[0]||date>(dates[1]||dates[0])))||!row.dataset.search.toLowerCase().includes(term);
 },found=>{
   empty.hidden=found;
   if(page==='invoices')updateTotals();
 });
}
const options=(items,pick)=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}" ${String(pick)===k?'selected':''}>${esc(v)}</option>`).join('');
const jq=window.jQuery;
let modal;
// Forward label activation to the visible picker, including rerendered forms.
document.addEventListener('click',event=>{
 const label=event.target.closest('label[for]');
 const field=label?.control;
 if(!field)return;
 if(field.matches('select.select2-hidden-accessible')){
   event.preventDefault();
   if(!field.disabled)jq(field).select2('open');
 }
});
// Keep the native select as the booking value, without a mobile text editor.
function bookingPestMenu(select){
 const label=select.labels[0];
 select.hidden=true;
 const group=document.createElement('div');
 group.className='dropdown booking-pests';
 group.innerHTML=`<button type="button" id="pest-toggle" data-bs-reference="parent" data-bs-offset="0,11" class="btn dropdown-toggle d-flex align-items-center text-start" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false" aria-label="${esc(pestLabel)}">
  <span>${tr('Select pests','选择虫害（可多选）')}</span></button>
  <div class="dropdown-menu p-1"><div class="pest-options" role="group" aria-label="${esc(pestLabel)}">
   ${Array.from(select.options,o=>`<label class="dropdown-item d-flex gap-2 align-items-center">
    <input type="checkbox" class="form-check-input m-0" value="${esc(o.value)}">${esc(o.text)}</label>`).join('')}
  </div></div>`;
 select.after(group);
 window.attachSiteScroll?.(group.querySelector(".pest-options"),group.querySelector(".dropdown-menu"));
 label.htmlFor='pest-toggle';
 const boxes=[...group.querySelectorAll('input')];
 const toggle=group.querySelector('button');
 group.onchange=()=>{
  jq(select).val(boxes.filter(b=>b.checked).map(b=>b.value)).trigger('change');
 };
 jq(select).on('change.portal',()=>{
  boxes.forEach((box,i)=>box.checked=select.options[i].selected);
  syncFilterTags(group,true);
  bootstrap.Dropdown.getInstance(toggle)?.update();
 });
 editor.addEventListener('hidden.bs.modal',()=>bootstrap.Dropdown.getInstance(toggle)?.dispose(),{once:true});
}
function enhanceSelects(container){
 for(const el of container.querySelectorAll('select:not(.flatpickr-monthDropdown-months)')){
   if(el.id==='field-pest')continue;
   const searchable=['customer','staff','parentVisitId','stockChoice','employeeId','serviceId'].includes(el.name)||['filter','calendar-staff','expense-filter-employee','payroll-filter-employee','finance-explore-metric'].includes(el.id);
   const label=el.getAttribute('aria-label')||el.labels[0]?.textContent.trim()||tr('Filter records','筛选记录');
   el.dataset.toggle='select2';
   jq(el).select2({
     width:'100%',...(el.name==='stockChoice'?{placeholder:tr('Search consumables','搜索库存耗材')}:{}),language:zh?'zh-CN':'en',
     ...(el.multiple?{closeOnSelect:false}:{}),
     ...(el.id==='field-staff'?{templateResult:item=>item.element?.dataset.booked
       ?item.text+tr(' · Already booked',' · 已有安排'):item.text}:{}),
     minimumResultsForSearch:searchable?0:Infinity,
     dropdownParent:el.id==='field-payment'?jq(el.parentElement).addClass('inspection-payment'):container===editor?jq(editor):jq(document.body)
   });
   const trigger=el.nextElementSibling.querySelector('[role=combobox]');
   trigger.setAttribute('aria-label',label);
   const inlineSearch=el.nextElementSibling.querySelector('.select2-search__field');
   if(inlineSearch)inlineSearch.setAttribute('aria-label',tr('Search options','搜索选项')+' · '+label);
   // Select2 checks the window, but the modal footer can cover the last option.
   if(el.id==='field-payment')jq(el).on('select2:open.portal',()=>requestAnimationFrame(()=>{
     const menu=el.parentElement?.querySelector('.select2-dropdown');
     if(!menu)return;
     const bounds=el.closest('.modal-body').getBoundingClientRect();
     const box=trigger.getBoundingClientRect();
     const above=box.top-bounds.top,below=bounds.bottom-box.bottom;
     const up=below<menu.offsetHeight&&above>below;
     menu.parentElement.style.top=(box.top-el.parentElement.getBoundingClientRect().top+(up?-menu.getBoundingClientRect().height:box.height))+'px';
     for(const [suffix,on] of [['above',up],['below',!up]]){
       menu.classList.toggle('select2-dropdown--'+suffix,on);
       trigger.parentElement.classList.toggle('select2-container--'+suffix,on);
     }
   }));
   if(searchable&&!el.multiple)jq(el).on('select2:open.portal',()=>{
     const field=document.querySelector('.select2-container--open .select2-search__field');
     if(field){field.placeholder=tr('Search','搜索');field.setAttribute('aria-label',tr('Search options','搜索选项')+' · '+label);field.focus()}
   });
 }
}
function releaseSelects(container){
 jq(container).find('select.select2-hidden-accessible').off('.portal').select2('destroy');
}
function closeForm(){modal.hide()}
function emailSigningLink(visit,customer,send,pdf=''){
 const r=pdf?{customer:customer?.name,code:documentLabel(visit,pdf)}:visit.inspectionReport;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">
 <form class="modal-content">
 <div class="modal-header bg-light">
 <h2 id="editor-title" class="modal-title d-flex align-items-center gap-2">
 <span class="avatar-sm bg-secondary rounded d-inline-flex align-items-center justify-content-center text-dark fs-20">${icon('mail')}</span>
 ${pdf?tr('Email PDF','发送 PDF 附件'):tr('Email signing link','发送签署链接')}</h2>
 <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body">
 <div class="mb-3 text-break"><strong>${esc(r.customer)}</strong> <span class="text-muted"> · ${esc(r.code)}</span></div>
 <label for="invite-address" class="form-label fw-semibold">${tr('Recipient email','收件邮箱')} <span class="text-danger">*</span></label>
 <input class="form-control fs-16" id="invite-address" type="email" inputmode="email" autocapitalize="none" autocomplete="off" required maxlength="254" placeholder="name@example.com">
 <small class="d-block mt-2 text-muted">${pdf?tr('Check the address. The original PDF will be attached.','请核对邮箱，原始 PDF 将作为附件发送。'):tr('The invitation and signed Service Quote go to this address.<br>The customer profile stays unchanged.','签署邀请和已签报告将发至此邮箱。<br>不会修改客户档案。')}</small>
 <div class="text-danger mt-2" role="alert"></div></div>
 <div class="modal-footer"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button>
 <button type="submit" class="btn btn-secondary d-inline-flex align-items-center gap-2">${icon('send')}${pdf?tr('Send PDF','发送 PDF'):tr('Send link','发送链接')}</button></div></form></div>`;
 const form=editor.querySelector('form'),input=form.querySelector('input'),submit=form.querySelector('[type=submit]');
 input.value=customer?.email||'';
 const lifetime=new AbortController();
 editor.addEventListener('hidden.bs.modal',()=>lifetime.abort(),{once:true});
 modal=new bootstrap.Modal(editor);
 editor.addEventListener('hide.bs.modal',e=>{if(submit.disabled)e.preventDefault()},{signal:lifetime.signal});
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled)return;
  setButtonBusy(submit,true);
  input.readOnly=true;
  const message=form.querySelector('[role=alert]');
  message.textContent='';
  try{
   await send(input.value.trim());
   setButtonBusy(submit,false);
   closeForm();
   notify(pdf?tr('PDF sent','PDF 已发送'):tr('Signing link sent','签署链接已发送'));
  }catch(err){
   message.textContent=err.message==='invalid_email'?tr('Enter a valid email address.','请输入有效的邮箱地址。'):tr('Delivery failed. Check the email address and try again.','发送失败，请核对邮箱后重试。');
  }finally{setButtonBusy(submit,false);input.readOnly=false}
 };
 modal.show();
}
editor.addEventListener('hidden.bs.modal',()=>{
 releasePickers?.();
 releasePickers=null;
 releaseSelects(editor);
 modal.dispose();
 editor.replaceChildren();
});
function invoiceItems(v){
 return v.invoiceItems?.length?v.invoiceItems:[{description:v.description,qty:v.qty,unit:v.unit}];
}
const itemAmount=item=>Math.round(item.unit*100)*item.qty;
const itemSubtotal=items=>items.reduce((sum,item)=>sum+itemAmount(item),0);
const itemLabels=[tr('Description','收费项目'),tr('Qty','数量'),tr('Unit price (AUD)','单价（澳元）')];
function itemRow(item={},lockStock=false){
 return `<tr data-item data-stock-id="${esc(item.stockId||'')}">
  <th scope="row" class="text-muted fw-normal text-center" data-line></th>
  <td><textarea ${item.stockId?'readonly':''} class="form-control" aria-label="${itemLabels[0]}" rows="1" required>${esc(item.description??'')}</textarea></td>
  <td><label><span>${itemLabels[1]} *</span><input class="form-control" aria-label="${itemLabels[1]}" type="number" min="1" max="9999" step="1" required value="${esc(item.qty??1)}"></label></td>
  <td><label><span>${itemLabels[2]} *</span><input ${item.stockId?'readonly':''} class="form-control" aria-label="${itemLabels[2]}" type="number" min="0" max="99999999" step="0.01" required value="${esc(item.unit??'')}"></label></td>
  <td class="text-end fw-semibold"><output></output></td>
  <td><button type="button" class="border-0 bg-transparent text-muted fs-20 p-0" data-remove aria-label="${tr('Remove item','删除项目')}">${icon('trash')}</button></td>
 </tr>`;
}
function quoteChanged(quoted,items){
 const normalize=row=>[row.stockId||'',row.description.trim().replace(/\r\n?/g,'\n'),Number(row.qty),Math.round(Number(row.unit)*100)];
 return JSON.stringify(quoted.map(normalize))!==JSON.stringify(items.map(normalize));
}
function readItems(form){
 return [...form.querySelectorAll('[data-item]')].map((row,i,rows)=>{
  const [qty,unit]=row.querySelectorAll('input');
  const item={description:row.querySelector('textarea').value.trim(),qty:qty.value,unit:unit.value};
  if(row.dataset.stockId)item.stockId=row.dataset.stockId;
  row.querySelector('[data-line]').textContent=String(i+1).padStart(2,'0');
  row.querySelector('[data-remove]').hidden=!!form.elements.quote&&rows.length===1&&!item.stockId;
  row.querySelector('output').textContent=money(itemAmount(item));
  return item;
 });
}
function itemEditor(db,items,lockStock=false){
 const stock=db.inventory.filter(x=>!x.archived&&x.type==='consumable');
 const picker=options({'':'',...Object.fromEntries(stock.map(x=>[x.id,`${productLabel(x)} · ${x.qty} ${x.unit} · ${money(x.price)}`]))},'');
 return    `<div class="col-12">
   <label class="form-label" for="stock-choice">${tr('Add from inventory','从库存添加')}</label>
   <select class="form-select" name="stockChoice" id="stock-choice">${picker}</select>
   <table class="table table-striped align-middle item-table mt-3 mb-0">
    <thead class="bg-light"><tr><th scope="col" class="text-center">#</th>
    ${itemLabels.map(label=>`<th scope="col">${label} <span class="text-danger">*</span></th>`).join('')}
    <th scope="col" class="text-end">${tr('Amount','金额')}</th><th scope="col" aria-label="${tr('Actions','操作')}"></th></tr></thead>
   <tbody id="invoice-items">${items.map(item=>itemRow(item,lockStock)).join('')}</tbody></table>
   <button type="button" class="btn btn-outline-primary btn-sm mt-2" id="add-item">${icon('plus')} ${tr('Add item','添加项目')}</button></div>`;
}
async function openForm(kind,id,customer,stage='booking',prefill=null,resume=null){
 if(!isAdmin()&&(kind==='customers'||kind==='visits'&&stage==='booking'))return;
 if(kind==='accounts')return accountDialog(id?'edit':'create',id);
 const db=read(),data=prefill||db[kind].find(v=>v.id===id)||{};
 if(kind==='visits'&&orderLocked(data))return notify(orderLabels()[data.management]);
 const canReceive=isAdmin()&&['cash','transfer','card'].includes(data.inspectionReport?.payment||billMethod(data));
 if(stage==='invoice'){
  const hash=location.hash;
  try{Object.assign(db,await fetchSettings('/api/services/'+encodeURIComponent(id)+'/invoice-settings'))}
  catch(err){return notify(err.message)}
  if(location.hash!==hash||editor.classList.contains('show'))return;
 }
 if(kind==='visits'&&id&&['booking','inspection'].includes(stage)&&data.stage!=='booked')
  return notify(tr('Void the current Service Quote before making changes. Recorded outcomes are locked for booking changes.','请先作废当前服务报价单。已验收的订单无法修改。'));
 const field=(k,title,type='text',required=true,initial='')=>{
  const attrs=`id="field-${k}" name="${k}" ${required?'required':''}`,value=esc(data[k]??initial);
  const prefix={name:'user',email:'mail',phone:'phone',address:'map-pin',place:'map-pin'}[k];
  const input=`<input type="${type}" class="form-control" ${attrs} value="${value}">`;
  return `<div class="${type==='area'?'col-12':'col-sm-6'}"><label class="form-label" for="field-${k}">${title}${required?' <span class="text-danger">*</span>':''}</label>
  ${typeof type==='object'?`<select class="form-select" ${attrs}>${options(type,value)}</select>`:
  type==='area'?`<textarea rows="2" class="form-control" ${attrs}>${value}</textarea>`:
  prefix?`<div class="input-group"><span class="input-group-text">${icon(prefix)}</span>${input}</div>`:input}</div>`;
 };
 const choices=items=>Object.fromEntries(items.map(x=>[x.id,x.name+(x.employeeNo?' · '+employeeCode(x):'')+(x.phone?' · '+x.phone:'')]));
 let body='';
 if(stage==='invoice'){
  if(!canInvoice(data))return;
  const report=!data.invoiceNo&&data.inspectionReport?.approval?data.inspectionReport:null;
  body=field('invoiceNo',invoiceLabel,'text',true,invoiceNumber(db))+
   field('paymentState',tr('Payment status','付款状态'),canReceive?{open:invoiceStates.open,paid:invoiceStates.paid}:{open:invoiceStates.open},true,'open')+
   field('issuedOn',issuedLabel,'date',true,today())+field('payBy',dueLabel,'date',true,plus(today(),db.invoiceTerms??7))+
   field('billTo',tr('Bill to','付款方'),'text',true,report?.customer||db.customers.find(c=>c.id===data.customer)?.name||'')+
   field('jobLocation',tr('Job location','上门地址'),'text',true,report?.place||data.place||'')+
   field('invoicePayment',tr('Payment method','付款方式'),{cash:methods.cash,transfer:methods.transfer,card:methods.card},true,billMethod(data))+
   itemEditor(db,report?.items|| (data.invoiceItems?.length?data.invoiceItems:data.quoteItems?.length?data.quoteItems:[{
    description:data.description??data.pest??data.issue,qty:data.qty??1,
    unit:data.unit??(data.cents!=null?data.cents/100:data.quote)
   }]))+
   `<div class="col-12" hidden data-quote-change>
    <label class="form-label" for="quote-change">${tr('Reason for changing the quote','修改报价原因')} <span class="text-danger">*</span></label>
    <textarea class="form-control" id="quote-change" name="quoteChangeReason" rows="3" maxlength="1000" disabled aria-describedby="quote-note"></textarea>
    <small id="quote-note" class="text-muted">${tr('Explain what changed and why. This note stays off the customer PDF.','请说明修改内容及原因。此备注不会显示在客户的 PDF 上。')}</small>
   </div>`+
   field('discount',tr('Discount (AUD)','折扣金额'),'number',true,report?.discount||'0')+
   field('reason',tr('Discount reason','折扣原因'),'text',false,report?.discountReason||'')+
   field('received',tr('Amount paid (AUD)','实收金额'),'number',true,data.paymentState==='paid'?data.cents/100:'0')+
   '<div class="col-sm-6 align-self-end"><output class="fw-bold" id="balance"></output></div>'+
   `<div class="col-12" id="transfer-info" ${billMethod(data)==="transfer"?"":"hidden"}><div class="bg-light rounded p-3">${paymentPreview({...data,invoicePayment:"transfer"},db)}</div></div>`;
 }else if(stage==='inspection'){
  if(approved(data))return;
  body=field('quoteMode',tr('Quote type','报价方式'),{'':tr('Choose quote type','请选择报价方式'),onsite:tr('On-site quote','现场勘探报价'),remote:tr('Remote quote','远程报价')})+field('validUntil',tr('Valid until','报价有效期至'),'date',true,plus(today(),db.company?.quoteDays??14))+

   itemEditor(db,data.quoteItems?.length?data.quoteItems:data.invoiceNo?invoiceItems(data):[{description:data.survey?.work||'',qty:1,unit:data.quote??''}],true)+
   field('quoteDiscount',tr('Discount (AUD)','折扣金额（澳元）'),'number',false,'0')+
   field('discountReason',tr('Discount reason (shown to customer)','折扣原因（客户可见）'),'text',false)+

   field('quote',tr('Quote (AUD)','报价（澳元）'),'number')+
   field('payment',tr('Payment method','收费方式'),{'':tr('Choose payment method','选择收费方式'),cash:methods.cash,transfer:methods.transfer,card:methods.card});
 }else if(stage==='summary'){
  if(!canReview(data))return;
  const notes=data.survey||{};
  body=field('diagnosis',tr('Pest issues','虫害问题'),'area',true,notes.diagnosis||'')+
   field('areas',tr('Areas treated','处理区域'),'text',true,notes.areas||'')+
   field('activity',tr('Pest activity (optional)','虫害程度（选填）'),activityLabels(),false,notes.activity||'')+
   field('result',tr('Treatment results','结果报告'),'area')+
   field('resolution',tr('Outcome','是否完结'),{'':tr('Choose outcome','选择处理结果'),...outcomes},true,data.stage)+
   field('plan',tr('Next steps','后续安排'),'area',false)+(data.surveyPdf||data.legacyCombined?'':photoFields('before'))+photoFields('after');
 }else if(kind==='customers'){
  body=avatarPicker(data.avatar)+field('name',nameLabel)+field('phone',phone,'tel',false)+field('email',email,'email',false)+
   `<div class="col-12" id="customer-duplicate-check" aria-live="polite"></div>`+
   field('address',address,'text',true)+field('notes',tr('Notes','备注'),'area',false);
 }else{
  const location=db.customers.find(c=>c.id===(data.customer||customer))?.address||'';
  const orderFields=field('bookingType',tr('Order type','订单类型'),{new:tr('New order','新订单'),followup:tr('Follow-up','后续订单'),revisit:tr('Return visit','再次上门')})+
   field('parentVisitId',tr('Previous service','前序订单'),{'':tr('Choose a service','选择前序订单')});
  body=(data.code?`<div class="col-12 text-muted">${tr('Service code','服务编号')} · ${esc(data.code)}</div>`:orderFields)+
  field('customer',client,{'':tr('Choose customer','选择客户'),...choices(db.customers)},true,customer)+field('place',tr('Service location','服务地点'),'text',true,location)+
  field('day',dateLabel,'date',true,today())+field('time',tr('Time (Adelaide)','服务时间（阿德莱德）'),'time',true)+
  field('staff',tr('Technician','服务人员'),{'':tr('Choose technician','选择技术人员'),...choices(db.accounts.filter(a=>id&&!isAdmin()?a.id===data.staff:(a.active==='yes'&&a.role!=='customer')||a.id===data.staff))},true)+
  field('pest',pestLabel,pestChoices)+field('otherPest',tr('Specify the pest','请填写其他虫害名称'),'text',false)+field('issue',tr('Booking notes','预约备注'),'area',false);
 }
 const stageTitle=stage==='invoice'?register(data):stage==='inspection'?inspection:stage==='summary'?summary:'';
  const markup=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable ${kind==='visits'?'modal-lg':''}"><form novalidate class="modal-content needs-validation"><div class="modal-header bg-light"><h2 id="editor-title" class="modal-title d-flex align-items-center gap-2"><span class="avatar-sm bg-secondary rounded d-inline-flex align-items-center justify-content-center text-dark fs-20">${icon({accounts:'user-cog',customers:'address-book',visits:'clipboard-list'}[kind])}</span>${stageTitle|| (id?edit+' · '+labels[kind]:add[kind])}</h2><button type="button" class="btn-close" aria-label="${cancel}"></button></div>
 <div class="modal-body" tabindex="0" role="region" aria-labelledby="editor-title"><div class="row g-3">${body}</div><div class="invalid-feedback" role="alert"></div></div>
 <div class="modal-footer gap-2"> <button type="button" class="btn btn-outline-primary cancel">${cancel}</button><button class="btn btn-secondary">${icon('check')} ${save}</button></div></form></div>`;
 // Reuse the same Bootstrap dialog. Retain the live booking form, including its pickers.
 const booking=resume && editor.querySelector('form');
 let savingCustomer=false;
 if(booking){
  const template=document.createElement('template');
  template.innerHTML=markup;
  booking.replaceWith(template.content.querySelector('form'));
 }else editor.innerHTML=markup;
 const form=editor.querySelector('form');
 if(stage==='invoice')form.elements.invoicePayment.addEventListener('change',()=>{
  form.querySelector('#transfer-info').hidden=form.elements.invoicePayment.value!=='transfer';
 });
 function restoreBooking(saved){
  editor.removeEventListener('hide.bs.modal',back);
  duplicateUI?.destroy();
  form.replaceWith(booking);
  resume(saved);
 }
 function back(event){
  event.preventDefault();
  if(!savingCustomer)restoreBooking();
 }
 if(booking){
  editor.addEventListener('hide.bs.modal',back);
  form.querySelector('.cancel').textContent=tr('Back to booking','返回预约');
  form.querySelector('.btn-secondary').textContent=tr('Save and select','保存并选用');
 }
 let duplicateUI=null;
 editor.querySelector('.btn-close').onclick=editor.querySelector('.cancel').onclick=closeForm;
 if(form.querySelector('#invoice-items')){
  const f=form.elements;
  const quoting=stage==='inspection';
  const list=form.querySelector('#invoice-items');
  const placeholder=quoting&&!data.invoiceNo&&!data.quoteItems?.length?list.firstElementChild:null;
  list.addEventListener('input',e=>e.target.closest('[data-item]').dataset.edited='yes');
  if(!quoting){
   form.dataset.terms=db.invoiceTerms;
   f.invoiceNo.readOnly=true;
   form.querySelector('.modal-footer .btn-secondary').innerHTML=icon('check')+' '+tr('Issue invoice','确认开票');
   const footer=form.querySelector('.modal-footer');
   footer.classList.add('invoice-issue-footer');
   footer.insertAdjacentHTML(staffPhone()?'beforeend':'afterbegin',`<small class="me-auto text-muted">${tr('Issuing locks the invoice and deducts stock.','开票后锁定发票内容，并扣减库存。')}</small>`);
   for(const k of ['discount','received'])Object.assign(f[k],{min:0,max:99999999,step:0.01});
  }
  jq(f.stockChoice).on('change.portal',()=>{
   const x=db.inventory.find(item=>item.id===f.stockChoice.value);
   if(!x)return;
   jq(f.stockChoice).val('').trigger('change.select2');
   const match=[...list.children].find(row=>row.dataset.stockId===x.id);
   if(match)match.querySelector('input').stepUp();
   else{
    if(placeholder&&list.childElementCount===1&&list.firstElementChild===placeholder&&!placeholder.dataset.edited)list.replaceChildren();
    list.insertAdjacentHTML('beforeend',itemRow({stockId:x.id,description:productLabel(x),unit:(x.price/100).toFixed(2)},quoting));
   }
   calculate();
  });
  form.querySelector('#add-item').onclick=()=>{
   list.insertAdjacentHTML('beforeend',itemRow());
   calculate();
   list.lastElementChild.querySelector('textarea').focus();
  };
  list.onclick=e=>{
   const remove=e.target.closest('[data-remove]');
   if(!remove)return;
   if(list.childElementCount===1)list.insertAdjacentHTML('beforeend',itemRow());
   remove.closest('[data-item]').remove();
   calculate();
  };
  function calculate(){
   const rows=readItems(form);
   const subtotal=itemSubtotal(rows);
   if(quoting){
    f.quote.readOnly=true;
    const discount=Math.round(Number(f.quoteDiscount.value)*100);
    Object.assign(f.quoteDiscount,{min:0,max:Math.min(subtotal/100,99999999.99),step:0.01,inputMode:'decimal'});
    const reason=f.discountReason;
    reason.maxLength=200;
    reason.required=discount>0;
    reason.disabled=!reason.required;
    reason.setCustomValidity(reason.required&&!reason.value.trim()?tr('Enter a discount reason.','请填写折扣原因。'):'');
    form.querySelector('[for="field-discountReason"]').textContent=tr('Discount reason (shown to customer)','折扣原因（客户可见）')+(reason.required?' *':'');
    f.quote.value=discount>subtotal?'':((subtotal-discount)/100).toFixed(2);
    return;
   }
   const quoted=data.inspectionReport.items;
   for(const row of list.children){
    if(row.dataset.stockId&&quoted.some(item=>item.stockId===row.dataset.stockId)){
     row.querySelectorAll('[readonly]').forEach(el=>el.readOnly=false);
    }
   }
   const changed=quoteChanged(quoted,rows);
   const note=f.quoteChangeReason;
   note.closest('[data-quote-change]').hidden=!changed;
   note.disabled=!changed;
   note.required=changed;
   note.setCustomValidity(changed&&!note.value.trim()?tr('Explain the change to the quote.','请填写修改报价原因。'):'');
   const total=subtotal-Math.round(f.discount.value*100);
   f.reason.required=Number(f.discount.value)>0;
   form.querySelector('[for="field-reason"]').textContent=tr('Discount reason','折扣原因')+(f.reason.required?' *':'');
   f.received.readOnly=!canReceive||f.paymentState.value==='paid';
   if(!canReceive)f.received.value='0';else if(f.received.readOnly)f.received.value=(total/100).toFixed(2);
   $('#balance').textContent=tr('Total ','合计 ')+money(total)+tr(' · Owed ',' · 未付 ')+money(total-Math.round(f.received.value*100));
  }
  form.addEventListener('input',calculate);
  if(!quoting)jq(f.paymentState).on('change.portal',()=>{if(f.paymentState.value==='open')f.received.value='0';calculate()});
  calculate();
 }

 if(stage==='inspection'){
  Object.assign(form.elements.quote,{min:'0',step:'0.01'});
  Object.assign(form.elements.validUntil,{min:today(),max:plus(today(),365)});
 }
 if(stage==='summary'){
  const toggle=()=>{
   const needed=['followup','revisit'].includes(form.elements.resolution.value);
   const plan=form.elements.plan;
   plan.closest('.col-12').hidden=!needed;
   plan.required=needed;
   plan.closest('.col-12').querySelector('label').textContent=tr('Next steps *','后续安排 *');
  };
  jq(form.elements.resolution).on('change.portal',toggle);
  toggle();
 }
 if(kind==='visits'&&stage==='booking'){
  const select=form.elements.customer;
  const create=document.createElement('button');
  create.type='button';
  create.className='booking-create';
  create.innerHTML=icon('plus')+' '+add.customers;
  create.onclick=()=>{
   if(select.disabled)return;
   jq(select).select2('close');
   openForm('customers',null,null,'booking',null,saved=>{
    if(saved){
     db.customers=customerList;
     select.add(new Option(choices([saved])[saved.id],saved.id));
     jq(select).val(saved.id).trigger('change');
    }
    select.nextElementSibling.querySelector('[role=combobox]').focus();
   });
  };
  jq(select).on('select2:open.portal',()=>{
   const menu=editor.querySelector('.select2-dropdown');
   if(!menu||menu.querySelector('.booking-create'))return;
   menu.querySelector('.select2-search').after(create);
  });
  let previousPlace=db.customers.find(c=>c.id===form.elements.customer.value)?.address||'';
  jq(form.elements.customer).on('change.portal',()=>{
   const address=db.customers.find(c=>c.id===form.elements.customer.value)?.address||'';
   const place=form.elements.place;
   if(!place.value||place.value===previousPlace)place.value=address;
   previousPlace=address;
  });
  const f=form.elements;
  const warning=document.createElement('div');
  warning.id='booking-conflict';
  warning.className='col-12 text-danger mt-2';
  warning.setAttribute('role','status');
  f.staff.closest('.col-sm-6').after(warning);
  function checkSchedule(){
   const slot=store.period(f.time.value);
   const booked=new Set(serviceList.filter(v=>v.management!=="cancelled"&&v.id!==id&&v.staff&&v.day===f.day.value&&
     slot!=='unknown'&&store.period(v.time)===slot).map(v=>v.staff));
   for(const option of f.staff.options){
    if(booked.has(option.value))option.dataset.booked='yes';
    else delete option.dataset.booked;
   }
   warning.hidden=!booked.has(f.staff.value);
   warning.textContent=warning.hidden?'':tr('This technician already has a booking during this period. You can still assign this service.','请注意，该技术员在此时段已有安排，仍可继续派单。');
  }
  warning.addEventListener('schedulechange',checkSchedule);
  jq([f.day,f.time,f.staff]).on('input.portal change.portal',checkSchedule);
  checkSchedule();
  f.pest.multiple=true;
  bookingPestMenu(f.pest);
  const syncPest=()=>{
   const other=jq(f.pest).val().includes('other');
   f.otherPest.closest('.col-sm-6').hidden=f.otherPest.disabled=!other;
   f.otherPest.required=other;
  };
  f.otherPest.labels[0].insertAdjacentHTML('beforeend',' <span class="text-danger">*</span>');
  jq(f.pest).on('change.portal',syncPest);
  const setPest=value=>{
   const {keys,custom}=bookingPests(value);
   f.otherPest.value=custom;
   jq(f.pest).val(keys).trigger('change');
  };
  setPest(data.pest??data.issue??'');
  if(f.bookingType){
   const parent=f.parentVisitId;
   const section=parent.closest('.col-sm-6');
   const hint=document.createElement('div');
   hint.className='col-12 text-muted text-break';
   section.after(hint);
   let draft;
   const chooseParent=()=>{
    const prior=availableForBooking(parent.value);
    hint.textContent=prior?.plan||'';
    hint.hidden=!hint.textContent;
    jq(f.customer).val(prior?.customer||'').trigger('change');
    f.place.value=prior?.place||db.customers.find(c=>c.id===prior?.customer)?.address||'';
    setPest(prior?.pest||prior?.issue||'');
   };
   const eligible=type=>pending(db).filter(v=>stageOf(v)===type&&(!customer||v.customer===customer));
   const availableForBooking=value=>eligible(f.bookingType.value).find(v=>v.id===value);
   const toggleBooking=()=>{
    const type=f.bookingType.value;
    const follow=type!=='new';
    section.hidden=parent.disabled=!follow;
    parent.required=f.customer.disabled=follow;
    if(follow){
     const rows=eligible(type);
     const prompt=rows.length?tr('Choose a service','选择前序订单'):type==='revisit'
      ?tr('No services need a return visit','暂无需再次上门的订单'):tr('No services need follow-up','暂无待跟进订单');
     parent.replaceChildren(new Option(prompt,''),...rows.map(v=>new Option([v.code,owner(db,v),fmt(v.day),v.pest||v.issue].join(' · '),v.id)));
     jq(parent).trigger('change.select2');
     draft??={customer:f.customer.value,place:f.place.value,pest:jq(f.pest).val(),otherPest:f.otherPest.value};
     chooseParent();
    }else{
     hint.hidden=true;
     if(draft){
      jq(f.customer).val(draft.customer).trigger('change');
      f.place.value=draft.place;
      f.otherPest.value=draft.otherPest;
      jq(f.pest).val(draft.pest).trigger('change');
      draft=null;
     }
    }
   };
   jq(f.bookingType).on('change.portal',toggleBooking);
   jq(parent).on('change.portal',chooseParent);
   toggleBooking();
  }else if(data.parentVisitId||db.visits.some(v=>v.parentVisitId===id)){
   f.customer.disabled=true;
  }
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  const v=Object.fromEntries([...new FormData(form)].map(([k,value])=>[k,value.trim()]));
  const error=text=>{
   const alert=editor.querySelector('.modal-body > .invalid-feedback');
    alert.textContent=text;
    alert.classList.add('d-block','mt-2');
    alert.scrollIntoView({block:'nearest'});
  };
  function refreshNumber(current){
   const number=invoiceNumber(current);
   form.elements.invoiceNo.value=number;
   error(tr('Another invoice used that number. Your entries are still here. Check '+number+' and the total, then select Issue invoice again.',
    '原编号已被使用，填写内容已保留。请核对新编号 '+number+' 和金额，再点一次确认开票。'));
  }
  form.classList.add('was-validated');
  if(kind==='visits'&&stage==='booking'&&store.period(v.time)==='unknown')return error(tr('Choose a service time.','请选择服务时间。'));
  if(form.elements.email?.validity.typeMismatch)return error(tr('Enter a valid email address.','请输入有效的邮箱地址。'));
  if(form.elements.otherPest?.required&&!v.otherPest){
   form.elements.otherPest.focus();
   return error(tr('Enter the pest name.','请填写其他虫害名称。'));
  }
  if([...form.querySelectorAll('[required]')].some(el=>!el.value.trim()))return error(tr('Complete all required fields.','请填写必填项。'));
  if(kind==='visits'&&stage==='booking'){
   v.pest=bookingPestText(jq(form.elements.pest).val(),v.otherPest||'',data.pest||'');
   delete v.otherPest;
  }
  if(stage==='invoice'){
   if(!form.checkValidity())return error(tr('Check the quantity and amounts.','请检查数量和金额。'));
   const current=read();
   const record=current.visits.find(row=>row.id===id);
   if(!record||billMethod(data)!==billMethod(record))return error(tr('Reopen the invoice to check the payment method.','付款方式有变化，请重新打开并核对。'));
   if(!canInvoice(record)||record.lastVoid!==data.lastVoid)return error(tr('Invoice changed. Reopen the form.','发票状态已更新，请重新打开表单。'));
   if(invoiceNumber(current)!==v.invoiceNo)return refreshNumber(current);
   v.invoiceCreatedAt=new Date().toISOString();
   v.issuer=db.company;
   v.invoicePayment=form.elements.invoicePayment.value;
   if(!methods[v.invoicePayment])return error(tr('Choose a payment method in the Service Quote.','请先在服务报价单中选择付款方式。'));
   if(v.invoicePayment==='transfer'||validBank(db.bank)){
    const account=db.bank;
    if(!validBank(account))return error(bankPrompt);
    for(const k of Object.keys(bankFields))v[k]=account[k];
   }
   if(v.issuedOn>today()||v.payBy<v.issuedOn)return error(tr('Check the issue and due dates.','开票日期不能晚于今天，付款截止日不能早于开票日期。'));
   if(read().visits.some(row=>row.id!==id&&row.invoiceNo?.toLowerCase()===v.invoiceNo.toLowerCase()))return error(tr('Invoice ID already exists.','该发票编号已登记。'));
   v.invoiceItems=readItems(form);
   if(quoteChanged(data.inspectionReport.items,v.invoiceItems)){
    if(!v.quoteChangeReason)return error(tr('Explain the change to the quote.','请填写修改报价原因。'));
   }else delete v.quoteChangeReason;
   v.cents=itemSubtotal(v.invoiceItems)-Math.round(v.discount*100);
   v.paidCents=Math.round(v.received*100);
   if(!isAdmin()&&v.cents===0)return error(tr('Only administrators can issue zero-total invoices.','零金额发票仅限管理员开具。'));
   if(!Number.isSafeInteger(v.cents)||v.cents<0||v.paidCents>v.cents)return error(tr('Check the discount and payment against the total.','折扣不能超过小计，实收不能超过合计。'));
   v.paymentState=v.paidCents===v.cents?'paid':'open';
   if(v.paymentState==='paid')v.paidAt=v.invoiceCreatedAt;
  }
  delete v.stockChoice;
  if(stage==='inspection'&&form.elements.stockChoice){
   if(!v.quoteMode)return error(tr('Choose a quote type.','请选择报价方式。'));
   v.quoteItems=readItems(form);
   v.quote=form.elements.quote.value;
   if(!form.checkValidity())return error(tr('Check the quantity and unit price.','请检查数量和单价。'));
  }
  if(stage==='inspection'&&!form.elements.quote.validity.valid)return error(tr('Enter a valid amount.','请输入有效金额。'));
  if(stage==='summary'){
   v.stage=v.resolution;
   delete v.resolution;
   v.done=v.stage==='closed'?'yes':'no';
   if(v.done==='yes')v.plan='';
  }else if(stage==='inspection'&&!outcomes[data.stage]){
   v.stage='inspected';v.done='no';
  }else if(kind==='visits'&&!id){v.stage='booked';v.done='no'}
  const submit=form.querySelector('.btn-secondary');
  if(submit.disabled)return;
  if(savePhotos){
   setButtonBusy(submit,true);
   const finishSave=portalBusy.begin(form,tr('Saving photos','正在保存照片'));
   try{v.uploads=await savePhotos()}
   catch{setButtonBusy(submit,false);return error(tr('Unable to save photos. Check your browser storage.','无法保存图片，请检查浏览器存储空间。'))}
   finally{finishSave()}
   setButtonBusy(submit,false);
   if(!form.isConnected)return;
  }
 if(kind==='customers'){
  setButtonBusy(submit,true);
  try{
   if(duplicateUI&&!duplicateUI.canSubmit())return error(tr('Finish checking possible duplicates and confirm before saving.','请先完成重复客户检查并确认后再保存。'));
   const body=prefill?{...v,enquiryId:prefill.enquiryId}:{...v};
   const confirmation=duplicateUI?.getConfirmation();
   if(confirmation){body.duplicateConfirmationToken=confirmation.token;body.duplicateReason=confirmation.reason}
   savingCustomer=true;
   const saved=await persistCustomer(id,data,body);
   if(booking){
    if(form.isConnected)restoreBooking(saved);
    return;
   }
   if(form.isConnected)closeForm();
   render();
   notify(tr('Customer saved','客户已保存'));
  }catch(err){
   if(!err.duplicate||!duplicateUI?.applyConflict(err.duplicate))error(err.message);
  }
  finally{savingCustomer=false;setButtonBusy(submit,false);duplicateUI?.sync()}
  return;
 }
  const latest=read();
  v.id=id||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-');
  const original=latest[kind].find(row=>row.id===id);

  if(kind==='visits'){
   if(stage==='inspection'&&data.revision!==original?.revision)
    return error(tr('Booking changed. Reopen the service.','预约已变更，请重新打开订单。'));
   if(stage==='summary'&&!canReview(original)||stage==='invoice'&&!canInvoice(original))
    return error(tr('Customer approval is required.','请先取得客户签名。'));
   if(stage==='inspection'&&(approved(original)||original.inspectionReport?.revision!==data.inspectionReport?.revision))
    return error(tr('The report changed. Reopen the service.','报告已变更，请重新打开订单。'));
   if(stage==='booking'){
    const child=latest.visits.find(row=>row.parentVisitId===v.id&&row.management!=='cancelled');
    if(original&&(original.parentVisitId||child))v.customer=original.customer;
    if(!id&&v.bookingType!=='new'){
     const prior=pending(latest).find(row=>row.id===v.parentVisitId&&stageOf(row)===v.bookingType);
     if(!prior||customer&&prior.customer!==customer)return error(tr('This service is no longer available. Reopen the booking.','前序订单已变更，请重新打开预约窗口。'));
     v.customer=prior.customer;
    }else delete v.parentVisitId;
    const parent=latest.visits.find(row=>row.id===(original?.parentVisitId||v.parentVisitId));
    const stamp=row=>row.day+'T'+(row.time||'00:00');
    if((parent&&stamp(v)<=stamp(parent))||(child&&stamp(v)>=stamp(child)))
     return error(tr('Choose a time after the previous service.','后续订单的预约时间必须晚于前序订单。'));
   }
   const merged={...original,...v};
   if(stage==='inspection')merged.inspectionReport=makeReport(latest,merged);
   if(stage==='booking'&&original?.inspectionReport&&['customer','place','day','time','staff','pest'].some(k=>merged[k]!==original[k])){
    if(approved(original))return error(tr('Signed appointment details cannot be changed.','已签署报告的预约信息不可修改。'));
    delete merged.inspectionReport;
    merged.stage='booked';
   }
   if(stage==='inspection'&&original.invoiceNo&&!data.invoiceNo)return error(tr('An invoice has been issued. Reopen the Service Quote.','该订单已开票，请重新打开服务报价单。'));
   if(stage==='invoice'){
    if(original.lastVoid!==data.lastVoid||original.inspectionReport?.revision!==data.inspectionReport?.revision)return error(tr('Invoice changed. Reopen it.','发票已变更，请重新打开。'));
    if(invoiceNumber(latest)!==v.invoiceNo)return refreshNumber(latest);
    setButtonBusy(submit,true);
    const finish=portalBusy.begin(form,tr('Issuing invoice','正在开票'),0);
    try{
     const page=await openServicePdf(merged,'invoice',true);
     if(!page)throw Error(tr('PDF generation interrupted.','PDF 生成中断。'));
     const body=new FormData();
     body.set('revision',data.revision);
     body.set('settingsRevision',db.revision);
     body.set('invoice',JSON.stringify(v));
     body.set('qrBox',JSON.stringify(page.qrBox));
     body.set('page',page.blob,'invoice.jpg');
     await writeLedger('/api/services/'+id+'/invoice',body);
    }catch(err){
     if(err.numberTaken)return refreshNumber(read());
     error(err.message);return;
    }
    finally{finish();setButtonBusy(submit,false)}
    closeForm();location.hash=invoiceLink(merged);return;
   }
   Object.assign(v,merged);
   {
    setButtonBusy(submit,true);
    const finish=portalBusy.begin(form,tr('Saving service','正在保存订单'));
    try{
     if(stage==='booking')await persistService(stage,v,id?data:null);
     else{
      const body=new FormData();
      if(v.uploads&&!data.surveyPdf&&!data.legacyCombined){
       body.set('replaceBefore','yes');
       for(const file of v.uploads.before)body.append('beforePhotos',file);
      }
      for(const file of v.uploads?.after||[])body.append('photos',file);
      if(stage==='inspection')body.set('report',JSON.stringify(v.inspectionReport));
      else for(const k of ['stage','result','plan','diagnosis','areas','activity'])body.set(k,v[k]||'');
      await saveArchive(stage,data,body);
     }
    }catch(err){error(err.message);return}
    finally{finish();setButtonBusy(submit,false)}
    closeForm();
    if(stage==='inspection')location.hash=reportLink(v);
    else render();
    notify(tr('Saved','已保存'));return;
   }
  }
 };
 if(!booking){
  modal=new bootstrap.Modal(editor);
 modal.show();
 enhanceSelects(editor);
 releasePickers=attachPickers(editor,form,kind==='visits'&&stage==='booking'?data:null);
 if(kind==='visits'&&stage==='booking'&&id){
  for(const input of [form.elements.day,form.elements.time]){
   input._flatpickr?.set('clickOpens',false);
   (input._flatpickr?.altInput||input).disabled=true;
  }
  form.elements.day.parentElement.insertAdjacentHTML('beforeend','<small>'+tr('Use … → Reschedule to change the appointment.','请在订单的 … 菜单中选择改期。')+'</small>');
 }
 }else form.elements.name.focus();
 if(kind==='customers'){
  duplicateUI=customerDuplicateUI.mount({
   form,editor,customerId:id||null,enquiryId:prefill?.enquiryId||null,
   onLink:match=>linkEnquiryToCustomer(prefill?.enquiryId,match.id)
  });
 }
 const savePhotos=stage==='summary'?editPhotos(form,data.photoSet):null;
}
let calendarStaff='';
function calendarFilter(db){
 const assigned=new Set(db.visits.map(v=>v.staff));
 const team=db.accounts.filter(a=>['admin','staff'].includes(a.role)&&(a.active==='yes'||assigned.has(a.id)));
 if(!team.some(a=>a.id===calendarStaff))calendarStaff='';
 const choices=Object.fromEntries(team.map(a=>[a.id,a.name+(a.employeeNo?' · '+employeeCode(a):'')]));
 return `<div class="calendar-staff"><select id="calendar-staff" class="form-select" aria-label="${technician}">
  <option value="">${tr('Overview · All technicians','概览 · 全部技术员')}</option>${options(choices,calendarStaff)}</select></div>`;
}
function daySchedule(db,state,appointments){
 const slots=store.get(selected,state);
 const visits=appointments.filter(v=>v.day===selected).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
 const groups={...periods,unknown:tr('Time missing','未填写时间')};
 return Object.entries(groups).map(([slot,label])=>{
  const rows=visits.filter(v=>store.period(v.time)===slot);
  if(slot==='unknown'&&!rows.length)return '';
  const items=rows.map(v=>{
   const tech=db.accounts.find(a=>a.id===v.staff);
   return `<a class="entry" href="#calendar/${selected}/${v.id}">
   <div><b>${esc(v.time)} ${esc(owner(db,v))}</b>${orderBadge(v)}<small>${esc(v.code)}</small>
   <small>${icon('user')} ${esc(tech?.name||tr('Unassigned','未指派'))}</small></div>${icon('chevron-right')}</a>`;
  }).join('');
  return `<section class="schedule-group"><div class="pair"><strong>${label}</strong>
   ${slot==='unknown'?'':`<span class="badge ${slots[slot]===true?'bg-success-subtle text-success':slots[slot]===false?'bg-danger-subtle text-danger':'bg-light text-dark'}">${states[slots[slot]]}</span>`}</div>${items}</section>`;
 }).join('');
}
function calendarBounds(db){
 let min=month(0);
 for(const {day,staff} of db.visits){
  if(!isAdmin()&&staff!==directory.me)continue;
  if(day<min&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day))&&iso(new Date(day))===day)
   min=day.slice(0,8)+'01';
 }
 return {min,max:month(12)};
}
const todayButton=()=>`<button class="btn btn-outline-primary" data-day="${today()}">${tr('Today','今天')}</button>`;
function calendar(db){
 const staff=isAdmin()?calendarStaff:directory.me;
 const appointments=db.visits.filter(v=>v.management!=='cancelled'&&((isAdmin()&&!staff)||v.staff===staff));
 const state=store.read(appointments);
 const {min,max}=calendarBounds(db);
 if(selected<min||selected.slice(0,7)>max.slice(0,7)){
  selected=today();
  history.replaceState(null,'','#calendar/'+selected);
 }
 const first=selected.slice(0,8)+'01',next=plus(first,32).slice(0,8)+'01';
 let days='<span></span>'.repeat((new Date(first).getUTCDay()+6)%7);
 for(let d=first;d<next;d=plus(d,1))days+=dayButton(d,state);
 const months=[];
 for(let m=min;m<=max;m=plus(m,32).slice(0,8)+'01')months.push(m);
 const year=first.slice(0,4);
 const years=Object.fromEntries(months.map(d=>[d.slice(0,4),d.slice(0,4)+tr('','年')]));
 const choices=Object.fromEntries(months.filter(d=>d.startsWith(year)).map(d=>[d,fmt(d,{month:'long'})]));
 const monthField=`<span class="month-field"><select aria-label="${tr('Month','月份')}" id="month">${options(choices,first)}</select></span>`;
 const yearField=`<span class="year-field"><select aria-label="${tr('Year','年份')}" id="year">${options(years,year)}</select></span>`;
 const heading=`<span class="calendar-period">${zh?yearField+monthField:monthField+yearField}</span>`;
 const prevButton=`<button class="btn btn-outline-primary" data-day="${plus(first,-1)}" aria-label="${tr('Previous month','上个月')}" ${first===min?'disabled':''}>${icon('chevron-left')}</button>`;
 const nextButton=`<button class="btn btn-outline-primary" data-day="${next}" aria-label="${tr('Next month','下个月')}" ${first===max?'disabled':''}>${icon('chevron-right')}</button>`;
 if(staffPhone())return phCalendar(prevButton+heading+nextButton,days,db,state,appointments);
 const controls=`<div class="tools">${todayButton()}${prevButton}${nextButton}</div>`;
 return `<div class="row"><div class="col-xl-8">${card(heading,`<div class="grid7">${tr('Mon Tue Wed Thu Fri Sat Sun','一 二 三 四 五 六 日').split(' ').map(d=>'<b>'+d+'</b>').join('')}${days}</div>`+legend(),controls)}</div>
 <div class="col-xl-4">${card(fmt(selected),daySchedule(db,state,appointments))}
 ${isAdmin()?card(settingsPages.home,`<p>${tr('Only this month and next month appear on the website. Service times automatically reserve a morning or afternoon.','官网仅显示本月和下月。时段由服务记录自动占用。')}</p>${go('settings',settingsPages.home)}`,status(state.visible)):''}</div></div>`;
}
let renderVersion=0;
function render(){
 const version=++renderVersion,db=read();
 const size={customers:db.customers.length,accounts:db.accounts.length,inventory:db.inventory.length+(stockSection()==='stats'?db.movements.length+db.visits.length:0),
  invoices:db.visits.length,tasks:db.visits.length,visits:db.visits.length}[page];
 if(!size||size<500||document.hidden||$('#portal-loader')||location.hash.includes('/detail/')||location.hash.includes('/inspection/'))return drawPortal(db);
 const label=page==='inventory'&&stockSection()==='stats'?tr('Calculating inventory totals','正在统计库存'):tr('Loading records','正在加载记录');
 const end=portalBusy.begin($('.page-content'),label,0);
 // Paint the mask before a large synchronous table build.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  try{if(version===renderVersion)drawPortal(db)}finally{end()}
 }));
}
function validDashboardRoute(name,parts){
 const rest=parts.slice(1);
 if(['personal','home','notifications','accounts','document','audit-logs','expenses','payments','payroll','finance-overview','finance-reports'].includes(name))return rest.length===0;
 if(name==='enquiries')return rest.length===0||rest.length===1&&/^[a-f0-9-]{36}$/.test(rest[0]);
 if(name==='customers')return rest.length<=1;
 if(name==='tasks')return rest.length===0||(rest.length===1&&rest[0]==='pending')||
  (rest.length===2&&rest[0]==='detail'&&Boolean(rest[1]));
 if(name==='visits'){
  if(rest.length===0||(rest.length===1&&rest[0]==='pending'))return true;
  if(rest.length===2&&['detail','documents','inspection'].includes(rest[0])&&Boolean(rest[1]))return true;
  return rest[0]==='pdf'&&rest.length>=3&&rest.length<=4&&Boolean(rest[1])&&['inspection','invoice'].includes(rest[2]);
 }
 if(name==='invoices')return rest.length===0||(rest[0]==='detail'&&Boolean(rest[1])&&
  (rest.length===2||(rest.length===3&&Boolean(rest[2]))));
 if(name==='calendar')return rest.length===0||((rest.length===1||(rest.length===2&&Boolean(rest[1])))&&
  /^\d{4}-\d{2}-\d{2}$/.test(rest[0])&&Number.isFinite(Date.parse(rest[0]))&&iso(new Date(rest[0]))===rest[0]);
 if(name==='inventory')return rest.length===0||(rest.length===1&&['manage','stats'].includes(rest[0]))||
  (rest.length===2&&rest[0]==='item'&&Boolean(rest[1]));
 if(name==='settings')return rest.length===1&&Object.hasOwn(settingsPages,rest[0]);
 return false;
}
function portalErrorPage(status){
 const forbidden=status===403;
 const action=`<button type="button" class="error-btn error-btn-secondary" data-error-back data-fallback-hash="#home">${icon('arrow-left')} ${tr('Go back','返回上一页')}</button>
    ${forbidden ? `<a class="error-btn error-btn-primary" href="#home">${icon('layout-dashboard')} ${tr('Back to dashboard','返回后台')}</a>` : `<a class="error-btn error-btn-primary" href="${zh?'../zh.html':'../index.html'}">${icon('home')} ${tr('Back to homepage','返回首页')}</a>`}`;
 const text=forbidden?[tr('ERROR 403','错误 403'),tr('Access denied','无权访问'),
   tr('You do not have permission to access this page.','您没有权限访问当前页面。'),
   tr('This area is restricted to administrators. If you believe this is a mistake, contact your office administrator.','此页面仅向管理员开放。如果您认为这是误判，请联系办公室管理员。')]
  :[tr('ERROR 404','错误 404'),tr('Page not found','页面不存在'),
   tr('The address may be incorrect, or the page may have moved.','当前地址可能不存在，或页面已经移动。'),
   tr('Check the link for typos, or return to the homepage to find what you need.','请检查链接是否输入正确，或返回首页查找所需内容。')];
 return `<section class="error-page error-page-embedded" aria-labelledby="error-title" data-error-status="${status}">
  <div class="error-copy"><span class="error-eyebrow">${text[0]}</span><h1 id="error-title">${text[1]}</h1>
   <p class="error-lead">${text[2]}</p><p class="error-detail">${text[3]}</p><div class="error-actions">${action}</div></div>
  <div class="error-visual" aria-hidden="true">
   <img class="error-illustration" src="../assets/images/illustrations/status-${status}.svg" alt=""></div>
 </section>`;
}
// Compare against the last displayed record, even if a poll ran while editing.
let displayedService='';
function serviceSnapshot(db,markup){
 const match=/^#(?:visits|tasks)\/(detail|inspection)\/([^/]+)$/.exec(location.hash);
 if(!match)return '';
 const v=db.visits.find(row=>row.id===match[2]);
 if(!v)return '';
 const customer=db.customers.find(c=>c.id===v.customer);
 const view=markup??(match[1]==='inspection'?(v.inspectionReport&&quoteScreen(v)):(customer&&orderDetails(db,v,customer)));
 return view?JSON.stringify([location.hash,directory.me,isAdmin(),v,view]):'';
}
function drawPortal(db){
 displayedService='';
 clearFieldDates();
 rangePicker?.destroy();
 rangePicker=null;
 paymentCleanup?.();paymentCleanup=null;
 auditTeardownPage();
 expenseTeardownPage();
 payrollTeardownPage();
 financeViewsTeardownPage();
 document.querySelector('.photo-viewer')?.close();
 clearImages($('#content'));
 window.xtNotifications?.leavePage();
 releaseSelects($('#content'));
 const state=store.read();
 shell(db);
 const [,section,recordId,docType]=location.hash.split('/');
 if(page==='visits'&&(section==='documents'||section==='pdf')){
  const visit=db.visits.find(v=>encodeURIComponent(v.id)===recordId);
  document.title=documentsTitle()+' · '+(visit?.code||labels.visits);
  if(section==='documents'&&visit&&staffPhone()){
   $('#content').innerHTML=fieldDocuments(db,visit);
   return;
  }
  $('#content').innerHTML=`<div class="heading"><h1>${documentsTitle()}</h1><a class="btn btn-outline-primary" href="#visits">${icon('arrow-left')} ${labels.visits}</a></div>`;
  if(section==='pdf')openServicePdf(docType==='invoice'?findInvoice(db,recordId,location.hash.split('/')[4]):visit,docType);
  else $('#content').insertAdjacentHTML('beforeend',visit?serviceDocuments(db,visit):empty());
  return;
 }
 if(location.hash.startsWith('#visits/inspection/')){
  const visit=db.visits.find(v=>reportLink(v)===location.hash);
  document.title=inspectionTitle();
  const view=visit?.inspectionReport?quoteScreen(visit):go('visits',labels.visits);
  if(visit?.inspectionReport)displayedService=serviceSnapshot(db,view);
  $('#content').innerHTML=view;
  if($('#sign-report')){
   const button=$('#sign-report'),ack=$('#price-ack');
   ack.onchange=()=>{button.disabled=!ack.checked};
   button.onclick=()=>{if(ack.checked)signReport(visit)};
  }
  const invites=document.querySelectorAll('[data-invite]');
  for(const button of invites)button.onclick=async()=>{
   const email=button.dataset.invite==='email';
   async function requestInvite(recipient){
    const response=await fetch('/api/services/'+visit.id+'/invite',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:visit.revision,email,recipient})});
    const result=await response.json();
    if(!response.ok)throw Error(result.error);
    return result;
   }
   if(email)return emailSigningLink(visit,db.customers.find(c=>c.id===visit.customer),requestInvite);
   invites.forEach(b=>b.disabled=true);
   setButtonBusy(button,true);
   try{
    const result=await requestInvite();
    try{await navigator.clipboard.writeText(result.url);notify(tr('Signing link copied','已复制链接'))}
    catch{prompt(tr('Copy link','复制链接'),result.url)}
   }catch{notify(tr('Could not share the report. Check the report and try again.','分享失败，请核对报告后重试。'))}
   finally{setButtonBusy(button,false);invites.forEach(b=>b.disabled=false)}
  };
  showPhotos();
  return;
 }
 if(page==='forbidden'||page==='notFound'){
  const status=page==='forbidden'?403:404;
  document.title=(status===403?tr('Access denied','无权访问'):tr('Page not found','页面不存在'))+' · X Termite';
  $('#content').innerHTML=portalErrorPage(status);
  return;
 }
 if(page==='enquiries'){renderEnquiries(section);return}
 if(page==='document'){showHandbook();return}
 if(page==='audit-logs'){auditLogsPage();return}
 if(page==='notifications'){
  document.title=labels.notifications+' · X Termite';
  window.xtNotifications.openPage();
  return;
 }
 if(page==='payments'){paymentsPage();return}
 if(page==='expenses'){expensesPage();return}
 if(page==='payroll'){payrollPage();return}
 if(page==='finance-overview'){financeOverviewPage();return}
 if(page==='finance-reports'){financeReportsPage();return}
 const pageTitle=page==='inventory'?stockPages()[stockSection()]:page==='settings'?settingsPages[settingsSection()]:labels[page];
 document.title=pageTitle+' · X Termite';
 let view='',action=add[page]&&isAdmin()?create(page):'';
 if(staffPhone()&&['tasks','visits','invoices'].includes(page)&&section!=='detail')return phList(db);
 if(window.fieldManagement&&isAdmin()&&['home','inventory','customers'].includes(page)&&!(page==='customers'&&filter)){
  return fieldManager(db);
 }
 if(staffPhone()&&page==='home')view=phHome(db);
 else if(page==='home'){view=dashboard(db,state);if(isAdmin())action=`<div class="tools">${create('customers')}${create('visits')}</div>`}
 else if(page==='personal')view=licenseForm()+'<div id="personal-password"></div>'+(staffPhone()?`<div class="ph-settings"><a href="../${zh?'login-zh':'login'}.html">${icon('logout')} ${tr('Log out','退出登录')}</a></div>`:'');
 else if(page==='calendar'||(['tasks','visits','invoices'].includes(page)&&location.hash.split('/')[1]==='detail')){
   const record=location.hash.split('/')[2];
   if(record){
     const visit=page==='invoices'?findInvoice(db,record,location.hash.split('/')[3]):db.visits.find(v=>v.id===record);
     const customer=visit&&db.customers.find(c=>c.id===visit.customer);
     action=`<a class="btn btn-outline-primary" href="#${page==='calendar'?'calendar/'+selected:page}">${icon('arrow-left')} ${labels[page]}</a>`;
     if(page==='invoices'&&visit?.invoiceNo){
      if(!location.hash.split('/')[3])history.replaceState(null,'',invoiceLink(visit));
      ({action,view}=invoicePage(visit,action));
     }
     else {
      view=customer?orderDetails(db,visit,customer):empty();
      if(customer)displayedService=serviceSnapshot(db,view);
     }
    }else{
     if(staffPhone())action=todayButton();
     else if(isAdmin())action=calendarFilter(db);
     view=calendar(db);
   }
 }else if(page==='inventory'){
   view=inventoryView(db);
   if(isAdmin()&&stockSection()==='manage')action=`<button class="btn btn-outline-primary" data-stock="new">${icon('plus')} ${tr('New product','新增商品')}</button>`;
 }else if(page==='settings'){
   view=settingsView(db,state);
 }else{
   if(page==='customers'&&filter){
     const c=db.customers.find(x=>x.id===filter);
     if(c&&staffPhone()&&window.fieldManagement&&isAdmin()){
       document.title=c.name+' · X Termite';
       $('#content').innerHTML=fieldProfile(db,c);
       return;
     }
     view=c?profile(db,c):empty();
     action=`<a class="btn btn-outline-primary" href="#customers">${icon('arrow-left')} ${labels.customers}</a>`;
   }else view=table(db);
 }
 const heading=page==='invoices'&&location.hash.split('/')[2]?tr('Invoice details','发票详情'):page==='inventory'&&location.hash.split('/')[1]==='item'?tr('Inventory item','库存商品'):location.hash.split('/')[2]?tr('Service details','服务详情'):page==='customers'&&filter?tr('Customer profile','客户档案'):pageTitle;
 $('#content').innerHTML=staffPhone()&&page==='home'?view:`<div class="heading"><h1>${heading}</h1>${action}</div>${view}`;
 if(page==='personal')$('#tech-license').onsubmit=saveLicense;
 if(page==='personal')accountDialog('change',directory.me,$('#personal-password'));
 if($('#mail-test'))$('#mail-test').onclick=sendMailTest;
 for(const form of document.querySelectorAll('#bank-form,#company-form,#email-form'))form.onsubmit=saveSettings;
 showPhotos();
 const host=$('#mail-host');
 if(host){
  const syncPort=()=>{
   const port=$('#mail-port'),office=host.value==='smtp.office365.com';
   port.options[1].disabled=office;
   if(office)port.value='587';
   jq(port).trigger('change');
  };
  jq(host).on('change',syncPort);
  syncPort();
 }
 enhanceSelects($('#content'));
 syncFilterTags(document.querySelector('#home-invoice-status,#stage-filter'));
 if(page==='inventory')bindStock();
 if($('#search')){search();$('#search').oninput=e=>{query=e.target.value;search()}}
 if($('#range')){
   rangePicker=flatpickr($('#range'),{
    mode:'range',locale:zh?'zh':'default',disableMobile:true,monthSelectorType:'static',
    dateFormat:'Y-m-d',defaultDate:dates,
    onChange:(selected,_,fp)=>{dates=selected.map(d=>fp.formatDate(d,'Y-m-d'));search()}
   });
   $('#reset-filters').onclick=()=>{
    query=filter='';stageFilter=null;dates=[];
    if(page==='tasks'){taskStaff='';sessionStorage.removeItem('xt.taskStaff')}
    render();
   };
 }
 jq('#home-invoice-status,#stage-filter').on('change.portal',e=>{
  const home=e.currentTarget.id==='home-invoice-status';
  const selected=home?homeInvoiceStates:stageFilter;
  const labels=home||page==='invoices'?billingStates:page==='customers'?customerStates:serviceFilterLabels();
  const input=e.target;
  if(input.checked)selected.add(input.value);
  else selected.delete(input.value);
  e.currentTarget.querySelector('button span').textContent=statusFilterText(selected,labels,home);
  syncFilterTags(e.currentTarget);
  if(!home)return search();
  homePages.invoices=1;
  refreshHomeInvoices(e.target.closest('[data-home-list]'),read());
 });
 jq('#filter').on('change.portal',e=>{filter=e.target.value;if(page==='tasks'){taskStaff=filter;sessionStorage.setItem('xt.taskStaff',filter)}queueMicrotask(render)});
 jq('#calendar-staff').on('change.portal',e=>{
   calendarStaff=e.target.value;
   queueMicrotask(render);
 });
 jq('#month,#year').on('change.portal',e=>{
   const start=e.target.id==='month'?e.target.value:e.target.value+selected.slice(4,7)+'-01';
   const {min,max}=calendarBounds(db);
   const first=start<min?min:start>max?max:start;
   const last=plus(plus(first,32).slice(0,8)+'01',-1);
   const day=first.slice(0,8)+selected.slice(-2);
   selected=day>last?last:day;
   history.replaceState(null,'','#calendar/'+selected);
   queueMicrotask(render);
 });
}
$('#content').onclick=e=>{
 const btn=e.target.closest('button');if(!btn)return;
 if(btn.dataset.restoreCustomer)return withBusyButton(btn,()=>archiveCustomer(btn.dataset.restoreCustomer,true));
 if(btn.dataset.archiveCustomer)return withBusyButton(btn,()=>archiveCustomer(btn.dataset.archiveCustomer));
 if(btn.dataset.homePage){
  const section=btn.closest('[data-home-list]'),group=section.dataset.homeList;
  const db=read();
  homePages[group]=Number(btn.dataset.homePage);
  if(group==='invoices')refreshHomeInvoices(section,db);
  else section.outerHTML=serviceTable(db,group);
  const updated=document.querySelector(`[data-home-list="${group}"]`);
  updated.querySelector('[aria-current="page"]')?.focus({preventScroll:true});
  if(updated.getBoundingClientRect().top<document.querySelector('.app-topbar').getBoundingClientRect().bottom)
   window.scrollBy(0,updated.getBoundingClientRect().top-document.querySelector('.app-topbar').getBoundingClientRect().bottom-12);
  return;
 }
 if(btn.dataset.delivery)return phDeliver(btn);
 const {kind,id,customer,day}=btn.dataset;
 if(btn.hasAttribute('data-visit-history'))$('#visit-history')?.scrollIntoView({block:'start'});
 if(btn.dataset.invoiceState)return confirmInvoiceState(btn);
 if(btn.id==='print-inspection'){
  window.open('#visits/pdf/'+location.hash.split('/')[2]+'/inspection','_blank','noopener');
  return;
 }
 if(kind)return withBusyButton(btn,()=>openForm(kind,id,customer,btn.dataset.stage));
 if(day){selected=day;
 if(page==='calendar')history.replaceState(null,'','#calendar/'+selected);
 if(page==='calendar'){render();if(innerWidth<768)document.querySelector('.schedule-group').closest('.card').scrollIntoView({block:'nearest',behavior:'instant'})}else location.hash=staffPhone()?'calendar/'+day:'calendar'}
};
const myAccount=()=>directory.accounts.find(a=>a.id===directory.me);
const isAdmin=()=>myAccount()?.role==='admin';
const accountLabel=tr('Account settings','账号设置');
function licenseForm(){
 return card(tr('Technician license','技师执照'),`<form id="tech-license" class="row g-2 align-items-end">
 <div class="col-sm-8"><label for="license-number" class="form-label">${tr("SA Pest Management Technician's License No.",'南澳虫害管理技师执照号')}</label>
 <input class="form-control" id="license-number" required maxlength="24" value="${esc(directory.technicianLicense||'')}"></div>
 <div class="col-sm-4"><button class="btn btn-secondary w-100">${icon('check')} ${save}</button></div>
 <small role="status" class="col-12">${tr('Used on new quotes and invoices for services assigned to you.','用于指派给你的订单新出的报价单和发票。')}</small></form>`);
}
async function saveLicense(event){
 event.preventDefault();
 const form=event.currentTarget, status=form.querySelector('small'), button=form.querySelector('button');
 const number=form.querySelector('input').value.trim();
 if(!/^[A-Za-z0-9][A-Za-z0-9/-]{0,23}$/.test(number)){
  status.textContent=tr('Use letters, numbers, slashes or hyphens. Start with a letter or number.','请以字母或数字开头，仅使用字母、数字、斜杠或连字符。');return;
 }
 button.disabled=true;
 try{
  await accountRequest('license',{number,id:directory.me});
  directory.technicianLicense=number;
  status.textContent=tr('License saved.','执照号已保存。');
 }catch(e){status.textContent=e.message}finally{button.disabled=false}
}
const changeLabel=tr('Change password','修改密码');
const resetLabel=tr('Reset password','重置密码');
const deleteLabel=tr('Delete account','删除账号');
let passwordChangeRedirecting=false;
let workspaceEpoch=0;
async function accountRequest(action,data){
 const epoch=workspaceEpoch;
 const response=await fetch(action?'/api/accounts/'+action:'/api/directory',{
  cache:'no-store',...(action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
 });
 if(response.status===401)loginExpired();
 let code='';
 if(!response.ok){try{code=(await response.clone().json()).error||''}catch{}}
 if(code==='password_change_required'){
  passwordChangeRedirecting=true;
  location.replace(location.search.includes('field=')?fieldLogin():(zh?'../login-zh.html':'../login.html')+'?change=required');
  throw Error(tr('You must set a new password before continuing.','请先设置新密码后再继续。'));
 }
 if(!response.ok)throw Error(({
  403:action==='change'?tr('Incorrect current password.','当前密码不正确。'):tr('Permission denied.','没有操作权限。'),
  409:tr('Email already in use.','该邮箱已使用。'),
  400:tr('Check the email and required fields.','请检查邮箱和必填项。'),
  502:tr('The temporary password email could not be sent. Please try again.','临时密码邮件发送失败，请稍后重试。'),
  503:code==='mail_not_configured'?tr('The email service is not configured. Ask an administrator to set up mail before using the default password.','邮件服务尚未配置，请管理员先完成邮件设置再使用默认密码。'):
   tr('Could not complete the request.','操作失败，请重试。')
 })[response.status]||tr('Could not complete the request.','操作失败，请重试。'));
 if(!action){
  const next=await response.json();
  if(epoch!==workspaceEpoch)return;
  if((new URLSearchParams(location.search).has('field')&&!next.field)||
     (directory.me&&(next.me!==directory.me||next.field!==directory.field))){
   location.replace(next.field?'/dashboard/?field=1':fieldLogin());
   throw Error(tr('Session changed.','登录状态已变化。'));
  }
  if(window.fieldManagement&&(!next.field||!next.canManage)){
   location.replace('/dashboard/?field=1#home');throw Error('Management access required');
  }
  directory=next;
 }
}
function accountActions(a){
 const button=(op,label,symbol)=>`<button type="button" class="${tableButton}" data-account-op="${op}" data-uid="${esc(a.id)}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
 if(!isAdmin())return '';
 return button('edit',edit,'pencil')+button('reset',resetLabel,'key')+(a.id!==directory.me&&['admin','staff'].includes(a.role)?button('delete',deleteLabel,'trash'):'');
}
function accountDialog(op,id,container){
 if(op==='change'&&(!container||id!==directory.me))return;
 if(op!=='change'&&!isAdmin())return;
 const a=directory.accounts.find(row=>row.id===id)||{};
 const profile=['create','edit'].includes(op);
 const passwordMode=['create','reset'].includes(op);
 const title={create:add.accounts,edit:edit+' · '+labels.accounts,change:changeLabel,reset:resetLabel,delete:deleteLabel}[op];
 const textInput=(k,label,type='text',v='')=>`<div class="col-sm-6"><label class="form-label" for="acc-${k}">${label} <span class="text-danger">*</span></label><input required id="acc-${k}" class="form-control" name="${k}" type="${type}" value="${esc(v)}" autocomplete="off"></div>`;
 const passwordInput=(k,label,autocomplete)=>`<div class="col-12"><label class="form-label" for="acc-${k}">${label} <span class="text-danger">*</span></label>
  <div class="input-group account-password-input"><input required id="acc-${k}" class="form-control" name="${k}" type="password" autocomplete="${autocomplete}" ${k==='current'?'':'minlength="12" maxlength="128"'}>
   <button type="button" class="btn btn-outline-primary account-password-toggle" data-toggle-password="acc-${k}" aria-label="${tr('Show password','显示密码')}" data-show-label="${tr('Show password','显示密码')}" data-hide-label="${tr('Hide password','隐藏密码')}">${icon('eye')}</button></div>
  <div class="text-danger small mt-1 account-field-error" id="acc-${k}-error" role="alert" hidden></div></div>`;
 const targetCard=`<div class="col-12"><dl class="account-target-card mb-0">
 <dt>${tr('Username','用户名')}</dt><dd>${esc(a.name)}</dd>
 <dt>${email}</dt><dd>${esc(a.email)}</dd></dl></div>`;
 let body='';
 if(profile){
  body=avatarPicker(a.avatar,a.role==='admin'&&(a.id==='admin'||a.avatar==='boar'))+textInput('name',nameLabel,'text',a.name)+textInput('email',email,'email',a.email);
  body+=op==='create'?`<div class="col-12"><label class="form-label" for="acc-role">${tr('Role','账号角色')} <span class="text-danger">*</span></label>
   <select required id="acc-role" class="form-select" name="role"><option value="staff" selected>${roles.staff}</option><option value="admin">${roles.admin}</option></select></div>`:
   `<div class="col-12"><div class="text-muted">${role} · ${roles[a.role||'staff']}</div></div>`;
 }else body=targetCard;
 if(op==='delete') body+=`<div class="col-12"><strong>${esc(a.name)} · ${roles[a.role]}</strong><div class="text-break mb-2">${esc(a.email)}</div>${tr('Deleting this account signs the user out immediately. Service history will be kept.','删除后该账号将立即退出且无法再登录，历史服务记录会保留。')}</div>`;
 if(op==='change') body=passwordInput('current',tr('Current password','当前密码'),'current-password')+
  passwordInput('password',tr('New password','新密码'),'new-password')+
  passwordInput('confirm',tr('Confirm password','确认密码'),'new-password');
 if(passwordMode) body+=`<div class="col-12 account-password-mode"><div class="form-check">
   <input class="form-check-input" type="checkbox" id="acc-use-custom">
   <label class="form-check-label fw-semibold" for="acc-use-custom">${tr('Use a custom password','使用自定义密码')}</label></div>
   <div class="form-text mt-1" id="acc-password-hint">${tr('A temporary password will be emailed to this address. The user must change it after signing in.','系统会将临时密码发送到该邮箱，用户登录后必须先设置新密码。')}</div></div>
  <div class="col-12 account-password-panel" id="acc-password-panel" aria-hidden="true"><div class="account-password-panel-inner"><div class="row g-3">
   ${passwordInput('password',tr('New password','新密码'),'new-password')}${passwordInput('confirm',tr('Confirm password','确认密码'),'new-password')}
  </div></div></div>`;
 if(op==='reset') body+=`<div class="col-12 text-muted">${tr('This account will be signed out on all devices.','该账号将在所有设备上退出登录。')}</div>`;
 const host=container||editor;
 host.innerHTML=container?`<form class="card password-layout" novalidate>
  <header class="password-owner">
   <img src="${avatarUrl(a.avatar)}" width="52" height="52" alt="">
   <dl><dt>${tr('Username','用户名')}</dt><dd>${esc(a.name)}</dd></dl>
   <dl><dt>${email}</dt><dd>${esc(a.email)}</dd></dl>
   ${roleBadge(a.role)}
  </header>
  <div class="password-fields">
   <div class="row g-3">${body}</div>
   <div role="alert" class="text-danger mt-2" data-account-error></div>
  </div>
  <aside class="password-guide">
   <h2>${icon('shield-lock')} ${tr('Password requirements','密码要求')}</h2>
   <ul id="password-checks">
    <li>${icon('circle')} ${tr('12 to 128 characters','长度为 12 至 128 个字符')}</li>
    <li>${icon('circle')} ${tr('At least one non-space character','不能全部为空格')}</li>
    <li>${icon('circle')} ${tr('Both new passwords match','两次输入的新密码一致')}</li>
   </ul>
   <p>${tr('Saving signs you out on all devices, including this one. Sign in again with your new password.','保存后，所有设备（包括本机）都会退出登录。请使用新密码重新登录。')}</p>
  </aside>
  <footer><button type="submit" class="btn btn-secondary">${icon('check')} ${tr('Save new password','保存新密码')}</button></footer>
 </form>`:`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" novalidate>
 <div class="modal-header bg-light"><h2 id="editor-title" class="modal-title">${title}</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="${cancel}"></button></div>
 <div class="modal-body"><div class="row g-3">
 ${body}
 </div><div role="alert" class="text-danger mt-2" data-account-error></div></div>
 <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button><button type="submit" class="btn ${op==='delete'?'btn-danger':'btn-secondary'}">${op==='delete'?deleteLabel:save}</button></div></form></div>`;
 const form=host.querySelector('form'),submit=form.querySelector('[type=submit]'),error=form.querySelector('[data-account-error]');
 const modeToggle=form.querySelector('#acc-use-custom'),passwordPanel=form.querySelector('#acc-password-panel'),passwordHint=form.querySelector('#acc-password-hint');
 const newPassword=form.querySelector('#acc-password'),confirmPassword=form.querySelector('#acc-confirm');
 if(op==='change'){
  const checks=form.querySelectorAll('#password-checks li');
  for(const input of [newPassword,confirmPassword])input.setAttribute('aria-describedby','password-checks');
  const updateChecks=()=>{
   const value=newPassword.value;
   const met=[value.length>=12&&value.length<=128,!!value.trim(),!!value&&value===confirmPassword.value];
   checks.forEach((li,i)=>{
    li.classList.toggle('met',met[i]);
    li.querySelector('i').className=met[i]?'ti ti-circle-check-filled':'ti ti-circle';
   });
  };
  form.addEventListener('input',updateChecks);
  updateChecks();
 }
 const fieldError=(key,message)=>{
  const node=form.querySelector(`#acc-${key}-error`),input=form.querySelector(`#acc-${key}`);
  if(!node||!input)return;
  node.textContent=message;node.hidden=!message;
  if(message)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
 };
 const clearFieldErrors=()=>{
  error.textContent='';
  for(const node of form.querySelectorAll('.account-field-error')){node.hidden=true;node.textContent='';}
  for(const input of form.querySelectorAll('[aria-invalid]'))input.removeAttribute('aria-invalid');
 };
 const setCustomMode=(enabled,clear=true)=>{
  if(!modeToggle||!passwordPanel)return;
  modeToggle.checked=enabled;
  passwordPanel.classList.toggle('open',enabled);
  passwordPanel.setAttribute('aria-hidden',enabled?'false':'true');
  for(const input of passwordPanel.querySelectorAll('input')){input.disabled=!enabled;if(!enabled&&clear)input.value='';}
  passwordHint.textContent=enabled?tr('Enter a password from 12 to 128 characters and confirm it.','请输入 12 至 128 个字符的密码并再次确认。'):
   tr('A temporary password will be emailed to this address. The user must change it after signing in.','系统会将临时密码发送到该邮箱，用户登录后必须先设置新密码。');
  if(!enabled){
   for(const button of passwordPanel.querySelectorAll('[data-toggle-password]')){
    const input=passwordPanel.querySelector('#'+button.dataset.togglePassword);
    if(input)input.type='password';
    button.innerHTML=icon('eye');
    button.setAttribute('aria-label',button.dataset.showLabel);
    button.disabled=true;
   }
   fieldError('password','');fieldError('confirm','');
  }else{
   for(const button of passwordPanel.querySelectorAll('[data-toggle-password]'))button.disabled=false;
  }
 };
 if(modeToggle){
  modeToggle.addEventListener('change',()=>setCustomMode(modeToggle.checked));
  setCustomMode(false);
 }
 for(const input of form.querySelectorAll('.account-password-input input')){
  input.addEventListener('input',()=>{fieldError(input.name,'');if(input===newPassword)fieldError('confirm','');});
 }
 for(const button of form.querySelectorAll('[data-toggle-password]')){
  const input=form.querySelector('#'+button.dataset.togglePassword);
  button.onclick=()=>{
   if(!input)return;
   const reveal=input.type==='password';
   input.type=reveal?'text':'password';
   button.innerHTML=icon(reveal?'eye-off':'eye');
   button.setAttribute('aria-label',reveal?button.dataset.hideLabel:button.dataset.showLabel);
  };
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled)return;
  clearFieldErrors();
  const fail=text=>{error.textContent=text};
  if([...form.querySelectorAll('[required]')].some(input=>input.type!=='password'&&!input.disabled&&!input.value.trim()))
   return fail(tr('Check the required fields.','请检查必填项。'));
  const data=Object.fromEntries(new FormData(form));
  const invalidPassword=value=>value.length<12||value.length>128||!value.trim();
  const policyMessage=tr('Password must be 12–128 characters and cannot be all spaces.','密码长度须为 12 至 128 个字符，且不能全部为空格。');
  const mismatchMessage=tr('Passwords do not match.','两次输入的密码不一致。');
  if(op==='change'){
   if(!data.current)return fail(tr('Enter your current password.','请输入当前密码。'));
   if(invalidPassword(data.password||'')){fieldError('password',policyMessage);newPassword.focus();return;}
   if(data.password!==data.confirm){fieldError('confirm',mismatchMessage);confirmPassword.focus();return;}
   delete data.confirm;
  }else if(passwordMode){
   if(modeToggle.checked){
    if(invalidPassword(data.password||'')){fieldError('password',policyMessage);newPassword.focus();return;}
    if(data.password!==data.confirm){fieldError('confirm',mismatchMessage);confirmPassword.focus();return;}
    data.passwordMode='custom';
   }else{
    data.passwordMode='default';delete data.password;delete data.confirm;
   }
  }
  if(id)data.id=id;
  const success=op==='create'
   ?(data.passwordMode==='default'?tr('Account created. Temporary password emailed.','账号已创建，临时密码已发送到邮箱。'):tr('Account created.','账号已创建。'))
   :op==='reset'?(data.passwordMode==='default'?tr('Password reset. Temporary password emailed.','密码已重置，临时密码已发送到邮箱。'):tr('Password reset.','密码已重置。'))
   :tr('Changes saved.','已保存。');
  const originalLabel=submit.textContent;
  submit.disabled=true;
  form.setAttribute('aria-busy','true');
  submit.innerHTML='<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>';
  submit.append(op==='delete'?tr('Deleting…','删除中…'):tr('Saving…','保存中…'));
  try{
   await accountRequest(op,data);
   if((op==='change'||op==='reset')&&id===directory.me){location.replace(staffPhone()?fieldLogin():zh?'../login-zh.html':'../login.html');return}
   if(form.isConnected)closeForm();
   await accountRequest();
   render();notify(success);
  }catch(err){if(form.isConnected)error.textContent=err.message;else notify(err.message)}
  finally{form.removeAttribute("aria-busy");submit.textContent=originalLabel;submit.disabled=false}
 };
 if(container)return;
 modal=new bootstrap.Modal(editor);
 modal.show();
 enhanceSelects(editor);
}
document.addEventListener('click',event=>{
 const b=event.target.closest('[data-account-op]');
 if(b)accountDialog(b.dataset.accountOp,b.dataset.uid||directory.me);
});
jq('#content').on('change','input[data-account]',async e=>{
 const input=e.currentTarget;
 input.disabled=true;
 const finish=portalBusy.begin(input.closest('td'),tr('Saving','保存中'),0);
 try{
  await accountRequest('status',{id:input.dataset.account,active:input.checked?'yes':'no'});
  await accountRequest();render();
 }catch(err){input.checked=!input.checked;input.disabled=false;notify(err.message)}
 finally{finish()}
});

jq('#content').on('change','input[data-module]',async e=>{
 const input=e.currentTarget;
 const switches=[...document.querySelectorAll('input[data-module]')];
 const finish=portalBusy.begin(input.closest('.hp-row'),tr('Saving','保存中'),0);
 switches.forEach(el=>el.disabled=true);
 try{
  await updateSettings('home',{module:input.dataset.module,active:input.checked?'yes':'no'});
  if(input.isConnected){
   const m=settings.modules;
   $('#hp-count').textContent=modules.filter(([id])=>m[id]!==false).length+' / '+modules.length;
   $('#hp-hint').textContent=enquiryHint(m);
   const link=input.closest('.hp-row').querySelector('.hp-link');
   if(link)link.hidden=!input.checked;
  }
  notify(tr('Homepage updated','首页已更新'));
 }catch(err){input.checked=!input.checked;notify(err.message)}
 finally{finish();switches.forEach(el=>el.disabled=false)}
});
const fieldOrigins=new Map();
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');
 if(!a||a.target||e.defaultPrevented)return;
 if(!staffPhone()&&!a.matches('.quote-back')&&!a.hash.startsWith('#visits/inspection/'))return;
 if(a.matches('.quote-back')&&fieldOrigins.has(location.hash)){
  e.preventDefault();history.back();return;
 }
 if(a.hash!==location.hash&&/^#visits\/(inspection|documents|detail)\//.test(a.hash))
  fieldOrigins.set(a.hash,{from:location.hash,y:scrollY});
},true);
function route(event){
 if(location.hash==='#settings')history.replaceState(null,'','#settings/home');
 if(location.hash==='#bank')history.replaceState(null,'','#settings/bank');
 const parts=location.hash.slice(1).split('?')[0].split('/'),name=parts[0]||'home',id=parts[1];
 let target='home';
 if(window.fieldManagement&&!['home','customers','inventory','visits','invoices','notifications','personal'].includes(name))target='forbidden';
 else if(!Object.hasOwn(labels,name))target='notFound';
 else if(!isAdmin()&&['accounts','customers','document','audit-logs','enquiries','inventory','settings','expenses','payments','payroll','finance-overview','finance-reports'].includes(name))target='forbidden';
 else if(!validDashboardRoute(name,parts))target='notFound';
 else target=name;
 if(target==='notFound'||target==='forbidden'){
  if(target!=='calendar')calendarStaff='';
 page=target;
  if(editor.classList.contains('show'))closeForm();
  render();window.scrollTo({top:0,behavior:'instant'});
  return;
 }
 if(event&&location.hash.startsWith('#customers')){
  loadCustomers().then(()=>{if(page==='customers'&&!editor.classList.contains('show'))render()}).catch(err=>notify(err.message));
 }
 const leavingPending=event?.oldURL&&new URL(event.oldURL).hash==='#visits/pending'&&!id;
 const returning=!leavingPending&&page===name&&['tasks','visits','invoices'].includes(name)&&id!=='pending';
 if(!returning){dates=[];stageFilter=null;query=''}
 if(target==='expenses'&&page!=='expenses')resetExpenseFilters();
 if(target==='payroll'&&page!=='payroll')resetPayrollFilters();
 if(target!=='calendar')calendarStaff='';
 page=target;
 if(page==='calendar'&&/^\d{4}-\d{2}-\d{2}$/.test(id)&&Number.isFinite(Date.parse(id))&&iso(new Date(id))===id)selected=id;
 if(editor.classList.contains('show'))closeForm();
 if(page==='visits'&&id&&read().visits.some(v=>v.id===id))history.replaceState(null,'','#visits/detail/'+id);
 if(!returning)filter=page==='tasks'?taskStaff:id==='pending'||page==='customers'?id||'':'';
 const old=event?.oldURL&&new URL(event.oldURL).hash;
 const previous=fieldOrigins.get(old);
 const restore=previous&&previous.from===location.hash;
 if(restore)fieldOrigins.delete(old);
 render();window.scrollTo({top:restore?previous.y:0,behavior:'instant'});

}
async function loadWorkspace(){
 await accountRequest();
 await Promise.all([loadCustomers(),loadServices(),loadLedger(),loadSettings()]);
}
if(document.documentElement.hasAttribute('data-field')){
 window.reloadFieldWorkspace=async mode=>{
  if(!staffPhone()||!directory.canManage||!['1','manage'].includes(mode))throw Error('Invalid workspace');
  ++workspaceEpoch;
  ++customerRequest; ++serviceRequest; ++ledgerSerial; ++settingsRequest;
  customerList=[]; serviceList=[]; ledgerData={inventory:[],movements:[],bills:[]};
  window.fieldManagement=mode==='manage';
  await loadWorkspace();
  history.replaceState(null,'','?field='+mode+'&lang=en#home');
  $('#bar').replaceChildren();
  route();
  window.xtNotifications?.refresh();
 };
}
loadWorkspace().then(()=>{
 window.onhashchange=route;

 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
 route();
 window.finishFieldLaunch?.();
 window.xtNotifications?.init();
}).catch(err=>{
 if(passwordChangeRedirecting)return;
 if(document.documentElement.hasAttribute('data-field'))window.fieldConnectionError();
 else $('#content').textContent=err.message;
 console.error(err);
});
function refreshDirectory(){
 if(document.querySelector('#launch.switching'))return;
 const epoch=workspaceEpoch;
 window.xtNotifications?.refresh({list:page==='notifications'});
 if(document.hidden||page==='settings'||page==='forbidden'||page==='notFound')return;
 Promise.all([accountRequest(),loadCustomers(),loadServices(),loadLedger(),loadSettings()]).then(()=>{
  if(epoch!==workspaceEpoch)return;
  if(editor.classList.contains('show')||!['accounts','customers','home','tasks','visits','calendar','invoices','inventory','expenses','payroll'].includes(page))return;
  if(staffPhone()&&($('#content input:focus,#content select:focus,#content details[open]')||location.hash.includes('/pdf/')))return;
  if(displayedService&&displayedService===serviceSnapshot(read()))return;
  render();
 }).catch(err=>notify(err.message));
}
document.addEventListener('visibilitychange',refreshDirectory);
setInterval(refreshDirectory,60000);
function visitDateMarkers(form,booking){
 const history=tr('Service history','历史服务'),previous=tr('Previous service','前序订单');
 const days=new Set();
 const legend=document.createElement('div');
 legend.className='visit-date-key';
 let parentDay;
 return {
  onOpen(_,__,fp){
   const fields=form.elements;
   const id=fields.bookingType?fields.bookingType.value!=='new'&&fields.parentVisitId.value:booking.parentVisitId;
   const visits=read().visits;
   const parent=id&&visits.find(v=>v.id===id);
   days.clear();
   parentDay=parent?.day;
   if(parent){
    for(const v of visits){
     if(v.customer===parent.customer&&v.id!==booking.id&&stageOf(v)!=='booked')days.add(v.day);
    }
    days.add(parentDay);
    legend.innerHTML=`<span>${history}</span><span>${previous}<b>${esc(fmt(parentDay))}</b></span>`;
    fp.calendarContainer.append(legend);
   }else legend.remove();
   fp.redraw();
  },
  onDayCreate(_,__,fp,cell){
   const key=fp.formatDate(cell.dateObj,'Y-m-d');
   if(!days.has(key))return;
   cell.classList.add('visit-history-day');
   if(key===parentDay)cell.classList.add('visit-parent-day');
   cell.title=key===parentDay?previous:history;
   cell.setAttribute('aria-label',cell.getAttribute('aria-label')+', '+cell.title);
  }
 };
}
function attachPickers(dialog,form,booking){
 const instances=[];
 function position(fp){
   const panel=fp.calendarContainer,rect=fp._input.getBoundingClientRect();
   const height=panel.offsetHeight;
   const below=rect.bottom+6;
   const top=below+height<=innerHeight-6?below:rect.top-height-6;
   Object.assign(panel.style,{
     position:'fixed',left:Math.max(6,Math.min(rect.left,innerWidth-panel.offsetWidth-6))+'px',
     top:Math.max(6,Math.min(top,innerHeight-height-6))+'px',right:'auto'
   });
 }
 for(const input of form.querySelectorAll('input[type=date],input[type=time],input[type=datetime-local]')){
   const type=input.getAttribute('type'),time=type!=='date',onlyTime=type==='time';
   input.dataset.provider=onlyTime?'timepickr':'flatpickr';
   if(onlyTime&&staffPhone()){
     instances.push(fieldClock(input));
     continue;
   }
   input.type='text';
   input.placeholder=onlyTime?tr('HH:mm','时:分'):tr('Select date','选择日期');
   const fp=flatpickr(input,{
     ...(booking&&input.name==='day'?visitDateMarkers(form,booking):{}),
     monthSelectorType:'static',locale:staffPhone()?fieldDateLocale():zh?'zh':'default',disableMobile:true,appendTo:dialog,position,
     noCalendar:onlyTime,enableTime:time,time_24hr:true,altInput:true,
     dateFormat:onlyTime?'H:i':time?'Y-m-d\\TH:i':'Y-m-d',
     altFormat:onlyTime?'H:i':(staffPhone()?tr('d/m/Y','Y/m/d'):tr('d M, Y','Y年m月d日'))+(time?' H:i':''),
     onReady:(_,__,instance)=>{
       if(onlyTime)instance.calendarContainer.querySelectorAll('.flatpickr-time .numInputWrapper').forEach(w=>{
         const up=w.querySelector('.arrowUp'),down=w.querySelector('.arrowDown');
         up.className='arrowDown';down.className='arrowUp';
         up.style.transform=down.style.transform='rotate(180deg)';
         up.style.top='0';down.style.top='50%';
       });
       instance.altInput.setAttribute('aria-label',input.parentElement.querySelector('label').textContent.trim());
     },
     onChange:(_,day)=>{
       if(input.name==='issuedOn'&&day&&form.elements.payBy){
        form.elements.payBy._flatpickr.setDate(plus(day,Number(form.dataset.terms??read().invoiceTerms??7)),false);
       }
     },
   });
   instances.push(fp);
 }
 const align=()=>instances.forEach(fp=>{if(fp.isOpen)position(fp)});
 const body=form.querySelector('.modal-body');
 // Select2 locks its scroll parents while open. Dismiss it before scrolling the form.
 function dismissMenu(e){
   if(e.target.closest('.select2-dropdown,.flatpickr-calendar'))return;
   jq(form).find('.select2-container--open').prev('select').select2('close');
   instances.forEach(fp=>{if(fp.isOpen)fp.close()});
 }
 body.addEventListener('wheel',dismissMenu,{passive:true});
 body.addEventListener('touchmove',dismissMenu,{passive:true});
 body.addEventListener('scroll',align);
 window.addEventListener('resize',align);
 dialog.addEventListener('keydown',escape,true);
 function escape(e){
   if(e.key!=='Escape')return;
   const active=instances.find(fp=>fp.isOpen);
   if(active){e.preventDefault();e.stopPropagation();active.close()}
 }
 return ()=>{
   body.removeEventListener('wheel',dismissMenu);
   body.removeEventListener('touchmove',dismissMenu);
   body.removeEventListener('scroll',align);
   window.removeEventListener('resize',align);
   dialog.removeEventListener('keydown',escape,true);
   instances.forEach(fp=>fp.destroy());
 };
}
let releasePickers;

document.addEventListener('click', async event => {
  const link = event.target.closest('a[href^="../login"]');
  if (!link) return;
  event.preventDefault();
  return withBusyButton(link,async()=>{
  const response = await fetch('/api/logout',{method:'POST', headers:{'Content-Type':'application/json'},body:'{}'});
  if (response.status === 204) location.replace(staffPhone()?fieldLogin():link.href);
  });
});

async function renderEnquiries(selected){
 const root=$('#content');
 document.title=labels.enquiries+' · X Termite';
 root.innerHTML=`<div class="heading"><h1>${labels.enquiries}</h1></div>
 <section class="card"><div class="card-header d-flex flex-wrap gap-2">
 <input type="search" class="form-control w-auto" placeholder="${tr('Search enquiries','搜索留言')}" aria-label="${tr('Search enquiries','搜索留言')}">
 <div class="btn-group ms-auto enquiry-filter">${[tr('All','全部'),tr('Open','待处理'),tr('Handled','已处理')].map((label,i)=>`<button class="btn btn-outline-dark" data-state="${i}">${label}</button>`).join('')}</div></div>
 <div class="card-body" id="enquiry-list" aria-live="polite">…</div></section>`;
 const list=$('#enquiry-list'),search=root.querySelector('input');
 let items,state=0;
 try{items=(await fetchSettings('/api/enquiries')).items}
 catch(err){list.textContent=err.message;return}
 if(!list.isConnected)return;
 function draw(){
  const term=search.value.trim().toLowerCase();
  const rows=items.filter(x=>(!state||x.handled===(state===2))&&
   [x.title,x.phone,x.message,x.email,x.address].join(' ').toLowerCase().includes(term));
  root.querySelectorAll('[data-state]').forEach(b=>b.classList.toggle('active',Number(b.dataset.state)===state));
  list.innerHTML=rows.length?`<div class="table-responsive"><table class="table table-striped align-middle">
   <thead><tr>${[tr('Received','收到时间'),tr('Contact','联系方式'),tr('Enquiry','留言'),tr('Status','状态'),tr('Actions','操作')].map(s=>'<th>'+s+'</th>').join('')}</tr></thead>
   <tbody>${rows.map(x=>{
    const action=(cmd,image,label)=>`<button type="button" data-cmd="${cmd}" class="btn btn-link p-1 text-secondary" title="${label}" aria-label="${label}">${icon(image)}</button>`;
    return `<tr data-eid="${esc(x.id)}" class="${selected===x.id?'table-warning':''}">
     <td>${new Date(x.created).toLocaleString(zh?'zh-CN':'en-AU',{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'})}</td>
     <td class="text-break"><strong>${esc(x.title)}</strong><br><a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>
     ${x.email?`<br><a href="mailto:${esc(x.email)}">${esc(x.email)}</a>`:''}</td>
     <td style="min-width:190px;max-width:480px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(x.message||'—')}${x.address?`<div class="text-muted mt-1">${icon('map-pin')} ${esc(x.address)}</div>`:''}</td>
     <td class="text-nowrap"><span class="text-${x.handled?'success':'warning'}">●</span> ${x.handled?tr('Handled','已处理'):tr('Open','待处理')}
     ${x.delivery==='accepted'?'':`<small class="d-block text-danger">${x.delivery==='failed'?tr('Email failed','邮件失败'):tr('Email pending','邮件待确认')}</small>`}</td>
     <td class="text-nowrap">${action('toggle',x.handled?'arrow-back-up':'circle-check',x.handled?tr('Reopen','改为待处理'):tr('Mark handled','标记已处理'))}
     ${x.customer?`<a class="p-1" title="${tr('View customer','查看客户')}" aria-label="${tr('View customer','查看客户')}" href="#customers/${encodeURIComponent(x.customer)}">${icon('eye')}</a>`:action('create','user-plus',add.customers)}</td></tr>`
   }).join('')}</tbody></table></div>`:tr('No enquiries found.','暂无留言。');
 }
 search.oninput=draw;
 root.querySelectorAll('[data-state]').forEach(b=>b.onclick=()=>{state=Number(b.dataset.state);draw()});
 list.onclick=async e=>{
  const b=e.target.closest('[data-cmd]');
  if(!b)return;
  const x=items.find(v=>v.id===b.closest('tr').dataset.eid);
  if(b.dataset.cmd==='create')return openForm('customers',null,null,'booking',{
   enquiryId:x.id,name:x.title,phone:x.phone,email:x.email,address:x.address,notes:x.message});
  setButtonBusy(b,true);
  try{
   await fetchSettings('/api/enquiries/'+x.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({handled:x.handled?'no':'yes'})});
   x.handled=!x.handled;
   if(list.isConnected)draw();
   window.xtNotifications?.refresh();
  }catch(err){notify(err.message);setButtonBusy(b,false)}
 };
 draw();
 if(selected)list.querySelector('.table-warning')?.scrollIntoView({block:'center'});
}
const orderLocked=v=>['held','cancelled'].includes(v.management);
const orderLabels=()=>({held:tr('On hold','已锁定'),cancelled:tr('Cancelled','已取消'),rescheduled:tr('Rescheduled','已改期')});
function detailOrderBadge(v){
 const name=v.managementActor?.trim();
 if(!v.management||!name)return orderBadge(v);
 const label=orderLabels()[v.management];
 return `<span class="order-flag" data-state="${esc(v.management)}">${esc(tr(label+' by '+name,label+' · '+name))}</span>`;
}
function orderBadge(v){
 return v.management?`<span class="order-flag" data-state="${v.management}">${orderLabels()[v.management]}</span>`:'';
}
function orderMenu(v,detail=false){
 const manage=(isAdmin()||(v.staff===directory.me&&v.management!=='held'))&&!outcomes[v.stage]&&!v.invoiceNo&&!v.pestIssuedAt&&v.management!=='cancelled';
 if(!manage&&!(detail&&quoteControls(v,true)))return '';
 return `<button type="button" class="order-more" ${detail?'data-detail-menu':''} data-order-menu="${esc(v.id)}" aria-label="${tr('Manage service','管理订单')} ${esc(v.code)}" aria-haspopup="dialog">${icon('dots')}</button>`;
}
document.addEventListener('click',event=>{
 const trigger=event.target.closest('[data-order-menu]');
 if(!trigger||document.querySelector('.order-manager'))return;
 const v=serviceList.find(row=>row.id===trigger.dataset.orderMenu);
 const detail=trigger.hasAttribute('data-detail-menu');
 if(!v||!orderMenu(v,detail))return;
 const dialog=document.createElement('dialog');
 dialog.className='order-manager';
 dialog.setAttribute('aria-labelledby','order-dialog-title');
 document.body.append(dialog);
 const actions={
  reschedule:['calendar-time',tr('Reschedule','改期'),tr('Choose a new appointment in Adelaide time.','请按阿德莱德时间选择新预约。')],
  hold:['player-pause',tr('Hold','锁定订单'),tr('Work and signing pause. The appointment stays reserved.','暂停操作和签署，保留预约时段。')],
  resume:['player-play',tr('Resume','解冻订单'),tr('Restore access and continue where you left off.','解除锁定，继续原有流程。')],
  cancel:['circle-x',tr('Cancel service','取消订单'),tr('This cannot be undone. Records and files will be kept.','取消后无法恢复，记录和原件将保留。')]
 };
 const head=title=>`<header><div><small>${esc(v.code)}</small><h2 id="order-dialog-title">${title}</h2></div><button type="button" data-dismiss aria-label="${tr('Close','关闭')}">${icon('x')}</button></header>
 <div class="order-when">${icon('calendar-event')} ${fmt(v.day)} · ${esc(v.time)} · Adelaide</div>`;
 let cleanup,busy=false;
 const available=!orderMenu(v)?[]:v.management==='held'?['resume']:[...(v.stage==='booked'?['reschedule']:[]),'hold','cancel'];
 dialog.innerHTML=head(esc(owner(read(),v)))+available.map(key=>{
  const [glyph,label,hint]=actions[key];
  return `<button type="button" class="order-choice" data-op="${key}">${icon(glyph)}<span>${label}<small>${hint}</small></span>${icon('chevron-right')}</button>`;
 }).join('');
 if(detail){
  dialog.classList.add('ph-service-menu');
  dialog.insertAdjacentHTML('beforeend',quoteControls(v,true));
  const voidAction=dialog.querySelector('[data-quote-void]');
  if(voidAction){
   voidAction.className='order-choice';
   voidAction.innerHTML=`${icon('file-x')}<span>${tr('Void quote','作废报价单')}<small>${tr('Keep the original and request a new signature.','保留原件，重新报价后请客户再次签署。')}</small></span>${icon('chevron-right')}`;
  }
 }
 dialog.oncancel=e=>{if(busy)e.preventDefault()};
 dialog.onclose=()=>{cleanup?.();dialog.remove();trigger.focus({preventScroll:true})};
 dialog.showModal();
 dialog.onclick=e=>{
  if(busy)return;
  if(e.target.closest('[data-dismiss],[data-quote-void],[data-quote-history]'))return dialog.close();
  const op=e.target.closest('[data-op]')?.dataset.op;
  if(!available.includes(op))return;
  const [,label,hint]=actions[op],move=op==='reschedule';
  dialog.innerHTML=head(label)+`<form><div class="modal-body"><p>${hint}</p>
   ${move?`<div class="order-dates"><div><label for="move-day">${tr('New date','新日期')}</label><input class="form-control" id="move-day" name="day" type="date" value="${esc(v.day)}"></div>
   <div><label for="move-time">${tr('New time','新时间')}</label><input class="form-control" id="move-time" name="time" type="time" value="${esc(v.time)}"></div></div><small role="status"></small>`:''}
   <label for="order-reason">${tr('Reason','操作原因')} *</label><textarea class="form-control" id="order-reason" name="reason" rows="3" maxlength="500" required></textarea>
   <div role="alert"></div></div><footer><button type="button" data-dismiss>${tr('Go back','返回')}</button><button type="submit" data-op-confirm="${op}" disabled>${label}</button></footer></form>`;
  const form=dialog.querySelector('form'),f=form.elements,submit=form.querySelector('[type=submit]'),error=form.querySelector('[role=alert]');
  if(move)cleanup=attachPickers(dialog,form,null);
  const validate=()=>{
   submit.disabled=busy||!f.reason.value.trim()||(move&&(!f.day.value||!f.time.value||(v.day===f.day.value&&v.time===f.time.value)));
   if(move)form.querySelector('[role=status]').textContent=serviceList.some(x=>x.id!==v.id&&x.management!=='cancelled'&&x.staff===v.staff&&x.day===f.day.value&&store.period(x.time)===store.period(f.time.value))?tr('This technician already has a booking during this period.','该技术员在此时段已有安排。'):'';
  };
  form.oninput=form.onchange=validate;
  if(!move)f.reason.focus();else dialog.querySelector('[data-dismiss]').focus();
  form.onsubmit=async e=>{
   e.preventDefault();validate();if(submit.disabled)return;
   busy=true;submit.disabled=true;error.textContent='';
   try{
    const res=await fetch('/api/services/'+encodeURIComponent(v.id)+'/manage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(form)),operation:op,confirmed:'yes',revision:v.revision})});
    if(res.status===400&&(await res.json().catch(()=>null))?.error==='adelaide_clock_change'){
     error.textContent=clockChangeMessage();return;
    }
    if(res.status===400){error.textContent=!move?tr("Check the reason.","请检查操作原因。"):tr('Check the reason and choose a valid future time in Adelaide.','请核对原因及阿德莱德未来的有效时间。');return}
    if(res.status!==204&&res.status!==409)throw Error();
    await loadServices();dialog.close();render();
    notify(res.ok?tr('Service updated','订单已更新'):tr('Order changed or unavailable. Check the latest details.','订单已更新或当前不可操作，请核对。'));
   }catch{error.textContent=tr('Update not confirmed. Refresh before trying again.','无法确认操作结果，请先刷新核对。')}
   finally{busy=false;validate()}
  };
 };
});
