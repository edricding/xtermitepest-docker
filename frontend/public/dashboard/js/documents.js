'use strict';
function documentsTitle(){return tr('Documents','服务文档')}
function documentsAction(v){
 return `<a href="#visits/documents/${encodeURIComponent(v.id)}" class="${tableLink}" title="${documentsTitle()}" aria-label="${documentsTitle()} · ${esc(v.code)}"><svg aria-hidden="true" class="ti-file-text-down"
  xmlns="http://www.w3.org/2000/svg"
  width="1em"
  height="1em"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path d="M14 3v4a1 1 0 0 0 1 1h4" />
  <path d="M12.535 21h-5.535c-1.105 0 -2 -.895 -2 -2v-14c0 -1.105 .895 -2 2 -2h7l5 5v4" />
  <path d="M9 9l1 0" />
  <path d="M9 13l6 0" />
  <path d="M9 17h3.535" />
  <path d="M19 16v6" />
  <path d="M22 19l-3 3l-3 -3" />
</svg></a>`;
}
function pdfDeliveryButtons(mobile=false){
 return [['share','share',tr('Share','分享')],['email','mail',tr('Email','邮件')]].map(([action,i,label])=>
  `<button type="button" class="${mobile?'':'border-0 bg-transparent p-1 link-reset fs-20 d-inline-flex align-items-center'}" data-delivery="${action}" aria-label="${label}" title="${label}">${icon(i)}${mobile?' '+label:''}</button>`).join('');
}
function desktopPdfDelivery(v,type){
 const file=type==='invoice'?v.invoicePdf:v.pdfUrl;
 if(!file||staffPhone()||(type==='invoice'?invoiceStatus(v)==='cancelled':!approved(v)))return '';
 return `<div class="d-inline-flex gap-2 d-print-none flex-nowrap" data-doc="${type}" data-service="${esc(v.id)}" data-file="${esc(file)}">
 ${[['share','share',tr('Share','分享')],['email','mail',tr('Email','邮件')]].map(([action,i,label])=>
  `<button type="button" class="btn btn-outline-primary d-inline-flex align-items-center gap-2 text-nowrap" data-delivery="${action}">${icon(i)}${label}</button>`).join('')}</div>`;
}
function serviceDocuments(db,v){
 const headers=[tr('Document','文档'),tr('Reference','编号'),tr('Issue date','出具日期'),tr('Status','状态'),tr('Actions','操作')];
 const rows=[];
 function row(type,name,ref,date,statusCell,file){
  const link=type==='survey'?file:type==='pest'?'/api/services/'+encodeURIComponent(v.id)+'/pest-report?pdf=1':`#visits/pdf/${encodeURIComponent(v.id)}/${type}`+(type==='invoice'?'/'+encodeURIComponent(ref):'');
  const label=tr('View PDF','查看 PDF')+' · '+name;
  rows.push(`<tr><td data-label="${headers[0]}"><strong>${icon('file-type-pdf')} ${name}</strong></td>
   <td data-label="${headers[1]}">${esc(ref)}</td><td data-label="${headers[2]}">${date}</td>${statusCell}
   <td class="text-start justify-content-start"><div class="row-actions text-muted ph-doc-actions d-flex gap-2 align-items-center flex-nowrap" data-doc="${type}" data-service="${esc(v.id)}" data-file="${esc(file||'')}">
   ${type==='pest'?`<button type="button" class="border-0 bg-transparent p-1 link-reset fs-20 d-inline-flex align-items-center" title="${label}" aria-label="${label}" data-delivery="view">${icon('eye')}</button>`:`<a class="p-1 link-reset fs-20 d-inline-flex align-items-center" href="${link}" target="_blank" rel="noopener" title="${label}" aria-label="${label}">${icon('eye')}</a>`}
   ${file?pdfDeliveryButtons():''}</div></td></tr>`);
 }
 const report=v.inspectionReport;
 if(report)row('inspection',inspectionTitle(),report.quoteNo||report.code,new Date(report.created).toLocaleDateString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium'}),`<td data-label="${headers[3]}">${approvalStatus(v)}</td>`,v.pdfUrl);
 if(v.surveyPdf)row('survey',tr('Pest Inspection Report','现场勘测报告'),v.survey.number,fmt(v.survey.date),tableStatus('closed',{closed:tr('Completed','已完成')}),v.surveyPdf);
 for(const bill of invoices(db).filter(b=>b.id===v.id))row('invoice',tr('Invoice','发票'),bill.invoiceNo,fmt(bill.issuedOn),tableStatus(invoiceStatus(bill),billingStates),invoiceStatus(bill)==='cancelled'?'':bill.invoicePdf);
 if(v.pestIssuedAt)row('pest',tr('General Pest Report','一般除虫报告'),'GP-'+v.code,new Date(v.pestIssuedAt).toLocaleDateString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium'}),tableStatus('closed',{closed:tr('Issued','已出具')}),pestPreview(v));
 return `<div class="card records"><div class="card-header d-flex flex-wrap gap-2 align-items-center">
 <h2 class="card-title mb-0">${esc(v.code)}</h2><span class="text-muted">${esc(owner(db,v))}</span>
 <a class="ms-auto" href="#visits/detail/${encodeURIComponent(v.id)}">${tr('Service details','服务详情')} ${icon('arrow-up-right')}</a></div>
 <div class="card-body">${v.pestIssuedAt?'':pestButton(v)}<div class="table-responsive"><table class="table table-nowrap table-hover mb-0">
 <thead class="bg-light-subtle"><tr>${headers.map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>
 ${surveyHistory(v)}${rows.length?'':`<p class="text-center text-muted mt-4">${tr('No documents have been issued for this service.','这次服务尚未出具文档。')}</p>`}</div></div>`;
}

// Signed reports open the immutable archive. Capture a long sheet once at signing.
async function openServicePdf(v,type,capturing=false){
 if(!capturing&&type==='invoice'&&v?.invoicePdf){location.replace(v.invoicePdf);return}
 if(!capturing&&type==='inspection'&&v?.pdfUrl){location.replace(v.pdfUrl);return}
 if(capturing)v={...v,capturing:true};
 const content=$('#content'),hash=location.hash;
 const end=portalBusy.begin($('.page-content'),tr('Preparing PDF','正在生成 PDF'),0);
 const sheet=document.createElement('div');
 try{
  if(type==='invoice'&&v?.invoiceNo){
   if(!capturing||!invoiceReady(v))throw Error(tr('Original PDF unavailable.','原始 PDF 暂不可用。'));
   sheet.innerHTML=invoiceSheet(v);
   const bill=sheet.querySelector('.bill');
   if(!bill)throw Error('Incomplete invoice');
   // Canvas measures proportional digits,
   // so use matching metrics for layout and paint numeric runs as whole words.
   sheet.replaceChildren(bill);
   bill.style.fontVariantNumeric='normal';
   for(const el of bill.querySelectorAll('.bill-due strong,.bill-title b'))el.style.letterSpacing='normal';
  }else if(type==='inspection'&&v?.inspectionReport){
   sheet.innerHTML=inspectionView(v);
   sheet.replaceChildren(sheet.querySelector('.inspection-paper'));
   const sign=sheet.querySelector('#sign-report');
   if(sign)sign.replaceWith(tr('Awaiting signature','待客户签署'));
   if(v.photoSet){
    const photos=await photoData(v.photoSet,'before');
    thumbnails(sheet.querySelector('.photo-list'),photos.before,photoLabels.before);
   }
  }else throw Error('Missing document');
  if(!window.html2pdf)await new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='js/vendor/html2pdf/html2pdf.bundle.min.js';
   script.onload=resolve;
   script.onerror=reject;
   document.head.append(script);
  });
  if(location.hash!==hash)return;
  sheet.style.width='100%';
  Object.assign(sheet.firstElementChild.style,{boxShadow:'none',border:'none',padding:'30px'});
  if(capturing){
   const holder=document.createElement('div');
   Object.assign(holder.style,{position:'fixed',left:'-2000px',top:'0',width:'733px'});
   holder.append(sheet);document.body.append(holder);
  }else content.replaceChildren(sheet);
  await Promise.all([...sheet.querySelectorAll('img')].map(img=>img.decode()));
  // Give viewBox-only logos an explicit raster size.
  for(const img of sheet.querySelectorAll('img[src$=".svg"]')){
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=420;
   canvas.getContext('2d').drawImage(img,0,0,420,420);
   img.src=canvas.toDataURL();
   await img.decode();
  }
  for(const section of sheet.querySelectorAll('.inspection-paper section')){
   Object.assign(section.style,{marginTop:'14px',paddingTop:'14px'});
  }
  const signature=sheet.querySelector('.signed-mark');
  if(signature)Object.assign(signature.style,{maxHeight:'76px',width:'auto',maxWidth:'100%'});
  await document.fonts.ready;
  const title=type==='invoice'?v.invoiceNo:v.code+' - '+inspectionTitle();
  // Capture the whole sheet before choosing page dimensions. Keep long
  // documents within mobile canvas limits and jsPDF's 14,400-point limit.
  const margin=8, innerWidthMm=210-2*margin;
  const worker=html2pdf().set({
   margin, image:{type:'jpeg',quality:.96}, pagebreak:{mode:[]},
   jsPDF:{unit:'mm',format:'a4'}
  }).from(sheet).toContainer();
  const container=await worker.get('container');
  const height=Math.max(container.scrollHeight,1);
  const scale=Math.min(2,30000/height,Math.sqrt(12000000/(height*container.offsetWidth)));
  let qrBox;
  // html2canvas lays out the cloned sheet at desktop width, even on phones.
  const onclone=(doc,root)=>{
   if(!capturing)return;
   const bounds=root.getBoundingClientRect();
   const box=root.querySelector('[data-qr-box]').getBoundingClientRect();
   const size=Math.min(box.width,box.height);
   qrBox=[box.left-bounds.left+(box.width-size)/2,box.top-bounds.top+(box.height-size)/2,size]
    .map(n=>Math.round(n*scale));
  };
  const capture=worker.set({html2canvas:{scale,windowWidth:1200,logging:false,onclone}}).toCanvas();
  const canvas=await capture.get('canvas');
  if(!canvas.width||!canvas.height)throw Error('Empty document');
  if(capturing){
   if(!qrBox?.[2])throw Error(tr('Could not place the QR code.','无法定位二维码。'));
   const blob=await new Promise((resolve,reject)=>canvas.toBlob(file=>file?resolve(file):reject(Error('Empty capture')),'image/jpeg',.97));
   return {blob,qrBox};
  }
  // Allow one pixel for rounding when html2pdf calculates the page boundary.
  const ratio=(canvas.height+1)/canvas.width;
  const width=Math.min(innerWidthMm,5000/ratio);
  const format=[width+2*margin,Math.max(297,width*ratio+2*margin)];
  const pdf=await capture.set({jsPDF:{unit:'mm',format,orientation:'portrait'}}).toPdf().get('pdf');
  if(pdf.getNumberOfPages()!==1)throw Error('Unexpected page split');
  pdf.setProperties({title});
  if(location.hash===hash)location.replace(URL.createObjectURL(pdf.output('blob')));
 }catch(error){
  if(capturing)throw error;
  console.error(error);
  if(location.hash===hash)content.innerHTML=`<div class="alert alert-warning">${tr('Could not prepare this PDF. Check the original document and try again.','无法生成 PDF，请检查原始文档后重试。')}</div>${go('visits',labels.visits)}`;
 }finally{clearImages(sheet);if(capturing)sheet.parentElement?.remove();end()}
}

function pestButton(v){
 if(!approved(v))return '';
 const locked=(!approved(v)||orderLocked(v))&&!v.pestIssuedAt;
 return `<button type="button" ${locked?'disabled':''} class="btn btn-light d-inline-flex gap-2 align-items-center my-2" style="min-height:44px" data-pest-report="${esc(v.id)}">${icon('file-text')} ${tr('General pest report','一般除虫报告')} ${icon('chevron-right')}</button>`;
}
// Keep the existing history entry. A cancelled swipe must not add a route.
function guardFieldReport(frame){
 const origin=location.href, y=scrollY, x=scrollX, nav=window.navigation;
 const index=nav?.currentEntry?.index;
 const stop=new AbortController(), options={capture:true,signal:stop.signal};
 const page=document.documentElement, before=page.style.overscrollBehaviorX;
 const restoration=history.scrollRestoration;
 history.scrollRestoration='manual';
 page.style.overscrollBehaviorX='none';
 const edge=e=>{
  if(e.touches.length!==1||!e.cancelable)return;
  const px=e.touches[0].clientX;
  if((px<=16||px>=innerWidth-16)&&!e.target.closest('input,textarea,select,button,a,canvas'))
   e.preventDefault();
 };
 const touch={...options,passive:false};
 window.addEventListener('touchstart',edge,touch);
 frame.addEventListener('load',()=>{
  const doc=frame.contentDocument;
  if(!doc)return;
  doc.documentElement.style.overscrollBehaviorX='none';
  doc.body.style.overscrollBehaviorX='none';
  doc.addEventListener('touchstart',edge,touch);
 },options);
 let returning=false,finish;
 nav?.addEventListener('navigate',e=>{
  if(e.navigationType==='traverse'&&e.cancelable&&e.destination.url!==origin)e.preventDefault();
 },options);
 // Older WebKit cannot cancel a committed same-document traversal.
 window.addEventListener('popstate',e=>{
  e.stopImmediatePropagation();
  if(location.href===origin){returning=false;return}
  if(returning)return;
  returning=true;
  const delta=index>=0?index-nav.currentEntry.index:1;
  if(delta)history.go(delta);
 },options);
 window.addEventListener('hashchange',e=>{
  e.stopImmediatePropagation();
  if(location.href===origin)finish?.();
 },options);
 return done=>{
  finish=()=>{
   stop.abort();
   history.scrollRestoration=restoration;
   page.style.overscrollBehaviorX=before;
   done();
   scrollTo({top:y,left:x,behavior:'instant'});
  };
  if(!returning)finish();
  else setTimeout(()=>{if(!stop.signal.aborted)finish()},800);
 };
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-pest-report]');
 if(!button||button.disabled||document.querySelector('dialog[data-final-editor]'))return;
 const dialog=document.createElement('dialog'),frame=document.createElement('iframe');
 dialog.style.cssText='padding:0;border:none;width:100%;height:100dvh;max-width:100%;max-height:100dvh;margin:auto;overflow:hidden;box-sizing:border-box;outline:none';
 frame.title=dialog.ariaLabel=tr('General pest report','一般除虫报告');
 frame.style.cssText='display:block;width:100%;height:100%;border:none';
 dialog.dataset.finalEditor='';
 const field=staffPhone(),release=field?guardFieldReport(frame):done=>done();
 frame.src='/dashboard/pest/index.html?v=wizardWhite1&id='+encodeURIComponent(button.dataset.pestReport)+'&lang='+tr('en','zh');
 if(location.pathname.startsWith('/dashboard/')&&typeof window.fieldManagement==='undefined'&&!new URLSearchParams(location.search).has('field')&&innerWidth>=960){
  dialog.className='pest-editor';
  dialog.style.removeProperty('height');dialog.style.removeProperty('width');

 }
 const page=document.documentElement;
 const overflow=page.style.overflow;
 page.style.overflow='hidden';
 dialog.append(frame);document.body.append(dialog);
 const onMessage=e=>{
  if(e.source!==frame.contentWindow||e.origin!==location.origin)return;
  if(e.data==='issued-pest'||e.data==='voided-pest'){
   const row=serviceList.find(v=>v.id===button.dataset.pestReport);
   if(row)row.pestIssuedAt=e.data==='issued-pest'?new Date().toISOString():null;
   if(/^#visits\/(documents|detail)\//.test(location.hash))render();
   return;
  }
  if(e.data==='close-pest')return dialog.close();
 };
 window.addEventListener('message',onMessage);
 dialog.oncancel=e=>{e.preventDefault();if(!field)frame.contentDocument?.getElementById('close')?.click()};
 dialog.onclose=()=>release(()=>{window.removeEventListener('message',onMessage);dialog.remove();page.style.overflow=overflow;button.focus({preventScroll:true})});
 dialog.showModal();
});
