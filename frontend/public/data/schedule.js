// Service dates and times are wall-clock values in Adelaide.
window.availabilityStore = {
  key:'xt.availability.v1',
  officeKey:'xt.office.v1',
  period(time) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'unknown';
    return time<'12:00'?'am':'pm';
  },
  read() {
    const visible=JSON.parse(localStorage.getItem(this.key))?.visible!==false;
    const visits=JSON.parse(localStorage.getItem(this.officeKey))?.visits||[];
    const days={};
    for(const {day,time} of visits){
      const slots=days[day]??={am:true,pm:true};
      const slot=this.period(time);
      if(slot==='unknown'){
        // Legacy visits without times leave any free half-day unconfirmed.
        if(slots.am)slots.am=null;
        if(slots.pm)slots.pm=null;
      }else slots[slot]=false;
    }
    return {visible,days};
  },
  save({visible}){localStorage.setItem(this.key,JSON.stringify({visible}))},
  get(day,state){return state.days[day]||{am:true,pm:true}}
};
