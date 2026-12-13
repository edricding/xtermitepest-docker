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
  <svg viewBox="0 0 268 152" fill="none" stroke="#1b293a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <g id="xt-ant" stroke-width="1.45">
        <path d="M-3-2l-2-5m6 5 1-5m2 6 4-4M-4 1l-3 5m7-5v5m4-5 4 4M7-1l5-3m-5 5 5 2"/>
        <g fill="#1b293a"><ellipse cx="-6" rx="4" ry="3"/><circle r="2"/><circle cx="6" r="2.6"/></g>
      </g>
    </defs>
    <circle cx="121" cy="73" r="68" fill="#fff0d6" stroke="none"/>
    <path d="M22 120h222m-200 7h20m138 0h17" stroke-width="1.5" opacity=".48"/>
    <g transform="translate(0 8)">
      <path d="M74 43h42q12 0 12 13v49q0 7-7 7H69q-7 0-7-7V56q0-13 12-13z" fill="white"/>
      <path d="M63 65h64v32H63z" fill="#ffbd5c"/>
      <path d="M82 43V31h26v12" fill="white"/>
      <path id="xt-pump" d="M95 31V19M80 19h30"/>
      <rect x="81" y="67" width="28" height="28" rx="6" fill="#1b293a" stroke="none"/>
      <image href="logo-light.svg" x="85" y="71" width="20" height="20"/>
      <path d="M128 94c38 37 44-17 18-24L116 60V48"/>
      <g id="xt-wand">
        <path d="M145 70l21-37 12 6M162 39l-6-4"/>
        <g id="xt-mist" stroke="none" fill="#e7901e"></g>
      </g>
      <g transform="translate(185 105)"><g class="xt-run"><use href="#xt-ant"/></g></g>
      <g transform="translate(212 106) scale(.72)"><g class="xt-run xt-small"><use href="#xt-ant"/></g></g>
    </g>
  </svg>`;
  const mist = stage.querySelector('#xt-mist');
  for (let i=0;i<20;i++) {
    const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
    const angle = (21 + (i*37)%52)*Math.PI/180;
    const distance = 42 + (i*13)%31;
    dot.setAttribute('cx',181);
    dot.setAttribute('cy',41);
    dot.setAttribute('r',1.25 + i%3*.35);
    dot.style.setProperty('--dx',distance*Math.cos(angle)+'px');
    dot.style.setProperty('--dy',distance*Math.sin(angle)+'px');
    dot.style.animationDelay = (390 + i*14)+'ms';
    mist.append(dot);
  }
  document.body.append(stage);
  function finish() {
    stage.remove();
    removeEventListener('keydown',finish);
    removeEventListener('pointerdown',finish);
    removeEventListener('wheel',finish);
    removeEventListener('pagehide',finish);
  }
  for(const event of ['keydown','pointerdown','wheel','pagehide']) addEventListener(event,finish,{once:true,passive:true});
  setTimeout(finish,1850);
})();
