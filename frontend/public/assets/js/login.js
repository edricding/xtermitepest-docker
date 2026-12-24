'use strict';
const password = document.querySelector('#password');
const email = document.querySelector('#email');
const form = document.querySelector('.login-box form');
const submit = form.querySelector('[type=submit]');
const errorBox = document.querySelector('#login-error');
const errorText = document.querySelector('#login-error-text');
const chinese = document.documentElement.lang.startsWith('zh');
const messages = {
  auth: chinese ? '邮箱或密码错误，请重新输入。' : 'Incorrect email or password.',
  network: chinese ? '网络连接失败，请检查网络后重试。' : 'Unable to connect. Check your network and try again.',
  server: chinese ? '服务器暂时无法响应，请稍后重试。' : 'Something went wrong. Please try again later.',
  rate: chinese ? '尝试次数过多，请稍后重试。' : 'Too many attempts. Please try again later.',
  policy: chinese ? '密码长度须为 12 至 128 个字符，且不能全部为空格。' : 'Password must be 12–128 characters and cannot be all spaces.',
  mismatch: chinese ? '两次输入的密码不一致。' : 'Passwords do not match.'
};

for (const toggle of document.querySelectorAll('.password button')) {
  const input = document.getElementById(toggle.getAttribute('aria-controls'));
  if (!input) continue;
  const showLabel = toggle.getAttribute('aria-label');
  toggle.dataset.show = showLabel;
  toggle.onclick = () => {
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    toggle.setAttribute('aria-label', reveal ? toggle.dataset.hide : showLabel);
  };
}

function clearError() {
  errorBox.hidden = true;
  errorBox.classList.remove('login-success');
  errorText.textContent = '';
  email.removeAttribute('aria-invalid');
  password.removeAttribute('aria-invalid');
}
function showError(message, invalidCredentials = false) {
  errorText.textContent = message;
  errorBox.hidden = false;
  errorBox.classList.remove('login-success');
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

const dialog = document.querySelector('#password-dialog');
const dialogForm = document.querySelector('#password-dialog-form');
const dialogNew = document.querySelector('#new-password');
const dialogConfirm = document.querySelector('#confirm-new-password');
const dialogNewError = document.querySelector('#new-password-error');
const dialogConfirmError = document.querySelector('#confirm-password-error');
const dialogError = document.querySelector('#password-dialog-error');
const dialogErrorText = document.querySelector('#password-dialog-error-text');
const dialogSubmit = document.querySelector('#password-dialog-submit');
const dialogSignout = document.querySelector('#dialog-signout');

function resetPasswordToggle(input) {
  const toggle = input.closest('.password')?.querySelector('button');
  if (!toggle) return;
  input.type = 'password';
  toggle.setAttribute('aria-label', toggle.dataset.show || toggle.getAttribute('aria-label'));
}
function clearDialogErrors() {
  dialogError.hidden = true;
  dialogErrorText.textContent = '';
  for (const [input, node] of [[dialogNew, dialogNewError], [dialogConfirm, dialogConfirmError]]) {
    node.hidden = true;
    node.textContent = '';
    input.removeAttribute('aria-invalid');
  }
}
function showDialogFieldError(input, node, message) {
  node.textContent = message;
  node.hidden = false;
  input.setAttribute('aria-invalid', 'true');
  input.focus();
}
function showDialogError(message) {
  dialogErrorText.textContent = message;
  dialogError.hidden = false;
}
function openPasswordDialog() {
  if (!dialog || dialog.open) return;
  dialogForm.reset();
  clearDialogErrors();
  resetPasswordToggle(dialogNew);
  resetPasswordToggle(dialogConfirm);
  password.value = '';
  clearError();
  dialog.showModal();
  dialogNew.focus();
}
if (dialog) {
  dialogNew.addEventListener('input', clearDialogErrors);
  dialogConfirm.addEventListener('input', clearDialogErrors);
  dialog.addEventListener('cancel', event => event.preventDefault());
}
if (dialogForm) {
  dialogForm.onsubmit = async event => {
    event.preventDefault();
    if (dialogSubmit.disabled) return;
    clearDialogErrors();
    const next = dialogNew.value;
    if (next.length < 12 || next.length > 128 || !next.trim()) {
      showDialogFieldError(dialogNew, dialogNewError, messages.policy);
      return;
    }
    if (next !== dialogConfirm.value) {
      showDialogFieldError(dialogConfirm, dialogConfirmError, messages.mismatch);
      return;
    }
    dialogSignout.disabled = dialogSubmit.disabled = true;
    try {
      let response;
      try {
        response = await fetch('/api/accounts/complete-reset', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({password: next, confirm: dialogConfirm.value})
        });
      } catch {
        showDialogError(messages.network);
        return;
      }
      if (response.status === 204) {
        showPasswordSuccess();
        return;
      }
      if (response.status === 401) {
        dialog.close();
        location.replace(chinese ? 'login-zh.html' : 'login.html');
        return;
      }
      const failure = await response.json().catch(() => ({}));
      if (failure?.error === 'temporary_password_reused') {
        showDialogFieldError(dialogNew, dialogNewError, chinese ? '新密码不能与临时密码相同。' : 'Choose a password different from your temporary password.');
        return;
      }
      showDialogError(response.status === 400 ? messages.policy : messages.server);
    } finally {
      dialogSignout.disabled = dialogSubmit.disabled = false;
    }
  };
}
if (dialogSignout) {
  dialogSignout.onclick = async () => {
    dialogSubmit.disabled = dialogSignout.disabled = true;
    try {
      await fetch('/api/logout', {method:'POST', headers:{'Content-Type':'application/json'}, body:'{}'});
    } catch {}
    location.replace(chinese ? 'login-zh.html' : 'login.html');
  };
}

async function checkPendingPasswordReset() {
  if (!dialog) return;
  try {
    const response = await fetch('/api/auth', {cache:'no-store'});
    if (response.status === 204 && response.headers.get('X-Password-Change-Required') === '1') openPasswordDialog();
    else if (response.status === 204 && response.headers.get('X-Web-Remembered') === '1' && !form.hasAttribute('aria-busy')) {
      location.replace('/dashboard/?lang=' + (chinese ? 'zh' : 'en'));
    }
  } catch {}
}

function showPasswordSuccess() {
  const success = document.querySelector('#reset-success');
  dialogForm.reset();
  dialogForm.hidden = true;
  dialog.setAttribute('aria-labelledby', 'reset-success-title');
  success.hidden = false;
  success.focus();
  const seconds = success.querySelector('strong');
  let remaining = 3;
  const timer = setInterval(() => {
    if (--remaining === 0) {
      clearInterval(timer);
      location.replace('/dashboard/?lang=' + (chinese ? 'zh' : 'en'));
    } else {
      seconds.textContent = remaining;
      if (!chinese && remaining === 1) seconds.nextSibling.textContent = ' second.';
    }
  }, 1000);
}

const remember = document.querySelector('#remember-email');
const emailKey = 'xt.login.email';
try {
  const saved = localStorage.getItem(emailKey);
  if (saved) {
    email.value = saved;

  }
} catch {}
remember.addEventListener('change', () => {
  if (!remember.checked) {
    try { localStorage.removeItem(emailKey); } catch {}
  }
});
checkPendingPasswordReset();

submit.disabled = false;
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const account = email.value.trim();
  submit.disabled = true;
  form.setAttribute('aria-busy', 'true');
  clearError();
  try {
    let response;
    try {
      response = await fetch('/api/login', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({email:account, password:password.value, remember:String(remember.checked)})
      });
    } catch {
      showError(messages.network);
      return;
    }
    if (response.status === 204) {
      try {
        if (remember.checked) localStorage.setItem(emailKey, account);
        else localStorage.removeItem(emailKey);
      } catch {}
      if (response.headers.get('X-Password-Change-Required') === '1') {
        openPasswordDialog();
        return;
      }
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
