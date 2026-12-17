const password = document.querySelector('#password');
const email = document.querySelector('#email');
const toggle = document.querySelector('.password button');
const show = toggle.getAttribute('aria-label');
const form = document.querySelector('form');
const submit = form.querySelector('[type=submit]');
const errorBox = document.querySelector('#login-error');
const errorText = document.querySelector('#login-error-text');
const chinese = document.documentElement.lang.startsWith('zh');
const messages = {
  auth: chinese ? '邮箱或密码错误，请重新输入。' : 'Incorrect email or password.',
  network: chinese ? '网络连接失败，请检查网络后重试。' : 'Unable to connect. Check your network and try again.',
  server: chinese ? '服务器暂时无法响应，请稍后重试。' : 'Something went wrong. Please try again later.',
  rate: chinese ? '尝试次数过多，请稍后重试。' : 'Too many attempts. Please try again later.'
};
toggle.onclick = () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? toggle.dataset.hide : show);
};
function clearError() {
  errorBox.hidden = true;
  errorText.textContent = '';
  email.removeAttribute('aria-invalid');
  password.removeAttribute('aria-invalid');
}
function showError(message, invalidCredentials = false) {
  errorText.textContent = message;
  errorBox.hidden = false;
  if (invalidCredentials) {
    email.setAttribute('aria-invalid', 'true');
    password.setAttribute('aria-invalid', 'true');
  } else {
    email.removeAttribute('aria-invalid');
    password.removeAttribute('aria-invalid');
  }
}
email.addEventListener('input', clearError);
password.addEventListener('input', clearError);
submit.disabled = false;
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  form.setAttribute('aria-busy', 'true');
  clearError();
  try {
    let response;
    try {
      response = await fetch('/api/login', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({email:email.value.trim(), password:password.value})
      });
    } catch {
      showError(messages.network);
      return;
    }
    if (response.status === 204) {
      form.reset();
      location.replace('/dashboard/?lang=' + (chinese ? 'zh' : 'en'));
      return;
    }
    if (response.status === 401) showError(messages.auth, true);
    else if (response.status === 429) showError(messages.rate);
    else showError(messages.server);
  } finally {
    form.removeAttribute('aria-busy');
    submit.disabled = false;
  }
};
