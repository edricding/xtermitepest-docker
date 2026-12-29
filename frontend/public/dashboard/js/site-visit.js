'use strict';
function visitStageLabels(){return stages}
function canReview(v){return approved(v)&&!orderLocked(v)}
function surveyTitle(){return tr('Pest Inspection','现场勘测')}
function surveyHistory(v){
 if(!v.surveyHistory?.length)return '';
 return `<details class="sv-history"><summary>${tr('Voided inspections','已作废勘测')} (${v.surveyHistory.length})</summary>
 ${[...v.surveyHistory].reverse().map(h=>`<div><a href="${esc(h.pdf)}" target="_blank" rel="noopener">${icon('file-type-pdf')} ${esc(h.number)} · ${tr('Voided','已作废')}</a>
 <small>${esc(h.by)} · ${esc(new Date(h.at).toLocaleString(lang,{timeZone:'Australia/Adelaide'}))}</small>${esc(h.reason)}</div>`).join('')}</details>`;
}
function reportActions(v){
 const quote=quoteControls(v,true);
 if(!quote)return '';
 return `<div class="dropdown sv-more d-print-none">
 <button type="button" class="sv-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${tr('Report actions','报告操作')}">${icon('dots')}</button>
 <div class="dropdown-menu dropdown-menu-end">${quote}
 </div></div>`;
}
function fieldSteps(v){
 if(v.legacyCombined)return '';
 const r=v.inspectionReport,locked=orderLocked(v);
 const quote=r?`<a href="${reportLink(v)}">${icon('file-text')}${tr('View quote','查看报价')}</a>`:locked?'':`<button data-kind="visits" data-stage="inspection" data-id="${esc(v.id)}">${icon('plus')}${tr('Create quote','新建报价')}</button>`;
 const task=(title,status,ready,body)=>`<div class="sv-task"><div><b>${title}</b><small class="${ready?'sv-complete':''}">${status}</small></div>${body}</div>`;
 return `<section class="sv-panel">
 ${task(inspection,approved(v)?tr('Signed','已签署'):r?.expired?tr('Expired','已过期'):r?tr('Awaiting signature','待签署'):tr('Not started','未开始'),approved(v),quote)}
 ${surveyHistory(v)}
 </section>`;
}
