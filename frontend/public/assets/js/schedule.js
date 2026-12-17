// Service dates and times are wall-clock values in Adelaide.
window.availabilityStore = {
  config:{},
  period(time) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'unknown';
    return time<'12:00'?'am':'pm';
  },
  read() {
    const config=this.config;
    const visible=config.modules?.availability!==false;
    if(!this.services)return {visible,days:this.publicDays,modules:config.modules||{}};
    const visits=this.services;
    const days=structuredClone(this.busy||{});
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
  get(day,state){return !state.days?{am:null,pm:null}:state.days[day]||{am:true,pm:true}}
};
