'use strict';
function visitStageLabels(v){
 if(v.stage!=='inspected'||v.legacyCombined||v.startedAt)return stages;
 return {...stages,inspected:v.surveyPdf?tr('Ready to start','待施工'):tr('Awaiting inspection','待现场勘测')};
}
function canReview(v){
 return approved(v)&&!!(v.legacyCombined||(v.surveyPdf&&v.startedAt));
}
function surveyTitle(){return tr('Pest Inspection','现场勘测')}
function surveyHistory(v){
 if(!v.surveyHistory?.length)return '';
 return `<details class="sv-history"><summary>${tr('Voided inspections','已作废勘测')} (${v.surveyHistory.length})</summary>
 ${[...v.surveyHistory].reverse().map(h=>`<div><a href="${esc(h.pdf)}" target="_blank" rel="noopener">${icon('file-type-pdf')} ${esc(h.number)} · ${tr('Voided','已作废')}</a>
 <small>${esc(h.by)} · ${esc(new Date(h.at).toLocaleString(lang,{timeZone:'Australia/Adelaide'}))}</small>${esc(h.reason)}</div>`).join('')}</details>`;
}
function reportActions(v){
 const quote=quoteControls(v,true);
 const survey=v.surveyPdf&&!outcomes[v.stage]&&!orderLocked(v);
 if(!quote&&!survey)return '';
 return `<div class="dropdown sv-more d-print-none">
 <button type="button" class="sv-trigger" data-bs-toggle="dropdown" aria-expanded="false" aria-label="${tr('Report actions','报告操作')}">${icon('dots')}</button>
 <div class="dropdown-menu dropdown-menu-end">${quote}
 ${survey?`<button type="button" class="dropdown-item" data-visit-action="survey-void" data-service="${esc(v.id)}" data-version="${esc(v.revision)}">${icon('circle-x')}${tr('Void inspection','作废勘测')}</button>`:''}
 </div></div>`;
}
function fieldSteps(v){
 if(v.legacyCombined)return '';
 const r=v.inspectionReport,s=v.survey,locked=orderLocked(v),done=!!outcomes[v.stage];
 const action=(key,label,i)=>locked?'':`<button type="button" data-visit-action="${key}" data-service="${esc(v.id)}" data-version="${esc(v.revision)}">${icon(i)}${label}</button>`;
 const quote=r?`<a href="${reportLink(v)}">${icon('file-text')}${tr('View quote','查看报价')}</a>`:locked?'':`<button data-kind="visits" data-stage="inspection" data-id="${esc(v.id)}">${icon('plus')}${tr('Create quote','新建报价')}</button>`;
 const view=v.surveyPdf?`<div data-doc="survey" data-service="${esc(v.id)}" data-file="${esc(v.surveyPdf)}"><button data-delivery="view">${icon('file-type-pdf')}${tr('View PDF','查看 PDF')}</button></div>`:action('survey',s?tr('Continue draft','继续填写'):tr('Start inspection','开始勘测'),'clipboard-search');
 const task=(title,status,ready,body)=>`<div class="sv-task"><div><b>${title}</b><small class="${ready?'sv-complete':''}">${status}</small></div>${body}</div>`;
 const ready=approved(v)&&v.surveyPdf;
 return `<section class="sv-panel">
 ${task(inspection,approved(v)?tr('Signed','已签署'):r?.expired?tr('Expired','已过期'):r?tr('Awaiting signature','待签署'):tr('Not started','未开始'),approved(v),quote)}
 ${task(surveyTitle(),v.surveyPdf?tr('Completed','已完成'):s?tr('Draft','草稿'):tr('Not started','未开始'),v.surveyPdf,view)}
 ${surveyHistory(v)}
 ${v.startedAt?`<small class="sv-time">${icon('clock')} ${tr('Treatment started','开始施工')} · ${new Date(v.startedAt).toLocaleString(lang,{timeZone:'Australia/Adelaide',dateStyle:'medium',timeStyle:'short'})} (Adelaide)</small>`:done||locked?'':ready?action('start',tr('Start treatment','开始施工'),'player-play'):`<small class="sv-time">${icon('lock')}${tr('Treatment requires a signed quote and a completed inspection.','签署报价并完成勘测后即可开始施工。')}</small>`}
 </section>`;
}
document.addEventListener('click',e=>{
 const trigger=e.target.closest('[data-visit-action]');
 if(!trigger||editor.classList.contains('show'))return;
 const v=read().visits.find(x=>x.id===trigger.dataset.service);
 if(!v||v.revision!==trigger.dataset.version)return notify(tr('Please reopen this service.','请重新打开订单。'));
 const action=trigger.dataset.visitAction, survey=action==='survey',voiding=action==='survey-void',s=v.survey||{};
 const title=survey?surveyTitle():voiding?tr('Void inspection','作废勘测'):tr('Start treatment','开始施工');
 const field=(name,label,required=false)=>`<label>${label}${required?' *':''}<textarea class="form-control" rows="2" maxlength="${voiding?500:2000}" name="${name}" ${required?'required':''}>${esc(s[name]||'')}</textarea></label>`;
 const areas=['Internal','External','Roof void','Subfloor','Kitchen','Bathroom','Garage','Garden'];
 const cn=['室内','室外','屋顶夹层','地板下','厨房','浴室','车库','花园'];
 const selected=(s.areas||'').split(', ');
 const levels=['None observed','Low','Moderate','High','Severe'];
 const body=survey?`
 <fieldset><legend>${tr('Affected areas','受影响区域')} *</legend><div class="sv-areas">${areas.map((x,i)=>`<label><input type="checkbox" name="area" value="${x}" ${selected.includes(x)?'checked':''}>${tr(x,cn[i])}</label>`).join('')}</div>
 <input aria-label="${tr('Other areas','其他区域')}" class="form-control" name="other" maxlength="300" placeholder="${tr('Other areas','其他区域')}" value="${esc(selected.filter(x=>!areas.includes(x)).join(', '))}"></fieldset>
 <label>${tr('Activity level','活跃程度')} *<select required class="form-select" name="activity"><option value="">${tr('Choose activity level','选择活跃程度')}</option>${levels.map((x,i)=>`<option value="${x}" ${x===s.activity?'selected':''}>${tr(x,['未发现活动','低','中','高','严重'][i])}</option>`).join('')}</select></label>
 ${field('diagnosis',tr('Pest issues','虫害问题'),true)}
 ${field('work',tr('Proposed treatment','建议处理方案'),true)}
 ${v.inspectionReport?`<small>${tr('Quote','报价项目')} · ${v.quoteItems.map(x=>esc(x.description)).join(' · ')}</small>`:''}
 <details ${['conditions','findings','safety','notes'].some(k=>s[k])?'open':''}><summary>${tr('Site details & notes','现场详情与备注')}</summary>
 ${field('findings',tr('Inspection findings','勘测发现'))}${field('conditions',tr('Site conditions','现场环境'))}${field('safety',tr('Safety considerations','安全事项'))}${field('notes',tr('Technician notes (customer visible)','技师备注（客户可见）'))}</details>
 ${photoFields('before')}`:voiding?`<p>${tr('The original PDF stays in Documents. Issue a new inspection and restart treatment before Final review. The signed quote stays valid.','原件保留在服务文档中，报价不受影响。需重新出具勘测报告并重新开始施工后才可验收。')}</p>
 ${field('reason',tr('Reason','作废原因'),true)}<label><input name="confirmed" type="checkbox" value="yes" required> ${tr('I confirm this inspection should be voided.','我确认作废本次勘测。')}</label>`:`<p>${tr('Record the current time as the start of treatment?','将当前时间记录为施工开始时间？')}</p>`;
 editor.innerHTML=`<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable ${survey?'modal-lg':''}"><form class="modal-content sv-form">
 <div class="modal-header bg-light"><h2 class="modal-title">${title}</h2><button type="button" class="btn-close" aria-label="${cancel}"></button></div>
 <div class="modal-body"><div class="sv-context"><b>${esc(owner(read(),v))} · ${esc(v.pest)}</b><small>${esc(v.place)} · ${esc(v.code)}</small></div>${body}<div role="alert" class="text-danger"></div></div>
 <div class="modal-footer"><button type="${survey?'submit':'button'}" class="btn btn-outline-primary" formnovalidate value="draft">${survey?tr('Save draft','暂存草稿'):cancel}</button>
 <button class="btn btn-secondary">${survey?tr('Issue report','出具报告'):title}</button></div></form></div>`;
 modal=new bootstrap.Modal(editor);
 const form=editor.querySelector('form');
 editor.querySelector('.btn-close').onclick=()=>modal.hide();
 if(!survey)form.querySelector('[value=draft]').onclick=()=>modal.hide();

 modal.show();
 const files=survey?editPhotos(form,v.photoSet):null;
 form.onsubmit=async ev=>{
  ev.preventDefault();
  if(form.dataset.busy)return;
  const draft=survey&&ev.submitter?.value==='draft',data=new FormData(form);
  const warn=msg=>{const box=form.querySelector('[role=alert]');box.textContent=msg;box.scrollIntoView({block:'nearest'})};
  if(survey){
   const list=[...data.getAll('area'),data.get('other').trim()].filter(Boolean);
   if(!draft&&(!list.length||!data.get('diagnosis').trim()||!data.get('work').trim()))return warn(tr('Select an area and complete the required fields.','请选择区域并完成必填项。'));
   data.set('areas',list.join(', '));
  }
  if(voiding&&!data.get('reason').trim())return warn(tr('Enter the reason.','请填写原因。'));
  form.dataset.busy='1';
  const btn=ev.submitter||form.querySelector('.btn-secondary');
  setButtonBusy(btn,true);
  try{
   if(files){for(const file of await files())data.append('photos',file);data.set('replacePhotos','yes')}
   await saveArchive(draft?'survey-draft':action,v,data);
   modal.hide();render();notify(tr('Saved','已保存'));
  }catch(err){warn(err.message)}
  finally{delete form.dataset.busy;setButtonBusy(btn,false)}
 };
});
