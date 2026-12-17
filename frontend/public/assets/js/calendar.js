(() => {
  const section = document.querySelector('#availability');
  const get = selector => section.querySelector(selector);
  const zh = document.documentElement.lang === 'zh-Hans';
  const tr = (en, cn) => zh ? cn : en;
  const local = new Intl.DateTimeFormat('en-CA', {
    timeZone:'Australia/Adelaide', year:'numeric', month:'2-digit', day:'2-digit'
  });
  function localDate() {
    const fields = Object.fromEntries(local.formatToParts(new Date()).map(p => [p.type,p.value]));
    return [fields.year,fields.month,fields.day].join('-');
  }
  const format = (day, options) => new Intl.DateTimeFormat(zh?'zh-CN':'en-AU',
    {...options,timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
  const labels = {open:tr('Available','可预约'), full:tr('Unavailable','不可预约'), unknown:tr('Unconfirmed','待确认')};
  const periods = [tr('Morning','上午'),tr('Afternoon','下午')];
  const note = document.createElement('p');
  note.className = 'sample-note';
  note.textContent = tr(
    'Availability updates may be delayed. Contact us to confirm current openings or request an extra appointment for urgent treatment.',
    '排期更新可能有延迟。请联系我们确认最新空档，或申请额外的加急上门时段。'
  );
  get('.month-panel').prepend(note);
  let settings = availabilityStore.read();
  const states = day => ['am','pm'].map(slot => {
    const value = availabilityStore.get(day,settings)[slot];
    return value === true ? 'open' : value === false ? 'full' : 'unknown';
  });
  const grid = get('.month-days');
  let today = localDate(), selected = today, offset = 0;
  const fullDate = day => format(day,{month:'long',day:'numeric',weekday:'long'});
  const days = tr('Mon Tue Wed Thu Fri Sat Sun','一 二 三 四 五 六 日');
  get('.weekdays').innerHTML = days.split(' ').map(d=>'<span>'+d+'</span>').join('');
  function select(day) {
    selected = day;
    for (const button of grid.children) button.setAttribute('aria-pressed',button.dataset.date===day);
    const slots = states(day);
    const panel = get('.visit-info');
    panel.innerHTML = '<h3>'+fullDate(day)+'</h3>'+slots.map((state,i)=>
      '<div>'+periods[i]+'<span><i class="'+state+'"></i>'+labels[state]+'</span></div>').join('');
    const unavailable = slots.every(state=>state==='full');
    const link = get('.visit a');
    link.firstChild.textContent = unavailable ? tr('Ask about other dates','咨询其他日期') : tr('Enquire about this date','咨询当天上门服务');
    const message = unavailable ? tr('Could you suggest an alternative to ','请问除了这一天，还有哪些日期可以预约？') :
      tr('Could you confirm a pest control visit on ','请帮我确认这天的上门时间：');
    link.href='sms:'+(availabilityStore.phone||'0433458491')+'?body='+encodeURIComponent(message+day);
  }
  function render(keep=false) {
    section.hidden = !settings.visible;
    if(section.hidden) return;
    const [y,m] = today.split('-').map(Number);
    const start = new Date(Date.UTC(y,m-1+offset,1));
    const count = new Date(Date.UTC(y,m+offset,0)).getUTCDate();
    const prefix = start.toISOString().slice(0,8);
    get('.month-bar h3').textContent=format(prefix+'01',{year:'numeric',month:'long'});
    get('.cal-prev').disabled = offset===0;
    get('.cal-next').disabled = offset===1;
    grid.replaceChildren();
    for (let n=1;n<=count;n++) {
      const day=prefix+String(n).padStart(2,'0');
      const btn=document.createElement('button');
      btn.type='button';
      btn.dataset.date=day;
      btn.disabled=day<today;
      btn.textContent=n;
      if(n===1) btn.style.gridColumnStart=(start.getUTCDay()+6)%7+1;
      if(day===today) btn.setAttribute('aria-current','date');
      let description=fullDate(day);
      if(!btn.disabled) {
        const marks=document.createElement('span');
        for(const [i,state] of states(day).entries()) {
          const mark=document.createElement('i');
          mark.className=state;
          marks.append(mark);
          description+=' · '+periods[i]+' '+labels[state];
        }
        btn.append(marks);
        btn.title=description;
        btn.onclick=()=>select(day);
      }
      btn.setAttribute('aria-label',description);
      grid.append(btn);
    }
    select(keep && selected.startsWith(prefix) && selected>=today ? selected : offset ? prefix+'01' : today);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      grid.animate([{opacity:.4, transform:'translateX('+(offset?9:-9)+'px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
  }
  get('.cal-prev').onclick=get('.cal-today').onclick=()=>{offset=0;render()};
  get('.cal-next').onclick=()=>{offset=1;render()};
  function refresh() {
    const now=localDate();
    const latest=availabilityStore.read();
    if(JSON.stringify(latest)!==JSON.stringify(settings)){settings=latest;render(true)}
    if(now!==today){today=now;offset=0;render()}
  }
  let fetching=false;
  async function update(){
    if(document.hidden||fetching)return;
    fetching=true;
    try{
      const response=await fetch('/api/availability',{cache:'no-store'});
      if(!response.ok)throw Error();
      availabilityStore.publicDays=await response.json();
    }catch{availabilityStore.publicDays=null}
    finally{fetching=false;refresh()}
  }
  window.addEventListener('site-settings',refresh);
  window.addEventListener('focus',update);
  window.addEventListener('pageshow',update);
  document.addEventListener('visibilitychange',update);
  setInterval(update,30000);
  update();
  render();
})();
