'use strict';
// Both signing surfaces use the quote snapshot, never the signed-in account.
function quoteDetails(r, t, esc, date, payment) {
 const license=r.company.technicianLicense||'—';
 const contact=[r.company.phone,r.company.email].filter(Boolean).map(esc).join(' &middot; ');
 const controller=r.company.controllerLicense?.trim();
 const credential=t("SA Pest Controller's License No.",'南澳公司虫害防治执照号');
 const line=controller?`<span class="${contact?'sq-separated':''}">${credential} ${esc(controller)}</span>`:'';
 const header=`<div class="sq-contact">${contact}${contact&&line?' ':''}${line}</div>`;
 const field=(label,value,cls='')=>`<div class="${cls}"><dt>${label}</dt><dd>${esc(value||'—')}</dd></div>`;
 const fields=`<dl class="sq-grid sq-customer">
  ${field(t('Customer','客户'),r.customer)}
  ${field(t('Phone','电话'),r.customerPhone)}
  ${field(t('Email','邮箱'),r.customerEmail,'sq-email')}
  ${field(t('Payment method','付款方式'),payment,'sq-payment')}
  ${field(t('Address','地址'),r.place,'sq-address')}
 </dl><dl class="sq-grid sq-order">
  ${field(t('Service ID','服务编号'),r.code)}
  ${field(t('Service date','服务时间'),date)}
  ${field(t('Pest type','虫害类型'),r.pest)}
  ${field(t('Technician','技术员'),r.technician)}
  ${field(t('Technician licence','技师执照号'),license)}
  ${field('ABN',r.company.abn||r.abn)}
 </dl>`;
 return {header,fields};
}
