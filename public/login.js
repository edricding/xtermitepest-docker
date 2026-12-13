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
  password.value = '';
  form.querySelector('[role=status]').textContent = document.documentElement.lang === 'zh-Hans'
    ? '登录服务暂未开放，您输入的信息未发送。'
    : 'Login is unavailable. Your details were not sent.';
};
form.querySelector('[type=submit]').disabled = false;
