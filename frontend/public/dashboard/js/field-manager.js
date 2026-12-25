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
 const link=(href,i,title,count)=>`<a href="#${href}"><i>${icon(i)}</i><strong>${title}</strong><span>${count}</span>${icon('chevron-right')}</a>`;
 if(page==='home'&&location.hash!=='#home?reports'){
  root.innerHTML=`${phGreeting(today())}<section class="fm">
  <div class="fm-quick"><small>QUICK ACTIONS</small><div>
  <button data-kind="customers">${icon('user-plus')}New customer</button>
  <button data-kind="visits">${icon('calendar-plus')}Book service</button></div></div>
  <h2>Operations</h2><nav>
  ${link('customers','users','Customers',people.filter(c=>!c.archived).length)}
  ${link('inventory','box','Inventory',products.length)}</nav>
  <h2>Company records</h2><nav>
  ${link('visits','clipboard-list','Service records',db.visits.length)}
  ${link('home?reports','file-text','Reports',reports.length)}
  ${link('invoices','file-invoice','Invoices',invoices(db).length)}</nav></section>`;
  return;
 }
 const title=stock?'Inventory':clients?'Customers':'Reports';
 const rows=stock?products:clients?[...people].sort((a,b)=>Number(!!a.archived)-Number(!!b.archived)):reports;
 root.innerHTML=`<section class="fm">${stock||clients?'':`<a class="fm-back" href="#home">${icon('chevron-left')} Admin</a>`}
 <div class="fm-head"><h1>${title}</h1>${stock?'<button data-stock="new">+ New product</button>':clients?'<button data-kind="customers">+ New customer</button>':''}</div>
 <div class="ph-search">${icon('search')}<input type="search" aria-label="Search ${title}" placeholder="${stock?'Product or brand':clients?'Name, phone or address':'Customer, date or service code'}"></div>
 ${clients?'<label><input type="checkbox"> Include archived customers</label>':''}
 <div class="fm-results"></div></section>`;
 const list=root.querySelector('.fm-results'),input=root.querySelector('input'),arch=root.querySelector('[type=checkbox]');
 function show(limit=25){
  const matches=rows.filter(x=>(!clients||!x.archived||arch.checked)&&
   (stock?[x.name,x.brand]:clients?[x.name,x.phone,x.email,x.address]:[owner(db,x),x.day,x.code,x.place]).join(' ').toLowerCase().includes(input.value.trim().toLowerCase()));
  list.innerHTML=matches.slice(0,limit).map(x=>{
   const id=esc(x.id);
   if(stock)return `<article><b>${esc(productLabel(x))}</b><p>${esc(x.qty)} ${esc(x.unit)} · ${money(x.price)} per unit</p>
   <footer><button data-stock="receive" data-id="${id}">Receive stock</button><button data-stock="edit" data-id="${id}">Edit</button><button data-stock="archive" data-id="${id}">Delete</button></footer></article>`;
   if(clients)return `<article class="fm-client">
    <div class="fm-owner"><a href="#customers/${id}"><b>${esc(x.name)}</b> ${icon('chevron-right')}</a>
    ${x.archived?'<span class="fm-archived">Archived</span>':archiveAction(x)}</div>
    <p>${esc(x.phone)}<br>${esc(x.address)}</p>
    <footer><button data-kind="customers" data-id="${id}">${icon('pencil')} Edit</button>
    ${x.archived?`<button data-restore-customer="${id}">${icon('arrow-back-up')} Unarchive</button>`:''}</footer></article>`;
   return `<article><small>${x.finalReview?'FINAL REVIEW':'INITIAL INSPECTION'} · ${esc(x.day)}</small><b>${esc(owner(db,x))}</b><p>${esc(x.code||'')} · ${esc(x.place)}</p><footer>${x.finalReview?`<details><summary>View results</summary><p>${esc(x.result||x.work||'—')}</p><p>${esc(x.plan)}</p></details>`:x.pdfUrl?`<a href="${esc(x.pdfUrl)}" target="_blank" rel="noopener">Open PDF ${icon('external-link')}</a>`:`<a href="#visits/inspection/${id}">View report</a>`}<a href="#visits/detail/${id}">Service details</a></footer></article>`;
  }).join('')||'<p class="text-center py-4">No matching records</p>';
  if(matches.length>limit){
   const more=document.createElement('button');more.textContent='Show more';more.onclick=()=>show(limit+25);list.append(more);
  }
  if(stock)bindStock();
 }
 input.oninput=()=>show();if(arch)arch.onchange=()=>show();show();
}

function fieldSwitcher(){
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
 sheet.onclose=()=>{
  const choice=sheet.returnValue;
  sheet.remove();
  if(choice&&choice!==current)location.assign('?field='+(choice==='Staff'?'1':'manage')+'#home');
 };
 sheet.showModal();
}
