if (!location.hash && !matchMedia('(prefers-reduced-motion: reduce)').matches &&
    (!document.referrer || new URL(document.referrer).origin !== location.origin ||
     performance.getEntriesByType('navigation')[0]?.type === 'reload')) {
  document.body.insertAdjacentHTML('afterbegin', '<div id="xt-intro" aria-hidden="true"><img src="assets/images/animations/intro-pickup.svg?v=205" fetchpriority="high" alt=""></div>');
}
(() => {
  const stage = document.getElementById('xt-intro');
  if (!stage) return;
  const pickup = stage.querySelector('img');
  const events = ['keydown', 'pointerdown', 'wheel', 'pagehide'];
  function finish() {
    stage.remove();
    for (const event of events) window.removeEventListener(event, finish);
  }
  function fade() {
    if (!stage.isConnected || stage.classList.contains('leaving')) return;
    stage.classList.add('leaving');
    setTimeout(finish, 450);
  }
  for (const event of events) window.addEventListener(event, finish, {once:true, passive:true});
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const ready = document.readyState === 'complete'
    ? Promise.resolve()
    : new Promise(resolve => window.addEventListener('load', resolve, {once:true}));
  const driving = pickup.decode().then(() => delay(1450));
  Promise.race([Promise.all([ready, driving]), delay(4000)]).then(fade, finish);
})();
