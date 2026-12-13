/* Play once per tab. The page remains usable if this script never runs. */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || location.hash || document.hidden || performance.now() > 1400) return;
  const preview = /^(van|spray)$/.test(new URLSearchParams(location.search).get("loading"));
  if (!preview) try {
    if (sessionStorage.getItem('xt-intro')) return;
    sessionStorage.setItem('xt-intro','1');
  } catch {}
  const stage = document.createElement('div');
  stage.id = 'xt-intro';
  stage.setAttribute('aria-hidden','true');
  const variant = new URLSearchParams(location.search).get('loading');
  const image = new Image();
  image.alt = '';
  image.src = variant === 'van' ? 'intro-van.svg' : 'intro-spray.svg';
  image.onerror = finish;
  stage.append(image);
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
