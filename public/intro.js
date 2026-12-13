(() => {
  const stage = document.getElementById('xt-intro');
  if (!stage) return;
  const van = stage.querySelector('img');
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
  const driving = van.decode().then(() => delay(1450));
  Promise.race([Promise.all([ready, driving]), delay(4000)]).then(fade, finish);
})();
