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
 title.textContent=reset?local('Set a new password','设置新密码'):local('Field sign in','外勤登录');
 first.previousElementSibling.textContent=reset?local('New password (12–128 characters)','新密码（12 至 128 位）'):local('Email','邮箱');
 second.previousElementSibling.textContent=reset?local('Confirm password','确认新密码'):local('Password','密码');
 submit.textContent=reset?local('Save and continue','保存并继续'):local('Sign in','登录');
}
paint();
fetch('/api/directory',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
 if(data?.field&&!submit.disabled&&!first.value&&!second.value&&!reset)location.replace('/dashboard/?field=1&lang='+local('en','zh')+'#home');
}).catch(()=>{});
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
  form.reset();location.replace('/dashboard/?field=1&lang='+local('en','zh')+'#home');
 }catch{alertText.textContent=local('Check your connection and try again.','请检查网络后重试。')}
 finally{submit.disabled=false;paint()}
};
