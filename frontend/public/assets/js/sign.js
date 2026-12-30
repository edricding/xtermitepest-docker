'use strict';
const $=s=>document.querySelector(s), main=$('main'), modal=$('dialog'), form=$('form');
const token=location.hash.slice(1), t=(en,cn)=>zh?cn:en;
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
document.addEventListener('selectstart',e=>{
 if(!e.target.closest?.('input[type=text]'))e.preventDefault();
});
let zh=false, report, pdf, photos=[], error=false;
async function api(action,values={},binary=false){
 const data=new FormData();
 data.set('token',token);
 for(const [k,v] of Object.entries(values))data.set(k,v);
 const res=await fetch('/api/pdf/remote/'+action,{method:'POST',body:data,credentials:'omit',cache:'no-store'});
 if(res.status===503&&(await res.json().catch(()=>null))?.error==='document_busy')throw Error('document_busy');
 if(!res.ok)throw Error(String(res.status));
 return binary?URL.createObjectURL(await res.blob()):res.json();
}
$('#lang').onclick=()=>{
 zh=!zh;
 document.documentElement.lang=zh?'zh-CN':'en';
 $('#lang').textContent=zh?'English':'中文';
 render();
};
function render(){
 const r=report;
 if(error){
  main.innerHTML='<h1>'+t('Service Quote unavailable','暂时无法打开服务报价单')+'</h1><p>'+t('Try again. If the link has expired or changed, ask your technician for a new one.','请重试。若链接已过期或已更换，请联系技术员获取新链接。')+'</p>';
  return;
 }
 if(!r)return;
 if(r.signed){
  main.innerHTML=`<div class="kicker">${t('Signed • Read only','已签署 · 只读')}</div><h1>${t('Service Quote signed','服务报价单已签署')}</h1>
  <p>${t('Your signature is saved. Keep this link private.','您的签名已保存。请妥善保管此链接。')}</p><br>
  ${pdf?`<a class="primary" href="${pdf}">${t('View signed PDF','查看已签 PDF')} ↗</a> <a download="service-quote.pdf" href="${pdf}">${t('Download','下载')}</a>`:t('Opening PDF…','正在加载 PDF…')}`;
  return;
 }
 const section=(title,text)=>`<section><h2>${title}</h2><p>${esc(text)}</p></section>`;
 main.innerHTML=`<div class="kicker">${t('Awaiting signature','待您签署')}</div>
 <h1>${t('Service Quote','服务报价单')}</h1>
 <div class="muted">${esc(r.code)} · ${new Date(r.day+'T12:00').toLocaleDateString(zh?'zh-CN':'en-AU',{year:'numeric',month:'short',day:'numeric'})} · ${esc(r.time)}</div>
 <section class="summary"><small>${t('Customer','客户')}</small><strong>${esc(r.customer)}</strong><p>${esc(r.place)}</p>
 <div class="row"><div><small>${t('Technician','技术员')}</small>${esc(r.technician)}</div><div><small>${t('Pest type','虫害类型')}</small><b>${esc(r.pest)}</b></div></div></section>
 ${r.quoteNo?`<section><h2>${esc(r.quoteNo)}</h2><p>${t('Quote date','报价日期')} · ${esc(r.quoteDate)}<br>${t('Valid until','有效期至')} · ${esc(r.validUntil)}<br>${esc(r.customerEmail||'')}</p></section>`:`
 ${section(t('Pest issues','虫害问题'),r.diagnosis)}
 ${section(t('Proposed treatment','处理方案'),r.work)}`}
 ${r.photos?`<section><h2>${t('Before treatment','处理前照片')}</h2><div class="photos">${photos.map(src=>`<img alt="${t('Before treatment','处理前照片')}" src="${src}">`).join('')}</div></section>`:''}
 <section><h2>${t('Quote','报价')}</h2>${r.items.map(i=>`<div class="row"><span>${esc(i.description)}<small>${esc(i.qty)} × $${Number(i.unit).toFixed(2)}</small></span><span>$${(i.qty*i.unit).toFixed(2)}</span></div>`).join('')}
 ${Number(r.discount)>0?`<div class="row"><span>${t('Subtotal','小计')}</span><span>$${((Math.round(r.quote*100)+Math.round(r.discount*100))/100).toFixed(2)}</span></div>
 <div class="row"><span style="overflow-wrap:anywhere">${t('Discount','折扣')}<small>${esc(r.discountReason)}</small></span><strong style="white-space:nowrap">−$${esc(r.discount)}</strong></div>`:''}
 <div class="row"><span>${t('Payment method','付款方式')}</span><span>${r.payment==='card'?t('Card (pay on the day)','现场刷卡'):r.payment==='cash'?t('Cash','现金'):t('Bank transfer','银行转账')}</span></div></section>
 <section class="muted">${r.gstNote?esc(r.gstNote)+'<br>':''}${esc(r.company.name)}${r.abn?' · ABN '+esc(r.abn):''}<br>${esc(r.company.phone)} · ${esc(r.company.email)}${r.company.controllerLicense?`<br>${t("SA Pest Controller's License No.",'南澳公司虫害防治执照号')} <strong>${esc(r.company.controllerLicense)}</strong><br>${t("SA Pest Management Technician's License No.",'南澳虫害管理技师执照号')} <strong>${esc(r.company.technicianLicense||t('Not provided','未填写'))}</strong>`:''}</section>
 <section class="quote-notice"><p>${r.termsVersion===2&&r.quoteMode==='remote'?'<strong>'+t('Remote quote','远程报价')+'</strong><br>':''}${esc(r.pricingNotice[Number(zh)])}</p>
 <label class="agree"><input id="price-ack" type="checkbox">${t('I understand how the final price is determined.','我已知晓并理解以上报价说明。')}</label></section>
 <footer><div><span><small>${t('TOTAL · AUD','总计 · 澳元')}</small><strong>$${esc(r.quote)}</strong></span>
 <button class="primary" id="sign" disabled><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 17l1-4L16 2l4 4L9 17l-5 1zM13 5l4 4M3 21h18"/></svg>${t('eSign','电子签署')}</button></div></footer>`;
 $('#price-ack').onchange=e=>{$('#sign').disabled=!e.target.checked};
 $('#sign').onclick=()=>{if($('#price-ack').checked)sign()};
}
async function load(){
 try{
  report=await api('view');
  if(report.signed){render();pdf=await api('pdf',{},true)}
  else photos=await Promise.all(Array.from({length:report.photos},(_,index)=>api('photo',{index},true)));
 }catch{error=true}
 render();
}
function sign(){
 form.innerHTML=`<div class="row"><h2 id="title">${t('Sign Service Quote','签署服务报价单')}</h2><button type="button" id="close" aria-label="${t('Close','关闭')}">✕</button></div>
 <label>${t('Full name','签署人姓名')}<input type="text" maxlength="160" required autocomplete="name"></label>
 <div class="row"><b>${t('Signature','手写签名')}</b><button type="button" id="clear">${t('Clear','清除')}</button></div>
 <canvas width="1080" height="480"></canvas>
 <label class="agree"><input type="checkbox" required>${esc(report.terms[Number(zh)])}</label>
 <p role="alert"></p><button class="primary" type="submit">${t('Confirm signature','确认签署')}</button>`;
 const canvas=$('canvas'),ctx=canvas.getContext('2d'),btn=$('[type=submit]');
 ctx.strokeStyle='#182537';ctx.lineWidth=7;ctx.lineCap='round';
 let pen=null,ink=false;
 function point(e){
  const b=canvas.getBoundingClientRect();
  return [(e.clientX-b.left)*canvas.width/b.width,(e.clientY-b.top)*canvas.height/b.height];
 }
 canvas.onpointerdown=e=>{
  e.preventDefault();
  if(pen!==null)return;
  window.getSelection()?.removeAllRanges();
  pen=e.pointerId;canvas.setPointerCapture(pen);ctx.beginPath();ctx.moveTo(...point(e));
 };
 canvas.onpointermove=e=>{
  if(pen!==e.pointerId)return;
  ctx.lineTo(...point(e));ctx.stroke();ink=true;
 };
 canvas.onlostpointercapture=()=>{pen=null};
 $('#clear').onclick=()=>{ctx.clearRect(0,0,1080,480);ink=false};
 $('#close').onclick=()=>modal.close();
 modal.oncancel=e=>{if(btn.disabled)e.preventDefault()};
 form.onsubmit=async e=>{
  e.preventDefault();
  if(btn.disabled)return;
  const name=$('input[type=text]').value.trim(),warning=$('[role=alert]');
  if(!ink||!name){warning.textContent=t('Enter your name and draw your signature.','请填写姓名并手写签名。');return}
  for(const el of form.elements)el.disabled=true;
  btn.textContent=t('Saving…','正在保存…');
  try{
   const signature=await new Promise(resolve=>canvas.toBlob(resolve));
   await api('sign',{name,signature,agree:'yes',pricingAccepted:'yes',lang:zh?'zh':'en'});
   modal.close();report={signed:true};render();await load();
  }catch(err){
   warning.textContent=err.message==='document_busy'
    ?t('The server is busy. Your signature is still here. Try again in a few seconds.','服务器正忙，签名仍在本页，请稍等几秒再试。')
    :t('Could not confirm. Check your signature or reopen the link to check its status.','未能确认。请检查签名，或重新打开链接查看签署状态。');
   for(const el of form.elements)el.disabled=false;
   btn.textContent=t('Confirm signature','确认签署');
  }
 };
 modal.showModal();
}
load();
