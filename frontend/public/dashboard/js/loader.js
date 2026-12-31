'use strict';
const portalBusy = (() => {
  const field=document.documentElement.hasAttribute('data-field');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new WeakMap();
  const filters = new WeakMap();
  const gif = 'images/glass205.webp?v=whiteTile1';

  function layer(label, boot = false) {
    const node = document.createElement('div');
    node.className = 'portal-busy';
    node.setAttribute('role', 'status');
    const image = new Image();
    image.alt = '';
    const still=()=>{image.onerror=null;image.className='still';image.src='/field/x-still.svg?v=206'};
    image.onerror = still;
    if (!field && !reduced.matches) image.src = gif;
    else if(!field) still(); else image.hidden = true;
    const text = document.createElement('span');
    text.textContent = label;
    node.append(image, text);
    if (boot) node.id = 'portal-loader';
    document.body.append(node);
    return node;
  }

  function fade(node) {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), reduced.matches ? 0 : 210);
  }

  if (field) {
    window.mountFieldLaunch();
    const busy=document.querySelector('.field-busy');
    busy.removeAttribute('aria-hidden');
    busy.setAttribute('role','status');
    busy.insertAdjacentHTML('beforeend','<div class="field-track" role="progressbar" aria-label="Working"></div><span>Loading…</span>');
    const msg=busy.querySelector('span');
    new MutationObserver(()=>{
      const spinner=document.querySelector('button .spinner-border');
      const label=document.querySelector('.portal-busy:not(.leaving) span')?.textContent;
      const name=spinner?.closest('button').textContent;
      const next=label||(!spinner?'Loading':/email|send/i.test(name)?'Sending':/PDF|print|issue/i.test(name)?'Generating PDF':'Saving');
      if(msg.textContent!==next+'…')msg.textContent=next+'…';
    }).observe(document.body,{subtree:true,childList:true});
  }
  else if (!reduced.matches) {
    const boot = layer('', true);
    boot.setAttribute('aria-label', new URLSearchParams(location.search).get('lang') === 'zh' ? '正在加载' : 'Loading');
    const started = performance.now();
    const fallback = setTimeout(() => boot.remove(), 8000);
    window.addEventListener('load', () => {
      clearTimeout(fallback);
      setTimeout(() => fade(boot), Math.max(0, 1350 + started - performance.now()));
    }, {once:true});
  }

  function begin(target, label, delay = 180) {
    let state = active.get(target);
    if (!state) {
      state = {count:0};
      active.set(target, state);
      target.setAttribute('aria-busy', 'true');
      const place = () => {
        if (!target.isConnected) return state.dispose();
        const rect = target.getBoundingClientRect();
        const top = Math.max(rect.top, target.closest('.modal') ? 0 : document.querySelector('.app-topbar').getBoundingClientRect().bottom);
        const height = Math.min(innerHeight, rect.bottom) - top;
        Object.assign(state.node.style, {left:rect.left+'px',top:top+'px',width:rect.width+'px',height:Math.max(0,height)+'px'});
        state.node.classList.toggle('compact', height < 150);
      };
      const show = () => {
        if (!target.isConnected) return;
        state.node = layer(label);
        if (target.closest('.modal')) state.node.classList.add('in-dialog');
        state.start = performance.now();
        window.addEventListener('scroll', place, true);
        window.addEventListener('resize', place);
        state.observer = new ResizeObserver(place);
        state.observer.observe(target);
        place();
      };
      state.dispose = () => {
        if (active.get(target) !== state) return;
        active.delete(target);
        clearTimeout(state.timer);
        target.removeAttribute('aria-busy');
        window.removeEventListener('scroll', place, true);
        window.removeEventListener('resize', place);
        state.observer?.disconnect();
        if (state.node) {
          if (target.isConnected && !field) fade(state.node);
          else state.node.remove();
        }
      };
      if (delay) state.timer = setTimeout(show, delay);
      else show();
    }
    clearTimeout(state.exit);
    if (state.node) state.node.style.pointerEvents = '';
    state.count++;
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (--state.count) return;
      if (field || !state.node || !target.isConnected) return state.dispose();
      state.node.style.pointerEvents = 'none';
      state.exit = setTimeout(state.dispose, Math.max(0, 300 - performance.now() + state.start));
    };
  }

  async function filter(rows, hide, complete) {
    const table = rows[0]?.closest('.table-responsive,table');
    if (!table) return complete(false);
    const token = {};
    filters.set(table, token);
    const end = begin(table, tr('Filtering records','正在筛选记录'));
    try {
      let found = false, start = performance.now();
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        row.hidden = hide(row);
        if (!row.hidden) found = true;
        if (i % 100 === 99 && performance.now() - start > 8) {
          await new Promise(resolve => setTimeout(resolve, 0));
          if (!table.isConnected || filters.get(table) !== token) return;
          start = performance.now();
        }
      }
      complete(found);
    } finally { end() }
  }
  return {begin, filter};
})();
