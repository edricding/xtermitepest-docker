const language = document.querySelector('.language');
const destination = language.getAttribute('href');
const sections = [...document.querySelectorAll('main section[id]')];
function updateLanguageLink() {
  const current = sections.filter(section => !section.hidden && section.getBoundingClientRect().top <= 100).pop();
  const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const id = bottom ? 'contact' : current?.id;
  language.href = destination + (id && id !== 'top' ? '#' + id : '');
}
window.addEventListener('scroll', updateLanguageLink, { passive: true });
window.addEventListener('pageshow', updateLanguageLink);
updateLanguageLink();
