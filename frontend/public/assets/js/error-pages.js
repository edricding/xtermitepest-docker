'use strict';
(() => {
 const messages={
  en:{
   'common.login':'Staff login',
   'common.place':'Adelaide, South Australia',
   '403.docTitle':'Access denied | X Termite & Pest Control',
   '403.eyebrow':'ERROR 403',
   '403.title':'Access denied',
   '403.lead':'You do not have permission to access this page.',
   '403.detail':'This area is restricted to administrators. If you believe this is a mistake, contact your office administrator.',
   '403.back':'Go back',
   '403.dashboard':'Back to dashboard',
   '404.docTitle':'Page not found | X Termite & Pest Control',
   '404.eyebrow':'ERROR 404',
   '404.title':'Page not found',
   '404.lead':'The address may be incorrect, or the page may have moved.',
   '404.detail':'Check the link for typos, or return to the homepage to find what you need.',
   '404.home':'Back to homepage',
   '404.back':'Go back',
   '500.docTitle':'Something went wrong | X Termite & Pest Control',
   '500.eyebrow':'ERROR 500',
   '500.title':'Something went wrong',
   '500.lead':'The service is temporarily unavailable. Please try again shortly.',
   '500.detail':'If the problem continues, please contact our team. You can safely retry or return to the homepage.',
   '500.retry':'Try again',
   '500.home':'Back to homepage',
   'coming.docTitle':'Coming soon | X Termite & Pest Control',
   'coming.eyebrow':'COMING SOON',
   'coming.title':'Something new is on its way',
   'coming.lead':'We are preparing a new part of X Termite.\nIt is not available yet.',
   'coming.detail':'Please check back later. In the meantime, you can return to the homepage or contact our team.',
   'coming.home':'Back to homepage',
   'coming.word':'Soon'
  },
  zh:{
   'common.login':'员工登录',
   'common.place':'澳大利亚南澳州阿德莱德',
   '403.docTitle':'无权访问 | X Termite & Pest Control',
   '403.eyebrow':'错误 403',
   '403.title':'无权访问',
   '403.lead':'您没有权限访问当前页面。',
   '403.detail':'此页面仅向管理员开放。如果您认为这是误判，请联系办公室管理员。',
   '403.back':'返回上一页',
   '403.dashboard':'返回后台',
   '404.docTitle':'页面不存在 | X Termite & Pest Control',
   '404.eyebrow':'错误 404',
   '404.title':'页面不存在',
   '404.lead':'当前地址可能不存在，或页面已经移动。',
   '404.detail':'请检查链接是否输入正确，或返回首页查找所需内容。',
   '404.home':'返回首页',
   '404.back':'返回上一页',
   '500.docTitle':'服务器出现异常 | X Termite & Pest Control',
   '500.eyebrow':'错误 500',
   '500.title':'服务器出现异常',
   '500.lead':'服务暂时不可用，请稍后再试。',
   '500.detail':'如果问题持续，请联系我们的团队。您可以重试，或返回首页。',
   '500.retry':'重试',
   '500.home':'返回首页',
   'coming.docTitle':'即将推出 | X Termite & Pest Control',
   'coming.eyebrow':'即将推出',
   'coming.title':'新的功能正在准备中',
   'coming.lead':'我们正在准备 X Termite 的新功能，目前暂未开放。',
   'coming.detail':'请稍后再来。在此期间，您可以返回首页或联系我们的团队。',
   'coming.home':'返回首页',
   'coming.word':'即将'
  }
 };
 const chinese=()=>document.documentElement.lang.toLowerCase().startsWith('zh');

 function applyStaticLanguage(){
  const page=document.body.dataset.errorPage;
  if(!page)return;
  const zh=new URLSearchParams(location.search).get('lang')==='zh';
  document.documentElement.lang=zh?'zh-Hans':'en-AU';
  const dictionary=messages[zh?'zh':'en'];
  for(const node of document.querySelectorAll('[data-i18n]')){
   const value=dictionary[node.dataset.i18n];
   if(value!==undefined)node.textContent=value;
  }
  document.title=dictionary[page+'.docTitle']||document.title;
  for(const link of document.querySelectorAll('[data-error-href]')){
   const href=zh?link.dataset.hrefZh:link.dataset.hrefEn;
   if(href)link.href=href;
  }
  for(const button of document.querySelectorAll('[data-error-back]')){
   const fallback=zh?button.dataset.fallbackZh:button.dataset.fallbackEn;
   if(fallback)button.dataset.fallback=fallback;
  }
  const language=document.querySelector('[data-error-lang]');
  if(language){
   language.textContent=zh?'English':'中文';
   language.lang=zh?'en':'zh-Hans';
   language.href='/'+(page==='coming'?'coming-soon.html':page+'.html')+(zh?'':'?lang=zh');
  }
 }

 document.addEventListener('click',event=>{
  const retry=event.target.closest('[data-error-retry]');
  if(retry){
   event.preventDefault();
   location.reload();
   return;
  }
  const back=event.target.closest('[data-error-back]');
  if(!back)return;
  event.preventDefault();
  const fallback=back.dataset.fallbackHash||back.dataset.fallback||'/';
  let reference=null;
  try{reference=document.referrer?new URL(document.referrer):null;}catch{}
  const canGoBack=reference&&reference.origin===location.origin&&reference.href!==location.href&&
   !reference.pathname.startsWith('/login');
  if(canGoBack&&history.length>1){history.back();return;}
  if(back.dataset.fallbackHash)location.hash=back.dataset.fallbackHash;
  else location.assign(zhFallback(back,fallback));
 });

 function zhFallback(button,fallback){
  if(button.dataset.fallbackZh&&chinese())return button.dataset.fallbackZh;
  return fallback;
 }

 // Static pages have a body data-error-page; the dashboard has only the inline panel.
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',applyStaticLanguage);
 else applyStaticLanguage();
 window.xtErrorPages={applyStaticLanguage};
})();
