'use strict';
/* Financial overview and reports. All monetary values come from the finance APIs in integer cents. */
const FINANCE_METRIC_DEFS={
 invoiced:['Invoiced','开票金额'], refundAdjustments:['Refund adjustments','退款冲减'], voidAdjustments:['Void adjustments','作废冲减'],
 netRevenue:['Net revenue','净收入'], materials:['Materials','耗材成本'], grossProfit:['Gross profit','毛利润'],
 expenses:['Operating expenses','日常经营费用'], payroll:['Payroll cost','工资成本'], operatingCosts:['Operating costs','经营成本'],
 operatingProfit:['Operating profit','经营利润'], marginBps:['Operating margin','经营利润率'],
 receipts:['Actual receipts','实际收款'], refunds:['Refunds','退款'], netReceipts:['Net receipts','净收款'],
 expensePayments:['Expense payments','日常支出付款'], payrollPayments:['Payroll paid','工资实际支付'], recordedCashChange:['Recorded net cash change','已记录现金净变动'],
 purchases:['Inventory purchases','库存采购金额'], outstanding:['Closing outstanding','期末未收'], overdue:['Overdue','逾期金额']
};
const FINANCE_DETAIL_METRICS=Object.keys(FINANCE_METRIC_DEFS).filter(key=>key!=='marginBps');
const FINANCE_METRIC_GROUPS=[
 {title:['Revenue & profit','收入与利润'],keys:['invoiced','refundAdjustments','voidAdjustments','netRevenue','materials','grossProfit','operatingProfit','marginBps']},
 {title:['Operating costs','经营成本'],keys:['expenses','payroll','operatingCosts']},
 {title:['Recorded cash','已记录现金'],keys:['receipts','refunds','netReceipts','expensePayments','payrollPayments','recordedCashChange']},
 {title:['Purchases & balances','采购与余额'],keys:['purchases','outstanding','overdue']}
];
const FINANCE_PRESETS=[['month','This month','本月'],['lastMonth','Last month','上月'],['year','This year','本年'],['custom','Custom','自定义']];
const FINANCE_CATEGORY_COLORS=['#f0a23c','#2f6f7e','#7b8794','#15976e','#d9822b','#5c6b7a','#c45a4a','#8c6d4f','#4f89a8','#b0a58a'];
const FINANCE_SOURCE_DEFS={
 invoice:['Invoice','开票'], void:['Invoice void','发票作废'], balance:['Receivable balance','未收余额'], receipt:['Receipt','收款'], refund:['Refund','退款'],
 issue:['Material issue','耗材出库'], reverse:['Stock reversal','库存回补'], receive:['Stock receipt','采购入库'],
 expense:['Operating expense','日常经营费用'], expensePayment:['Expense payment','支出付款'],
 payroll:['Payroll cost','工资费用'], reversal:['Payroll reversal','工资冲销'], payrollPayment:['Payroll payment','工资实际支付']
};
const FINANCE_PAYMENT_METHODS={card:['Card','刷卡'],cash:['Cash','现金'],transfer:['Bank transfer','银行转账']};
const FINANCE_TIME_ZONE='Australia/Adelaide';
let financeViewsToken=0,financeViewsCleanup=null,financeCharts=[],financeApexPromise=null;
let financeOverviewState=null,financeReportsState=null;
const financeMetricLabel=key=>FINANCE_METRIC_DEFS[key]?tr(FINANCE_METRIC_DEFS[key][0],FINANCE_METRIC_DEFS[key][1]):key;
const financeSourceLabel=key=>FINANCE_SOURCE_DEFS[key]?tr(FINANCE_SOURCE_DEFS[key][0],FINANCE_SOURCE_DEFS[key][1]):key;
const financeMethodLabel=key=>FINANCE_PAYMENT_METHODS[key]?tr(FINANCE_PAYMENT_METHODS[key][0],FINANCE_PAYMENT_METHODS[key][1]):'';
const financeDollars=new Intl.NumberFormat('en-AU',{maximumFractionDigits:0});
function financeAmount(value){
 if(value==null||!Number.isFinite(Number(value)))return '—';
 // Split cents before formatting so large safe integers retain both decimals.
 const cents=Math.round(Number(value)),absolute=Math.abs(cents);
 return (cents<0?'-$':'$')+financeDollars.format(Math.floor(absolute/100))+'.'+String(absolute%100).padStart(2,'0');
}
function financeMargin(value){
 if(value===null||value===undefined||!Number.isFinite(Number(value)))return '—';
 return new Intl.NumberFormat(lang,{minimumFractionDigits:0,maximumFractionDigits:2}).format(Number(value)/100)+'%';
}
function financeMetricValue(key,value){return key==='marginBps'?financeMargin(value):financeAmount(value)}
function financeMonthDate(month){const [y,m]=String(month).split('-').map(Number);return new Date(Date.UTC(y,m-1,1))}
function financeMonthLabel(month,short=false){
 if(!/^\d{4}-\d{2}$/.test(String(month)))return String(month||'—');
 return financeMonthDate(month).toLocaleDateString(lang,{timeZone:'UTC',month:'short',year:short?'2-digit':'numeric'});
}
function financeValidDate(text){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(text||'')))return false;
 const parsed=new Date(text+'T00:00:00Z');
 return Number.isFinite(parsed.getTime())&&parsed.toISOString().slice(0,10)===text&&text>='1000-01-01';
}
function financeRangeForPreset(preset,asOf){
 const anchor=financeValidDate(asOf)?asOf:today();
 const [y,m]=anchor.split('-').map(Number);
 if(preset==='lastMonth'){
  const first=new Date(Date.UTC(y,m-2,1)),last=new Date(Date.UTC(y,m-1,0));
  return {from:first.toISOString().slice(0,10),to:last.toISOString().slice(0,10)};
 }
 if(preset==='year')return {from:y+'-01-01',to:anchor};
 return {from:anchor.slice(0,8)+'01',to:anchor};
}
function financeRangeError(from,to,asOf){
 if(!financeValidDate(from)||!financeValidDate(to))return tr('Select a valid start and end date.','请选择有效的开始和结束日期。');
 if(from>to)return tr('The end date cannot be before the start date.','结束日期不能早于开始日期。');
 if(to>asOf)return tr('Future dates are not available. The range cannot end after '+fmt(asOf)+'.','不能选择未来日期，结束日期不能晚于 '+fmt(asOf)+'。');
 const [fy,fm]=from.split('-').map(Number),[ty,tm]=to.split('-').map(Number);
 if((ty-fy)*12+tm-fm>=60)return tr('Choose a range covering at most 60 calendar months.','日期范围最多覆盖 60 个自然月。');
 return '';
}
const financeRangeText=(from,to)=>financeValidDate(from)&&financeValidDate(to)?fmt(from)+' – '+fmt(to):'';
const financeToday=()=>today();
function financeHashParams(){const raw=location.hash.slice(1),at=raw.indexOf('?');return new URLSearchParams(at>=0?raw.slice(at+1):'')}
function financeSafeBack(value){return typeof value==='string'&&/^#finance-overview(?:\?[^#]*)?$/.test(value)?value:'#finance-overview'}
function financeOverviewHash(state){
 const params=new URLSearchParams();
 if(state.preset&&state.preset!=='month')params.set('preset',state.preset);
 if(state.preset==='custom'&&state.from&&state.to){params.set('from',state.from);params.set('to',state.to)}
 const query=params.toString();
 return '#finance-overview'+(query?'?'+query:'');
}
function financeBuildReportHash(input){
 const params=new URLSearchParams();
 params.set('preset',input.preset||'month');
 if(input.from)params.set('from',input.from);
 if(input.to)params.set('to',input.to);
 params.set('explore',input.explore&&FINANCE_DETAIL_METRICS.includes(input.explore)?input.explore:'operatingProfit');
 if(input.metric&&FINANCE_DETAIL_METRICS.includes(input.metric)){
  params.set('metric',input.metric);
  if(input.month)params.set('month',input.month);
  if(input.metric==='expenses'&&input.category)params.set('category',input.category);
  params.set('page',String(Math.max(1,Number(input.page)||1)));
 }
 if(input.back)params.set('back',financeSafeBack(input.back));
 return '#finance-reports?'+params.toString();
}
function financeOverviewReportHref(state,metric,options={}){
 return financeBuildReportHash({preset:state.preset,from:state.summary.from,to:state.summary.to,explore:metric,metric,
  month:options.month||null,category:options.category||null,page:1,back:financeOverviewHash(state)});
}
function financeReportDrillHref(state,metric,options={}){
 return financeBuildReportHash({preset:state.preset,from:state.summary.from,to:state.summary.to,explore:options.explore||metric,metric,
  month:options.month||null,category:options.category||null,page:1,back:state.back});
}
function financeUpdateOverviewUrl(state){
 if(!state.from||!state.to)return;
 history.replaceState(null,'',financeOverviewHash(state));
}
function financeUpdateReportsUrl(state){
 if(!state.summary||!state.from||!state.to)return;
 const params=new URLSearchParams();
 params.set('preset',state.preset);params.set('from',state.from);params.set('to',state.to);
 params.set('explore',FINANCE_DETAIL_METRICS.includes(state.exploreMetric)?state.exploreMetric:'operatingProfit');
 if(state.detail&&FINANCE_DETAIL_METRICS.includes(state.detail.metric)){
  params.set('metric',state.detail.metric);
  if(state.detail.month)params.set('month',state.detail.month);
  if(state.detail.metric==='expenses'&&state.detail.category)params.set('category',state.detail.category);
  params.set('page',String(Math.max(1,Number(state.detail.page)||1)));
 }
 if(state.back)params.set('back',financeSafeBack(state.back));
 history.replaceState(null,'','#finance-reports?'+params.toString());
}
function financeReadOverviewState(){
 const params=financeHashParams(),requested=params.get('preset');
 const preset=FINANCE_PRESETS.some(item=>item[0]===requested)?requested:'month';
 const state={preset,from:preset==='custom'?params.get('from'):null,to:preset==='custom'?params.get('to'):null,
  asOf:null,summary:null,loading:true,error:null,notice:null,seq:0,renderSeq:0};
 return state;
}
function financeReadReportsState(){
 const params=financeHashParams(),requested=params.get('preset');
 const preset=FINANCE_PRESETS.some(item=>item[0]===requested)?requested:'month';
 const from=params.get('from'),to=params.get('to');
 const rawMetric=params.get('metric'),rawExplore=params.get('explore');
 const metric=FINANCE_DETAIL_METRICS.includes(rawMetric)?rawMetric:null;
 const explore=FINANCE_DETAIL_METRICS.includes(rawExplore)?rawExplore:(metric||'operatingProfit');
 const month=params.get('month')&&/^\d{4}-\d{2}$/.test(params.get('month'))?params.get('month'):null;
 const rawCategory=params.get('category');
 const category=rawCategory&&rawCategory.length<=64?rawCategory:null;
 const rawPage=params.get('page');
 const page=rawPage&&/^[1-9][0-9]{0,7}$/.test(rawPage)?Number(rawPage):1;
 return {preset,from:from||null,to:to||null,explicitRange:Boolean(from||to),asOf:null,summary:null,loading:true,error:null,notice:null,
  exploreMetric:explore,detail:metric?{metric,month,category:metric==='expenses'?category:null,page}:null,
  detailData:null,detailLoading:false,detailError:null,back:financeSafeBack(params.get('back')),seq:0,detailSeq:0,renderSeq:0};
}
function financeDestroyCharts(){
 for(const chart of financeCharts){try{chart.destroy()}catch{}}
 financeCharts=[];
}
function financeViewsTeardownPage(){
 financeViewsToken++;
 if(financeViewsCleanup){const cleanup=financeViewsCleanup;financeViewsCleanup=null;try{cleanup()}catch{}}
 financeDestroyCharts();
 financeOverviewState=null;financeReportsState=null;
}
function ensureFinanceApexCharts(){
 if(window.ApexCharts)return Promise.resolve(window.ApexCharts);
 if(financeApexPromise)return financeApexPromise;
 financeApexPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[data-finance-apex]')){const link=document.createElement('link');link.rel='stylesheet';link.href='css/vendor/boron/apexcharts.min.css';link.dataset.financeApex='css';document.head.appendChild(link)}
  document.querySelector('script[data-finance-apex]')?.remove();
  const script=document.createElement('script');script.src='js/vendor/boron/apexcharts.min.js';script.async=true;script.dataset.financeApex='js';
  script.onload=()=>{if(window.ApexCharts)resolve(window.ApexCharts);else{financeApexPromise=null;script.remove();reject(Error('ApexCharts unavailable'))}};
  script.onerror=()=>{financeApexPromise=null;script.remove();reject(Error('ApexCharts load failed'))};
  document.head.appendChild(script);
 });
 return financeApexPromise;
}
function financeErrorText(status,context='summary'){
 if(status===403)return tr('Only administrators can view financial reports.','只有管理员可以查看财务报表。');
 if(status===400)return context==='detail'?tr('The detail filters are not valid for this report. Close the detail and choose a value again.','当前明细筛选不适用于此报表，请关闭明细后重新选择。'):tr('The date range or report filters are invalid. Choose a range within 60 calendar months and not in the future.','日期范围或报表筛选无效，请选择不超过 60 个自然月且不含未来日期的范围。');
 if(status===409)return tr('The underlying data changed. Refresh the report and try again.','财务数据已变化，请刷新报表后重试。');
 if(status===422)return tr('These amounts are outside the range this screen can display safely. Choose a shorter range.','所选金额超出当前页面可安全显示的范围，请缩小日期范围。');
 if(status===401)return tr('Your session has ended. Redirecting to sign in.','登录已失效，正在跳转登录。');
 return context==='detail'?tr('Unable to load the ledger detail. Try again.','无法加载来源明细，请重试。'):tr('Unable to load financial data. Try again.','无法加载财务数据，请重试。');
}
function financeHandleStatus(status){if(status===401){location.replace('../login.html');return true}return false}
function financeRequestFailure(state,token,pageName,status,errorNodeKey='error',context='summary'){
 if(token!==financeViewsToken||page!==pageName)return;
 state[errorNodeKey]=financeErrorText(status,context);
 if(errorNodeKey==='error')state.loading=false;else state.detailLoading=false;
}
function financeChartBase(height){
 return {chart:{height,fontFamily:'Lexend, Arial, "Microsoft YaHei", sans-serif',foreColor:'#667386',animations:{enabled:false},toolbar:{show:false},zoom:{enabled:false}},
  grid:{borderColor:'#e8edf2',strokeDashArray:3,padding:{top:8,right:10,bottom:0,left:6}},tooltip:{theme:'light'},dataLabels:{enabled:false}};
}
function financeAxisMoney(value){const n=Number(value);return Number.isFinite(n)?financeAmount(n):''}
function financeTooltipMoney(value){return financeAmount(value)}
function financeMountChart(selector,options,active){
 const target=document.querySelector(selector);
 if(!target)return;
 target.replaceChildren();
 const failed=()=>{if(active()&&target.isConnected)financeChartFallback(selector)};
 try{
  const chart=new ApexCharts(target,options);
  financeCharts.push(chart);
  Promise.resolve(chart.render()).catch(failed);
 }catch{failed()}
}
function financeChartFallback(selector){
 const el=document.querySelector(selector);if(!el)return;
 el.innerHTML=`<div class="finance-chart-fallback"><i class="ti ti-chart-line" aria-hidden="true"></i><span>${tr('Chart could not be loaded. The figures above and below are still available.','图表未能加载，上方和下方的金额仍可查看。')}</span><button type="button" class="btn btn-sm btn-outline-primary" data-finance-action="retry-charts">${icon('refresh')} ${tr('Retry chart','重试图表')}</button></div>`;
}
function financeShowChartFailure(selectors){for(const selector of selectors)financeChartFallback(selector)}
function financeControlsMarkup(prefix,state){
 const buttons=FINANCE_PRESETS.map(([key,en,cn])=>`<button type="button" class="btn btn-outline-primary finance-preset-btn" data-finance-preset="${key}" aria-pressed="false">${tr(en,cn)}</button>`).join('');
 return `<section class="card finance-filter-card"><div class="card-body">
  <div class="finance-toolbar">
   <div class="btn-group finance-preset-group" role="group" aria-label="${tr('Date range presets','日期范围快捷选择')}">${buttons}</div>
   <div class="finance-custom-range input-group"><span class="input-group-text">${icon('calendar-event')}</span><input id="${prefix}-range" class="form-control" type="text" autocomplete="off" aria-label="${tr('Custom date range','自定义日期范围')}" placeholder="${tr('Start and end date','起止日期')}"></div>
   <button type="button" id="${prefix}-refresh" class="btn btn-outline-primary finance-refresh" data-finance-refresh>${icon('refresh')} ${tr('Refresh','刷新')}</button>
  </div>
  <div class="finance-range-meta">
   <span class="finance-range-actual"><i class="ti ti-calendar-event" aria-hidden="true"></i> <span id="${prefix}-range-label"></span></span>
   <span class="finance-currency-chip">AUD</span><span class="finance-zone">${FINANCE_TIME_ZONE}</span><span id="${prefix}-asof"></span>
  </div>
  <div id="${prefix}-filter-error" class="text-danger small mt-2 d-none" role="alert"></div>
 </div></section>`;
}
function financeSetFilterError(prefix,message){const el=document.querySelector('#'+prefix+'-filter-error');if(!el)return;el.textContent=message||'';el.classList.toggle('d-none',!message)}
function financeSyncControls(prefix,state,picker){
 document.querySelectorAll('#content [data-finance-preset]').forEach(button=>{const active=button.dataset.financePreset===state.preset;button.setAttribute('aria-pressed',active?'true':'false');button.classList.toggle('active',active)});
 const range=document.querySelector('#'+prefix+'-range-label');
 if(range)range.textContent=state.from&&state.to?financeRangeText(state.from,state.to):(state.preset==='custom'?tr('Select a date range','请选择日期范围'):tr('Current month to date','本月至今'));
 const asOf=document.querySelector('#'+prefix+'-asof');if(asOf)asOf.textContent=state.asOf?tr('Data as at ','数据截至 ')+fmt(state.asOf):'';
 if(picker&&state.from&&state.to&&financeValidDate(state.from)&&financeValidDate(state.to))picker.setDate([state.from,state.to],false);
 if(picker&&state.asOf)picker.set('maxDate',state.asOf);
}
function financeCreateRangePicker(prefix,state,onRange){
 const input=document.querySelector('#'+prefix+'-range');if(!input)return null;
 return flatpickr(input,{mode:'range',dateFormat:'Y-m-d',locale:zh?'zh':'default',maxDate:state.asOf||today(),disableMobile:true,
  defaultDate:state.from&&state.to&&financeValidDate(state.from)&&financeValidDate(state.to)?[state.from,state.to]:null,
  onClose:(_,text,instance)=>{
   if(state.from&&state.to&&financeValidDate(state.from)&&financeValidDate(state.to))instance.setDate([state.from,state.to],false);
  },
  onChange:(selected,_,instance)=>{if(selected.length===2)onRange(instance.formatDate(selected[0],'Y-m-d'),instance.formatDate(selected[1],'Y-m-d'))}
 });
}
function financeNoticeMarkup(text,iconName='info-circle'){return text?`<div class="alert alert-warning finance-notice d-flex align-items-start gap-2" role="status">${icon(iconName)}<div>${esc(text)}</div></div>`:''}
function financeLoadingMarkup(message){return `<div class="card expense-state finance-state"><div class="card-body d-flex align-items-center gap-2" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span><span>${esc(message)}</span></div></div>`}
function financeErrorMarkup(message,actionLabel){
 return `<div class="card expense-state finance-state"><div class="card-body"><div class="d-flex align-items-start gap-2 text-danger" role="alert">${icon('alert-triangle')}<div>${esc(message)}</div></div><button type="button" class="btn btn-outline-primary mt-3" data-finance-action="retry-summary">${icon('refresh')} ${esc(actionLabel)}</button></div></div>`;
}
function financeDrillAnchor(value,href,label,className=''){
 return href?`<a class="finance-drill ${className}" href="${esc(href)}" aria-label="${esc(label)}">${esc(value)}</a>`:`<span class="finance-static ${className}">${esc(value)}</span>`;
}
function financeSelectedDateLabel(state,month){
 return month?financeMonthLabel(month):financeRangeText(state.summary.from,state.summary.to);
}

async function financeFetchSummary(state,token,pageName,seq,params){
 let response;
 try{response=await fetch('/api/finance/summary'+(params.toString()?'?'+params.toString():''),{cache:'no-store'})}
 catch{if(token===financeViewsToken&&page===pageName&&seq===state.seq){state.loading=false;state.error=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');financeRefreshView(state,pageName)}return null}
 if(token!==financeViewsToken||page!==pageName||seq!==state.seq)return null;
 if(financeHandleStatus(response.status))return null;
 if(!response.ok){financeRequestFailure(state,token,pageName,response.status,'error','summary');financeRefreshView(state,pageName);return null}
 try{return await response.json()}catch{if(token===financeViewsToken&&page===pageName&&seq===state.seq){state.loading=false;state.error=tr('Unable to read financial data. Try again.','无法读取财务数据，请重试。');financeRefreshView(state,pageName)}return null}
}
function financeRefreshView(state,pageName){
 if(pageName==='finance-overview')financePaintOverview(state);
 else if(pageName==='finance-reports'){financePaintReportBody(state,financeViewsToken)}
}
function financeOverviewMetric(state,metric,label){
 const value=state.summary.totals[metric];
 return financeDrillAnchor(financeMetricValue(metric,value),financeOverviewReportHref(state,metric),tr('View source records for ','查看来源明细：')+label);
}
function financeCategoryLegendMarkup(cats,state,hrefBuilder){
 return cats.map((item,index)=>{
  const label=expenseCategoryLabel(item.category),href=hrefBuilder('expenses',{category:item.category});
  return `<a class="finance-category-row" href="${esc(href)}"><span class="finance-color-dot" style="background:${FINANCE_CATEGORY_COLORS[index%FINANCE_CATEGORY_COLORS.length]}"></span><span class="finance-category-name">${esc(label)}</span><strong class="finance-category-amount">${esc(financeAmount(item.amountCents))}</strong><i class="ti ti-chevron-right" aria-hidden="true"></i></a>`;
 }).join('');
}
function financeDriverRows(state){
 const rows=[
  ['invoiced','file-invoice',['Invoices issued after discounts','折后已开票金额']],
  ['refundAdjustments','receipt-refund',['Refunds credited against revenue','冲减收入的退款']],
  ['voidAdjustments','file-x',['Voided amounts, net of prior credits','作废金额，扣除此前已冲减退款']],
  ['materials','package',['Cost of issued stock less reversals','出库耗材成本减回补']],
  ['expenses','receipt-2',['Effective operating expenses','有效日常经营费用']],
  ['payroll','user-dollar',['Payroll cost by period','按工资周期确认的工资成本']]
 ];
 return rows.map(([metric,iconName,description])=>`<a class="finance-driver-row" href="${esc(financeOverviewReportHref(state,metric))}" aria-label="${esc(tr('View source records for ','查看来源明细：')+financeMetricLabel(metric))}"><span class="finance-driver-icon">${icon(iconName)}</span><span class="finance-driver-copy"><strong>${esc(financeMetricLabel(metric))}</strong><small>${esc(tr(description[0],description[1]))}</small></span><span class="finance-driver-value">${esc(financeAmount(state.summary.totals[metric]))}</span><i class="ti ti-chevron-right finance-driver-arrow" aria-hidden="true"></i></a>`).join('');
}
function financeOverviewMarkup(state){
 if(state.loading)return financeLoadingMarkup(tr('Loading financial overview…','正在加载财务概览…'));
 if(state.error)return financeErrorMarkup(state.error,tr('Try again','重试'));
 if(!state.summary)return '';
 const summary=state.summary,t=summary.totals,cats=summary.expenseCategories||[];
 const monthlyNotice=summary.eventCount===0?tr('No transaction activity was recorded in this period. Zero values are shown as $0.00; historical balances can still be outstanding.','本期间没有记录交易活动；零值显示为 $0.00，历史未收余额仍可能存在。'):'';
 return `${financeNoticeMarkup(monthlyNotice)}
 <div class="row g-3 finance-overview-row">
  <div class="col-xl-8"><div class="card finance-hero-card h-100">
   <div class="card-header"><h4 class="header-title">${tr('Operating performance','经营表现')}</h4><span class="finance-card-note">${tr('Recognised in the selected period','所选期间的经营成果')}</span></div>
   <div class="card-body">
    <div class="finance-hero-grid">
     <div class="finance-profit-panel">
      <span class="finance-kpi-label">${financeMetricLabel('operatingProfit')}</span>
      <div class="finance-profit-value">${financeOverviewMetric(state,'operatingProfit',financeMetricLabel('operatingProfit'))}</div>
      <div class="finance-margin-line"><span>${financeMetricLabel('marginBps')}</span><strong>${financeMargin(t.marginBps)}</strong><span class="finance-margin-note">${tr('Return on net revenue','相对净收入的经营利润率')}</span></div>
     </div>
     <div class="finance-hero-stats">
      <div class="finance-hero-stat"><span class="finance-kpi-label">${financeMetricLabel('netRevenue')}</span><div class="finance-hero-stat-value">${financeOverviewMetric(state,'netRevenue',financeMetricLabel('netRevenue'))}</div><small>${tr('Invoiced less refund and void adjustments','开票金额减去退款冲减和作废冲减')}</small></div>
      <div class="finance-hero-stat"><span class="finance-kpi-label">${financeMetricLabel('grossProfit')}</span><div class="finance-hero-stat-value">${financeOverviewMetric(state,'grossProfit',financeMetricLabel('grossProfit'))}</div><small>${tr('Net revenue less materials cost','净收入减去耗材成本')}</small></div>
     </div>
    </div>
   </div>
  </div></div>
  <div class="col-xl-4"><div class="card finance-receivables-card h-100">
   <div class="card-header"><h4 class="header-title">${tr('Closing receivables','期末应收账款')}</h4><span class="finance-date-chip">${fmt(summary.to)}</span></div>
   <div class="card-body d-flex flex-column">
    <span class="finance-kpi-label">${financeMetricLabel('outstanding')}</span>
    <div class="finance-receivable-value">${financeOverviewMetric(state,'outstanding',financeMetricLabel('outstanding'))}</div>
    <div class="finance-overdue-box">
     <div><span class="finance-kpi-label">${financeMetricLabel('overdue')}</span><small>${tr('Included in closing outstanding','包含在期末未收中，不另行相加')}</small></div>
     <div class="finance-overdue-value">${financeOverviewMetric(state,'overdue',financeMetricLabel('overdue'))}</div>
    </div>
    <p class="finance-card-footnote mt-auto">${tr('Both balances are as at the range end. They are not added to recorded cash or to each other.','两个余额均为截止日余额，不与已记录现金相加，也不彼此相加。')}</p>
   </div>
  </div></div>
 </div>
 <div class="row g-3 finance-overview-row">
  <div class="col-xl-8"><div class="card finance-chart-card h-100">
   <div class="card-header"><div><h4 class="header-title">${tr('Revenue, costs and operating profit','收入、成本与经营利润趋势')}</h4><span class="finance-card-note">${tr('Monthly values. Revenue and costs are columns; operating profit is the line.','月度金额：收入和成本为柱形，经营利润为折线。')}</span></div></div>
   <div class="card-body"><div dir="ltr"><div id="finance-trend-chart" class="finance-chart finance-trend-chart"></div></div>
    <div class="finance-month-links"><span class="finance-month-links-label">${tr('Open a month','查看某月明细')}</span>${(summary.months||[]).map(month=>`<a class="finance-month-chip" href="${esc(financeOverviewReportHref(state,'operatingProfit',{month:month.month}))}">${esc(financeMonthLabel(month.month))}</a>`).join('')}</div>
   </div>
  </div></div>
  <div class="col-xl-4"><div class="card finance-category-card h-100">
   <div class="card-header"><div><h4 class="header-title">${tr('Operating expenses by category','日常经营费用分类')}</h4><span class="finance-card-note">${tr('Only effective daily expenses. Payroll and materials are separate.','仅统计有效日常经营费用，不含工资和耗材。')}</span></div></div>
   <div class="card-body">${cats.length?`<div dir="ltr"><div id="finance-expense-donut" class="finance-chart finance-category-chart"></div></div><div class="finance-category-list">${financeCategoryLegendMarkup(cats,state,(metric,opts)=>financeOverviewReportHref(state,metric,opts))}</div>`:`<div class="finance-empty-state"><i class="ti ti-receipt-off" aria-hidden="true"></i><strong>${tr('No operating expenses in this period','本期间没有日常经营费用')}</strong><span>${tr('There are no category amounts to chart. No proportions are assumed.','没有可绘制的分类金额，也不假设任何占比。')}</span></div>`}</div>
  </div></div>
 </div>
 <div class="row g-3 finance-overview-row">
  <div class="col-xl-4"><div class="card finance-driver-card h-100">
   <div class="card-header"><div><h4 class="header-title">${tr('Revenue and cost components','收入与成本构成')}</h4><span class="finance-card-note">${tr('Select a component to see the records behind it.','点击组成项目可查看背后业务记录。')}</span></div></div>
   <div class="card-body finance-driver-list">${financeDriverRows(state)}</div>
  </div></div>
  <div class="col-xl-8"><div class="card finance-cash-card h-100">
   <div class="card-header"><div><h4 class="header-title">${tr('Recorded cash movement','已记录现金收付')}</h4><span class="finance-card-note">${tr('Actual receipts and payments recorded in the selected period.','所选期间实际已记录的收款与付款。')}</span></div></div>
   <div class="card-body">
    <div class="finance-cash-warning">${icon('info-circle')}<span>${tr('Recorded net cash change excludes inventory purchase payments.','已记录现金净变动未含库存采购付款。')}</span></div>
    <div dir="ltr"><div id="finance-cash-chart" class="finance-chart finance-cash-chart"></div></div>
    <div class="finance-cash-figures">
     <div class="finance-cash-figure"><span>${financeMetricLabel('receipts')}</span><strong>${financeOverviewMetric(state,'receipts',financeMetricLabel('receipts'))}</strong></div>
     <div class="finance-cash-figure"><span>${financeMetricLabel('refunds')}</span><strong>${financeOverviewMetric(state,'refunds',financeMetricLabel('refunds'))}</strong></div>
     <div class="finance-cash-figure"><span>${financeMetricLabel('netReceipts')}</span><strong>${financeOverviewMetric(state,'netReceipts',financeMetricLabel('netReceipts'))}</strong></div>
     <div class="finance-cash-figure"><span>${financeMetricLabel('expensePayments')}</span><strong>${financeOverviewMetric(state,'expensePayments',financeMetricLabel('expensePayments'))}</strong></div>
     <div class="finance-cash-figure"><span>${financeMetricLabel('payrollPayments')}</span><strong>${financeOverviewMetric(state,'payrollPayments',financeMetricLabel('payrollPayments'))}</strong></div>
     <div class="finance-cash-figure finance-cash-net"><span>${financeMetricLabel('recordedCashChange')}</span><strong>${financeOverviewMetric(state,'recordedCashChange',financeMetricLabel('recordedCashChange'))}</strong></div>
    </div>
    <div class="finance-purchases-box">
     <span class="finance-driver-icon">${icon('truck-delivery')}</span>
     <div class="finance-purchases-copy"><strong>${financeMetricLabel('purchases')}</strong><small>${tr('Recorded on stock receipt date. Inventory purchases have no payment date and are separate from cash movement.','按入库日期记录；采购入库没有实际付款日期，因此单列且不计入现金变动。')}</small></div>
     <div class="finance-purchases-value">${financeOverviewMetric(state,'purchases',financeMetricLabel('purchases'))}</div>
    </div>
   </div>
  </div></div>
 </div>`;
}
function financePaintOverview(state){
 const box=document.querySelector('#finance-overview-results');if(!box)return;
 if(state.loading)box.setAttribute('aria-busy','true');else box.removeAttribute('aria-busy');
 box.innerHTML=financeOverviewMarkup(state);
 box.classList.toggle('finance-overview-long',Boolean(state.summary)&&['operatingProfit','netRevenue','grossProfit','outstanding','overdue','recordedCashChange'].some(key=>financeAmount(state.summary.totals[key]).length>16));
}
async function financeLoadOverview(token,state,picker,opts={}){
 if(token!==financeViewsToken||page!=='finance-overview')return;
 const seq=++state.seq;
 state.loading=true;state.error=null;state.notice=null;state.summary=null;state.renderSeq++;
 financeDestroyCharts();financePaintOverview(state);
 let data=null;
 if(state.preset==='custom'){
  const invalid=financeRangeError(state.from,state.to,state.asOf||financeToday());
  if(invalid){state.loading=false;state.error=invalid;financePaintOverview(state);return}
  const params=new URLSearchParams({from:state.from,to:state.to});
  data=await financeFetchSummary(state,token,'finance-overview',seq,params);
 }else if(state.preset==='month'&&(state.asOf===null||opts.refresh)){
  data=await financeFetchSummary(state,token,'finance-overview',seq,new URLSearchParams());
 }else if(state.asOf===null){
  const boot=await financeFetchSummary(state,token,'finance-overview',seq,new URLSearchParams());
  if(!boot||token!==financeViewsToken||seq!==state.seq)return;
  state.asOf=boot.asOf;
  const range=financeRangeForPreset(state.preset,state.asOf);
  data=await financeFetchSummary(state,token,'finance-overview',seq,new URLSearchParams(range));
 }else{
  const range=financeRangeForPreset(state.preset,state.asOf);
  data=await financeFetchSummary(state,token,'finance-overview',seq,new URLSearchParams(range));
 }
 if(!data||token!==financeViewsToken||seq!==state.seq||page!=='finance-overview')return;
 state.summary=data;state.asOf=data.asOf;state.from=data.from;state.to=data.to;state.loading=false;state.error=null;
 financeUpdateOverviewUrl(state);
 const reportsLink=document.querySelector('[data-open-reports]');
 if(reportsLink)reportsLink.href=financeOverviewReportHref(state,null);
 if(picker)financeSyncControls('finance-overview',state,picker);else financeSyncControls('finance-overview',state,null);
 financePaintOverview(state);
 financeRenderOverviewCharts(token,state,state.renderSeq,data);
}
function financeTrendOptions(state,data){
 const months=data.months||[];
 const names=[financeMetricLabel('netRevenue'),financeMetricLabel('operatingCosts'),financeMetricLabel('operatingProfit')];
 const metrics=['netRevenue','operatingCosts','operatingProfit'];
 const options=financeChartBase(370);
 const single=months.length===1;
 return Object.assign(options,{
  series:[{name:names[0],type:'column',data:months.map(m=>m.totals.netRevenue)},{name:names[1],type:'column',data:months.map(m=>m.totals.operatingCosts)},{name:names[2],type:'line',data:months.map(m=>m.totals.operatingProfit)}],
  colors:['#f0a23c','#7b8794','#15976e'],stroke:{width:[0,0,3],curve:'smooth'},
  plotOptions:{bar:{columnWidth:single?'30%':'48%',borderRadius:3}},
  markers:{size:single?4:0,hover:{size:5}},
  dataLabels:{enabled:single,formatter:value=>financeAmount(value),style:{fontSize:'11px',fontWeight:600,colors:['#a35d08','#536273','#0d7355']},background:{enabled:false},offsetY:2},
  xaxis:{type:'category',categories:months.map(m=>financeMonthLabel(m.month,true)),axisBorder:{show:false},axisTicks:{show:false},labels:{rotate:0,hideOverlappingLabels:true,trim:false,style:{fontSize:'11px'}}},
  yaxis:{labels:{formatter:financeAxisMoney,style:{fontSize:'11px'}}},
  legend:{show:true,position:'top',horizontalAlign:'left',fontSize:'12px',offsetY:-2,markers:{size:5}},
  annotations:{yaxis:[{y:0,borderColor:'#aab4bf',strokeDashArray:3,label:{text:'0',style:{background:'transparent',color:'#7b8794'}}}]},
  tooltip:{...options.tooltip,shared:true,intersect:false,y:{formatter:financeTooltipMoney}},
  chart:{...options.chart,type:'line',height:370,events:{dataPointSelection:(event,chart,config)=>{if(months[config.dataPointIndex]&&metrics[config.seriesIndex])location.hash=financeOverviewReportHref(state,metrics[config.seriesIndex],{month:months[config.dataPointIndex].month})}}}
 });
}
function financeCashOptions(state,data){
 const months=data.months||[];
 const options=financeChartBase(320);
 const single=months.length===1;
 const series=[
  {name:financeMetricLabel('receipts'),data:months.map(m=>m.totals.receipts)},
  {name:financeMetricLabel('refunds'),data:months.map(m=>m.totals.refunds?-m.totals.refunds:0)},
  {name:financeMetricLabel('expensePayments'),data:months.map(m=>m.totals.expensePayments?-m.totals.expensePayments:0)},
  {name:financeMetricLabel('payrollPayments'),data:months.map(m=>m.totals.payrollPayments?-m.totals.payrollPayments:0)}
 ];
 return Object.assign(options,{
  series,colors:['#f0a23c','#df6256','#7b8794','#4f7c95'],stroke:{show:true,width:2,colors:['transparent']},
  plotOptions:{bar:{columnWidth:single?'26%':'55%',borderRadius:3}},
  xaxis:{categories:months.map(m=>financeMonthLabel(m.month,true)),axisBorder:{show:false},axisTicks:{show:false},labels:{rotate:0,hideOverlappingLabels:true,trim:false,style:{fontSize:'11px'}}},
  yaxis:{labels:{formatter:financeAxisMoney,style:{fontSize:'11px'}}},
  legend:{show:true,position:'top',horizontalAlign:'left',fontSize:'12px',offsetY:-2,markers:{size:5},itemMargin:{horizontal:8,vertical:2}},
  annotations:{yaxis:[{y:0,borderColor:'#aab4bf',strokeDashArray:3}]},
  tooltip:{...options.tooltip,shared:true,intersect:false,y:{formatter:financeTooltipMoney}},
  chart:{...options.chart,type:'bar',height:320}
 });
}
function financeExpenseDonutOptions(state,data){
 const cats=data.expenseCategories||[];
 const options=financeChartBase(285);
 return Object.assign(options,{
  chart:{...options.chart,type:'donut',height:285},
  series:cats.map(item=>item.amountCents),
  labels:cats.map(item=>expenseCategoryLabel(item.category)),
  colors:cats.map((_,index)=>FINANCE_CATEGORY_COLORS[index%FINANCE_CATEGORY_COLORS.length]),
  stroke:{width:2,colors:['#ffffff']},
  legend:{show:false},
  plotOptions:{pie:{donut:{size:'63%',labels:{show:true,name:{show:true,fontSize:'12px',color:'#667386',offsetY:18},value:{show:true,fontSize:'21px',fontWeight:700,color:'#18202e',offsetY:-18,formatter:value=>financeAmount(value)},total:{show:true,showAlways:true,label:financeMetricLabel('expenses'),fontSize:'12px',color:'#667386',formatter:()=>financeAmount(data.totals.expenses)}}}}},
  tooltip:{...options.tooltip,y:{formatter:financeTooltipMoney}},
  chart:{...options.chart,type:'donut',height:285,events:{dataPointSelection:(event,chart,config)=>{if(cats[config.dataPointIndex])location.hash=financeOverviewReportHref(state,'expenses',{category:cats[config.dataPointIndex].category})}}}
 });
}
async function financeRenderOverviewCharts(token,state,renderSeq,data){
 const active=()=>token===financeViewsToken&&page==='finance-overview'&&financeOverviewState===state&&state.renderSeq===renderSeq&&Boolean(document.querySelector('#finance-trend-chart'));
 if(!active())return;
 let Apex;
 try{Apex=await ensureFinanceApexCharts()}catch{if(active())financeShowChartFailure(['#finance-trend-chart','#finance-cash-chart',...(data.expenseCategories||[]).length?['#finance-expense-donut']:[]]);return}
 if(!active()||!window.ApexCharts)return;
 financeDestroyCharts();
 const add=(selector,options)=>financeMountChart(selector,options,active);
 add('#finance-trend-chart',financeTrendOptions(state,data));
 add('#finance-cash-chart',financeCashOptions(state,data));
 if((data.expenseCategories||[]).length)add('#finance-expense-donut',financeExpenseDonutOptions(state,data));
}
function financeOverviewPage(){
 if(!isAdmin())return;
 const token=financeViewsToken;
 const state=financeReadOverviewState();financeOverviewState=state;
 document.title=labels['finance-overview']+' · X Termite';
 $('#content').innerHTML=`<div class="heading finance-page-heading"><div><h1>${labels['finance-overview']}</h1><p class="finance-subtitle">${tr('Revenue, profit, receivables and recorded cash at a glance.','快速了解收入、利润、未收与已记录现金。')}</p></div><a class="btn btn-outline-primary" data-open-reports href="#finance-reports">${icon('chart-line')} ${tr('Open reports','打开财务报表')}</a></div>
  ${financeControlsMarkup('finance-overview',state)}<div id="finance-overview-results"></div>`;
 const root=$('#content'),controller=new AbortController();
 const picker=financeCreateRangePicker('finance-overview',state,(from,to)=>{
  const invalid=financeRangeError(from,to,state.asOf||financeToday());
  if(invalid){financeSetFilterError('finance-overview',invalid);return}
  financeSetFilterError('finance-overview','');
  state.preset='custom';state.from=from;state.to=to;financeUpdateOverviewUrl(state);financeSyncControls('finance-overview',state,picker);financeLoadOverview(token,state,picker);
 });
 root.addEventListener('click',event=>{
  const presetBtn=event.target.closest('[data-finance-preset]');
  if(presetBtn){
   const preset=presetBtn.dataset.financePreset;
   if(preset==='custom'){if(picker){picker.open();picker.altInput?.focus()}return}
   const range=financeRangeForPreset(preset,state.asOf||financeToday());
   state.preset=preset;state.from=range.from;state.to=range.to;financeSetFilterError('finance-overview','');financeUpdateOverviewUrl(state);financeSyncControls('finance-overview',state,picker);financeLoadOverview(token,state,picker);return;
  }
  if(event.target.closest('[data-finance-refresh]')){financeLoadOverview(token,state,picker,{refresh:true});return}
  const action=event.target.closest('[data-finance-action]')?.dataset.financeAction;
  if(action==='retry-summary'){financeLoadOverview(token,state,picker);return}
  if(action==='retry-charts'&&state.summary){state.renderSeq++;financeRenderOverviewCharts(token,state,state.renderSeq,state.summary)}
 },{signal:controller.signal});
 financeViewsCleanup=()=>{controller.abort();if(picker)picker.destroy();financeDestroyCharts()};
 financeSyncControls('finance-overview',state,picker);
 financeLoadOverview(token,state,picker);
}

function financeReportTotalsMarkup(state){
 const t=state.summary.totals,keyMetrics=new Set(['netRevenue','grossProfit','operatingProfit','recordedCashChange']);
 return `<div class="card finance-totals-card"><div class="card-header"><div><h4 class="header-title">${tr('Totals for the selected period','所选期间合计')}</h4><span class="finance-card-note">${tr('Select any amount to see its signed source records. Operating margin has no separate ledger detail.','点击任意金额可查看带符号贡献的来源记录；经营利润率没有单独流水明细。')}</span></div></div>
 <div class="card-body pt-2"><div class="row g-4">${FINANCE_METRIC_GROUPS.map(group=>`<div class="col-xl-3 col-md-6 finance-total-group"><h5 class="finance-total-group-title">${esc(tr(group.title[0],group.title[1]))}</h5>${group.keys.map(key=>{const label=financeMetricLabel(key),value=financeMetricValue(key,t[key]);const href=key==='marginBps'?null:financeReportDrillHref(state,key);return `<div class="finance-total-row${keyMetrics.has(key)?' is-key':''}"><span class="finance-total-label">${esc(label)}</span>${financeDrillAnchor(value,href,label+' '+value,'finance-total-value')}</div>`}).join('')}</div>`).join('')}</div></div></div>`;
}
function financeMonthlyExplorerMarkup(state){
 const summary=state.summary,metric=FINANCE_DETAIL_METRICS.includes(state.exploreMetric)?state.exploreMetric:'operatingProfit',months=summary.months||[];
 const options=FINANCE_METRIC_GROUPS.map(group=>{const usable=group.keys.filter(key=>key!=='marginBps');return usable.length?`<optgroup label="${esc(tr(group.title[0],group.title[1]))}">${usable.map(key=>`<option value="${key}"${key===metric?' selected':''}>${esc(financeMetricLabel(key))}</option>`).join('')}</optgroup>`:''}).join('');
 const rows=months.map(month=>{const value=financeMetricValue(metric,month.totals[metric]);return `<tr><td data-label="${tr('Month','月份')}"><strong>${esc(financeMonthLabel(month.month))}</strong></td><td data-label="${tr('Period covered','统计区间')}">${esc(financeRangeText(month.from,month.to))}</td><td data-label="${esc(financeMetricLabel(metric))}">${financeDrillAnchor(value,financeReportDrillHref(state,metric,{month:month.month,explore:metric}),financeMetricLabel(metric)+' '+financeMonthLabel(month.month))}</td></tr>`}).join('');
 const totalValue=financeMetricValue(metric,summary.totals[metric]);
 return `<div class="col-xl-8"><div class="card finance-explorer-card h-100"><div class="card-header"><div><h4 class="header-title">${tr('Monthly report','月度报表')}</h4><span class="finance-card-note">${tr('Choose a metric, then select a month or chart point for its source records.','选择指标后点击月份或图表数据点，可查看该数字的业务来源。')}</span></div></div>
  <div class="card-body">
   <div class="finance-explorer-toolbar"><div class="finance-metric-picker"><label class="form-label" for="finance-explore-metric">${tr('Report metric','报表指标')}</label><select id="finance-explore-metric" class="form-select">${options}</select></div><div class="finance-explorer-total"><span>${esc(financeMetricLabel(metric))} · ${tr('range total','区间合计')}</span><strong>${esc(totalValue)}</strong><a class="btn btn-sm btn-outline-primary" href="${esc(financeReportDrillHref(state,metric,{explore:metric}))}">${icon('list-details')} ${tr('View detail','查看明细')}</a></div></div>
   <div dir="ltr"><div id="finance-monthly-chart" class="finance-chart finance-monthly-chart"></div></div>
   ${months.length?`<div class="table-responsive"><table class="table table-sm finance-monthly-table mb-0"><thead class="bg-light-subtle"><tr><th scope="col">${tr('Month','月份')}</th><th scope="col">${tr('Period covered','统计区间')}</th><th scope="col" class="text-end">${esc(financeMetricLabel(metric))}</th></tr></thead><tbody>${rows}</tbody></table></div><div class="finance-monthly-total"><span>${tr('Reported total','后端合计')} · ${esc(financeMetricLabel(metric))}</span>${financeDrillAnchor(totalValue,financeReportDrillHref(state,metric,{explore:metric}),financeMetricLabel(metric)+' total','finance-monthly-total-value')}</div>`:`<div class="finance-empty-state"><i class="ti ti-calendar-off" aria-hidden="true"></i><strong>${tr('No months in this report','此报表没有月份数据')}</strong></div>`}
  </div></div></div>`;
}
function financeCategoryPanelMarkup(state){
 const cats=state.summary.expenseCategories||[];
 return `<div class="col-xl-4"><div class="card finance-report-category-card"><div class="card-header"><div><h4 class="header-title">${tr('Operating expenses by category','日常经营费用分类')}</h4><span class="finance-card-note">${tr('Use a bar or a category row to list the underlying expenses.','点击柱形或分类行可查看对应的支出记录。')}</span></div></div><div class="card-body">${cats.length?`<div dir="ltr"><div id="finance-expense-category-chart" class="finance-chart finance-category-bar-chart"></div></div><div class="finance-category-list finance-report-category-list">${financeCategoryLegendMarkup(cats,state,(metric,opts)=>financeReportDrillHref(state,metric,{...opts,explore:'expenses'}))}</div>`:`<div class="finance-empty-state"><i class="ti ti-receipt-off" aria-hidden="true"></i><strong>${tr('No operating expenses in this period','本期间没有日常经营费用')}</strong><span>${tr('There are no categories to chart. No proportions are assumed.','没有可绘制的分类，也不假设任何占比。')}</span></div>`}</div></div></div>`;
}
function financeItemReference(item){
 let primary='',secondary='';
 if(item.invoiceNumber){primary=item.invoiceNumber;if(['receipt','refund'].includes(item.source))secondary=financeMethodLabel(item.method)}
 else if(item.payrollNumber){primary=item.payrollNumber}
 else if(['expense','expensePayment'].includes(item.source)){primary='#'+item.sourceId;if(item.category)secondary=expenseCategoryLabel(item.category)}
 else if(item.productId){primary=item.productId;if(item.productCategory)secondary=tr('Product category: ','商品类别：')+item.productCategory}
 else primary=item.sourceId||'—';
 if(['issue','reverse','receive'].includes(item.source)&&item.productId&&item.invoiceNumber)secondary=tr('Product: ','商品：')+item.productId;
 return {primary,secondary};
}
function financeItemHref(item){
 if(item.invoiceNumber&&item.serviceId)return invoiceLink({id:item.serviceId,invoiceNo:item.invoiceNumber});
 return null;
}
function financeDetailPagination(data){
 const shown=data.total?`${(data.page-1)*data.limit+1}–${Math.min(data.page*data.limit,data.total)}`:'0';
 if(data.pages<=1)return `<div class="finance-detail-pagination text-muted small">${tr('Showing '+shown+' of '+data.total,'显示 '+shown+'，共 '+data.total+' 条')}</div>`;
 const control=(number,content,label)=>`<li class="page-item${number===data.page?' active':''}"><button type="button" class="page-link" data-finance-detail-page="${number}" aria-label="${esc(label)}" ${number===data.page?'aria-current="page"':''} ${number<1||number>data.pages?'disabled':''}>${content}</button></li>`;
 const first=Math.max(1,Math.min(data.page-2,data.pages-4));
 const numbers=Array.from({length:Math.min(5,data.pages)},(_,index)=>control(first+index,first+index,tr('Page '+String(first+index),'第 '+String(first+index)+' 页'))).join('');
 return `<div class="finance-detail-pagination d-flex align-items-center justify-content-between flex-wrap gap-2"><small class="text-muted">${tr('Showing '+shown+' of '+data.total,'显示 '+shown+'，共 '+data.total+' 条')}</small><nav aria-label="${tr('Ledger pages','流水分页')}"><ul class="pagination pagination-sm mb-0">${control(data.page-1,icon('chevron-left'),tr('Previous page','上一页'))}${numbers}${control(data.page+1,icon('chevron-right'),tr('Next page','下一页'))}</ul></nav></div>`;
}
function financeDetailMarkup(state){
 const detail=state.detail;if(!detail)return '';
 const label=financeMetricLabel(detail.metric);
 let context=detail.month?financeMonthLabel(detail.month):tr('Full selected range','完整所选区间');
 if(detail.metric==='expenses'&&detail.category)context+=' · '+expenseCategoryLabel(detail.category);
 let content='';
 if(state.detailLoading)content=financeLoadingMarkup(tr('Loading source records…','正在加载来源明细…'));
 else if(state.detailError)content=financeErrorMarkup(state.detailError,tr('Retry detail','重试明细')).replace('data-finance-action="retry-summary"','data-finance-action="retry-detail"');
 else if(state.detailData){
  const data=state.detailData,rows=data.items||[];
  const totals=`<div class="finance-detail-summary"><div><span>${tr('Total contribution','贡献合计')}</span><strong class="${data.totalCents<0?'finance-negative':'finance-positive'}">${esc(financeAmount(data.totalCents))}</strong></div><div><span>${tr('Source entries','来源条数')}</span><strong>${esc(String(data.total))}</strong></div><div><span>${tr('Report metric','报表指标')}</span><strong>${esc(label)}</strong></div></div>`;
  const body=rows.length?`<div class="table-responsive"><table class="table table-hover finance-detail-table mb-0"><thead class="bg-light-subtle"><tr><th scope="col">${tr('Date','日期')}</th><th scope="col">${tr('Source','来源')}</th><th scope="col">${tr('Business number','业务编号')}</th><th scope="col" class="text-end">${tr('Contribution (AUD)','贡献金额（澳元）')}</th><th scope="col" class="text-start">${tr('Actions','操作')}</th></tr></thead><tbody>${rows.map(item=>{const source=financeSourceLabel(item.source),ref=financeItemReference(item),href=financeItemHref(item),contribution=financeAmount(item.contributionCents);return `<tr><td data-label="${tr('Date','日期')}">${esc(fmt(item.date))}</td><td data-label="${tr('Source','来源')}"><strong>${esc(source)}</strong></td><td data-label="${tr('Business number','业务编号')}"><span class="finance-ref-main">${esc(ref.primary)}</span>${ref.secondary?`<small>${esc(ref.secondary)}</small>`:''}</td><td data-label="${tr('Contribution (AUD)','贡献金额（澳元）')}" class="text-end"><strong class="${item.contributionCents<0?'finance-negative':'finance-positive'}">${esc(contribution)}</strong></td><td data-label="${tr('Actions','操作')}" class="finance-eye-cell">${href?`<a class="finance-eye-link" href="${esc(href)}" title="${tr('View invoice','查看发票')}" aria-label="${esc(tr('View invoice ','查看发票 ')+ref.primary)}">${icon('eye')}</a>`:'<span class="finance-no-link" aria-label="'+esc(tr('No linked source page','无来源页面'))+'">—</span>'}</td></tr>`}).join('')}</tbody></table></div>${financeDetailPagination(data)}`:`<div class="finance-empty-state finance-detail-empty"><i class="ti ti-list-search" aria-hidden="true"></i><strong>${tr('No source records contribute to this metric','没有来源记录贡献此指标')}</strong><span>${tr('The reported total is '+financeAmount(data.totalCents)+'. There are no ledger rows to list for this selection.','后端合计为 '+financeAmount(data.totalCents)+'，当前筛选没有可列出的流水。')}</span></div>${financeDetailPagination(data)}`;
  content=totals+body;
 }
 return `<section class="card finance-detail-card" aria-labelledby="finance-detail-title"><div class="card-header"><div><h4 class="header-title" id="finance-detail-title">${tr('Ledger detail','来源流水明细')} · ${esc(label)}</h4><span class="finance-card-note">${esc(context)} · ${esc(financeRangeText(state.summary.from,state.summary.to))}</span></div><button type="button" class="btn btn-sm btn-outline-primary finance-detail-close" data-finance-detail-close aria-label="${tr('Close detail','关闭明细')}">${icon('x')} ${tr('Close','关闭')}</button></div><div class="card-body">${content}</div></section>`;
}
function financeReportBodyMarkup(state){
 const monthlyNotice=state.notice?financeNoticeMarkup(state.notice,'alert-triangle'):'';
 const emptyNotice=state.summary.eventCount===0&&!state.notice?tr('No transaction activity was recorded in this period. Zero values are shown as $0.00; historical balances can still be outstanding.','本期间没有记录交易活动；零值显示为 $0.00，历史未收余额仍可能存在。'):'';
 return `${monthlyNotice}${financeNoticeMarkup(emptyNotice)}
  ${financeReportTotalsMarkup(state)}
  <div class="row g-3 finance-overview-row">${financeMonthlyExplorerMarkup(state)}${financeCategoryPanelMarkup(state)}</div>
  <div id="finance-detail-region" style="scroll-margin-top:110px">${financeDetailMarkup(state)}</div>`;
}
function financePaintReportBody(state,token){
 const box=document.querySelector('#finance-report-body');if(!box)return;
 releaseSelects(box);financeDestroyCharts();state.renderSeq++;
 if(state.loading){box.setAttribute('aria-busy','true');box.innerHTML=financeLoadingMarkup(tr('Loading financial reports…','正在加载财务报表…'));return}
 box.removeAttribute('aria-busy');
 if(state.error){box.innerHTML=financeErrorMarkup(state.error,tr('Try again','重试'));return}
 if(!state.summary){box.innerHTML='';return}
 box.innerHTML=financeReportBodyMarkup(state);enhanceSelects(box);
 const renderSeq=state.renderSeq;
 financeRenderReportCharts(token,state,renderSeq);
}
function financeUpdateReportDetailRegion(state){
 const region=document.querySelector('#finance-detail-region');if(region)region.innerHTML=financeDetailMarkup(state);
}
function financeMetricColor(metric){
 if(['receipts','refunds','netReceipts','expensePayments','payrollPayments','recordedCashChange'].includes(metric))return '#15976e';
 if(['outstanding','overdue'].includes(metric))return '#df6256';
 if(['materials','expenses','payroll','operatingCosts'].includes(metric))return '#d9822b';
 return '#f0a23c';
}
function financeMonthlyOptions(state){
 const summary=state.summary,metric=FINANCE_DETAIL_METRICS.includes(state.exploreMetric)?state.exploreMetric:'operatingProfit';
 const months=summary.months||[],label=financeMetricLabel(metric),single=months.length===1;
 const options=financeChartBase(270);
 const pickMonth=(event,chart,config)=>{if(months[config.dataPointIndex])location.hash=financeReportDrillHref(state,metric,{month:months[config.dataPointIndex].month,explore:metric})};
 return Object.assign(options,{
  chart:{...options.chart,type:'area',height:270,events:{dataPointSelection:pickMonth,markerClick:pickMonth}},
  series:[{name:label,data:months.map(month=>month.totals[metric]??null)}],colors:[financeMetricColor(metric)],stroke:{width:2.5,curve:'smooth'},markers:{size:single?5:3,hover:{size:6}},
  fill:{type:'gradient',gradient:{shadeIntensity:1,opacityFrom:.3,opacityTo:.03,stops:[0,100]}},
  dataLabels:{enabled:single,formatter:value=>financeAmount(value),style:{fontSize:'11px',fontWeight:600,colors:[financeMetricColor(metric)]},background:{enabled:false},offsetY:2},
  xaxis:{type:'category',categories:months.map(month=>financeMonthLabel(month.month,true)),axisBorder:{show:false},axisTicks:{show:false},labels:{rotate:0,hideOverlappingLabels:true,trim:false,style:{fontSize:'11px'}}},
  yaxis:{labels:{formatter:financeAxisMoney,style:{fontSize:'11px'}}},legend:{show:false},
  annotations:{yaxis:[{y:0,borderColor:'#aab4bf',strokeDashArray:3}]},
  tooltip:{...options.tooltip,shared:false,intersect:false,y:{formatter:financeTooltipMoney}}
 });
}
function financeCategoryBarOptions(state){
 const cats=state.summary.expenseCategories||[],labels=cats.map(item=>expenseCategoryLabel(item.category));
 const options=financeChartBase(Math.max(230,Math.min(460,cats.length*48+50)));
 return Object.assign(options,{
  chart:{...options.chart,type:'bar',height:Math.max(230,Math.min(460,cats.length*48+50)),events:{dataPointSelection:(event,chart,config)=>{if(cats[config.dataPointIndex])location.hash=financeReportDrillHref(state,'expenses',{category:cats[config.dataPointIndex].category,explore:'expenses'})}}},
  series:[{name:financeMetricLabel('expenses'),data:cats.map(item=>item.amountCents)}],colors:cats.map((_,index)=>FINANCE_CATEGORY_COLORS[index%FINANCE_CATEGORY_COLORS.length]),
  plotOptions:{bar:{horizontal:true,distributed:true,barHeight:'58%',borderRadius:3}},grid:{...options.grid,padding:{top:0,right:11,bottom:0,left:4},xaxis:{lines:{show:false}},yaxis:{lines:{show:false}}},
  legend:{show:false},
  xaxis:{categories:labels,labels:{show:!cats.some(item=>Math.abs(item.amountCents)>=100000000),formatter:financeAxisMoney,style:{fontSize:'10px'}},axisBorder:{show:false},axisTicks:{show:false}},
  yaxis:{labels:{style:{fontSize:'11px',fontWeight:500},maxWidth:126},axisBorder:{show:false},axisTicks:{show:false}},
  tooltip:{...options.tooltip,intersect:true,shared:false,y:{formatter:financeTooltipMoney}}
 });
}
async function financeRenderReportCharts(token,state,renderSeq){
 const active=()=>token===financeViewsToken&&page==='finance-reports'&&financeReportsState===state&&state.renderSeq===renderSeq&&Boolean(document.querySelector('#finance-monthly-chart'));
 if(!active())return;
 const cats=state.summary.expenseCategories||[];
 let Apex;
 try{Apex=await ensureFinanceApexCharts()}catch{if(active())financeShowChartFailure(['#finance-monthly-chart',...(cats.length?['#finance-expense-category-chart']:[])]);return}
 if(!active()||!window.ApexCharts)return;
 financeDestroyCharts();
 const add=(selector,options)=>financeMountChart(selector,options,active);
 add('#finance-monthly-chart',financeMonthlyOptions(state));
 if(cats.length)add('#finance-expense-category-chart',financeCategoryBarOptions(state));
}
function financePaintReportDetailError(state,message){state.detailLoading=false;state.detailError=message;financeUpdateReportDetailRegion(state)}
async function financeLoadReportDetail(token,state){
 const detail=state.detail;if(!detail||!state.summary)return;
 if(token!==financeViewsToken||page!=='finance-reports'||financeReportsState!==state)return;
 const seq=++state.detailSeq;
 state.detailLoading=true;state.detailError=null;state.detailData=null;financeUpdateReportDetailRegion(state);
 const params=new URLSearchParams({from:state.summary.from,to:state.summary.to,metric:detail.metric,page:String(detail.page||1),version:state.summary.version});
 if(detail.month)params.set('month',detail.month);
 if(detail.metric==='expenses'&&detail.category)params.set('category',detail.category);
 let response;
 try{response=await fetch('/api/finance/details?'+params.toString(),{cache:'no-store'})}
 catch{if(token===financeViewsToken&&seq===state.detailSeq&&page==='finance-reports'&&financeReportsState===state){state.detailLoading=false;state.detailError=tr('Unable to connect. Check your network and try again.','网络连接失败，请检查网络后重试。');financeUpdateReportDetailRegion(state)}return}
 if(token!==financeViewsToken||seq!==state.detailSeq||page!=='finance-reports'||financeReportsState!==state)return;
 if(financeHandleStatus(response.status))return;
 if(response.status===409){
  state.detail=null;state.detailData=null;state.detailLoading=false;state.detailError=null;state.detailSeq++;state.notice=tr('The data changed while you were viewing it. The previous detail was closed and the report totals were refreshed. Open the number again to see the new source records.','查看期间数据已发生变化，旧明细已关闭并重新加载报表合计；请再次点击金额查看最新来源记录。');
  financeUpdateReportsUrl(state);financeUpdateReportDetailRegion(state);notify(state.notice);
  await financeLoadReports(token,state,{keepNotice:true});return;
 }
 if(!response.ok){financePaintReportDetailError(state,financeErrorText(response.status,'detail'));return}
 let data;
 try{data=await response.json()}catch{if(token!==financeViewsToken||seq!==state.detailSeq||financeReportsState!==state)return;financePaintReportDetailError(state,tr('Unable to read the ledger detail. Try again.','无法读取来源明细，请重试。'));return}
 if(token!==financeViewsToken||seq!==state.detailSeq||page!=='finance-reports'||financeReportsState!==state)return;
 state.detailData=data;state.detailLoading=false;state.detailError=null;
 state.detail={...state.detail,page:data.page,month:data.month??state.detail.month,category:data.category??state.detail.category};
 financeUpdateReportsUrl(state);financeUpdateReportDetailRegion(state);
}
async function financeLoadReports(token,state,opts={}){
 if(token!==financeViewsToken||page!=='finance-reports')return;
 const seq=++state.seq;
 state.loading=true;state.error=null;state.summary=null;state.detailSeq++;
 if(!opts.keepNotice)state.notice=null;
 if(!opts.keepDetail){state.detail=null;state.detailData=null;state.detailLoading=false;state.detailError=null}
 else if(state.detail){state.detailData=null;state.detailLoading=true;state.detailError=null}
 financePaintReportBody(state,token);
 let data=null;
 if(state.explicitRange){
  if(!financeValidDate(state.from)||!financeValidDate(state.to)){state.loading=false;state.error=tr('The report date range is invalid. Select a valid start and end date.','报表日期范围无效，请选择有效的开始和结束日期。');financePaintReportBody(state,token);return}
  data=await financeFetchSummary(state,token,'finance-reports',seq,new URLSearchParams({from:state.from,to:state.to}));
 }else if(state.asOf===null&&state.preset==='month'){
  data=await financeFetchSummary(state,token,'finance-reports',seq,new URLSearchParams());
 }else if(state.asOf===null){
  const boot=await financeFetchSummary(state,token,'finance-reports',seq,new URLSearchParams());
  if(!boot||token!==financeViewsToken||seq!==state.seq)return;
  state.asOf=boot.asOf;
  data=await financeFetchSummary(state,token,'finance-reports',seq,new URLSearchParams(financeRangeForPreset(state.preset,state.asOf)));
 }else{
  data=await financeFetchSummary(state,token,'finance-reports',seq,new URLSearchParams(financeRangeForPreset(state.preset,state.asOf)));
 }
 if(!data||token!==financeViewsToken||seq!==state.seq||page!=='finance-reports')return;
 state.summary=data;state.asOf=data.asOf;state.from=data.from;state.to=data.to;state.explicitRange=true;state.loading=false;state.error=null;
 financeUpdateReportsUrl(state);
 financeSyncControls('finance-reports',state,state.picker||null);
 financePaintReportBody(state,token);
 if(state.detail){
  const title=document.querySelector('#finance-detail-region');
  if(title){
   title.tabIndex=-1;
   title.focus({preventScroll:true});
   title.scrollIntoView({block:'start'});
  }
  await financeLoadReportDetail(token,state);
 }
}
function financeReportsPage(){
 if(!isAdmin())return;
 const token=financeViewsToken;
 const state=financeReadReportsState();financeReportsState=state;
 document.title=labels['finance-reports']+' · X Termite';
 $('#content').innerHTML=`<div class="heading finance-page-heading"><div><h1>${labels['finance-reports']}</h1><p class="finance-subtitle">${tr('Monthly totals and the source records behind every reported amount.','按月查看财务合计，并追溯每个金额的业务来源。')}</p></div><a class="btn btn-outline-primary" href="${esc(state.back)}">${icon('arrow-left')} ${labels['finance-overview']}</a></div>
  ${financeControlsMarkup('finance-reports',state)}<div id="finance-report-body"></div>`;
 const root=$('#content'),controller=new AbortController();
 const picker=financeCreateRangePicker('finance-reports',state,(from,to)=>{
  const invalid=financeRangeError(from,to,state.asOf||financeToday());
  if(invalid){financeSetFilterError('finance-reports',invalid);return}
  financeSetFilterError('finance-reports','');state.preset='custom';state.from=from;state.to=to;state.explicitRange=true;state.detail=null;state.detailData=null;state.detailSeq++;state.notice=null;financeUpdateReportsUrl(state);financeSyncControls('finance-reports',state,picker);financeLoadReports(token,state);
 });
 state.picker=picker;
 root.addEventListener('click',async event=>{
  const presetBtn=event.target.closest('[data-finance-preset]');
  if(presetBtn){
   const preset=presetBtn.dataset.financePreset;
   if(preset==='custom'){if(picker){picker.open();picker.altInput?.focus()}return}
   const range=financeRangeForPreset(preset,state.asOf||financeToday());state.preset=preset;state.from=range.from;state.to=range.to;state.explicitRange=true;financeSetFilterError('finance-reports','');state.detail=null;state.detailData=null;state.detailSeq++;state.notice=null;financeUpdateReportsUrl(state);financeSyncControls('finance-reports',state,picker);financeLoadReports(token,state);return;
  }
  if(event.target.closest('[data-finance-refresh]')){financeLoadReports(token,state,{keepDetail:true});return}
  const actionButton=event.target.closest('[data-finance-action]');
  if(actionButton){
   const action=actionButton.dataset.financeAction;
   if(action==='retry-summary'){financeLoadReports(token,state,{keepDetail:Boolean(state.detail),keepNotice:true});return}
   if(action==='retry-charts'&&state.summary){state.renderSeq++;financeRenderReportCharts(token,state,state.renderSeq);return}
   if(action==='retry-detail'){financeLoadReportDetail(token,state);return}
  }
  if(event.target.closest('[data-finance-detail-close]')){
   state.detail=null;state.detailData=null;state.detailLoading=false;state.detailError=null;state.detailSeq++;state.notice=null;financeUpdateReportsUrl(state);financeUpdateReportDetailRegion(state);return;
  }
  const pageButton=event.target.closest('[data-finance-detail-page]');
  if(pageButton&&state.detail){
   const number=Number(pageButton.dataset.financeDetailPage);
   if(!Number.isInteger(number)||number<1||number===state.detail.page)return;
   state.detail.page=number;financeUpdateReportsUrl(state);await financeLoadReportDetail(token,state);
  }
 },{signal:controller.signal});
 root.addEventListener('change',event=>{
  if(event.target.id!=='finance-explore-metric'||!state.summary)return;
  const value=event.target.value;if(!FINANCE_DETAIL_METRICS.includes(value))return;
  state.exploreMetric=value;state.detail=null;state.detailData=null;state.detailLoading=false;state.detailError=null;state.detailSeq++;state.notice=null;
  financeUpdateReportsUrl(state);financePaintReportBody(state,token);
 },{signal:controller.signal});
 financeViewsCleanup=()=>{controller.abort();if(picker)picker.destroy();financeDestroyCharts()};
 financeSyncControls('finance-reports',state,picker);
 financeLoadReports(token,state,{keepDetail:Boolean(state.detail),keepNotice:Boolean(state.notice)});
}
