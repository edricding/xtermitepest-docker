const rail = document.querySelector('#service-track');
const [back, forward] = document.querySelectorAll('.service-controls button');
const thumb = document.querySelector('.service-controls span');

function updateServices() {
  const end = rail.scrollWidth - rail.clientWidth;
  back.disabled = rail.scrollLeft <= 1;
  forward.disabled = rail.scrollLeft >= end - 1;
  thumb.style.width = (100 * rail.clientWidth / rail.scrollWidth) + '%';
  thumb.style.left = (100 * rail.scrollLeft / rail.scrollWidth) + '%';
}

function moveService(direction) {
  const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
  const points = [0, step, rail.scrollWidth - rail.clientWidth].sort((a,b) => a-b);
  const next = direction > 0
    ? points.find(x => x > rail.scrollLeft + 1)
    : points.reverse().find(x => x < rail.scrollLeft - 1);
  if (next !== undefined) rail.scrollTo({left: next});
}
back.onclick = () => moveService(-1);
forward.onclick = () => moveService(1);
rail.addEventListener('scroll', updateServices, {passive:true});
new ResizeObserver(updateServices).observe(rail);
updateServices();
