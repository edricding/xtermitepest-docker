const password = document.querySelector('#password');
const toggle = document.querySelector('.password button');
const show = toggle.getAttribute('aria-label');
toggle.onclick = () => {
  const reveal = password.type === 'password';
  password.type = reveal ? 'text' : 'password';
  toggle.setAttribute('aria-label', reveal ? toggle.dataset.hide : show);
};
const form = document.querySelector('form');
form.onsubmit = event => {
  event.preventDefault();
  password.value = '';
  form.querySelector('[role=status]').textContent = document.documentElement.lang === 'zh-Hans'
    ? '登录服务暂未开放，您输入的信息未发送。'
    : 'Login is unavailable. Your details were not sent.';
};
form.querySelector('[type=submit]').disabled = false;

// Login illustration. Animate only inside the desktop artwork panel.
const artwork = {
hunter: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<style>

.moth{animation:flight 6s infinite ease-in-out}
@keyframes flight{0%,100%{transform:translate(442px,103px) scale(.9)}20%{transform:translate(333px,90px)}38%{transform:translate(418px,163px)}55%,60%{transform:translate(384px,141px);opacity:1}65%,78%{transform:translate(343px,214px) scale(0);opacity:0}79%{transform:translate(486px,72px) scale(.1);opacity:0}}
.wings{animation:flutter .24s ease-in-out infinite alternate}
@keyframes flutter{to{transform:scaleX(.33)}}
.pupil{animation:look 6s ease-in-out infinite}
@keyframes look{20%{transform:translate(-5px,-4px)}38%{transform:translate(1px,4px)}58%{transform:translate(0,-2px)}77%{transform:translate(-6px,5px)}}
.tongue{stroke-dasharray:1;animation:catch 6s infinite}
@keyframes catch{0%,56%,65%,100%{stroke-dashoffset:1;opacity:0}57%{opacity:1}60%,61%{stroke-dashoffset:0;opacity:1}}
.pop{animation:flash 6s infinite}
@keyframes flash{0%,59%,69%,100%{opacity:0}62%{opacity:1}}
.head{animation:gulp 6s infinite;transform-origin:300px 212px}
@keyframes gulp{65%,80%{transform:rotate(0)}70%{transform:rotate(-9deg)}}

@media(prefers-reduced-motion:reduce){.login-scene *{animation-play-state:paused!important}}
</style>
<g transform="translate(72 128) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(115 73) scale(0.45)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(485 188) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(372 43) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(293 69) scale(0.38)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(470 97) scale(1)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(61 246) scale(0.48)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(415 294) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g>
<circle cx="280" cy="196" r="157" fill="#30465c"/>
<circle cx="280" cy="196" r="144" stroke="#526579" stroke-dasharray="1 9" stroke-width="2"/>
<circle cx="365" cy="130" r="57" fill="#ffd38a"/><circle cx="365" cy="130" r="69" stroke="#ffd38a" opacity=".23"/>
<path fill="#425d70" d="M128 231q38-11 74-54t80 18q51-87 89-44t65 38a157 157 0 0 1-308 42"/>
<path d="M48 341Q185 271 333 276T513 232" stroke="#101d2e" stroke-width="21"/>
<path d="M48 336Q185 266 333 271T513 227" stroke="#be8150" stroke-width="6"/>
<path d="M82 316Q25 295 38 243Q87 254 82 316M92 312Q66 268 110 243Q129 284 92 312M435 261Q409 210 459 199Q466 233 435 261M452 260Q499 247 516 290Q463 295 452 260" fill="#76bdac"/>
<path d="M55 267l28 51m19-46-13 42m356-94-11 41m52 15-39-18" stroke="#193449" stroke-width="3"/>
<path d="M213 244C108 232 123 365 203 345C259 332 221 278 194 301Q180 319 202 320" stroke="#65c5a9" stroke-width="20"/>
<path d="M186 241Q205 153 282 177L306 221Q267 302 183 263Z" fill="#99dfbc"/>
<path d="M183 249Q193 198 233 184L214 167L244 172L235 151L269 164L274 143L303 177L294 205Z" fill="#f3ae49"/>
<path d="M182 248Q214 156 294 178L285 227Z" fill="#65c5a9"/>
<path d="M217 208l15 18m5-32 16 24m7-31 14 23" stroke="#327a73" stroke-width="9"/>
<g class="head">
<path d="M343 214L384 141" stroke="#ff8276" stroke-width="8" class="tongue" pathLength="1"/>
<path d="M262 228Q245 201 278 148L324 173Q348 184 350 215Q336 246 301 244Z" fill="#8ddbb4"/>
<path d="M311 212Q323 222 349 214" stroke="#18384a" stroke-width="4"/>
<circle cx="302" cy="185" r="24" fill="#fff7dc"/><circle cx="302" cy="185" r="19" fill="#ffb341"/>
<g class="pupil"><circle cx="308" cy="181" r="11" fill="#142338"/><circle cx="312" cy="177" r="3.6" fill="white"/></g>
<circle cx="337" cy="202" r="2.4" fill="#18384a"/>
</g>
<path d="M215 248l26 9-20 26h16m44-51 16 30 25 8" stroke="#58b59d" stroke-width="14"/>
<path d="M218 284l14 3m84-18 10 5" stroke="#aeecd0" stroke-width="5"/>
<g class="moth"><g transform="rotate(25)"><g class="wings"><path d="M0 0Q-30-41-29-11Q-25 0-13 2Q-24 24 0 7Q23 24 13 2Q27-1 29-11Q30-41 0 0" fill="#ffaf3e" stroke="#19283e" stroke-width="3"/><path d="M-19-10l7 6m31-6-7 6" stroke="#fff" stroke-width="4"/></g><path d="M0 9V-6m-6-6 6 6 6-6" stroke="#19283e" stroke-width="5"/></g></g>
<g class="pop" stroke="#fff" stroke-width="4"><path d="M374 117l-6-12m24 9 7-16m7 28 15-7"/></g>
</svg>`,
picnic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<style>

.cloche{animation:cover 6s infinite ease-in-out}
@keyframes cover{0%,24%,100%{transform:translateY(-54px)}36%,43%,82%{transform:translateY(0)}39%{transform:translateY(-6px)}}
.ding{animation:ding 6s infinite}
@keyframes ding{0%,35%,49%,100%{opacity:0}39%{opacity:1}}
.march{animation:retreat 6s linear infinite}
@keyframes retreat{0%,100%{transform:translateX(-20px)}30%,36%{transform:translate(39px,0)}40%{transform:translate(37px,-12px)}44%{transform:translate(37px,0) scaleX(-1)}70%{opacity:1;transform:translateX(-20px) scaleX(-1)}81%{opacity:0;transform:translateX(-36px) scaleX(-1)}82%{opacity:0;transform:translateX(-36px)}}

@media(prefers-reduced-motion:reduce){.login-scene *{animation-play-state:paused!important}}
</style>
<g transform="translate(72 128) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(115 73) scale(0.45)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(485 188) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(372 43) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(293 69) scale(0.38)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(470 97) scale(1)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(61 246) scale(0.48)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(415 294) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g>
<defs><g id="ant" fill="#ffb642" stroke="#ffb642" stroke-width="2">
<path d="M-7 0l-5 8M0 0v8M7 0l4 8M8 0l3-9m-2 8 8-6"/><ellipse cx="-8" rx="6" ry="4"/><circle r="3"/><circle cx="8" cy="-2" r="4"/></g></defs>
<circle cx="284" cy="213" r="165" fill="#374d65"/>
<path d="M57 325H510m-419 12h84m232 0h63" stroke="#a6c8ce" stroke-width="3"/>
<path d="M185 301h269q-4 23-36 23H220q-30 0-35-23Z" fill="#fff1d2" stroke="#142235" stroke-width="3"/>
<path d="M248 296V203L368 167l23 42v87Z" fill="#f9ac44" stroke="#142235" stroke-width="4"/>
<path d="M250 234h138v18H250zm0 36h138v11H250z" fill="#fff1d2"/>
<path d="M245 206l119-46 32 47v12q-10 13-19 1t-20 0-23-1-22 1-20 0-22 0-25-2z" fill="#fffbef" stroke="#142235" stroke-width="3"/>
<circle cx="341" cy="167" r="17" fill="#f76d54" stroke="#142235" stroke-width="3"/>
<path d="M341 151q1-19 16-24" stroke="#142235" stroke-width="4"/><path d="M344 141q-21 6-28-13 27-5 28 13" fill="#72c6a4"/>
<path d="M332 165l3-4" stroke="white" stroke-width="4"/>
<g class="cloche">
<path d="M317 100V80" stroke="#ffb545" stroke-width="10"/><circle cx="317" cy="76" r="13" fill="#ffb545" stroke="#19283b" stroke-width="3"/>
<path d="M205 296V211a112 112 0 0 1 224 0v85Z" stroke="#deffff" fill="#a5e8ee" fill-opacity=".18" stroke-width="4"/>
<path d="M227 212Q228 154 279 132M226 242v21" stroke="#fff" stroke-width="9"/>
<rect x="193" y="290" width="248" height="12" rx="6" fill="#9fd1d5" stroke="#19283b" stroke-width="3"/></g>
<g stroke="#ffbd54" stroke-width="4" class="ding"><path d="M199 261l-10-19m-3 34-19-7m273-9 12-17m2 37 21-5"/></g>
<g transform="translate(0 -1)"><g transform="translate(38 314)"><g class="march" style="animation-delay:0.0s"><use href="#ant"/></g></g><g transform="translate(82 314)"><g class="march" style="animation-delay:-0.12s"><use href="#ant"/></g></g><g transform="translate(126 314)"><g class="march" style="animation-delay:-0.24s"><use href="#ant"/></g></g></g>
<g fill="#ffb545"><circle cx="200" cy="319" r="3"/><circle cx="184" cy="317" r="4"/><circle cx="187" cy="311" r="2"/></g>
</svg>`,
silk: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<style>

.drop{animation:lower 6s ease-in-out infinite}
@keyframes lower{0%,100%{transform:translateY(54px)}32%{transform:translateY(223px)}41%{transform:translateY(201px)}60%{transform:translateY(217px)}}
.legs{animation:wiggle .5s ease-in-out infinite alternate}
@keyframes wiggle{to{transform:scaleY(.75)}}
.silk{animation:weave 6s ease-in-out infinite;transform-origin:280px 195px}
@keyframes weave{0%,100%{opacity:.35;transform:scale(.92)}40%,80%{opacity:.85;transform:scale(1)}}
.woven{animation:reveal 6s infinite;transform-origin:280px 195px}
@keyframes reveal{0%,24%,96%,100%{transform:scale(.1) rotate(-30deg);opacity:0}42%{transform:scale(1.1)}49%,80%{transform:scale(1);opacity:1}}
.threads{stroke-dasharray:1;animation:cross 6s infinite}
@keyframes cross{0%,13%,95%,100%{stroke-dashoffset:1}39%,75%{stroke-dashoffset:0}}
.dew{animation:sparkle 1.5s ease-in-out infinite alternate}
@keyframes sparkle{to{opacity:.1}}

@media(prefers-reduced-motion:reduce){.login-scene *{animation-play-state:paused!important}}
</style>
<g transform="translate(72 128) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(115 73) scale(0.45)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(485 188) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(372 43) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(293 69) scale(0.38)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(470 97) scale(1)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(61 246) scale(0.48)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(415 294) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g stroke="#95b9cf" stroke-width="1.7" opacity=".56" class="silk"><path d="M280 195l162.00 0.00"/><path d="M280 195l140.30 81.00"/><path d="M280 195l81.00 140.30"/><path d="M280 195l0.00 162.00"/><path d="M280 195l-81.00 140.30"/><path d="M280 195l-140.30 81.00"/><path d="M280 195l-162.00 0.00"/><path d="M280 195l-140.30 -81.00"/><path d="M280 195l-81.00 -140.30"/><path d="M280 195l-0.00 -162.00"/><path d="M280 195l81.00 -140.30"/><path d="M280 195l140.30 -81.00"/><path d="M352 195Q334.2 209.5 342.4 231.0Q319.7 234.7 316.0 257.4Q294.5 249.2 280.0 267.0Q265.5 249.2 244.0 257.4Q240.3 234.7 217.6 231.0Q225.8 209.5 208.0 195.0Q225.8 180.5 217.6 159.0Q240.3 155.3 244.0 132.6Q265.5 140.8 280.0 123.0Q294.5 140.8 316.0 132.6Q319.7 155.3 342.4 159.0Q334.2 180.5 352.0 195.0Z"/><path d="M379 195Q354.6 215.0 365.7 244.5Q334.6 249.6 329.5 280.7Q300.0 269.6 280.0 294.0Q260.0 269.6 230.5 280.7Q225.4 249.6 194.3 244.5Q205.4 215.0 181.0 195.0Q205.4 175.0 194.3 145.5Q225.4 140.4 230.5 109.3Q260.0 120.4 280.0 96.0Q300.0 120.4 329.5 109.3Q334.6 140.4 365.7 145.5Q354.6 175.0 379.0 195.0Z"/><path d="M408 195Q376.4 220.8 390.9 259.0Q350.6 265.6 344.0 305.9Q305.8 291.4 280.0 323.0Q254.2 291.4 216.0 305.9Q209.4 265.6 169.1 259.0Q183.6 220.8 152.0 195.0Q183.6 169.2 169.1 131.0Q209.4 124.4 216.0 84.1Q254.2 98.6 280.0 67.0Q305.8 98.6 344.0 84.1Q350.6 124.4 390.9 131.0Q376.4 169.2 408.0 195.0Z"/><path d="M438 195Q399.0 226.9 416.8 274.0Q367.1 282.1 359.0 331.8Q311.9 314.0 280.0 353.0Q248.1 314.0 201.0 331.8Q192.9 282.1 143.2 274.0Q161.0 226.9 122.0 195.0Q161.0 163.1 143.2 116.0Q192.9 107.9 201.0 58.2Q248.1 76.0 280.0 37.0Q311.9 76.0 359.0 58.2Q367.1 107.9 416.8 116.0Q399.0 163.1 438.0 195.0Z"/></g>
<g stroke="#fff" stroke-width="2.5" class="threads"><path d="M186 101L374 289M374 101L186 289" pathLength="1"/></g>
<circle cx="280" cy="195" r="86" fill="#182535" stroke="#55748d" stroke-width="2"/>
<g class="woven"><g transform="translate(226 141) scale(.135)"><polygon fill="#F0A23C" points="0,0 200,0 388,250.66667 288,384 "/><polygon fill="#FFFFFF" points="315,420 375,420 430,493.33331 430,493.33331 800,0 600,0 0,800 200,800 400,533.33337 "/><polygon fill="#F0A23C" points="390,380 450,380 494.5,439.33334 512,416 800,800 600,800 412,549.33331 464.5,479.33334 "/></g></g>
<g class="dew"><g transform="translate(167 130) scale(1.25)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(280 67) scale(1.3)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(391 259) scale(1.35)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(216 306) scale(0.9)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(414 117) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g></g>
<g transform="translate(407 0)"><g class="drop">
<path d="M0-290V-15" stroke="#fff" stroke-width="2"/>
<g class="legs" stroke="#ffbc57" stroke-width="5"><path d="M-8-10l-20-18-10 15M-12-3l-21-9-13 17M-14 5l-20 1-7 19M-11 11l-12 11 2 17M8-10l20-18 10 15M12-3l21-9 13 17M14 5l20 1 7 19M11 11l12 11-2 17"/></g>
<ellipse cy="-5" rx="20" ry="23" fill="#ffb13e" stroke="#1b293a" stroke-width="3"/>
<rect x="-17" y="-3" width="34" height="23" rx="11" fill="#162336"/>
<g fill="white"><circle cx="-8" cy="6" r="6"/><circle cx="6" cy="6" r="6"/></g><circle cx="-10" cy="6" r="3" fill="#142437"/><circle cx="4" cy="6" r="3" fill="#142437"/>
</g></g></svg>`,
guard: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<style>

.scan{animation:search 6s ease-in-out infinite}
@keyframes search{
0%,100%{transform:translate(184px,232px) scale(.78)}
19%{transform:translate(230px,152px) scale(.83)}
38%,59%{transform:translate(364px,232px);opacity:1}
64%,89%{transform:translate(382px,219px) scale(.65);opacity:0}
90%{transform:translate(150px,240px) scale(.65);opacity:0}}
.hidden-bug{animation:detect 6s ease-in-out infinite}
@keyframes detect{0%,31%,68%,100%{opacity:0;transform:scale(.4)}39%,60%{opacity:1;transform:scale(1)}48%{transform:rotate(15deg)}}
.fort{transform-origin:280px 200px;animation:protect 6s ease-in-out infinite}
@keyframes protect{0%,57%,98%,100%{opacity:0;transform:scale(.8)}69%,87%{opacity:1;transform:scale(1)}}
.mark{stroke-dasharray:1;animation:mark 6s infinite}
@keyframes mark{0%,68%{stroke-dashoffset:1}78%,100%{stroke-dashoffset:0}}

@media(prefers-reduced-motion:reduce){.login-scene *{animation-play-state:paused!important}}
</style>
<g transform="translate(72 128) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(115 73) scale(0.45)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(485 188) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(372 43) scale(0.6)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(293 69) scale(0.38)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(470 97) scale(1)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(61 246) scale(0.48)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g><g transform="translate(415 294) scale(0.7)"><path fill="#fff0cd" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" opacity=".8"/></g>
<circle cx="280" cy="197" r="154" fill="#344b62"/>
<g stroke="#182537" stroke-width="4">
<path d="M134 307V168l98-82 99 79h88v142Z" fill="#fff8e9"/>
<path d="M342 131V76h39v69" fill="#ffe6b6"/>
<path d="M223 87h127l88 84H320Z" fill="#ec9840"/>
<path d="M126 177l-12-13L230 66l122 99-11 13-111-88Z" fill="#ffbe51"/>
<path d="M160 210h51v53h-51zm25 0v53m-25-28h51m126-25h52v53h-52zm26 0v53m-26-28h52" fill="#a4d9de"/>
<path d="M248 305v-81a28 28 0 0 1 56 0v81" fill="#f9ac49"/>
<circle cx="291" cy="255" r="3" fill="#182537"/>
<circle cx="231" cy="153" r="22" fill="#ffc568"/>
<path d="M231 132v42m-21-21h42M142 285h89m83 0h101"/>
<path d="M97 300V148m0 82-19-20m19-35 17-24" stroke="#fac365"/>
<path d="M97 160q-42-31 0-85 34 50 0 85M80 212Q40 206 49 164q35 5 31 48M404 304q-25-32 10-38 18-40 41-6 42 1 23 44M70 305q-29-32 5-39 13-27 37-5 30-4 27 44" fill="#7dc0ac"/>
<path d="M45 307h466m-393 11h55m219 0h49" stroke="#bbccda" stroke-width="3"/>
</g>
<g class="scan">
<path d="M39 40l61 63" stroke="#142334" stroke-width="24"/><path d="M44 45l54 56" stroke="#ffb549" stroke-width="14"/>
<circle r="62" fill="#fffbef" fill-opacity=".79" stroke="#19283b" stroke-width="6"/>
<circle r="53" stroke="#7eaaba" stroke-width="2"/>
<g class="hidden-bug"><circle r="51" fill="#fff0d6"/>
<g stroke="#182537" stroke-width="4" transform="rotate(-28)"><path d="M-10-5l-15-10v-9m35 19 15-10v-9M-10 4h-20m40 0h20m-20 9 14 9v9m-34-18-14 9v9m17-51-6-12m20 12 6-12"/>
<circle cy="-16" r="10" fill="#faae3a"/><rect x="-14" y="-8" width="28" height="36" rx="14" fill="#ffb641"/><path d="M-14 4h28M-12 15h24"/></g></g>
<path d="M-41-16q6-16 22-23" stroke="white" stroke-width="6"/>
</g>
<g class="fort">
<path d="M280 32Q347 74 453 83V171Q449 300 280 367Q111 300 107 171V83Q213 74 280 32Z" fill="#77e6c5" fill-opacity=".15" stroke="#ffe2a0" stroke-width="6"/>
<path d="M280 43Q350 85 441 94V171Q437 293 280 354Q123 293 119 171V94Q210 85 280 43Z" stroke="#fff" stroke-width="2" opacity=".8"/>
<circle cx="280" cy="288" r="47" fill="#18293b" stroke="#ffbc4b" stroke-width="6"/>
<path class="mark" d="M258 288l15 15 31-34" stroke="#fff" stroke-width="9" pathLength="1"/>
</g>
</svg>`
};
const requested = new URLSearchParams(location.search).get('scene');
const selected = Object.hasOwn(artwork,requested) ? requested : 'guard';
if (requested) document.querySelector('.switch').href += '?scene=' + selected;
const scene = document.querySelector('.login-scene');
const control = scene.querySelector('button');
const pauseLabel = control.getAttribute('aria-label');
const playLabel = document.documentElement.lang === 'zh-Hans' ? '播放动画' : 'Play animation';
scene.insertAdjacentHTML('afterbegin', artwork[selected]);
const artworkSvg = scene.firstElementChild;
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
function setMotion(paused) {
  for (const anim of artworkSvg.getAnimations({subtree:true})) {
    if (paused) anim.pause(); else anim.play();
  }
  control.setAttribute('aria-label',paused ? playLabel : pauseLabel);
  control.querySelector('path').setAttribute('d',paused ? 'M5 2L16 9 5 16Z' : 'M4 3h3v12H4zM11 3h3v12h-3z');
}
control.onclick = () => setMotion(control.getAttribute('aria-label') === pauseLabel);
reduced.onchange = () => setMotion(reduced.matches);
if (reduced.matches) setMotion(true);
