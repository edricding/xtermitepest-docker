// Shared by the local dashboard and both public calendars.
window.availabilityStore = {
  key: 'xt.availability.v1',
  read() {
    return JSON.parse(localStorage.getItem(this.key)) || {visible:true, days:{}};
  },
  save(patch) {
    const state=this.read();
    if ('visible' in patch) state.visible=patch.visible;
    if (patch.day) state.days[patch.day]={...this.get(patch.day,state), ...patch.slots};
    localStorage.setItem(this.key,JSON.stringify(state));
  },
  get(day,state) {
    if (state.days[day]) return state.days[day];
    // Retain the existing sample schedule for untouched dates.
    const date=new Date(day+'T00:00:00Z'), n=date.getTime()/86400000;
    return date.getUTCDay()===0 ? {am:false,pm:false} :
      {am:n%9===0 ? null : n%3!==0, pm:n%7===3 ? null : n%4<2};
  }
};
