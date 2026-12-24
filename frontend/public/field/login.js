window.mountFieldLaunch();
const form=document.querySelector('form'), title=document.querySelector('h1'), submit=form.querySelector('button');
const first=form.elements.email,second=form.elements.password,alertText=form.querySelector('[role=alert]');
const chinese=new URLSearchParams(location.search).get('lang')==='zh';
const local=(en,cn)=>chinese?cn:en;
let reset=false;
document.documentElement.lang=local('en','zh-Hans');
const language=document.querySelector('#lang');
language.href='?lang='+local('zh','en');
language.textContent=local('中文','EN');
function paint(){
 form.querySelector('.remember').hidden=reset;
 form.querySelector('.remember span').textContent=local('Remember me','保持登录');
 title.textContent=reset?local('Set a new password','设置新密码'):local('Sign in','外勤登录');
 first.previousElementSibling.textContent=reset?local('New password (12–128 characters)','新密码（12 至 128 位）'):local('Email','邮箱');
 second.previousElementSibling.textContent=reset?local('Confirm password','确认新密码'):local('Password','密码');
 submit.textContent=reset?local('Save and continue','保存并继续'):local('Sign in','登录');
}
paint();
const signIn=document.querySelector('#sign-in'),launch=document.querySelector('#launch');
const retry=launch.querySelector('button'),statusText=launch.querySelector('[role=status]'),progress=launch.querySelector('progress');
retry.textContent=local('Try again','重新尝试');
function loading(message){
 signIn.hidden=true;
 launch.hidden=false;
 retry.hidden=true;
 progress.hidden=false;
 progress.setAttribute('aria-label',message);
 statusText.textContent=message;
}
async function openHome(){
 loading(local('Opening XTERMITE…','正在进入外勤版…'));
 // Wait only for the initial contours. The glow continues on slow connections.
 const paths=launch.querySelectorAll('.launch-trace path');
 const strokes=Array.from(paths).flatMap(path=>path.getAnimations?.()||[]);
 if(strokes.length){
  await Promise.race([
   Promise.allSettled(strokes.map(animation=>animation.finished)),
   new Promise(resolve=>setTimeout(resolve,2000))
  ]);
 }
 location.replace('/dashboard/?field=1&lang='+local('en','zh')+'#home');
}
async function checkSession(){
 loading(local('Checking your session…','正在检查登录状态…'));
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('/api/directory',{cache:'no-store',signal:controller.signal});
  if(response.ok){
   const data=await response.json();
   if(data.field===true)return openHome();
   if(data.field!==false)throw Error();
  }else if(response.status!==401&&response.status!==403)throw Error();
  document.documentElement.style.removeProperty('background-color');
  launch.hidden=true;
  signIn.hidden=false;
 }catch{
  progress.hidden=true;
  statusText.textContent=local('Could not check your session. Check your connection and try again.','暂时无法检查登录状态，请检查网络后重试。');
  retry.hidden=false;
 }finally{clearTimeout(timer)}
}
retry.onclick=checkSession;
checkSession();
form.onsubmit=async e=>{
 e.preventDefault();
 if(submit.disabled)return;
 alertText.textContent='';
 if(reset&&first.value!==second.value){alertText.textContent=local('Passwords do not match.','两次密码不一致。');return}
 submit.disabled=true;submit.textContent=local('Please wait…','请稍候…');
 try{
  const response=await fetch(reset?'/api/accounts/complete-reset':'/api/login',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify(reset?{password:first.value,confirm:second.value}:{email:first.value.trim(),password:second.value,mode:'field',remember:String(form.elements.remember.checked)})
  });
  if(!response.ok){
   alertText.textContent=response.status===429?local('Too many attempts. Try again later.','尝试次数过多，请稍后再试。'):reset?local('Choose a different password or sign in again.','请更换密码或重新登录。'):response.status===401?local('Check your email and password.','请检查邮箱和密码。'):local('Sign in unavailable. Try again later.','暂时无法登录，请稍后重试。');
   return;
  }
  if(response.headers.get('X-Password-Change-Required')){
   reset=true;
   for(const input of [first,second]){input.value='';input.type='password';input.autocomplete='new-password';input.minLength=12;input.maxLength=128}
   first.focus();return;
  }
  form.reset();await openHome();
 }catch{alertText.textContent=local('Check your connection and try again.','请检查网络后重试。')}
 finally{submit.disabled=false;paint()}
};
