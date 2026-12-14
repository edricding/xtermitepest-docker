const password = document.querySelector('#password');
const toggle = document.querySelector('.password button');
const show = toggle.getAttribute('aria-label');
toggle.onclick = () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? toggle.dataset.hide : show);
};
const form = document.querySelector('form');
form.onsubmit = event => {
  event.preventDefault();
  form.reset();
  location.href = 'dashboard/index.html' + (document.documentElement.lang==='zh-Hans'?'?lang=zh':'');
};
form.querySelector('[type=submit]').disabled = false;
