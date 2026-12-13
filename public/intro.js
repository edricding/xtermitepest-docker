/* Play once per tab. The page remains usable if this script never runs. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || location.hash || document.hidden || performance.now() > 1400) return;
  try {
    if (sessionStorage.getItem('xt-intro')) return;
    sessionStorage.setItem('xt-intro','1');
  } catch {}
  const stage = document.createElement('div');
  stage.id = 'xt-intro';
  stage.setAttribute('aria-hidden','true');
  stage.innerHTML = `
  <svg viewBox="0 0 500 320" fill="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="xt-metal">
        <stop stop-color="#9faec0"/><stop offset=".18" stop-color="#eef3fa"/><stop offset=".4" stop-color="white"/><stop offset=".85" stop-color="#dce3ec"/><stop offset="1" stop-color="#8898ab"/>
      </linearGradient>
      <linearGradient id="xt-gold"><stop stop-color="#df811a"/><stop offset=".3" stop-color="#ffbd57"/><stop offset=".8" stop-color="#f0a23c"/><stop offset="1" stop-color="#c86b13"/></linearGradient>
      <linearGradient id="xt-mist"><stop stop-color="white" stop-opacity=".75"/><stop offset="1" stop-color="#9bd4ed" stop-opacity="0"/></linearGradient>
      <filter id="xt-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      <g id="xt-insect" stroke="#f6ae4c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M-5-8L-12-11L-12-16M5-8L12-11L12-16M-6 0L-15-1M6 0L15-1M-6 7L-13 11L-14 17M6 7L13 11L14 17M-3-13L-9-20M3-13L9-20"/>
        <circle cy="-10" r="4" fill="#f6ae4c"/><ellipse cy="3" rx="8" ry="11" fill="#f6ae4c"/>
        <path d="M0-5V12M-6 0H6" stroke="#18202e" stroke-width="1.8"/>
      </g>
    </defs>
    <g stroke="#c1d5f2" opacity=".12">
      <circle cx="250" cy="148" r="117" stroke-dasharray="2 7"/>
      <path d="M46 142h408M250 19v254" stroke-dasharray="3 10"/>
      <path d="M65 86V66h20m330 0h20v20M65 204v20h20m330 0h20v-20"/>
    </g>
    <ellipse cx="163" cy="256" rx="58" ry="7" fill="#060a11" filter="url(#xt-blur)"/>
    <g id="xt-bugs">
      <use href="#xt-insect"/><use href="#xt-insect"/><use href="#xt-insect"/>
    </g>
    <g id="xt-cloud">
      <path d="M0 0L205-75Q245 0 205 78Z" fill="url(#xt-mist)" filter="url(#xt-blur)"/>
      <g id="xt-drops"></g>
    </g>
    <g id="xt-can">
      <g id="xt-cap">
        <rect x="151" y="40" width="34" height="24" rx="5" fill="url(#xt-gold)"/>
        <path d="M183 45h8v9h-8z" fill="#ffcf7d"/>
        <path d="M191 47v5" stroke="#283444" stroke-width="3"/>
      </g>
      <path d="M141 78l12-17h29l13 17" fill="url(#xt-metal)"/>
      <rect x="139" y="75" width="58" height="7" rx="3" fill="url(#xt-metal)"/>
      <path d="M139 81h58q12 5 12 17v144q0 9-8 9h-66q-8 0-8-9V98q0-12 12-17" fill="url(#xt-metal)"/>
      <path d="M127 113V98q0-6 4-11h74q4 4 4 11v2Z M127 222l82-18v37h-82Z" fill="url(#xt-gold)"/>
      <path d="M127 227l82-18v21l-82 7z" fill="#18202e"/>
      <rect x="128" y="243" width="80" height="8" rx="4" fill="url(#xt-metal)"/>
      <image href="logo-dark.svg" x="143" y="126" width="50" height="50"/>
      <g fill="#18202e" font-family="Arial,sans-serif" text-anchor="middle" font-weight="900">
        <text x="168" y="190" font-size="12" letter-spacing="1">TERMITE</text>
        <text x="168" y="200" font-size="6.8" letter-spacing=".6">&amp; PEST CONTROL</text>
      </g>
    </g>
    <path d="M130 293h240" stroke="#ffffff29" stroke-width="3" stroke-linecap="round"/>
    <path id="xt-time" d="M130 293h240" stroke="#f0a23c" stroke-width="3" stroke-linecap="round" pathLength="1" stroke-dasharray="1"/>
  </svg>`;
  document.body.append(stage);
  const can = stage.querySelector('#xt-can');
  const cap = stage.querySelector('#xt-cap');
  const mist = stage.querySelector('#xt-cloud');
  const bugs = stage.querySelectorAll('use');
  const timer = stage.querySelector('#xt-time');
  const drops = stage.querySelector('#xt-drops');
  const particles = Array.from({length:58},(_,i)=>{
    const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
    dot.setAttribute('r', .8 + (i%5)*.42);
    dot.setAttribute('fill',i%7 ? '#e6f6ff' : '#ffbe5a');
    drops.append(dot);
    return dot;
  });
  const clamp = n => Math.max(0,Math.min(1,n));
  const start = performance.now();
  function finish() {
    stage.remove();
    removeEventListener('keydown',finish);
    removeEventListener('pointerdown',finish);
    removeEventListener('wheel',finish);
    removeEventListener('pagehide',finish);
  }
  for(const event of ['keydown','pointerdown','wheel','pagehide']) addEventListener(event,finish,{once:true,passive:true});
  setTimeout(finish,2400);
  function frame(now) {
    if (!stage.isConnected) return;
    const t = now-start;
    if (t>=1780 || reduced.matches) return finish();
    const enter = 1-(1-clamp(t/360))**3;
    const spray = clamp((t-380)/110)*clamp((1100-t)/200);
    const exit = clamp((t-1390)/390);
    stage.style.opacity = 1-exit;
    const tilt = 13*enter-4*spray-10*exit;
    can.setAttribute('transform',`translate(${-45*(1-enter)} ${70*(1-enter)+exit*20}) rotate(${tilt} 168 150)`);
    cap.setAttribute('transform',`translate(0 ${6*spray})`);
    const rad=tilt*Math.PI/180, dy=-101+6*spray;
    mist.setAttribute('transform',`translate(${168+23*Math.cos(rad)-dy*Math.sin(rad)} ${150+23*Math.sin(rad)+dy*Math.cos(rad)}) rotate(19) scale(${clamp((t-380)/300)})`);
    mist.setAttribute('opacity',spray);
    particles.forEach((dot,i)=>{
      const p=((t+i*173)%470)/470;
      dot.setAttribute('cx',p*212);
      dot.setAttribute('cy',p*Math.sin(i*37)*64+Math.sin(t/75+i)*3);
      dot.setAttribute('opacity',1-p*p);
    });
    bugs.forEach((bug,i)=>{
      const fly=clamp((t-595-i*78)/490);
      const x=[318,396,354][i]-Math.min(t,650)*.042+fly*fly*135;
      const y=[98,130,179][i]+Math.sin(t/66+i)*4+[-95,10,94][i]*fly;
      bug.setAttribute('transform',`translate(${x} ${y}) rotate(${-72+i*30+Math.sin(t/34)*8+fly*310}) scale(${[.86,.66,1][i]*(1-fly)})`);
    });
    timer.setAttribute('stroke-dashoffset',1-clamp(t/1390));
    requestAnimationFrame(frame);
  }
  frame(start);
})();
