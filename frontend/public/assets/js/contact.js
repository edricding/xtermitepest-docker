(()=>{
 const trigger=document.querySelector('#open-contact');
 const t=(en,zh)=>document.documentElement.lang.startsWith('zh')?zh:en;
 const box=document.createElement('dialog');
 box.id='enquiry';
 box.setAttribute('aria-labelledby','enquiry-title');
 const fields=[
  ['title',t('What should we call you?','怎么称呼您？'),'text',60,'nickname'],
  ['phone',t('Phone','电话'),'tel',32,'tel'],
  ['email',t('Email','邮箱'),'email',200,'email'],
  ['address',t('Service address','上门地址'),'text',240,'street-address'],
  ['message',t('Message','留言'),'textarea',2000,'off']
 ];
 box.innerHTML=`<button type="button" aria-label="${t('Close','关闭')}" class="dismiss">×</button>
 <span class="section-label">${t('CONTACT US','联系我们')}</span>
 <div class="enquiry-scroll" tabindex="0"><div class="enquiry-content">
 <h2 class="section-title" id="enquiry-title">${document.getElementById('contact-heading').textContent}</h2>
 <form novalidate>${fields.map(([key,label,type,max,auto],i)=>`<label>${label} ${i<2?'<b>*</b>':'<small>'+t('optional','选填')+'</small>'}
 ${i===4?'<textarea rows="3"':'<input type="'+type+'"'} name="${key}" maxlength="${max}" autocomplete="${auto}" aria-describedby="err-${key}" ${i<2?'required':''}>${i===4?'</textarea>':''}
 <em id="err-${key}" aria-live="polite"></em></label>`).join('')}
 <div class="challenge"></div>
 <button disabled class="send">${t('Send message','发送留言')}</button></form>
 <p role="status"></p></div></div>
 `;
 const viewport=box.querySelector('.enquiry-scroll');
 const area=box.querySelector('textarea');
 const wrap=document.createElement('span');
 wrap.className='xt-message-pane';
 area.before(wrap);
 wrap.append(area);
 const syncScroll=window.attachSiteScroll?.(viewport,box,viewport.firstElementChild)||(()=>{});
 const syncMessage=window.attachSiteScroll?.(area,wrap)||(()=>{});
 const shade=document.createElement('div');
 shade.id='enquiry-shade';
 shade.hidden=true;
 document.body.append(shade,box);
 const page=[...document.body.children].filter(el=>el!==shade&&el!==box&&!el.inert);
 shade.onclick=()=>box.close();
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&box.open&&box.contains(document.activeElement))box.close();
 });
 const form=box.querySelector('form'),send=form.querySelector('.send'),note=box.querySelector('p');
 const mount=form.querySelector('.challenge');
 let widget,token='',busy=false,loading=false;
 const hint=t('Complete the verification to send your message.','完成验证后即可发送留言。');
 function validate(all=false){
  let valid=true;
  fields.slice(0,3).forEach(([key],i)=>{
   const el=form.elements[key],v=el.value.trim();
   const ok=i===0?!!v:i===1?/^\+?[0-9 ()-]+$/.test(v)&&/^\d{8,15}$/.test(v.replace(/\D/g,'')):!v||/^[-\w+]+(?:[.][-\w+]+)*@(?:[A-Za-z0-9-]+[.])+[A-Za-z]{2,}$/.test(v);
   if(!ok)valid=false;
   if(all||el.dataset.touched){
    el.setAttribute('aria-invalid',String(!ok));
    el.nextElementSibling.textContent=ok?'':[t('Enter a nickname or title.','请填写称呼。'),t('Enter a valid phone number.','请填写有效电话。'),t('Enter a valid email address.','请填写有效邮箱。')][i];
   }
  });
  send.disabled=busy||!valid||!token;
 }
 form.oninput=()=>validate();
 form.addEventListener('focusout',e=>{e.target.dataset.touched='1';validate()});
 const unavailable=t('Verification unavailable. Reopen this form or call us.','暂时无法验证，请重新打开表单或致电我们。');
 async function load(){
  if(loading||widget!==undefined)return;
  loading=true;
  note.textContent=hint;
  try{
   const r=await fetch('/api/contact');
   if(!r.ok)throw Error();
   const {key}=await r.json();
   if(!window.grecaptcha?.render)await new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    window.xtCaptchaReady=resolve;
    script.src='https://www.google.com/recaptcha/api.js?onload=xtCaptchaReady&render=explicit&hl='+t('en','zh-CN');
    script.onerror=reject;
    document.head.append(script);
    setTimeout(reject,15000);
   });
   widget=grecaptcha.render(mount,{sitekey:key,theme:'dark',size:mount.clientWidth<305?'compact':'normal',
    callback:value=>{token=value;note.textContent='';validate(true)},
    'expired-callback':()=>{token='';note.textContent=hint;validate()},
    'error-callback':()=>{token='';note.textContent=unavailable;validate()}});
  }catch{note.textContent=unavailable}
  finally{loading=false}
 }
 const drafts=new Map();
 let opener=trigger, activeDate='';
 const calendarTrigger=document.querySelector('#availability .visit a');
 function syncEnquiries(){
  const enabled=window.availabilityStore?.config?.modules?.enquiries===true;
  for(const link of [trigger,calendarTrigger]){
   link.hidden=!enabled;
   if(enabled)link.style.removeProperty('display');
   else link.style.setProperty('display','none','important');
  }
  if(!enabled&&box.open)box.close();
 }
 window.addEventListener('site-settings',syncEnquiries);
 syncEnquiries();
 function openEnquiry(e){
  if(e.currentTarget.hidden){e.preventDefault();return;}
  e.preventDefault();
  opener=e.currentTarget;
  activeDate=opener.dataset.enquiryDate||'';
  const text=activeDate?t(
   `Hi, could you visit on ${activeDate} for pest control?\n\nHere’s what I’ve noticed: `,
   `您好，请问${activeDate}可以上门除虫吗？\n\n我发现的情况是：`):'';
  const message=form.elements.message;
  message.value=drafts.get(activeDate)??text;
  message.rows=activeDate?5:3;
  wrap.nextElementSibling.textContent=activeDate?t('Tell us what you’ve seen, where you saw it and when it started.','可以补充一下发现了什么虫、出现在哪里，以及从什么时候开始。'):'';
  wrap.nextElementSibling.className='enquiry-help';
  // Google mounts its challenge under body, outside a modal dialog's top layer.
  shade.hidden=false;
  page.forEach(el=>el.inert=true);
  box.show();
  viewport.scrollTop=0;
  syncScroll();
  syncMessage();
  if(widget!==undefined&&!busy&&!token){grecaptcha.reset(widget);note.textContent=hint}
  if(form.hidden){form.hidden=false;note.textContent=hint}
  load();
 };
 trigger.onclick=openEnquiry;
 calendarTrigger.onclick=openEnquiry;
 box.querySelector('.dismiss').onclick=()=>box.close();
 box.onclose=()=>{
  shade.hidden=true;
  page.forEach(el=>el.inert=false);
  if(!form.hidden)drafts.set(activeDate,form.elements.message.value);
  opener.focus({preventScroll:true});
  if(widget!==undefined&&!busy){grecaptcha.reset(widget);token='';validate()}};
 form.onsubmit=async e=>{
  e.preventDefault();validate(true);
  if(send.disabled)return;
  const data={token};
  fields.forEach(([k])=>data[k]=form.elements[k].value.trim());
  busy=true;validate();form.inert=true;note.textContent=t('Sending…','发送中…');
  try{
   const r=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   if(!r.ok||!(await r.json()).accepted)throw Error();
   form.reset();drafts.clear();form.hidden=true;
   for(const el of form.elements)delete el.dataset.touched;
   note.textContent=data.email?t('Thanks for getting in touch. We’ll reply by phone or email.','留言已发送，我们会通过电话或邮件联系您。'):t('Thanks for getting in touch. We’ll call you back.','留言已发送，我们会通过电话联系您。');
  }catch{note.textContent=t('Could not send. Verify again and retry, or call us.','发送失败，请重新验证后再试，或致电我们。')}
  finally{form.inert=false;busy=false;token='';grecaptcha.reset(widget);validate()}
 };
})();