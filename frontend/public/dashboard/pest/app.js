"use strict";
const params = new URLSearchParams(location.search),
  zh = params.get("lang") === "zh",
  t = (en, cn) => (zh ? cn : en);
const $ = (selector) => document.querySelector(selector),
  root = $("#workspace"),
  foot = $("footer"),
  modal = $("dialog"),
  statusText = $("#state");
const id = params.get("id"),
  endpoint = "/api/services/" + encodeURIComponent(id) + "/pest-report";
const html = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const paths = {
  pdf: "M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6z",
  email: "M2 4h20v16H2zM2 5l10 8L22 5",
  share: "M12 16V2m-6 6 6-6 6 6M4 12v9h16v-9",
  file: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8m-8 4h6",
  save: "M3 3h13l5 5v13H3z M7 3v6h9V3M7 21v-8h10v8",
  next: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7",
  confirm: "M4 12l5 5L20 6",
  preview: "M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
};
const glyph = (action) =>
  paths[action]
    ? `<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="${paths[action]}"/></svg>`
    : "";
const button = (action, text, cls = "") =>
  `<button type="button" class="${cls}" data-action="${action}">${action === "next" ? "" : glyph(action)}${html(text)}${action === "next" ? glyph(action) : ""}</button>`;
const titles = [
  t("Service", "服务信息"),
  t("Site findings", "现场勘查"),
  t("Treatment", "施工记录"),
  t("Aftercare", "后续建议"),
  t("Review & sign", "核对与签名"),
];
let job,
  r,
  step = 0,
  dirty = false,
  pending = false,
  missing = [];
document.documentElement.lang = t("en", "zh-CN");
$("h1").textContent = t("General Pest Report", "一般除虫报告");
$("#close").ariaLabel = t("Close", "关闭");
root.querySelector("img").alt = t("Loading", "加载中");
const phoneReport=window.parent!==window && parent.document.documentElement.hasAttribute('data-field');
const loader = phoneReport?'':root.innerHTML;
let indicator;
{
 const css=document.createElement('link');css.rel='stylesheet';css.href='/field/launch.css?v=whiteTile1';document.head.append(css);
 indicator=document.createElement('div');indicator.setAttribute('role','status');
 indicator.style.cssText='position:fixed;inset:60px 0 0;z-index:120;background:#fff;color:#16283e;display:grid;place-content:center;justify-items:center;gap:12px';
 indicator.innerHTML='<div class="launch-mark" style="width:76px;height:76px;position:static;transform:none"></div><progress aria-label="Working" style="width:116px;height:5px;accent-color:#f49b26"></progress><b></b>';
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)indicator.querySelector('progress').remove();
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
  const sheet=new Image();
  sheet.onerror=()=>document.documentElement.classList.add('glass-fallback');
  sheet.src='/field/x-liquid.webp?v=whiteTile1';
 }
 document.body.append(indicator);
}
function reportProgress(label){
 if(!indicator)return;
 indicator.style.display=label?'grid':'none';
 indicator.querySelector('b').textContent=label?label+'…':'';
}
const adminFetch = (url, options = {}) =>
  parent.fetch(url, { cache: "no-store", ...options });
function tell(message, action, label) {
  modal.innerHTML = `<p>${html(message)}</p><div class="actions">${button("dismiss", action ? t("Cancel", "取消") : t("OK", "确定"))}${action ? button(action, label, "primary") : ""}</div>`;
  if (!modal.open) modal.showModal();
}
function leave() {
  if (pending) return;
  if (modal.open) return modal.close();
  if (dirty)
    return tell(
      t("Discard unsaved changes?", "放弃尚未保存的修改？"),
      "exit",
      t("Discard", "放弃"),
    );
  parent.postMessage("close-pest", location.origin);
}
$("#close").onclick = leave;
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !modal.open) {
    e.preventDefault();
    leave();
  }
});
const types = [
  ["Ants", "蚂蚁", /蚂蚁|黑蚁|\bants?\b/i],
  ["Cockroaches", "蟑螂", /蟑螂|roach/i],
  ["Spiders", "蜘蛛", /蜘蛛|spider/i],
  ["Rodents", "鼠类", /鼠|rodent|\brats?\b|mouse|mice/i],
  ["Termites", "白蚁", /白蚁|termite|white ants?/i],
  ["Fleas", "跳蚤", /跳蚤|flea/i],
  ["Bed bugs", "臭虫", /臭虫|床虱|bed[ -]?bug/i],
  ["Wasps", "黄蜂", /黄蜂|wasp/i],
  ["Moths", "飞蛾", /飞蛾|moth/i],
  ["Silverfish", "衣鱼", /衣鱼|蠹鱼|silverfish/i],
  ["General pest", "一般虫害", /一般虫害|general pest/i],
];
function initial() {
  const src = job.source,
    booked = src.pest || "",
    list = types
      .filter(([name, , re]) =>
        re.test(name === "Ants" ? booked.replace(/white ants?/gi, "") : booked),
      )
      .map((x) => x[0]);
  return {
    id,
    reportNo: reportRef(),
    date: job.day,
    time: job.time,
    client: job.client,
    tech: job.tech,
    jobTypes: list,
    pests: [],
    areas: [],
    products: [],
    photos: [],
    images: {},
    inspection: src.inspection,
    observations: [src.survey?.areas, src.survey?.activity, src.survey?.findings, src.survey?.conditions].filter(Boolean).join(" · "),
    precautions: src.survey?.safety || "",
    findings: job.result,
    followUp: src.followUp,
    custName: job.client.name,
    weather: {},
    ...job.report,
  };
}
async function photo(file, cap) {
  if (!file.type.startsWith("image/")) throw Error();
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas"),
      scale = Math.min(1, 1500 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const pid = crypto.randomUUID();
    r.images[pid] = c.toDataURL("image/jpeg", 0.82);
    r.photos.push({ pid, cap, w: c.width, h: c.height });
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function importPhotos() {
  const retry = [];
  for (const [url, caption] of missing) {
    try {
      const res = await adminFetch(url);
      if (!res.ok) throw Error();
      await photo(await res.blob(), caption);
    } catch {
      retry.push([url, caption]);
    }
  }
  missing = retry;
}
function loading() {
  statusText.innerHTML = `${t("Loading", "加载中")}<span class="waitDots" aria-hidden="true">...</span>`;
}
async function start() {
  loading();
  reportProgress('Loading');
  root.innerHTML = loader;
  try {
    const res = await adminFetch(endpoint);
    if (!res.ok)
      throw Error(
        res.status === 409
          ? t("Check the signed quote and refresh the service.", "请核对报价签署状态并刷新订单。")
          : t("Could not open this report.", "无法打开报告。"),
      );
    job = await res.json();
    if (job.issued) return archived();
    chooseReport();
  } catch (e) {
    statusText.textContent = "";
    root.innerHTML = `<section class="center"><p>${html(e.message)}</p>${button("retry", t("Retry", "重试"))}</section>`;
  } finally {reportProgress()}
}
function chooseReport(upload = false) {
  state();
  const option = (action, icon, title, hint) =>
    `<button class="method" data-action="${action}"><span>${glyph(icon)}</span><span><strong>${title}</strong><small>${hint}</small></span>${glyph("next")}</button>`;
  root.innerHTML = `<main><article class="receipt methods">
    <small class="label">${html(job.code)} · ${html(job.day.split("-").reverse().join("/"))}</small>
    <h2>${html(job.client.name)}</h2><p>${html(job.client.address)}</p>
    ${upload ? `<label for="finalFile">${t("Upload final report","上传最终报告")}</label>
    <small id="fileHint">${t("One PDF · Up to 20 MB · No password","单份 PDF，最大 20 MB，不可加密")}</small>
    <input type="file" id="finalFile" accept=".pdf,application/pdf" aria-describedby="fileHint">
    <p role="alert" id="fileError"></p>
    <p class="lockHint">${t("Check the customer and file before uploading. The final PDF cannot be replaced.","请核对客户和文件。上传后，最终报告将锁定，无法替换。")}
    ${job.report?t("You will no longer be able to edit the draft.","已有草稿将不能继续编辑。"):""}</p>
    <div class="actions">${button("choose",t("Back","返回"))}<button class="primary" data-action="archiveFile" disabled>${glyph("save")}${t("Upload & lock","上传并锁定")}</button></div>` :
    option("pickFile","share",t("Upload final report","上传最终报告"),t("Use a completed PDF from your device.","从设备选择已完成的 PDF 文件。"))+
    option("wizard","file",job.report?t("Continue draft","继续填写草稿"):t("Create final report","进入最终报告流程"),t("Review service details, add photos and sign.","核对服务信息，补充照片并签名。"))}
  ${upload ? "" : voidHistory()}</article></main>`;
  rails();
  if (upload) {
    const input = $("#finalFile");
    input.onchange = () => {
      const f = input.files[0];
      const valid = f && /\.pdf$/i.test(f.name) && f.size && f.size <= 20*1024*1024;
      $('[data-action="archiveFile"]').disabled = !valid;
      $("#fileError").textContent = f && !valid ? t("Choose a non-empty PDF up to 20 MB.","请选择不超过 20 MB 的非空 PDF。") : "";
    };
    input.focus();
  }
}
async function beginWizard() {
    r = initial();
    if (r.otherPest && r.jobTypes.includes(r.otherPest))
      r.jobTypes = r.jobTypes.filter((x) => x !== r.otherPest);
    if (!job.report) {
      missing = ["before", "after"].flatMap((key) =>
        (job.source.photos[key] || []).map((url) => [
          url,
          key === "before" ? "Before treatment" : "After treatment",
        ]),
      );
      await importPhotos();
    }
    render();
}
function field(path, label, multi = false, kind = "text") {
  const val = path.split(".").reduce((item, k) => item?.[k], r) ?? "";
  return `<label>${label}${multi ? `<textarea data-key="${path}" rows="3">${html(val)}</textarea>` : `<input data-key="${path}" type="${kind}" value="${html(val)}">`}</label>`;
}
const card = (title, body) =>
  `<section class="card"><h3>${title}</h3>${body}</section>`;
const grid = (...fields) => `<div class="grid">${fields.join("")}</div>`;
const note = (text) => (text ? `<p class="note">${html(text)}</p>` : "");
const details = (label, text) =>
  text ? `<div><small>${label}</small><p>${html(text)}</p></div>` : "";
function choices(key, options) {
  return `<div class="choices">${options.map(([value, label]) => `<button data-choice="${key}" value="${html(value)}" aria-pressed="${r[key].includes(value)}">${html(t(value, label))}</button>`).join("")}</div>`;
}
function visitDate() {
  return new Date(r.date + "T12:00:00").toLocaleDateString(
    t("en-AU", "zh-CN"),
    { dateStyle: "medium" },
  );
}
function service() {
  return (
    card(
      t("Job details", "服务单"),
      '<div class="job-context">' +
        grid(
          details(t("Customer", "客户"), r.client.name),
          details(t("Service location", "服务地址"), r.client.address),
          details(t("Service date", "日期"), visitDate()),
          details(t("Technician", "技术员"), r.tech),
        ) +
        "</div>" +
        grid(
          field("time", t("Treatment time", "施工时间")),
          field("client.propType", t("Property type", "物业类型")),
          field("licence", t("Business licence", "公司执照号")),
          field("techLicence", t("Technician licence", "技术员执照号")),
        ),
    ) +
    card(
      t("Target pests", "目标虫害"),
      details(t("Booked for", "预约虫害"), job.source.pest) +
        choices("jobTypes", [
          ...types,
          ...r.jobTypes
            .filter((x) => !types.some(([key]) => key === x))
            .map((x) => [x, x]),
        ]) +
        field("otherPest", t("Other pests", "其他虫害")),
    )
  );
}
function findings() {
  return (
    card(
      t("Inspection", "现场勘查"),
      field("inspection", t("Pest issues", "虫害问题"), true) +
        field(
          "observations",
          t("Activity, evidence and access limits", "活动迹象与检查限制"),
          true,
        ) +
        grid(
          field("weather.sky", t("Weather", "天气")),
          field("weather.wind", t("Wind conditions", "风况")),
          field("weather.temp", t("Temperature (°C)", "气温（°C）")),
          field("precautions", t("Site precautions", "现场防护措施")),
        ),
    ) +
    card(
      t("Site photos", "现场照片"),
      (missing.length
        ? note(
            t("Some service photos could not load.", "部分服务照片加载失败。"),
          ) + button("photos", t("Retry import", "重试导入"))
        : "") +
        `<div class="grid">${r.photos.map((p, i) => `<figure><img src="${html(r.images[p.pid])}" alt="${html(p.cap)}">${field("photos." + i + ".cap", t("Caption", "图注"))}${button("removePhoto:" + i, t("Remove photo", "移除照片"), "quiet")}</figure>`).join("")}</div><label>${t("Add photos (optional)", "添加照片（可选）")}<input type="file" accept="image/*" multiple id="photos"></label>`,
    )
  );
}
function materials() {
  return [
    ...new Set(
      job.source.invoiceItems?.length
        ? job.source.invoiceItems
        : job.source.items,
    ),
  ];
}
function treatment() {
  return (
    card(
      t("Work performed", "实际施工"),
      details(
        t("Initial proposal · reference only", "服务报价单方案，仅供参考"),
        job.source.proposal,
      ) +
        field(
          "findings",
          t("Treatment and outcome *", "施工及验收结果 *"),
          true,
        ) +
        field(
          "areaNote",
          t("Areas treated and application method", "处理区域与施用方法"),
          true,
        ),
    ) +
    card(
      t("Products applied", "实际使用的产品"),
      (materials().length
        ? `<small>${html(job.source.invoice || t("Quote", "报价"))} · ${t("Select only products actually used.", "仅选取实际使用的产品。")}</small><div class="choices">${materials()
            .map((n, i) => button("add:" + i, "+ " + n))
            .join("")}</div>`
        : "") +
        r.products
          .map((_, i) => {
            const k = "products." + i + ".";
            return (
              "<hr>" +
              grid(
                field(k + "name", t("Product *", "产品 *")),
                field(k + "area", t("Location", "使用位置")),
                field(k + "qty", t("Quantity and unit", "用量与单位")),
                field(k + "rate", t("Rate / concentration", "配比或浓度")),
                field(k + "active", t("Active ingredient", "有效成分")),
                field(k + "method", t("Method", "施用方法")),
                field(k + "registration", t("Registration number", "登记号")),
                field(k + "target", t("Target pest", "防治对象")),
              ) +
              button("remove:" + i, t("Remove product", "移除产品"), "quiet")
            );
          })
          .join("") +
        button("add", t("+ Add product", "+ 添加产品")),
    ) +
    (r.jobTypes.includes("Rodents")
      ? card(
          t("Rodent management", "鼠害处理"),
          field(
            "baitNotes",
            t("Bait stations, locations and monitoring", "饵站、位置与监测"),
            true,
          ),
        )
      : "")
  );
}
function aftercare() {
  return (
    card(
      t("Safety and aftercare", "安全与后续建议"),
      field(
        "reentry",
        t("Re-entry and safety instructions", "重新进入及安全说明"),
        true,
      ) +
        field(
          "recNotes",
          t("Prevention and maintenance", "预防及维护建议"),
          true,
        ),
    ) +
    card(
      t("Follow-up", "后续跟进"),
      field("followUp", t("Follow-up plan", "跟进计划"), true) +
        field("nextService", t("Recommended next visit", "建议下次服务日期")),
    )
  );
}
function signature(key, title) {
  return card(
    title,
    (key === "custSig"
      ? field("custName", t("Customer name", "客户姓名"))
      : "") +
      (r[key]
        ? `<img class="signature" src="${html(r[key])}" alt="${title}">`
        : `<canvas width="1200" height="360" data-sign="${key}" aria-label="${title}"></canvas>`) +
      button("clear:" + key, t("Clear signature", "清除签名"), "quiet"),
  );
}
function review() {
  return (
    card(
      t("Report summary", "报告摘要"),
      grid(
        details(t("Customer", "客户"), r.client.name),
        details(t("Reference", "编号"), r.reportNo),
        details(
          t("Target pests", "目标虫害"),
          [...r.jobTypes, r.otherPest].filter(Boolean).join(", "),
        ),
        details(
          t("Photos / products", "照片 / 产品"),
          r.photos.length + " / " + r.products.length,
        ),
      ) +
        details(t("Outcome", "验收结果"), r.findings) +
        details(t("Follow-up", "后续跟进"), r.followUp) +
        button("preview", t("Preview PDF", "预览 PDF")) +
        note(
          t(
            "Changes clear signatures. Issuing locks the PDF.",
            "修改内容将清除签名。出具后 PDF 将锁定。",
          ),
        ),
    ) +
    signature("techSig", t("Technician signature", "技术员签名")) +
    button(
      "customer",
      r.custOn
        ? t("Remove customer signature", "取消客户签名")
        : t("+ Add customer signature", "+ 添加客户签名"),
    ) +
    (r.custOn ? signature("custSig", t("Customer signature", "客户签名")) : "")
  );
}
function rails() {
  for (const pane of root.querySelectorAll("main,aside,textarea")) {
    const host = document.createElement("div");
    host.className = "rail-host " + pane.localName + "-host";
    pane.before(host);
    host.append(pane);
    let content;
    if (pane.localName !== "textarea") {
      content = document.createElement("div");
      content.append(...pane.childNodes);
      pane.append(content);
    }
    window.attachSiteScroll(pane, host, content);
  }
}
function render(keep = false) {
  const y = keep ? $("main")?.scrollTop : 0;
  root.innerHTML = `<aside><div class="summary"><small class="label">${html(r.reportNo)}</small><strong>${html(r.client.name)}</strong><p>${html(r.client.address)}</p><small>${html(visitDate())} · ${html(r.tech)}</small></div>
 <nav aria-label="${t("Report steps", "报告步骤")}">${titles.map((name, i) => `<button aria-label="${name}" data-action="step:${i}" ${step === i ? 'aria-current="step"' : ""}><b>${i + 1}</b><span>${name}</span></button>`).join("")}</nav></aside>
 <main tabindex="-1"><div class="row"><h2>${titles[step]}</h2><small class="label">${t("Step", "步骤")} ${step + 1} / 5</small></div>${[service, findings, treatment, aftercare, review][step]()}</main>`;
  foot.hidden = false;
  foot.innerHTML =
    button("save", t("Save draft", "保存草稿")) +
    (step ? button("back", t("Back", "上一步")) : "") +
    button(
      step === 4 ? "confirm" : "next",
      step === 4 ? t("Issue report", "出具报告") : t("Next", "下一步"),
      "primary",
    );
  foot.firstElementChild.id = "save";
  rails();
  $("main").scrollTop = y || 0;
  if (!keep) $("main").focus({ preventScroll: true });
  document.querySelectorAll("canvas").forEach(bindPen);
  state();
}
function state() {
  statusText.textContent = dirty
    ? t("Unsaved", "未保存")
    : job.report || (job.version && job.version !== job.history?.[0]?.id)
      ? t("Draft saved", "已保存")
      : t("New report", "新报告");
}
function change() {
  dirty = true;
  if (r.techSig || r.custSig) {
    r.techSig = r.custSig = null;
    document
      .querySelectorAll("canvas")
      .forEach((c) => c.getContext("2d").clearRect(0, 0, c.width, c.height));
    if ($(".signature")) {
      const key = document.activeElement.dataset.key;
      render(true);
      if (key) document.querySelector('[data-key="' + key + '"]')?.focus();
    }
  }
  state();
}
root.oninput = (e) => {
  const path = e.target.dataset.key;
  if (!path) return;
  const keys = path.split("."),
    last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), r)[last] = e.target.value;
  change();
};
function bindPen(c) {
  const ctx = c.getContext("2d");
  // Size the bitmap to the writing surface, excluding its dashed border.
  // Keep it intact between strokes, even if the window changes size.
  const point = (e) => {
    const b = c.getBoundingClientRect();
    return [
      ((e.clientX - b.left - c.clientLeft) * c.width) /
        (b.width - 2 * c.clientLeft),
      ((e.clientY - b.top - c.clientTop) * c.height) /
        (b.height - 2 * c.clientTop),
    ];
  };
  let active = null,
    moved = false;
  c.onpointerdown = (e) => {
    if (active !== null) return;
    if (!r[c.dataset.sign]) {
      c.width = c.clientWidth * 2;
      c.height = c.clientHeight * 2;
      ctx.lineWidth = 4;
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.strokeStyle = "#192737";
    }
    active = e.pointerId;
    c.setPointerCapture(active);
    ctx.beginPath();
    ctx.moveTo(...point(e));
  };
  c.onpointermove = (e) => {
    if (active !== e.pointerId) return;
    moved = true;
    ctx.lineTo(...point(e));
    ctx.stroke();
  };
  c.onlostpointercapture = (e) => {
    if (e.pointerId === active) {
      active = null;
      if (!moved) return;
      moved = false;
      r[c.dataset.sign] = c.toDataURL();
      dirty = true;
      state();
    }
  };
}
async function run(task,label="Saving") {
  if (pending) return;
  pending = true;
  root.inert = foot.inert = true;
  $("#close").disabled = true;
  loading();
  try {
    reportProgress(label);
    await task();
  } catch (e) {
    tell(e.message);
  } finally {
    reportProgress();
    pending = false;
    root.inert = foot.inert = false;
    $("#close").disabled = false;
    if (job?.issued) statusText.textContent = t("Issued", "已出具");
    else if (job) state();
  }
}
root.onchange = (e) => {
  if (e.target.id !== "photos") return;
  const files = Array.from(e.target.files);
  run(async () => {
    try {
      for (const file of files) {
        await photo(file, "");
        change();
      }
    } catch {
      throw Error(
        t(
          "Could not read the image. Try JPEG or PNG.",
          "无法读取图片，请换用 JPEG 或 PNG。",
        ),
      );
    } finally {
      render(true);
    }
  });
};
function validate() {
  if (!r.jobTypes.length && !r.otherPest?.trim()) {
    step = 0;
    render();
    throw Error(t("Select or enter a pest.", "请选择或填写虫害。"));
  }
  if (!r.findings?.trim() || r.products.some((p) => !p.name?.trim())) {
    step = 2;
    render();
    throw Error(
      t(
        "In Treatment, enter the work and outcome, and name each product.",
        "请在施工步骤填写处理结果和每项产品名称。",
      ),
    );
  }
  if (r.custOn && (!r.custSig || !r.custName.trim()))
    throw Error(
      t("Enter the customer name and signature.", "请填写客户姓名并签名。"),
    );
}
// A failed response can mean that the server committed before the connection dropped.
let uncertain = false, sentDraft = "";
// Flask may reorder JSON object keys. Compare the actual fields, preserving array order.
function canonicalDraft(value) {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key,item[key]])) : item);
}
async function checkArchive() {
  uncertain = true;
  let latest;
  try {
    const res = await adminFetch(endpoint, {signal:AbortSignal.timeout(15000)});
    if (res.ok) latest = await res.json();
  } catch {}
  if (!latest) throw Error(t("Cannot check Documents. Keep this window open and retry when connected. We will check again before sending.",
    "暂时无法核对归档。请保留此窗口，联网后重试，系统会先检查是否已签发。"));
  if (latest.issued) {
    job = latest;
    dirty = uncertain = false;
    parent.postMessage("issued-pest", location.origin);
    archived();
    tell(t("A final report is already on file. Open the PDF to check it. No duplicate was sent.",
      "已有归档终报，请打开 PDF 核对。系统没有重复提交。"));
    return true;
  }
  if (latest.revision !== job.revision || (latest.version !== job.version &&
      (!sentDraft || canonicalDraft(latest.report) !== canonicalDraft(JSON.parse(sentDraft)))))
    throw Error(t("The report changed. Keep a copy of your edits and reopen it to compare.",
      "服务器版本已变更，请先保留已填内容，再重新打开报告核对。"));
  job.version = latest.version;
  uncertain = false;
  if (sentDraft && canonicalDraft(latest.report) === canonicalDraft(JSON.parse(sentDraft))) {
    sentDraft = "";
    tell(t("Draft confirmed. No final PDF has been issued. Review your entries before issuing.",
      "草稿已保存，尚未签发终报。请核对填写内容后再签发。"));
    return true;
  }
  return false;
}
async function recover() {
  if (await checkArchive()) return false;
  if (sentDraft) throw Error(t("The draft was not saved. Your entries are still here. Check your connection and save again.",
    "草稿未保存，填写内容已保留。请检查网络后再保存。"));
  throw Error(t("No final PDF was found. Your entries are still here. Check your connection and try again.",
    "未发现已签发的 PDF，填写内容已保留，请检查网络后重试。"));
}
async function save(pdf, upload = false) {
  if (uncertain && await checkArchive()) return false;
  const meta = {revision: job.revision, version: job.version || ""};
  let options;
  if (pdf || upload) {
    sentDraft = "";
    if (!pdf?.size) throw Error(t("The PDF is empty. Select the file again.", "PDF 为空，请重新选择文件。"));
    if (upload) {
      const data = new FormData();
      data.set("action", "upload");
      data.set("revision", meta.revision);
      data.set("version", meta.version);
      data.set("pdf", pdf, pdf.name);
      options = {body: data};
    } else {
      // Materialize the generated bytes before fetch. WebKit can send an empty
      // Blob part when a multipart request is paused in transit.
      const boundary = "xt-" + crypto.randomUUID();
      const fields = Object.entries({action:"issue", ...meta}).map(([name,value]) =>
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`);
      const part = `--${boundary}\r\nContent-Disposition: form-data; name="pdf"; filename="report.pdf"\r\nContent-Type: application/pdf\r\n\r\n`;
      const body = await new Blob([...fields, part, pdf, `\r\n--${boundary}--\r\n`]).arrayBuffer();
      options = {headers: {"Content-Type": "multipart/form-data; boundary=" + boundary}, body};
    }
  } else {
    sentDraft = JSON.stringify({...r, jobTypes: r.jobTypes.length
      ? r.jobTypes : [r.otherPest?.trim()].filter(Boolean)});
    options = {headers: {"Content-Type":"application/json"},
      body: JSON.stringify({...meta, action:"draft", draft:sentDraft})};
  }
  let res;
  try {
    res = await adminFetch(endpoint, {method:"POST", ...options, signal:AbortSignal.timeout(90000)});
  } catch { return recover(); }
  if (res.status === 409) {
    if (await checkArchive()) return false;
    throw Error(t("The service or report changed. Check the latest service details before continuing.",
      "订单或报告状态已变更，请核对最新订单详情后再继续。"));
  }
  if (res.status === 503 && (await res.clone().json().catch(() => null))?.error === "document_busy")
    throw Error(t("Another document is being processed. Wait a few seconds and try again.", "正在处理其他文件，请稍等几秒再试。"));
  if (res.status >= 500 || res.status === 408) return recover();
  if (!res.ok) {
    const err = await res.json().catch(() => null);
    const code = err?.pdfError;
    if (err?.reportError === "empty_draft")
      throw Error(t("The draft arrived empty. Your entries are still here. Save again.", "草稿传输不完整，填写内容已保留，请重新保存。"));
    const reasons = {
      file: t("Select one .pdf file.", "请选择一个 .pdf 文件。"),
      encrypted: t("Export an unencrypted copy of this PDF.", "文件已加密，请导出未加密的副本。"),
      pages: t("This PDF exceeds 100 pages.", "PDF 超过 100 页。"),
      empty: t("The file is empty or has no pages.", "文件为空或没有页面。"),
      restricted: t("PDF security check failed. Export a flat PDF without forms, actions or attachments.", "PDF 未通过安全检查，请导出不含表单、自动操作或附件的静态 PDF。"),
      invalid: t("Cannot read the PDF structure. Export a new PDF from the original document.", "无法解析 PDF 结构，请从原文档重新导出 PDF。"),
    };
    if (res.status === 413) throw Error(upload ? t("Choose a PDF up to 20 MB.", "请选择不超过 20 MB 的 PDF。")
      : t("Reduce the size or number of photos and try again.", "请减少照片数量或缩小照片后再试。"));
    if ([401,403].includes(res.status)) throw Error(t("Check your login and access to this service.", "请检查登录状态和订单权限。"));
    throw Error(reasons[code] || t("Could not save. Your entries are still here. Check the details and try again.", "未能保存，填写内容已保留，请核对后再试。"));
  }
  const result = await res.json().catch(() => null);
  if (!result?.version || result.issued !== Boolean(pdf)) return recover();
  job.version = result.version;
  sentDraft = "";
  dirty = false;
  return true;
}
async function showPDF(original) {
  const target = window.open("", "_blank");
  if (target) target.opener = null;
  try {
    let blob;
    if (original) {
      const res = await adminFetch(endpoint + "?pdf=1");
      if (
        !res.ok ||
        !res.headers.get("content-type")?.includes("application/pdf")
      )
        throw Error(t("PDF unavailable", "PDF 暂不可用"));
      blob = await res.blob();
    } else blob = await buildReport(job, r, true);
    const url = URL.createObjectURL(blob);
    if (target) target.location.replace(url);
    else {
      const a = document.createElement("a");
      a.href = url;
      a.download = "General-Pest-Report_" + job.code + ".pdf";
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) {
    target?.close();
    throw e;
  }
}
function reportRef(n = job.history.length + 1) {
  return "GP-" + job.code + (n > 1 ? "-V" + n : "");
}
function voidHistory() {
  if (!job.history.length) return "";
  return `<details class="voidHistory"><summary>${t("Voided reports","已作废报告")} (${job.history.length})</summary>
    ${job.history.map(h => `<section><small>${t("Voided","已作废")} · ${html(reportRef(h.edition))}</small>
    <p>${html(h.reason)}</p><small>${html(h.operator)} · ${html(new Date(h.at).toLocaleString(zh?"zh-CN":"en-AU",{timeZone:"Australia/Adelaide"}))} Adelaide</small>
    <a download href="${endpoint}?voided=${encodeURIComponent(h.id)}">${t("Download voided PDF","下载已作废原件")}</a></section>`).join("")}</details>`;
}
function confirmVoid() {
  modal.innerHTML = `<form><h3 id="voidTitle">${t("Void report?","确认作废报告？")}</h3>
    <strong>${html(reportRef())}</strong>
    <p>${t("The original PDF stays in Voided reports. Shared links will stop working. You can then upload or create a replacement.","原件将保存在已作废报告中，旧分享链接会失效。之后可以重新上传或生成报告。")}</p>
    <label>${t("Reason","作废原因")}<textarea required maxlength="500" rows="3" autofocus></textarea></label>
    <label class="confirmVoid"><input type="checkbox" required>${t("I confirm this report should be voided.","我确认作废这份报告。")}</label>
    <div class="actions">${button("dismiss",t("Cancel","取消"))}<button class="voidConfirm" disabled>${t("Void report","确认作废")}</button></div></form>`;
  const form = modal.querySelector("form"), reason = form.querySelector("textarea");
  form.setAttribute("aria-labelledby","voidTitle");
  form.oninput = () => form.querySelector(".voidConfirm").disabled =
    !reason.value.trim() || !form.querySelector("input").checked;
  form.onsubmit = e => {
    e.preventDefault();
    if (pending || !reason.value.trim() || !form.checkValidity()) return;
    modal.close();
    run(async () => {
      const body = new FormData();
      for (const [k,v] of Object.entries({action:"void",version:job.version,revision:job.revision,reason:reason.value.trim(),confirmed:"yes"})) body.set(k,v);
      const res = await adminFetch(endpoint,{method:"POST",body});
      if (!res.ok) throw Error(t("Could not confirm the change. Reopen the report to check its status.","未能确认作废结果，请重新打开报告核对状态。"));
      parent.postMessage("voided-pest", location.origin);
      step = 0;
      dirty = false;
      await start();
    });
  };
  modal.showModal();
}
function archived() {
  foot.hidden = true;
  statusText.textContent = t("Issued", "已出具");
  root.innerHTML = `<main class="issued"><article class="receipt">
<div class="reportId"><span>${glyph("file")}</span><div><small>PDF · ${t("Final copy", "归档原件")}</small><h2>${html(reportRef())}</h2></div></div>
<div class="facts">${details(t("Customer", "客户"), job.client.name)}${details(t("Service date", "服务日期"), job.day.split("-").reverse().join("/"))}${details(t("Service location", "服务地址"), job.client.address)}${details(t("Technician", "技师"), job.tech)}</div>
<div class="tools">${button("pdf", t("Print / Save PDF", "打印 / 保存 PDF"), "primary")}${button("share", t("Share", "分享"))}${button("email", t("Email", "邮件"))}</div>
<section id="delivery" hidden></section><div id="result" role="status"></div>
<div class="voidRow"><button data-action="voidReport" class="voidLink">${t("Void report","作废报告")}</button></div>
${voidHistory()}</article></main>`;
  rails();
}
function delivery(mode) {
  const box = $("#delivery");
  const trigger = $('.tools [aria-expanded="true"]');
  $("#result").textContent = "";
  for (const b of document.querySelectorAll(".tools button:not(.primary)")) {
    b.setAttribute("aria-expanded", String(b.dataset.action === mode));
    b.setAttribute("aria-controls", "delivery");
  }
  box.hidden = !mode;
  if (!mode) {
    box.replaceChildren();
    trigger?.focus();
    return;
  }
  const mail = mode === "email";
  box.innerHTML = `<form><h3>${mail ? t("Email report", "发送报告邮件") : t("Share report", "分享报告")}</h3>
 ${
   mail
     ? `<label>${t("Recipient email", "收件人邮箱")}<input name="recipient" type="email" required maxlength="254" autocomplete="email" value="${html(job.client.email)}"></label>
 <div class="previewMail"><small>${t("Subject", "主题")}</small><strong>X Termite | General pest report</strong>
 <p>Hello,<br><br>Your general pest report is attached as a PDF.<br><br>${html(job.company.name)}</p>
 <div>${glyph("file")} ${html(reportRef())} · PDF</div></div>`
     : `<p>${t("Anyone with this link can open the PDF. Share it only with the intended recipient.", "任何持有链接的人都能打开 PDF，请只发给指定收件人。")}</p>`
 }
 <div class="sendRow">${button("cancelDelivery", t("Cancel", "取消"))}<button class="primary" type="submit">${glyph(mode)}${mail ? t("Send email", "发送邮件") : t("Copy link", "复制链接")}</button></div></form>`;
  const form = box.querySelector("form");
  form.onsubmit = (e) => {
    e.preventDefault();
    const recipient = form.elements.recipient?.value.trim();
    run(async () => {
      reportProgress(mode==="email"?"Sending":"Preparing link");
      const result = $("#result");
      result.textContent = "";
      try {
        const res = await adminFetch(
          "/api/services/" +
            encodeURIComponent(id) +
            "/files/" +
            job.version +
            "/deliver",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: mode, recipient }),
          },
        );
        if (!res.ok) {
          result.textContent =
            res.status === 400 && mail
              ? t("Check the recipient email.", "请检查收件人邮箱。")
              : t(
                  "Request failed. Check the report and try again.",
                  "操作失败，请检查报告后重试。",
                );
          return;
        }
        if (mail) {
          delivery();
          result.textContent = t("Email sent to ", "邮件已发送至 ") + recipient;
        } else {
          const url = location.origin + (await res.json()).path;
          try {
            await navigator.clipboard.writeText(url);
            delivery();
            result.textContent = t("Link copied.", "链接已复制。");
          } catch {
            result.innerHTML = `<label>${t("Copy this link", "请复制此链接")}<input readonly value="${html(url)}"></label>`;
            requestAnimationFrame(() =>
              result.querySelector("input")?.select(),
            );
          }
        }
      } catch {
        result.textContent = t(
          "Connection lost. Check delivery before trying again.",
          "连接中断，请先确认是否已发送再重试。",
        );
      } finally {
        result.scrollIntoView({ block: "nearest" });
      }
    });
  };
  box.querySelector("input,button").focus({ preventScroll: true });
  box.scrollIntoView({ block: "nearest" });
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("button");
  if (!el || pending) return;
  const k = el.dataset.choice;
  if (k) {
    r[k] = r[k].includes(el.value)
      ? r[k].filter((x) => x !== el.value)
      : [...r[k], el.value];
    change();
    el.setAttribute("aria-pressed", r[k].includes(el.value));
    return;
  }
  if (!el.dataset.action) return;
  const [action, n] = el.dataset.action.split(":");
  if (modal.open) modal.close();
  switch (action) {
    case "voidReport": return confirmVoid();
    case "pickFile": return chooseReport(true);
    case "choose": return chooseReport();
    case "wizard": return run(beginWizard,"Loading");
    case "archiveFile":
      return run(async () => {
      reportProgress("Uploading PDF");
        if (!await save($("#finalFile").files[0], true)) return;
        job.issued = true;
        parent.postMessage("issued-pest", location.origin);
        archived();
      });
    case "retry":
      start();
      return;
    case "exit":
      parent.postMessage("close-pest", location.origin);
      return;
    case "step":
      step = Number(n);
      return render();
    case "next":
      step++;
      return render();
    case "back":
      step--;
      return render();
    case "preview":
    case "pdf":
      return run(() => showPDF(action === "pdf"),action==="pdf"?"Opening PDF":"Generating PDF");
    case "share":
    case "email":
      return delivery(
        el.getAttribute("aria-expanded") === "true" ? null : action,
      );
    case "cancelDelivery":
      delivery();
      return;
    case "photos":
      return run(async () => {
      reportProgress("Preparing photos");
        await importPhotos();
        change();
        render(true);
      });
    case "removePhoto":
      delete r.images[r.photos[n].pid];
      r.photos.splice(n, 1);
      break;
    case "add":
      r.products.push({ name: materials()[n] || "" });
      break;
    case "remove":
      r.products.splice(n, 1);
      break;
    case "customer":
      r.custOn = !r.custOn;
      r.custSig = null;
      dirty = true;
      return render(true);
    case "clear":
      r[n] = null;
      dirty = true;
      return render(true);
    case "save":
      return run(() => save());
    case "confirm":
      try {
        validate();
      } catch (error) {
        return tell(error.message);
      }
      return tell(
        (!r.techSig ? t("No technician signature. ", "未附技术员签名。") : "") +
          t(
            "Issue this report? The archived PDF cannot be edited.",
            "确认出具报告？归档后 PDF 无法修改。",
          ),
        "issue",
        t("Issue report", "出具报告"),
      );
    case "issue":
      return run(async () => {
      reportProgress("Generating PDF");
        validate();
        const pdf = await buildReport(job, r, false);
        if (!await save()) return;
        if (!await save(pdf)) return;
        job.issued = true;
        parent.postMessage("issued-pest", location.origin);
        archived();
      });
    default:
      return;
  }
  change();
  render(true);
  if (action === "customer" && r.custOn)
    $("[data-key=custName]").scrollIntoView({ block: "center" });
  if (action === "add")
    $(
      'input[data-key="products.' + (r.products.length - 1) + '.name"]',
    ).focus();
});
start();
