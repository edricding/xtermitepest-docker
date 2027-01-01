'use strict';

async function showHandbook(){
 const root=$('#content');
 document.title=labels.document+' · X Termite';
 root.innerHTML=`<div class="heading"><h1>${labels.document}</h1><span id="guide-release" class="badge bg-dark"></span></div>
  <section id="guide" aria-busy="true"><div class="p-4 text-center" role="status">${tr('Loading guide…','正在加载手册…')}</div></section>`;
 const guide=$('#guide');
 let data;
 try{
  const response=await fetch('/api/document?lang='+(zh?'zh':'en'),{cache:'no-store'});
  if(!guide.isConnected)return;
  if(response.status===401){location.replace('../login.html');return}
  if(response.status===403){guide.textContent=tr('Administrators only.','仅限管理员查看。');return}
  if(!response.ok)throw Error();
  data=await response.json();
  if(!guide.isConnected)return;
 }catch{
  if(!guide.isConnected)return;
  guide.innerHTML=`<div class="alert alert-warning" role="alert">${tr('Could not load the guide.','手册加载失败。')} <button class="btn btn-sm btn-light">${tr('Retry','重试')}</button></div>`;
  guide.querySelector('button').onclick=showHandbook;
  return;
 }finally{guide.setAttribute('aria-busy','false')}
 const chapters=data.chapters;
 const groups=new Map([[0,tr('Getting started','开始使用')],[2,tr('Customers and visits','客户与上门服务')],[8,tr('Billing and stock','开票与库存')],[12,tr('Finance','财务管理')],[16,tr('Settings','系统设置')],[20,tr('Support','问题排查')]]);
 $('#guide-release').textContent=data.version||tr('Development','开发版');
 // Each caption corresponds to a paragraph in the bilingual handbook.
 const paths=[
 ['Sign in|Check the dashboard|Book a visit','首次登录|查看工作台|预约上门','key dashboard calendar-event'],
 ['Create an account|Reset a password|Check permissions','创建账号|重置密码|确认权限','user-plus key shield-check'],
 ['Read the enquiry|Find the customer|Mark as handled','核对留言|关联客户|标记已处理','mail users check'],
 ['Search first|Compare matches|Choose a record','搜索客户|核对重复项|选择档案','search users address-book'],
 ['Read the calendar|Reschedule a visit','查看时段|调整预约','calendar-event clock'],
 ['Book a visit|Find or reassign|Book a follow-up','创建预约|查找与改派|预约跟进','calendar-event search repeat'],
 ['Pest issues|Service Quote|Get approval','虫害问题|服务报价单|客户签字','clipboard-check calculator signature'],
 ['Record results|View PDFs|Share safely','填写结果|查看文件|安全分享','check file-text-down shield-check'],
 ['Create an invoice|Check the balance|Void an invoice','创建发票|核对余额|作废发票','file-invoice calculator ban'],
 ['Record a payment|Record a refund','登记收款|登记退款','cash receipt-refund'],
 ['Add a product|Receive stock','新增商品|补货入库','box plus'],
 ['Trace movements|Check average cost','追溯流水|核对平均成本','history calculator'],
 ['Enter an expense|Correct a record','登记支出|更正记录','receipt pencil'],
 ['Calculate pay|Pay or reverse','计算工资|发放或冲销','calculator cash'],
 ['Read profit|Compare cash flow','查看利润|对照现金流','chart-bar cash'],
 ['Choose a period|Reconcile totals|Check timing','选择期间|核对合计|跨月核对','calendar-event calculator clock'],
 ['Choose a module|Check both sites','选择模块|检查双语官网','settings world'],
 ['Edit company details|Verify contact links','编辑公司资料|验证联系方式','building phone'],
 ['Verify bank details|Check payments','核对银行资料|查询到账','building-bank cash'],
 ['Set up email|Check delivery','设置邮箱|排查收件问题','mail search'],
 ['Filter alerts|Check the server|Restore monitoring','筛选通知|检查服务器|恢复监控','bell server activity'],
 ['Trace a change|Resolve access errors','追查修改|排查访问错误','history shield-check']
 ];
 const shots={0:'home',1:'accounts',3:'customers',5:'visits',10:'inventory',16:'settings'};
 const captions=i=>paths[i]?.[zh?1:0].split('|')||[];
 function reference(i){
  const examples={
   0:tr('New customer → Book service. For a returning customer, start with Book service.','新客户先建档再预约。老客户直接预约，选择已有档案。'),
   2:tr('Check the phone number before creating a record. Mark the enquiry as handled after you follow up.','建档前先查电话。回电或安排下一步后，再标记已处理。'),
   5:tr('Choose Follow-up when booking the next visit. Link the previous job to keep the full history.','再次上门时选择跟进订单，关联前序订单，保留完整记录。'),
   6:tr('Wait for the customer to sign before starting treatment. To change a signed quote, void it before recording an outcome or issuing documents and ask the customer to sign again.','客户签字后才能开始处理。如需更改已签报价，请在记录结果或出单前作废并重新签署。'),
   7:tr('Anyone with the QR code can open the PDF. Check the recipient before sharing.','拿到二维码的人都可以查看 PDF。分享前请核对收件人。'),
   8:tr('An overdue invoice does not return stock. Only restock unused items when voiding.','逾期不会自动回补库存。作废前先确认耗材是否已使用。'),
   12:tr('Keep wages, refunds and inventory purchases out of daily expenses to avoid double counting.','工资、退款、已入库采购分别记账，避免重复计入支出。'),
   13:tr('Reversing a payroll entry does not transfer money back to the bank.','冲销只更正工资记录，不会发起银行退款。'),
   15:tr('Use the same date range for all reports. Correct errors in the original records.','各张报表选用相同日期范围。发现差异，回原始记录更正。'),
   17:tr('After saving, test the phone and email links on the public site.','保存后用手机打开官网，分别测试电话和邮箱链接。'),
   18:tr('Bank details appear on bank transfer invoices only. Cash invoices omit them.','银行转账发票显示收款资料，现金发票不显示。'),
   19:tr('Send a test email and check the internal inbox, including spam.','发送测试邮件后，到内部收件邮箱确认，别漏掉垃圾邮件。'),
   20:tr('A missed check means the monitor has stopped reporting. Verify the site separately.','监控中断表示缺少检测结果。请另外打开官网核实服务状态。')
  };
  const tables={
   4:[[tr('Left dot','左点'),tr('Morning','上午')],[tr('Right dot','右点'),tr('Afternoon','下午')]],
   9:[[tr('Received','已收'),'$100'],[tr('Refund','退款'),'− $30'],[tr('Net receipts','净收款'),'$70']],
   11:[['10 × $8','$80'],['5 × $11','$55'],['$135 ÷ 15',tr('$9 per unit','每罐 $9')]],
   14:[[tr('Invoice in May','5 月开票'),tr('May revenue','5 月收入')],[tr('Paid in June','6 月到账'),tr('June cash flow','6 月现金流')]],
   21:[['403',tr('Check access','检查权限')],['404',tr('Check the link','检查链接')],['500',tr('Retry later','稍后重试')]]
  };
  if(tables[i])return `<table class="guide-example"><caption>${tr('Quick reference','速查表')}</caption><tbody>${tables[i].map(([k,v])=>`<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
  return examples[i]?`<div class="guide-tip">${icon('bulb')}<span>${examples[i]}</span></div>`:'';
 }
 const search=tr('Search by task, topic or error','搜索操作、功能或问题');
 guide.innerHTML=`<div class="row g-3">
  <aside class="col-lg-4 col-xxl-3"><div class="card">
   <div class="card-header d-block"><label class="card-title mb-2" for="guide-query">${tr('Find a topic','查阅手册')}</label>
   <div class="guide-search"><span aria-hidden="true">${icon('search')}</span><input id="guide-query" type="search" class="form-control" placeholder="${search}"></div>
   <small class="d-block text-muted mt-2" role="status" id="guide-count"></small></div>
   <nav id="guide-topics" aria-label="${tr('Contents','目录')}" class="list-group list-group-flush overflow-auto"></nav>
  </div></aside>
  <article id="guide-reader" class="col-lg-8 col-xxl-9"></article></div>`;
 const query=$('#guide-query'),nav=$('#guide-topics'),reader=$('#guide-reader');
 const normalize=s=>s.toLowerCase().replace(/[\s-]+/g,'');
 const number=i=>String(i+1).padStart(2,'0');
 const initial=Number(new URLSearchParams(location.hash.split('?')[1]).get('chapter'))-1;
 let index=Number.isInteger(initial)&&chapters[initial]?initial:0;
 function draw(focus=false){
  const q=normalize(query.value);
  const hits=chapters.map((c,i)=>i).filter(i=>[chapters[i].title,...captions(i),...chapters[i].steps].some(s=>normalize(s).includes(q)));
  if(!hits.includes(index))index=hits[0]??0;
  $('#guide-count').textContent=zh?`找到 ${hits.length} 个章节`:`${hits.length} ${hits.length===1?'topic':'topics'}`;
  nav.innerHTML=hits.map(i=>`${!q&&groups.has(i)?`<div class="bg-light small fw-semibold px-3 py-2">${groups.get(i)}</div>`:''}
   <button type="button" data-topic="${i}" class="list-group-item list-group-item-action d-flex gap-2 text-start ${index===i?'bg-dark text-white':''}" ${index===i?'aria-current="true"':''}><span class="opacity-75">${number(i)}</span>${esc(chapters[i].title)}</button>`).join('');
  if(!hits.length){
   reader.innerHTML=`<div class="card card-body">${tr('No matching topic. Try a shorter term such as “refund”.','没有匹配的章节。试试更短的关键词，例如“退款”。')}<button class="btn btn-light mt-3 align-self-start" data-clear>${tr('Show all topics','查看全部章节')}</button></div>`;
   return;
  }
  const c=chapters[index],pos=hits.indexOf(index);
  const link=(i,dir)=>i===undefined?'':`<button class="btn btn-sm btn-outline-primary text-wrap" data-topic="${i}">${dir<0?'← ':''}${esc(chapters[i].title)}${dir>0?' →':''}</button>`;
  const module=c.route.split('/')[0];
  const name=module==='settings'?settingsPages[c.route.split('/')[1]]:module==='inventory'?stockPages()[c.route.split('/')[1]]:labels[module];
  const titles=captions(index),icons=paths[index]?.[2].split(' ')||[];
  const group=[...groups].reverse().find(([i])=>i<=index)[1];
  const shot=shots[index];
  const illustration=shot?`<figure class="guide-figure">
   <button type="button" data-zoom aria-label="${tr('Enlarge screenshot','放大截图')}"><img src="../assets/images/guide/${shot}-${zh?'zh':'en'}.png" alt="${esc(name)}"></button>
   <figcaption>${icon('photo')} ${esc(name)} · ${tr('Click to enlarge','点击放大')}</figcaption></figure>`:'';
  reader.innerHTML=`<div class="card">
   <div class="guide-body">
   <div class="guide-head"><div><small>${number(index)} / ${chapters.length} &nbsp; · &nbsp; ${group}</small>
    <h2 tabindex="-1">${esc(c.title)}</h2></div>
    <a class="btn btn-secondary" href="#${esc(c.route)}">${esc(name)} ${icon('arrow-up-right')}</a></div>
   <div class="guide-flow">${c.steps.map((_,j)=>`<button type="button" data-jump="${j}">${icon(icons[j]||'check')} ${titles[j]||number(j)}</button>`).join('')}</div>
   ${index===0?illustration:''}
   <div class="guide-layout"><ol>${c.steps.map((s,j)=>`<li class="${q&&normalize(s).includes(q)?'bg-warning-subtle':''}">
    <h3 tabindex="-1"><span>${number(j)}</span>${titles[j]||esc(c.title)}</h3><p>${esc(s)}</p></li>`).join('')}</ol>
   ${index!==0?illustration:''}</div>${reference(index)}</div>
   <div class="card-footer d-flex flex-wrap gap-2 justify-content-between">${link(hits[pos-1],-1)}${link(hits[pos+1],1)}</div></div>`;
  history.replaceState(null,'','#document?chapter='+(index+1));
  const current=nav.querySelector('[aria-current]');
  if(current.offsetTop<nav.scrollTop||current.offsetTop+current.offsetHeight>nav.scrollTop+nav.clientHeight)nav.scrollTop=current.offsetTop-nav.clientHeight/2;
  if(focus){
   reader.querySelector('h2').focus({preventScroll:true});
   reader.scrollIntoView({block:'start',behavior:'instant'});
  }
 }
 query.oninput=()=>draw();
 guide.onclick=e=>{
  const jump=e.target.closest('[data-jump]');
  if(jump){
   const title=reader.querySelectorAll('h3')[jump.dataset.jump];
   title.focus({preventScroll:true});
   title.scrollIntoView({block:'start'});
   return;
  }
  if(e.target.closest('[data-zoom]')){
   const dialog=document.createElement('dialog');
   dialog.className='guide-zoom';
   dialog.innerHTML=`<button class="btn btn-light" aria-label="${tr('Close','关闭')}">${icon('x')}</button>`;
   dialog.append(reader.querySelector('figure img').cloneNode());
   dialog.onclick=()=>dialog.close();
   dialog.onclose=()=>dialog.remove();
   reader.append(dialog);
   dialog.showModal();
   return;
  }
  const button=e.target.closest('[data-topic]');
  if(button){index=Number(button.dataset.topic);draw(true)}
  if(e.target.closest('[data-clear]')){query.value='';draw();query.focus()}
 };
 draw();
}
