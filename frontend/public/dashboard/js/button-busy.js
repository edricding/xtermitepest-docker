// Keep the original contents and focus when a request fails.
const busyButtons=new WeakMap();
function setButtonBusy(button, active) {
 if (!button) return;
 const spinner=busyButtons.get(button);
 if (active && !spinner) {
  const node=document.createElement('span');
  node.className='spinner-border spinner-border-sm me-2';
  node.setAttribute('role','status');
  node.setAttribute('aria-label',document.documentElement.lang.startsWith('zh')?'处理中':'Working');
  button.prepend(node);
  button.setAttribute('aria-busy','true');
  busyButtons.set(button,node);
 } else if (!active && spinner) {
  spinner.remove();
  button.removeAttribute('aria-busy');
  busyButtons.delete(button);
 }
 if ('disabled' in button) button.disabled=active;
}
async function withBusyButton(button, work) {
 if (busyButtons.has(button)) return;
 setButtonBusy(button,true);
 try { return await work(); }
 finally { setButtonBusy(button,false); }
}
document.addEventListener('submit',event=>{
 if(event.target.querySelector('button[aria-busy="true"]') || event.target.getAttribute('aria-busy')==='true'){
  event.preventDefault();
  event.stopImmediatePropagation();
 }
},true);
