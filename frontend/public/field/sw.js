// Only the public launcher is in scope. Never persist authenticated requests or responses.
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin||url.pathname!=='/field/'||event.request.mode!=='navigate')return;
 event.respondWith(fetch(event.request).catch(()=>new Response(
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>XTERMITE</title><body style="background:#16283e;color:white;padding:15vh 8vw;font:18px system-ui"><h1>XTERMITE</h1><p>Offline. Reconnect to sign in.</p><p>当前离线，请联网后登录。</p><a style="color:#ffb445" href="/field/">Retry · 重试</a>',
  {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}})));
});
