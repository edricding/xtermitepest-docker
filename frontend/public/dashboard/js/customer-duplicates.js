'use strict';

// Progressive customer-form warning. The server remains authoritative on save.
const customerDuplicateUI = (() => {
  const CHECK_DELAY = 400;
  const CHECK_PATH = '/api/customers/duplicate-check';
  const maxReason = 500;

  function mount({ form, editor, customerId = null, enquiryId = null, onLink = null }) {
    const region = form.querySelector('#customer-duplicate-check');
    const submit = form.querySelector('.modal-footer .btn-secondary');
    const phone = form.elements.phone;
    const email = form.elements.email;
    const mode = customerId ? 'edit' : 'create';
    let serial = 0, timer = null, abort = null, destroyed = false;
    let status = 'idle', matches = [], token = null, checkedFingerprint = null, notice = '';
    let confirming = false, confirmed = null, reason = '', reasonError = '';
    let linking = null, linkingBusy = false, linkError = '';

    const fingerprint = () => JSON.stringify([phone.value.trim(), email.value.trim()]);
    let lastScheduledFingerprint = fingerprint();
    const hasIdentity = () => Boolean(phone.value.trim() || email.value.trim());
    const clearWait = () => {
      clearTimeout(timer); timer = null;
      abort?.abort(); abort = null;
    };
    const invalidate = () => {
      confirmed = null; confirming = false; reason = ''; reasonError = '';
      linking = null; linkingBusy = false; linkError = '';
    };
    const sync = () => {
      if (!submit) return;
      submit.disabled = status === 'checking' || (status === 'matches' && !confirmed);
    };
    const continueLabel = () => mode === 'edit'
      ? tr('Save anyway', '仍然保存')
      : tr('Create anyway', '仍然新建');
    const confirmLabel = () => mode === 'edit'
      ? tr('Confirm and save', '确认并保存')
      : tr('Confirm and create', '确认并新建');

    function matchMarkup(match) {
      const reasons = match.matched.map(key => `<span class="badge bg-warning-subtle text-warning-emphasis rounded-pill">${esc(key === 'phone' ? tr('Phone matched', '电话匹配') : tr('Email matched', '邮箱匹配'))}</span>`).join('');
      const viewLabel = tr('View existing customer', '查看已有客户');
      const linkLabel = tr('Link existing customer', '关联已有客户');
      const viewHref = `?lang=${zh ? 'zh' : 'en'}#customers/${encodeURIComponent(match.id)}`;
      return `<article class="customer-duplicate-match" data-duplicate-candidate="${esc(match.id)}">
        <img class="avatar-md rounded-circle flex-shrink-0" src="${avatarUrl(match.avatar)}" width="48" height="48" alt="">
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <strong class="customer-duplicate-name text-break">${esc(match.name)}</strong>
            <span class="customer-duplicate-reasons d-flex flex-wrap gap-1">${reasons}</span>
          </div>
          <div class="customer-duplicate-details">
            <span>${icon('phone')} ${esc(match.phone || '—')}</span>
            <span>${icon('mail')} ${esc(match.email || '—')}</span>
            <span class="customer-duplicate-address">${icon('map-pin')} ${esc(match.address || '—')}</span>
          </div>
          <div class="customer-duplicate-match-actions d-flex flex-wrap gap-2 mt-2">
            <a class="btn btn-sm btn-outline-primary" href="${viewHref}" target="_blank" rel="noopener" title="${esc(viewLabel)} · ${esc(match.name)}">${icon('eye')} ${viewLabel}</a>
            ${enquiryId ? `<button type="button" class="btn btn-sm btn-outline-primary" data-duplicate-link="${esc(match.id)}" ${linkingBusy ? 'disabled' : ''}>${icon('link')} ${linkLabel}</button>` : ''}
          </div>
        </div>
      </article>`;
    }

    function confirmationMarkup() {
      return `<div class="customer-duplicate-confirm" role="group" aria-labelledby="customer-duplicate-confirm-title">
        <h4 id="customer-duplicate-confirm-title">${tr('Confirm a separate customer record','确认建立独立客户档案')}</h4>
        <p class="mb-2">${tr('A family member or colleague may share a phone or email. Enter a short reason to keep this record separate.','家庭成员或同事可能共用电话或邮箱。请填写简短原因，确认将其保留为独立客户档案。')}</p>
        <label class="form-label" for="customer-duplicate-reason">${tr('Reason for creating a duplicate','重复建档原因')} <span class="text-danger">*</span></label>
        <textarea class="form-control" id="customer-duplicate-reason" rows="2" maxlength="${maxReason}" required placeholder="${tr('For example: family member, shared office phone or email','例如：家庭成员共用电话，或员工共用公司邮箱')}" aria-describedby="customer-duplicate-reason-help">${esc(reason)}</textarea>
        <div class="form-text" id="customer-duplicate-reason-help">${tr('The reason is recorded with your account and the matched customer IDs.','系统会记录原因、操作账号及匹配的客户编号。')}</div>
        <div class="customer-duplicate-reason-error text-danger small mt-1" role="alert">${esc(reasonError)}</div>
        <div class="d-flex flex-wrap gap-2 mt-3">
          <button type="button" class="btn btn-outline-primary" data-duplicate-back>${tr('Back','返回')}</button>
          <button type="button" class="btn btn-secondary" data-duplicate-confirm>${icon('check')} ${confirmLabel()}</button>
        </div>
      </div>`;
    }

    function linkMarkup() {
      const candidate = matches.find(match => match.id === linking);
      if (!candidate) return '';
      return `<div class="customer-duplicate-confirm customer-duplicate-link-confirm" role="group" aria-labelledby="customer-duplicate-link-title">
        <h4 id="customer-duplicate-link-title">${tr('Confirm linking the enquiry','确认关联客户留言')}</h4>
        <p>${tr('Link this enquiry to ','将本条客户留言关联至 ')}<strong class="text-break">${esc(candidate.name)}</strong>${tr('? Only the enquiry link changes. The existing customer’s name, phone, email, address and notes will not be modified.','？仅更新留言的客户关联，不会修改已有客户的姓名、电话、邮箱、地址或备注。')}</p>
        ${linkError ? `<div class="text-danger small mb-2" role="alert">${esc(linkError)}</div>` : ''}
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-outline-primary" data-duplicate-link-back ${linkingBusy ? 'disabled' : ''}>${tr('Go back','返回')}</button>
          <button type="button" class="btn btn-secondary" data-duplicate-link-confirm ${linkingBusy ? 'disabled' : ''}>${icon('link')} ${tr('Confirm link','确认关联')}</button>
        </div>
      </div>`;
    }

    function warningMarkup() {
      const heading = matches.length === 1
        ? tr('Possible duplicate customer','发现可能的重复客户')
        : tr('Possible duplicate customers','发现多个可能的重复客户');
      const help = mode === 'edit'
        ? tr('Another customer shares this phone or email. Review the match before saving.','有另一位客户使用相同电话或邮箱。保存前请先核对匹配结果。')
        : tr('A phone or email matches an existing customer. Check the existing record before creating another profile.','电话或邮箱与已有客户匹配。新建档案前请先核对已有客户。');
      return `<div class="customer-duplicate-card">
        <div class="d-flex align-items-start gap-3">
          <span class="customer-duplicate-icon flex-shrink-0">${icon('alert-triangle')}</span>
          <div class="min-w-0">
            <h3 class="customer-duplicate-title">${heading}</h3>
            <p class="customer-duplicate-help mb-0">${help}</p>
          </div>
        </div>
        ${notice ? `<div class="customer-duplicate-notice" role="status">${esc(notice)}</div>` : ''}
        <div class="customer-duplicate-matches mt-3">${matches.map(matchMarkup).join('')}</div>
        ${linking ? linkMarkup() : (confirming ? confirmationMarkup() : `<div class="d-flex flex-wrap gap-2 mt-3">
          <button type="button" class="btn btn-warning" data-duplicate-anyway>${icon('alert-triangle')} ${continueLabel()}</button>
        </div>`)}
      </div>`;
    }

    function render() {
      if (destroyed || !region || !form.isConnected) return;
      if (status === 'checking') {
        region.innerHTML = `<div class="customer-duplicate-checking" role="status">${icon('search')} ${tr('Checking for existing customers…','正在检查已有客户…')}</div>`;
      } else if (status === 'error') {
        region.innerHTML = `<div class="customer-duplicate-check-error" role="alert">${icon('alert-circle')} ${tr('Could not check for existing customers. You can retry, or save to let the server check.','暂时无法检查重复客户。可以重试，或保存时由服务器再次检查。')} <button type="button" class="btn btn-link p-0 align-baseline" data-duplicate-retry>${tr('Retry check','重新检查')}</button></div>`;
      } else if (status === 'matches') region.innerHTML = warningMarkup();
      else region.innerHTML = '';
    }

    async function runCheck(expected, ownSerial) {
      if (destroyed || ownSerial !== serial || expected !== fingerprint() || !form.isConnected) return;
      const controller = new AbortController(); abort = controller;
      try {
        const response = await fetch(CHECK_PATH, {
          method: 'POST', cache: 'no-store', signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: phone.value.trim(), email: email.value.trim(), ...(customerId ? { customerId } : {}) }),
        });
        if (response.status === 401) { location.replace('../login.html'); return; }
        const data = await response.json().catch(() => null);
        if (destroyed || ownSerial !== serial || !form.isConnected || expected !== fingerprint()) return;
        if (!response.ok || !data || !Array.isArray(data.matches)) throw Error('bad duplicate-check response');
        matches = data.matches; token = data.confirmationToken || null; checkedFingerprint = expected;
        status = matches.length ? 'matches' : 'clear'; notice = '';
        render(); sync();
      } catch (error) {
        if (destroyed || ownSerial !== serial || !form.isConnected || error?.name === 'AbortError') return;
        status = 'error'; matches = []; token = null; checkedFingerprint = null;
        render(); sync();
      }
    }

    function schedule(delay) {
      clearWait(); invalidate(); notice = ''; matches = []; token = null; checkedFingerprint = null;
      const ownSerial = ++serial;
      if (!hasIdentity()) { status = 'idle'; render(); sync(); return; }
      status = 'checking'; render(); sync();
      const expected = fingerprint();
      timer = setTimeout(() => { timer = null; runCheck(expected, ownSerial); }, delay);
    }

    function onInput(event) {
      if (event.target !== phone && event.target !== email) return;
      // Leaving the phone/email field fires "change" after the debounced "input" check.
      // Do not redraw the warning when its button/link takes focus and triggers that change.
      const next = fingerprint();
      if (next === lastScheduledFingerprint) return;
      lastScheduledFingerprint = next;
      schedule(CHECK_DELAY);
    }

    function showReasonError(message) {
      reasonError = message;
      const box = region.querySelector('#customer-duplicate-reason');
      if (box) { box.setAttribute('aria-invalid', 'true'); }
      const line = region.querySelector('.customer-duplicate-reason-error');
      if (line) line.textContent = message;
    }

    async function confirmLink() {
      const candidate = matches.find(match => match.id === linking);
      if (!candidate || linkingBusy || typeof onLink !== 'function') return;
      linkingBusy = true; linkError = '';
      render();
      try {
        await onLink(candidate);
        if (!destroyed && form.isConnected) { linkingBusy = false; linking = null; render(); }
      } catch (error) {
        if (destroyed || !form.isConnected) return;
        linkingBusy = false;
        if (Array.isArray(error?.matches)) {
          matches = error.matches; token = error.confirmationToken || null;
          checkedFingerprint = fingerprint(); status = matches.length ? 'matches' : 'clear'; linking = null;
          notice = tr('Matching customers changed. Review the latest list before linking.','匹配客户已变化，请核对最新列表后再关联。');
        } else linkError = error?.message || tr('Could not link this enquiry. Try again.','无法关联该留言，请重试。');
        render(); sync();
      }
    }

    function onClick(event) {
      if (event.target.closest('[data-duplicate-retry]')) {
        clearWait(); const ownSerial = ++serial; status = 'checking'; render(); sync();
        runCheck(fingerprint(), ownSerial); return;
      }
      if (event.target.closest('[data-duplicate-anyway]')) {
        confirming = true; reasonError = ''; linking = null; linkError = '';
        render();
        region.querySelector('#customer-duplicate-reason')?.focus();
        return;
      }
      if (event.target.closest('[data-duplicate-back]')) {
        confirming = false; reasonError = ''; render(); sync(); return;
      }
      if (event.target.closest('[data-duplicate-confirm]')) {
        const box = region.querySelector('#customer-duplicate-reason');
        reason = box?.value.trim() || '';
        if (!reason) { showReasonError(tr('Enter a short reason for creating a separate customer record.','请填写保留独立客户档案的简短原因。')); box?.focus(); return; }
        if (reason.length > maxReason) { showReasonError(tr('The reason can contain up to 500 characters.','原因最多可填写 500 个字符。')); box?.focus(); return; }
        if (status !== 'matches' || !token || checkedFingerprint !== fingerprint()) { schedule(CHECK_DELAY); return; }
        reasonError = '';
        confirmed = { token, fingerprint: checkedFingerprint, reason };
        render(); sync();
        form.requestSubmit();
        return;
      }
      const linkButton = event.target.closest('[data-duplicate-link]');
      if (linkButton) {
        linking = linkButton.dataset.duplicateLink; confirming = false; reasonError = ''; linkError = '';
        render(); region.querySelector('[data-duplicate-link-confirm]')?.focus(); return;
      }
      if (event.target.closest('[data-duplicate-link-back]')) {
        linking = null; linkError = ''; render(); sync(); return;
      }
      if (event.target.closest('[data-duplicate-link-confirm]')) { confirmLink(); return; }
    }

    function onReasonInput(event) {
      if (event.target?.id !== 'customer-duplicate-reason') return;
      reason = event.target.value;
      if (reasonError) { reasonError = ''; const line = region.querySelector('.customer-duplicate-reason-error'); if (line) line.textContent = ''; event.target.removeAttribute('aria-invalid'); }
    }

    function destroy() {
      destroyed = true; serial++; clearWait(); region.onclick = null; region.oninput = null;
    }

    form.addEventListener('input', onInput);
    form.addEventListener('change', onInput);
    region.onclick = onClick;
    region.oninput = onReasonInput;
    editor.addEventListener('hidden.bs.modal', destroy, { once: true });
    if (hasIdentity()) schedule(0); else { render(); sync(); }

    return {
      sync,
      destroy,
      getConfirmation() {
        if (status !== 'matches' || !confirmed || confirmed.token !== token || confirmed.fingerprint !== fingerprint()) return null;
        return { token: confirmed.token, reason: confirmed.reason };
      },
      canSubmit() {
        if (status === 'checking') return false;
        if (status === 'matches') return Boolean(confirmed && confirmed.token === token && confirmed.fingerprint === fingerprint());
        return true;
      },
      applyConflict(data) {
        if (destroyed || !data || data.error !== 'duplicate_customers' || !Array.isArray(data.matches)) return false;
        // An input edit during submit owns the UI; do not let the old response overwrite it.
        if (confirmed && confirmed.fingerprint !== fingerprint()) return true;
        matches = data.matches; token = data.confirmationToken || null;
        checkedFingerprint = fingerprint(); status = matches.length ? 'matches' : 'clear';
        confirmed = null; confirming = false; reasonError = ''; linking = null; linkingBusy = false; linkError = '';
        notice = tr('The matching customers changed or the earlier confirmation expired. Review the latest list and confirm again.','匹配客户有变化或之前的确认已失效，请核对最新列表后重新确认。');
        render(); sync(); return true;
      },
    };
  }

  return { mount };
})();
