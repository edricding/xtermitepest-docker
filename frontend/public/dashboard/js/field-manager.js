'use strict';
function fieldManager(db){
 const root=$('#content'),people=db.customers,products=db.inventory.filter(x=>!x.archived);
 const reports=recent(db).flatMap(v=>{
  const items=[];
  if(v.pdfUrl||v.inspectionReport)items.push(v);
  if(outcomes[v.stage]||v.done==='yes')items.push({...v,finalReview:true});
  return items;
 });
 const stock=page==='inventory',clients=page==='customers';
 const archived=people.filter(c=>c.archived).length;
 const link=(href,i,title,count)=>`<a href="#${href}"><i>${icon(i)}</i><strong>${title}</strong><span>${count}</span>${icon('chevron-right')}</a>`;
 if(page==='home'&&location.hash!=='#home?reports'){
  const day=today(),jobs=db.visits.filter(v=>v.day===day).length;
  const unpaid=invoices(db).filter(v=>['open','overdue'].includes(invoiceStatus(v))).length;
  root.innerHTML=`${phGreeting(day)}<section class="fm fm-hub">
  <div class="fm-quick"><div class="fm-totals">
   <a href="#visits"><strong>${jobs}</strong>Today’s jobs</a>
   <a href="#visits/pending"><strong>${pending(db).length}</strong>Follow-ups</a>
   <a href="#invoices"><strong>${unpaid}</strong>Unpaid</a>
  </div><div>
  <button data-kind="customers">${icon('user-plus')}New customer</button>
  <button data-kind="visits">${icon('calendar-plus')}Book service</button></div></div>
  <h2>Operations</h2><nav class="fm-pair">
  ${link('customers','users','Customers',people.length-archived)}
  ${link('inventory','box','Inventory',products.length)}</nav>
  <h2>Company records</h2><nav>
  ${link('visits','clipboard-list','Service records',db.visits.length)}
  ${link('home?reports','file-text','Reports',reports.length)}
  ${link('invoices','file-invoice','Invoices',invoices(db).length)}</nav></section>`;
  for(const entry of root.querySelectorAll('.fm-totals a')){
   entry.onclick=()=>{
    const key=entry.hash.slice(1);
    const date=key==='visits'?day:'';
    phoneFilters.set(key,{q:'',from:date,to:date,states:key==='invoices'?['open','overdue']:[],limit:20});
   };
  }
  return;
 }
 const title=stock?'Inventory':clients?'Customers':'Reports';
 const needsStock=x=>Number(x.qty)===0||(x.lowStockThreshold!=null&&Number(x.qty)<=Number(x.lowStockThreshold));
 const rows=stock?products:clients?[...people].sort((a,b)=>Number(!!a.archived)-Number(!!b.archived)):reports;
 root.innerHTML=`<section class="fm">${stock||clients?'':`<a class="fm-back" href="#home">${icon('chevron-left')} Admin</a>`}
 <div class="fm-head"><h1>${title}</h1>${stock?'<button data-stock="new">+ New product</button>':clients?'<button data-kind="customers">+ New customer</button>':''}</div>
 <div class="ph-search">${icon('search')}<input type="search" aria-label="Search ${title}" placeholder="${stock?'Product or brand':clients?'Name, phone or address':'Customer, date or service code'}"></div>
 ${clients?`<div class="fm-stock-tabs"><button aria-pressed="true">Active <span>${people.length-archived}</span></button><button aria-pressed="false">Archived <span>${archived}</span></button></div>`:''}
 ${stock?`<div class="fm-stock-tabs"><button aria-pressed="true">All products <span>${products.length}</span></button><button aria-pressed="false">Low stock <span>${products.filter(needsStock).length}</span></button></div>`:''}
 <div class="fm-results"></div></section>`;
 const list=root.querySelector('.fm-results'),input=root.querySelector('input');
 let secondaryTab=false;
 const tabs=root.querySelectorAll('.fm-stock-tabs button');
 tabs.forEach((tab,index)=>tab.onclick=()=>{
  secondaryTab=index===1;
  tabs.forEach(el=>el.setAttribute('aria-pressed',String(el===tab)));
  show();
 });
 if(clients)list.onclick=e=>{
  const more=e.target.closest('[data-client-menu]');
  if(!more)return;
  const client=people.find(c=>String(c.id)===more.dataset.clientMenu);
  const sheet=document.createElement('dialog');
  sheet.className='fm-switch fm-product-sheet';
  sheet.setAttribute('aria-labelledby','client-title');
  sheet.innerHTML=`<form method="dialog"><header><h2 id="client-title">${esc(client.name)}</h2><button value="" aria-label="Close">${icon('x')}</button></header>
  <button value="edit">${icon('pencil')} Edit customer</button>
  <button value="${client.archived?'restore':'archive'}">${icon(client.archived?'arrow-back-up':'archive')} ${client.archived?'Unarchive':'Archive customer'}</button></form>`;
  sheet.onclick=event=>{if(event.target===sheet)sheet.close()};
  sheet.onclose=()=>{
   sheet.remove();
   if(sheet.returnValue==='edit')openForm('customers',client.id);
   else if(sheet.returnValue)archiveCustomer(client.id,!!client.archived);
  };
  document.body.append(sheet);sheet.showModal();
 };
 if(stock)list.onclick=e=>{
  const more=e.target.closest('[data-more]');
  if(!more)return;
  const item=products.find(x=>String(x.id)===more.dataset.more);
  const dialog=document.createElement('dialog');
  dialog.className='fm-switch fm-product-sheet';
  dialog.setAttribute('aria-labelledby','product-title');
  dialog.innerHTML=`<form method="dialog"><header><h2 id="product-title">${esc(productLabel(item))}</h2><button value="" aria-label="Close">${icon('x')}</button></header>
   <button value="edit">${icon('pencil')} Edit product</button>
   <button value="archive">${icon('trash')} Delete product</button></form>`;
  dialog.onclick=event=>{if(event.target===dialog)dialog.close()};
  dialog.onclose=()=>{
   dialog.remove();
   if(dialog.returnValue)stockDialog(dialog.returnValue,item.id);
  };
  document.body.append(dialog);dialog.showModal();
 };
 function show(limit=25){
  const matches=rows.filter(x=>(clients?Boolean(x.archived)===secondaryTab:!secondaryTab||needsStock(x))&&
   (stock?[x.name,x.brand]:clients?[x.name,x.phone,x.email,x.address]:[owner(db,x),x.day,x.code,x.place]).join(' ').toLowerCase().includes(input.value.trim().toLowerCase()));
  list.innerHTML=matches.slice(0,limit).map(x=>{
   const id=esc(x.id);
   if(stock)return `<article class="fm-item">
    <div class="fm-product"><span>${icon('box')}</span>
    <div><b>${esc(x.name)}</b><div>${esc([x.brand,stockTypes()[x.type]].filter(Boolean).join(' · '))}</div></div>
    <button type="button" data-more="${id}" aria-label="More actions for ${esc(x.name)}" aria-haspopup="dialog">${icon('dots')}</button></div>
    <div class="fm-balance">
     <div><span>On hand</span><strong>${esc(x.qty)} <em>${esc(x.unit)}</em></strong></div>
     <div><span>Unit price</span><strong>${money(x.price)}</strong></div>
     <button data-stock="receive" data-id="${id}">${icon('plus')} Receive stock</button>
    </div>
    ${needsStock(x)?`<div class="fm-low">${x.qty?'Low stock':'Out of stock'}${x.lowStockThreshold!=null?' · Alert at '+esc(x.lowStockThreshold):''}</div>`:''}
   </article>`;
   if(clients)return `<article class="fm-client">
    <div class="fm-product"><img src="${avatarUrl(x.avatar)}" width="42" height="42" class="rounded-circle" alt="">
    <div><a href="#customers/${id}"><b>${esc(x.name)}</b> ${icon('chevron-right')}</a>
    <div>${esc(x.phone||'No phone')}</div></div>
    <button data-client-menu="${id}" aria-haspopup="dialog" aria-label="More actions for ${esc(x.name)}">${icon('dots')}</button></div>
    <p>${icon('map-pin')} <span>${esc(x.address||'No address')}</span></p>
    <footer>${x.archived?`<span class="fm-archived">Archived</span><button data-restore-customer="${id}">${icon('arrow-back-up')} Unarchive</button>`:`
    ${dialNumber(x.phone)?`<a href="tel:${esc(dialNumber(x.phone))}">${icon('phone')} Call</a>`:disabledCall()}
    <button data-kind="visits" data-customer="${id}">${icon('calendar-plus')} Book service</button>`}</footer></article>`;
   return `<article><small>${x.finalReview?'VISIT OUTCOME':'SERVICE QUOTE'} · ${esc(x.day)}</small><b>${esc(owner(db,x))}</b><p>${esc(x.code||'')} · ${esc(x.place)}</p>${x.finalReview?pestButton(x):''}<footer>${x.finalReview?`<details><summary>View results</summary><p>${esc(x.result||x.work||'—')}</p><p>${esc(x.plan)}</p></details>`:x.pdfUrl?`<a href="${esc(x.pdfUrl)}" target="_blank" rel="noopener">Open PDF ${icon('external-link')}</a>`:`<a href="#visits/inspection/${id}">View report</a>`}<a href="#visits/detail/${id}">Service details</a></footer></article>`;
  }).join('')||`<p class="text-center py-4">${clients?'No matching customers':!stock?'No matching records':input.value.trim()?'No matching products':secondaryTab?'No low-stock products':'Add your first product to start tracking stock.'}</p>`;
  if(matches.length>limit){
   const more=document.createElement('button');more.textContent='Show more';more.onclick=()=>show(limit+25);list.append(more);
  }
  if(stock)bindStock();
 }
 input.oninput=()=>show();show();
}

function fieldSwitcher(){
 if(directory.canManage!==true)return;
 const current=window.fieldManagement?'Admin':'Staff';
 const sheet=document.createElement('dialog');
 sheet.className='fm-switch';
 sheet.setAttribute('aria-labelledby','fm-switch-title');
 sheet.innerHTML=`<form method="dialog"><header><h2 id="fm-switch-title">Switch workspace</h2>
 <button value="" aria-label="Close">${icon('x')}</button></header>
 ${['Staff','Admin'].map(name=>`<button value="${name}" aria-pressed="${name===current}">
 ${icon(name==='Staff'?'clipboard-check':'users')}${name}${name===current?icon('check'):''}</button>`).join('')}</form>`;
 document.body.append(sheet);
 sheet.onclick=e=>{if(e.target===sheet)sheet.close()};
 sheet.onclose=()=>sheet.remove();
 sheet.querySelector('form').onsubmit=e=>{
  const choice=e.submitter?.value;
  if(!choice||choice===current)return;
  e.preventDefault();
  sheet.close();
  window.switchFieldWorkspace(choice==='Staff'?'1':'manage');
 };
 sheet.showModal();
}
