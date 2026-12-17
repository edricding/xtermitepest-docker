const language = document.querySelector('.language');
const destination = language.getAttribute('href');
const sections = [...document.querySelectorAll('main section[id]')];
function updateLanguageLink() {
  const current = sections.filter(section => !section.hidden && section.getBoundingClientRect().top <= 100).pop();
  const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const id = bottom ? sections.filter(section=>!section.hidden).pop()?.id : current?.id;
  language.href = destination + (id && id !== 'top' ? '#' + id : '');
}
function applyModules(){
  const {modules}=availabilityStore.read();
  for(const section of sections){
    if(section.id==='availability')continue;
    section.hidden=modules[section.id]===false;
  }
  for(const link of document.querySelectorAll('header nav a[href^="#"]')){
    link.hidden=modules[link.hash.slice(1)]===false;
  }
  for(const link of document.querySelectorAll('main a[href="#contact"],main a[data-contact-fallback]')){
    if(modules.contact===false){
      link.dataset.contactFallback='';
      link.href='tel:'+(availabilityStore.phone||'0433458491');
    }else{
      link.href='#contact';
      delete link.dataset.contactFallback;
    }
  }
  document.querySelector('header a.flex').href=modules.top===false?'#':'#top';
  updateLanguageLink();
}
window.addEventListener('site-settings',applyModules);
window.addEventListener('pageshow',applyModules);
applyModules();
window.addEventListener('scroll', updateLanguageLink, { passive: true });
window.addEventListener('pageshow', updateLanguageLink);
updateLanguageLink();
