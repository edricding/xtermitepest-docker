'use strict';
function productLabel(x){return [x.brand,x.name].filter(Boolean).join(' · ')}
function stockPages(){
 return {manage:tr('Manage inventory','管理库存'),stats:tr('Inventory statistics','库存统计')};
}
function stockSection(){return location.hash==='#inventory/stats'?'stats':'manage'}
function stockTypes(){
 return {consumable:tr('Consumable','消耗品'),equipment:tr('Equipment','设备'),asset:tr('Fixed asset','固定资产')};
}
function movementTypes(){
 return {receive:tr('Received','采购入库'),adjust:tr('Adjustment','库存调整'),issue:tr('Invoice','开票出库'),reverse:tr('Returned','发票退回'),archive:tr('Removed','删除商品')};
}
function stockMove(db,item,delta,type,visit=null,cost=null){
 const before=item.qty;
 if(!Number.isSafeInteger(delta)||before+delta<0)throw Error(tr('Insufficient stock for ','库存不足：')+item.name);
 const amount=cost??(before?Math.round(item.value*Math.abs(delta)/before):item.cost*Math.abs(delta));
 const value=item.value+Math.sign(delta)*amount;
 if(!Number.isSafeInteger(value)||value<0)throw Error(tr('Check the stock value.','请检查库存金额。'));
 item.qty+=delta;
 item.value=value;
 const actor=db.accounts.find(a=>a.active==='yes'&&a.role==='admin');
 const tech=db.accounts.find(a=>a.id===visit?.staff);
 db.movements.unshift({at:new Date().toISOString(),type,itemId:item.id,brand:item.brand,name:item.name,unit:item.unit,delta,balance:item.qty,
  amount,actorId:actor.id,actor:actor.name,staff:tech?.name,staffId:tech?.id,visitId:visit?.id,code:visit?.code,invoice:visit?.invoiceNo});
}
function reconcileStock(db,old,v){
 const previous=old.paymentState==='cancelled'?[]:old.invoiceItems||[];
 const current=v.paymentState==='cancelled'?[]:v.invoiceItems;
 const ids=new Set([...previous,...current].map(x=>x.stockId).filter(Boolean));
 for(const id of ids){
  const item=db.inventory.find(x=>x.id===id);
  const count=lines=>lines.filter(x=>x.stockId===id).reduce((n,x)=>n+Number(x.qty),0);
  const used=count(previous),change=count(current)-used;
  if(!change)continue;
  if(!item||change>0&&item.archived)throw Error(tr('Remove the discontinued item before issuing.','商品已删除，请先移除该明细。'));
  if(change>0)stockMove(db,item,-change,'issue',v);
  else{
   const net=db.movements.filter(m=>m.visitId===v.id&&m.itemId===id).reduce((n,m)=>n+(m.type==='issue'?m.amount:-m.amount),0);
   item.archived=false;
   stockMove(db,item,-change,'reverse',v,Math.round(net*(-change)/used));
  }
 }
}
function stockTable(headers,rows){
 return `<div class="table-responsive"><table class="table table-striped align-middle mb-0"><thead class="bg-light-subtle"><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead>
 <tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<td data-label="${headers[i]}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <p class="text-muted text-center my-3" id="stock-empty" ${rows.length?'hidden':''}>${tr('No matching records','暂无记录')}</p>`;
}
function inventoryView(db){
 const stats=stockSection()==='stats',items=db.inventory.filter(x=>!x.archived);
 const types=stockTypes(),events=movementTypes(),name=tr('Product','商品'),cost=tr('Cost (AUD)','成本（澳元）');
 const headers=stats?[tr('Date & time','时间'),name,tr('Movement','出入库类型'),tr('Change','变动'),tr('Balance','结存'),tr('Cost per unit','单位成本'),cost,tr('Recorded by','操作人'),technician,tr('Service / invoice','订单 / 发票')]:
 [name,tr('Category','类别'),tr('On hand','库存数量'),tr('Unit','单位'),tr('Avg. cost','平均成本'),tr('Selling price','销售单价'),tr('Value','库存价值'),tr('Actions','操作')];
 const action=(x,op,symbol,title)=>`<button class="${tableButton}" data-stock="${op}" data-id="${x.id}" title="${title}" aria-label="${title}">${icon(symbol)}</button>`;
 const rows=stats?db.movements.map(m=>[
 new Date(m.at).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'short',timeStyle:'short'}),esc(productLabel(m)),events[m.type],
 `<span class="${m.delta<0?'text-danger':'text-success'}">${m.delta>0?'+':''}${m.delta} ${esc(m.unit)}</span>`,m.balance,m.delta?money(Math.round(m.amount/Math.abs(m.delta))):'—',money(m.amount),esc(m.actor),esc(m.staff||'—'),
 m.visitId?`<a class="link-primary" href="#visits/detail/${encodeURIComponent(m.visitId)}">${esc(m.code)}</a><br><a href="#invoices/detail/${encodeURIComponent(m.visitId)}">${esc(m.invoice)}</a>`:'—'
 ]):items.map(x=>[`<strong>${esc(x.name)}</strong>${x.brand?`<small class="d-block text-muted">${esc(x.brand)}</small>`:''}${x.notes?`<span class="visually-hidden"> ${esc(x.notes)}</span>`:''}`,types[x.type],
 `<form class="d-flex gap-1" data-adjust="${x.id}"><input class="form-control" style="width:100px" type="number" min="0" max="9999999" required value="${x.qty}" aria-label="${esc(x.name)}"><button class="btn btn-outline-primary btn-icon" title="${save}" aria-label="${save}">${icon('check')}</button></form>`,
 esc(x.unit),money(x.qty?Math.round(x.value/x.qty):x.cost),money(x.price),money(x.value),
 `<div class="row-actions text-muted">${action(x,'receive','plus',tr('Receive stock','入库'))}${action(x,'edit','pencil',edit)}${action(x,'archive','trash',tr('Delete','删除'))}</div>`]);
 const sum=fn=>db.movements.reduce((n,m)=>n+fn(m),0);
 const metrics=[[tr('Stock value','库存价值'),items.reduce((n,x)=>n+x.value,0)],[tr('Purchases','累计采购'),sum(m=>m.type==='receive'?m.amount:0)],[tr('Net service cost','服务净耗用成本'),sum(m=>m.type==='issue'?m.amount:m.type==='reverse'?-m.amount:0)],[tr('Net adjustments','净调整金额'),sum(m=>['archive','adjust'].includes(m.type)?Math.sign(m.delta)*m.amount:0)]];
 const search=`<input id="stock-search" type="search" class="form-control w-auto mw-100" placeholder="${tr('Search records','搜索记录')}" aria-label="${tr('Search records','搜索记录')}">`;
 return (stats?`<div class="row">${metrics.map(([title,n])=>`<div class="col-sm-6 col-xl-3"><div class="card"><div class="card-body">${title}<h3 class="mt-2 mb-0">${money(n)}</h3></div></div></div>`).join('')}</div>`:'')+
 card(stats?tr('Stock movements','库存流水'):tr('Products','库存商品'),stockTable(headers,rows),search);
}
function saveStock(db){
 try{localStorage.setItem(key,JSON.stringify(db))}
 catch{notify(tr('Browser storage is full.','浏览器存储空间已满。'));return false}
 render();notify(tr('Saved locally','已保存到本机'));return true;
}
function bindStock(db){
 $('#stock-search').oninput=e=>{
  let count=0;
  for(const row of document.querySelectorAll('#content tbody tr')){
   row.hidden=!row.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase());
   if(!row.hidden)count++;
  }
  $('#stock-empty').hidden=!!count;
 };
 for(const form of document.querySelectorAll('[data-adjust]'))form.onsubmit=e=>{
  e.preventDefault();
  const latest=read(),item=latest.inventory.find(x=>x.id===form.dataset.adjust);
  if(!item||item.archived||item.qty!==db.inventory.find(x=>x.id===item.id).qty){render();return notify(tr('Stock changed. Check the quantity.','库存已变化，请重新确认数量。'))}
  const delta=form.querySelector('input').valueAsNumber-item.qty;
  if(!delta)return;
  try{stockMove(latest,item,delta,'adjust');saveStock(latest)}catch(err){notify(err.message)}
 };
 for(const button of document.querySelectorAll('[data-stock]'))button.onclick=()=>stockDialog(button.dataset.stock,button.dataset.id);
}
function stockDialog(op,id){
 const db=read(),x=db.inventory.find(x=>x.id===id);
 const titles={new:tr('New product','新增商品'),receive:tr('Receive stock','采购入库'),edit:tr('Edit product','编辑商品'),archive:tr('Delete product','删除商品')};
 const input=(k,label,value='',number=false,min=0)=>`<div class="col-sm-6"><label class="form-label" for="stock-${k}">${label} *</label><input class="form-control" id="stock-${k}" name="${k}" required value="${esc(value)}" ${number?`type="number" min="${min}" max="9999999" step="${k==='qty'?1:0.01}"`:'maxlength="100"'}></div>`;
 const product=op==='new'||op==='edit';
 const remove=op==='archive';
 const fields=(product?input('name',tr('Product name','商品名称'),x?.name)+
 `<div class="col-sm-6"><label class="form-label" for="stock-brand">${tr('Brand (optional)','品牌（选填）')}</label><input class="form-control" id="stock-brand" name="brand" maxlength="100" value="${esc(x?.brand)}"></div>`+
 `<div class="col-sm-6"><label class="form-label" for="stock-type">${tr('Category','类别')} *</label><select class="form-select" name="type" id="stock-type" ${x?'disabled':''}>${options(stockTypes(),x?.type)}</select></div>`+
 (x?'':input('unit',tr('Unit (e.g. bag, can)','单位（如袋、罐、台）')))+input('price',tr('Selling price per unit (AUD)','销售单价（澳元）'),x?x.price/100:'',true):'')+
 (op==='receive'||op==='new'?input('qty',tr('Quantity','数量'),1,true,op==='new'?0:1)+input('cost',tr('Purchase price per unit (AUD)','采购单价（澳元）'),x?x.cost/100:'',true):'')+
 (product?`<div class="col-12"><label class="form-label" for="stock-notes">${tr('Description / notes (optional)','描述备注（选填）')}</label><textarea class="form-control" id="stock-notes" name="notes" maxlength="2000" rows="3">${esc(x?.notes)}</textarea></div>`:'');
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content" novalidate>
 <div class="modal-header bg-light"><h2 id="editor-title" class="modal-title">${titles[op]}</h2><button type="button" data-bs-dismiss="modal" class="btn-close" aria-label="${cancel}"></button></div>
 <div class="modal-body">${x?`<p>${esc(productLabel(x))} · ${x.qty} ${esc(x.unit)}</p>`:''}
 ${remove?tr('Remove this product and write off remaining stock? Its history will be kept.','删除此商品并核销剩余库存？历史流水会保留。'):`<div class="row g-3">${fields}</div>`}
 <div class="text-danger mt-2" role="alert"></div></div>
 <div class="modal-footer gap-2"><button type="button" class="btn btn-outline-primary" data-bs-dismiss="modal">${cancel}</button><button class="btn ${remove?'btn-danger':'btn-secondary'}">${remove?tr('Delete','删除'):save}</button></div></form></div>`;
 const form=editor.querySelector('form');
 modal=new bootstrap.Modal(editor);modal.show();enhanceSelects(editor);
 form.onsubmit=e=>{
  e.preventDefault();form.classList.add('was-validated');
  const v=Object.fromEntries([...new FormData(form)].map(([k,value])=>[k,value.trim()]));
  const fail=text=>form.querySelector('[role=alert]').textContent=text;
  if(!form.checkValidity()||[...form.querySelectorAll('[required]')].some(el=>!el.value.trim()))return fail(tr('Check the required fields.','请检查必填项。'));
  const latest=read();
  const item=id?latest.inventory.find(i=>i.id===id):{id:Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-'),qty:0,value:0,type:v.type,unit:v.unit};
  if(id&&(!item||JSON.stringify(x)!==JSON.stringify(item)))return fail(tr('Stock changed. Reopen this form.','库存已变化，请重新打开表单。'));
  if(product){
   if(latest.inventory.some(i=>!i.archived&&i.id!==id&&i.name.toLowerCase()===v.name.toLowerCase()&&(i.brand||'').toLowerCase()===v.brand.toLowerCase()))return fail(tr('Product already exists. Use Receive stock.','商品已存在，请使用入库功能。'));
   item.name=v.name;item.brand=v.brand;item.notes=v.notes;item.price=Math.round(v.price*100);
  }
  if(!id)latest.inventory.push(item);
  try{
   if(remove){stockMove(latest,item,-item.qty,'archive');item.archived=true}
   if(v.qty){item.cost=Math.round(v.cost*100);stockMove(latest,item,+v.qty,'receive',item.cost*v.qty)}
   if(saveStock(latest))closeForm();
  }catch(err){fail(err.message)}
 };
}
