'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync('frontend/public/dashboard/js/'+name+'.js','utf8');
const portal=source('portal');
const chapters=JSON.parse(fs.readFileSync('backend/handbook.json','utf8'));
const extract=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start))+end.length);

async function check(zh){
 const nodes={};
 const $=id=>nodes[id]??={isConnected:true,value:'',setAttribute(){},querySelector:()=>({focus(){}}),scrollIntoView(){}};
 const ctx={$,zh,document:{},history:{replaceState(a,b,url){ctx.location.hash=url}},
  URLSearchParams,location:{hash:'#document'},icon:()=>'',tr:(a,b)=>zh?b:a,esc:v=>{assert.equal(typeof v,'string');return v},
  fetch:async url=>{
   assert.equal(url,'/api/document?lang='+(zh?'zh':'en'));
   return {ok:true,json:async()=>({version:'v9.9.9',chapters:chapters.map(c=>{
    const [title,...steps]=c.steps.map(pair=>pair[zh?0:1]);
    return {route:c.route,title,steps};
   })})};
  }};
 vm.createContext(ctx);
 vm.runInContext([extract(portal,'const labels={inventory:','};'),extract(portal,'const settingsPages={','};'),
  extract(portal,'function validDashboardRoute','\n}'),extract(source('inventory'),'function stockPages','\n}'),
  source('handbook')].join('\n'),ctx);
 await ctx.showHandbook();
 assert.equal($('#guide-release').textContent,'v9.9.9');
 for(const [i,c] of chapters.entries()){
  const parts=c.route.split('/');
  assert(ctx.validDashboardRoute(parts[0],parts),c.route);
  $('#guide').onclick({target:{closest:selector=>selector==='[data-topic]'?{dataset:{topic:i}}:null}});
  const html=$('#guide-reader').innerHTML;
  assert.equal((html.match(/data-jump=/g)||[]).length,c.steps.length-1);
  assert(html.includes('guide-figure')||html.includes('guide-example')||html.includes('guide-tip'));
  for(const [,src] of html.matchAll(/src="\.\.\/(assets\/images\/guide\/[^"]+)"/g))assert(fs.existsSync('frontend/public/'+src));
  assert($('#guide-reader').innerHTML.includes('href="#'+c.route+'"'));
  assert($('#guide-reader').innerHTML.includes(c.steps[0][zh?0:1]));
 }
 const query=$('#guide-query');
 query.value=zh?'退款':'refund';query.oninput();
 assert($('#guide-reader').innerHTML.includes('bg-warning-subtle'));
 query.value='no-such-handbook-term';query.oninput();
 assert($('#guide-reader').innerHTML.includes('data-clear'));
}
Promise.all([check(false),check(true)]).then(()=>console.log('PASS handbook links, navigation and search in both languages'));
