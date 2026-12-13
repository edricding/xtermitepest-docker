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

// Use a static illustration when the visitor pauses the decorative scene.
const scene = document.querySelector('.login-scene img');
const control = document.querySelector('.login-scene button');
const choice = new URLSearchParams(location.search).get('scene');
const variant = ['spray','van'].includes(choice) ? choice : 'inspect';
const animated = 'login-' + variant + '.svg';
if (variant !== 'inspect') {
  scene.src = animated;
  document.querySelector('.switch').href += '?scene=' + variant;
}
const pauseLabel = control.getAttribute('aria-label');
control.onclick = () => {
  const pause = scene.getAttribute('src') === animated;
  scene.src = pause ? 'contact.svg' : animated;
  control.setAttribute('aria-label', pause
    ? (document.documentElement.lang === 'zh-Hans' ? '播放动画' : 'Play animation')
    : pauseLabel);
  control.querySelector('path').setAttribute('d', pause ? 'M5 2L16 9 5 16Z' : 'M4 3h3v12H4zM11 3h3v12h-3z');
};
