// Service dates and times are wall-clock values in Adelaide.
window.availabilityStore = {
  key:'xt.availability.v1',
  officeKey:'xt.office.v1',
  period(time) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'unknown';
    return time<'12:00'?'am':'pm';
  },
  read() {
    const config=JSON.parse(localStorage.getItem(this.key))||{};
    const visible=config.visible!==false;
    if(!this.services)return {visible,days:this.publicDays,modules:config.modules||{}};
    const visits=this.services;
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
    return {visible,days,modules:config.modules||{}};
  },
  setModule(id,active){
    const config=JSON.parse(localStorage.getItem(this.key))||{};
    if(id==='availability')config.visible=active;
    else config.modules={...config.modules,[id]:active};
    localStorage.setItem(this.key,JSON.stringify(config));
  },
  get(day,state){return !state.days?{am:null,pm:null}:state.days[day]||{am:true,pm:true}}
};
