const password = document.querySelector('#password');
const toggle = document.querySelector('.password button');
const show = toggle.getAttribute('aria-label');
toggle.onclick = () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? toggle.dataset.hide : show);
};
const form = document.querySelector('form');
const submit = form.querySelector('[type=submit]');
submit.disabled = false;
form.onsubmit = async event => {
  event.preventDefault();
  submit.disabled = true;
  try {
    const response = await fetch('/api/login', {
      method: 'POST', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({email:document.querySelector('#email').value.trim(),password:password.value})
    });
    if (response.status !== 204) throw new Error();
    form.reset();
    location.replace('/dashboard/?lang=' + (document.documentElement.lang.startsWith('zh')?'zh':'en'));
  } catch {
    alert(document.documentElement.lang.startsWith('zh')?'登录失败，请检查账号和密码后重试。':'Sign-in failed. Check your email and password and try again.');
  } finally { submit.disabled = false; }
};
