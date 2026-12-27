{
  ("use strict");
  /* LOGO is defined in logo.js */
  const OPT = {
    propType: [
      "House",
      "Townhouse",
      "Unit / apartment",
      "Commercial",
      "Shed / outbuilding only",
    ],
    pests: [
      "Termites", "Moths",
      "Cockroaches",
      "Spiders",
      "Redback spiders",
      "Ants",
      "Silverfish",
      "Fleas",
      "Rats / mice",
      "Wasps",
      "Bed bugs",
    ],
    level: ["Low level", "Medium level", "High level"],
    products: [
      ["Maxxthor", "Bifenthrin"],
      ["Aerothor", "Cypermethrin + imiprothrin"],
      ["Permethrin dust", "Permethrin"],
      ["Biflex Aqua", "Bifenthrin"],
      ["Demand 2.5 CS", "Lambda-cyhalothrin"],
      ["Suspend SC", "Deltamethrin"],
      ["Temprid 75", "Imidacloprid + beta-cyfluthrin"],
      ["Coopex Insect Powder", "Permethrin"],
      ["Advion Cockroach Gel", "Indoxacarb"],
      ["Goliath Gel", "Fipronil"],
      ["Advion Ant Gel", "Indoxacarb"],
      ["Distance IGR", "Pyriproxyfen"],
      ["Contrac Blox", "Bromadiolone"],
      ["Ditrac Blox", "Diphacinone"],
    ],
    areas: ["Roof void", "Internal", "External", "Subfloor"],
    usual: {
      "Roof void": ["Permethrin dust", "Contrac Blox"],
      Internal: ["Aerothor", "Advion Cockroach Gel", "Advion Ant Gel"],
      External: ["Maxxthor", "Biflex Aqua", "Contrac Blox"],
      Subfloor: ["Permethrin dust", "Maxxthor"],
    },
    work: [
      [
        "Spiders",
        "Spot treat interior areas where webs were sighted, powder treat ceiling void, spray all external walls door and window frames, eaves, fences, clothesline, wheelie bins, garage, letter box and paths for the control of spiders.",
      ],
      [
        "Spiders (external only)",
        "Spray external walls, door and window frames, eaves, fences, clothesline, wheelie bins, letter box and paths for the control of spiders.",
      ],
      [
        "General pest",
        "Spot treat interior skirtings, cracks and crevices, powder treat ceiling void, spray external walls, door and window frames, eaves, fences and paths for the control of spiders, ants, cockroaches and silverfish.",
      ],
      [
        "Ants",
        "Spray ant trails, nests and entry points around the external perimeter, paths and paving, and place ant gel in interior areas where ants were sighted for the control of ants.",
      ],
      [
        "Cockroaches",
        "Apply cockroach gel to kitchen and laundry cupboards, hinges and behind accessible appliances, spot treat cracks and crevices, and spray the external perimeter and bin areas for the control of cockroaches.",
      ],
      [
        "Rodents",
        "Inspected for droppings, rub marks, gnawing and entry points, and placed rodent bait in secured, lockable bait stations in the locations listed above for the control of rats and mice.",
      ],
      [
        "Fleas",
        "Treated floors, carpets, rugs and pet resting areas, including under furniture, with insecticide and insect growth regulator, and sprayed external pet areas for the control of fleas.",
      ],
      [
        "Wasps",
        "Locate and treat wasp nest and entry points, and remove the nest where accessible, for the control of wasps.",
      ],
    ],
    recs: [
      "Don't use other insect sprays over treated areas or near gels and baits",
      "Keep bins closed and away from doors",
      "Pick up pet food overnight",
      "Keep stored items and firewood away from external walls",
      "Repair fly screens and door seals",
      "Book a general pest treatment every 12 months",
      "Keep food sealed and benches clean",
      "Reduce clutter",
      "Fix leaks",
      "Seal gaps around pipes and doors",
      "Trim vegetation back from walls",
      "Don't mop skirtings or wash external walls for 2–4 weeks",
      "Book a follow-up if activity continues after 2–3 weeks",
    ],
    jobTypes: [
      "Termites", "Moths", "Bed bugs", "Silverfish",
      "Spiders",
      "Ants",
      "Cockroaches",
      "Rodents",
      "Fleas",
      "Wasps",
      "General pest",
    ],
    rodentPlaces: [
      "Roof void",
      "Kitchen",
      "Pantry",
      "Laundry",
      "Bedroom",
      "Garage",
      "Shed",
      "Subfloor",
      "External perimeter",
      "Other",
    ],
    rodentSigns: [
      "Droppings",
      "Rub marks",
      "Gnawing",
      "Noise in roof reported",
      "Rodent sighted",
      "Nest material",
      "Bait taken",
    ],
    typeRecs: {
      Rodents: [
        "Store all food in sealed containers and keep benches and floors free of crumbs, so rodents eat the bait instead of other food",
        "Don't leave pet food, bird seed or fruit out overnight",
        "Keep bins closed with tight-fitting lids",
        "Pick up fallen fruit, nuts and pet droppings in the yard",
        "Don't touch, move or open the bait stations – keep children and pets away from them",
        "Trim tree branches and vines at least 1 m back from the roof and gutters",
        "Seal gaps around pipes, vents, eaves and roof tiles – mice can fit through a 6 mm gap",
        "Keep the yard tidy – remove rubbish, wood piles and clutter where rodents can hide",
        "Store firewood and stored items off the ground and away from the house",
        "Wear gloves to clean droppings – spray with disinfectant first, don't sweep or vacuum them dry",
        "Let us know if you notice a bad smell, so we can try to find and remove the rodent if it can be reached",
        "Book a follow-up visit in 2–3 weeks to check and refill the bait",
      ],
      Spiders: [
        "Leave treated spider webs in place for 1–2 weeks before sweeping them down",
        "Reduce outdoor lighting at night – it attracts the insects spiders feed on",
      ],
      Ants: [
        "Don't spray or wipe away ants feeding on the gel – they carry it back to the nest",
        "Don't clean over gel placements",
        "Wipe up sugary spills and keep sweet food sealed",
      ],
      Cockroaches: [
        "Don't clean or wipe over gel placements",
        "Keep benches, stove tops and floors free of crumbs and grease",
        "Don't leave dirty dishes or pet food out overnight",
        "Fix dripping taps and leaks under sinks",
        "Remove cardboard boxes and paper clutter from cupboards",
      ],
      Fleas: [
        "Vacuum floors, carpets and furniture daily for 2 weeks and empty the vacuum outside",
        "Treat pets with a vet-recommended flea product at the same time",
        "Wash pet bedding in hot water",
      ],
    },
    expect: {
      "General pest":
        "Some insects may still be seen for 1–2 weeks after treatment – this is normal. The products used are designed to keep working on treated surfaces for a longer-lasting result rather than kill instantly, so pests are controlled as they come into contact with them.",
      Spiders:
        "Some spiders may still be seen for 1–2 weeks after treatment – this is normal. The products used are designed to keep working on treated surfaces for a longer-lasting result rather than kill instantly, so spiders are controlled as they come into contact with them.",
      Ants: "Ant activity may continue or even increase for 1–2 weeks while ants carry the gel back to the nest – this is normal. The gel works slowly on purpose, so it can reach and control the whole colony.",
      Cockroaches:
        "You may see more cockroaches for the first 1–2 weeks as they are drawn out and feed on the gel – this is normal. The gel works slowly on purpose, so it can spread through the population. Heavy infestations may need a follow-up treatment.",
      Rodents:
        "Rodents usually start taking the bait within a few days. The bait works slowly, so they may keep feeding for several days before activity drops off, usually within 1–2 weeks. Occasionally a rodent may die in a wall or roof space that can't be reached and cause an odour, especially in hot weather – this usually clears within 1–2 weeks.",
      Fleas:
        "Flea eggs and pupae are protected from treatment, so new fleas can keep hatching for 2–3 weeks. Regular vacuuming helps them hatch and contact the treatment – this is normal.",
      Wasps:
        "A few wasps may return to the nest area for 1–2 days after treatment and should die after contacting the treated area. Please keep clear of the area for 24 hours.",
    },
  };
  const DEF_SETTINGS = {
    business: "X Termite & Pest Control",
    abn: "",
    licence: "",
    phone: "",
    email: "",
    website: "",
    address: "",
    tech: "",
    techLicence: "",
    sig: null,
    nextNo: 1,
    reentry: "",
    terms:
      "This report covers the pests and areas listed above, based on what could be seen and accessed on the service date.\nResults can be affected by weather, cleaning and conditions at the property. Please follow the recommendations in this report.\n",
  };
  const S = {
    cur: null,
    st: { ...DEF_SETTINGS },
    photoCache: {},
    modal: null,
    saving: false,
  };
  const $ = (s) => document.querySelector(s);
  const esc = (v) =>
    String(v == null ? "" : v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const today = () => {
    const d = new Date();
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  };
  const nowTime = () => {
    const d = new Date();
    return (
      String(d.getHours()).padStart(2, "0") +
      ":" +
      String(d.getMinutes()).padStart(2, "0")
    );
  };
  const fmtDate = (s) => {
    if (!s) return "";
    const [y, m, d] = s.split("-");
    return `${d}/${m}/${y}`;
  };
  const uid = () =>
    Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const get = (o, p) =>
    p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
  const set = (o, p, v) => {
    const ks = p.split(".");
    let a = o;
    ks.slice(0, -1).forEach((k) => {
      if (a[k] == null) a[k] = {};
      a = a[k];
    });
    a[ks[ks.length - 1]] = v;
  };
  let toastT;
  function toast(t, ms) {
    let el = $(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = t;
    clearTimeout(toastT);
    toastT = setTimeout(() => el.remove(), ms || 2200);
  }

  function blank() {
    const no = String(S.st.nextNo || 1).padStart(4, "0");
    return {
      id: uid(),
      reportNo: "GP-" + no,
      date: today(),
      time: nowTime(),
      tech: S.st.tech,
      done: false,
      updated: Date.now(),
      client: { name: "", phone: "", email: "", address: "", propType: "" },
      archived: false,
      areas: [],
      areaNote: "",
      pests: [],
      inspection: "",
      findings: "",
      products: [],
      reentry: S.st.reentry,
      recs: [],
      recNotes: "",
      nextService: "",
      photos: [],
      techSig: null,
      techSigOff: false,
      custOn: false,
      custName: "",
      custSig: null,
      jobTypes: [],
      expect: [],
      expectNote: "",
      weather: { sky: "", wind: "", temp: "" },
      people: [],
      peopleDist: "",
      rodent: {
        kind: "",
        level: "",
        signs: [],
        bait: "",
        baitOther: "",
        place: [],
        entry: "",
      },
    };
  }
  function norm(r) {
    const b = blank();
    for (const k in b) if (r[k] === undefined) r[k] = b[k];
    r.client = { ...b.client, ...r.client };
    r.weather = { ...b.weather, ...r.weather };
    r.rodent = { ...b.rodent, ...r.rodent };
    const lv = {
      Low: "Low level",
      Moderate: "Medium level",
      High: "High level",
    };
    r.pests.forEach((p) => {
      p.level = lv[p.level] || p.level;
    });
    return r;
  }

  const inp = (path, label, type, ph) =>
    `<label class="f"><span>${label}</span><input ${type ? `type="${type}"` : ""} data-k="${path}" value="${esc(get(S.cur, path))}" placeholder="${esc(ph || "")}"></label>`;
  const ta = (path, label, ph) =>
    `<label class="f"><span>${label}</span><textarea data-k="${path}" placeholder="${esc(ph || "")}">${esc(get(S.cur, path))}</textarea></label>`;
  const seg = (path, opts, label) =>
    `${label ? `<div class="lb">${label}</div>` : ""}<div class="seg">${opts.map((o) => `<button type="button" data-seg="${path}" data-v="${esc(o)}" class="${get(S.cur, path) === o ? "on" : ""}">${esc(o)}</button>`).join("")}</div>`;
  const chips = (path, opts, label) => {
    const v =
      path === "_pestpick"
        ? S.cur.pests.map((p) => p.pest)
        : get(S.cur, path) || [];
    return `${label ? `<div class="lb">${label}</div>` : ""}<div class="chips">${opts.map((o) => `<button type="button" class="chip ${v.includes(o) ? "on" : ""}" data-chip="${path}" data-v="${esc(o)}">${esc(o)}</button>`).join("")}</div>`;
  };
  const card = (n, title, body) =>
    `<section class="card"><h2><span class="n">${n}</span>${title}</h2>${body}</section>`;

  let step = 0;
  const steps = [
    ["Service", "服务信息", "M5 5h14v16H5z M9 3h6v4H9z M9 12h6 M9 16h4"],
    [
      "Site findings",
      "现场勘查",
      "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6",
    ],
    [
      "Treatment",
      "施工记录",
      "M6 4h12v4H6z M9 8v3l-4 6v4h14v-4l-4-6V8 M6 16h12",
    ],
    ["Aftercare", "后续建议", "M3 4h18v14H9l-6 4z M7 9h10 M7 13h6"],
    [
      "Review & sign",
      "核对与签名",
      "M3 21h18 M5 17l1-5L17 1l4 4L10 16z M15 3l4 4",
    ],
  ];
  const symbol = (path) =>
    `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`;
  const title = (i) => t(steps[i][0], steps[i][1]);
  function navigate(i) {
    if (S.saving || i === step) return;
    if (drawn())
      return toast(
        t("Save or clear your signature first.", "请先保存或清除签名。"),
      );
    step = i;
    render();
    scrollTo(0, 0);
    $("#step-title").focus({ preventScroll: true });
  }
  function showStatus() {
    const status = $("#state");
    if (status)
      status.textContent = dirty
        ? t("Unsaved changes", "未保存")
        : job.version
          ? t("Draft saved", "草稿已保存")
          : t("New report", "新报告");
  }
  function render() {
    const app = $("#app"),
      r = S.cur,
      last = step === 4;
    const template = document.createElement("template");
    template.innerHTML = editView();
    const cards = [...template.content.querySelectorAll(".card")];
    const offset = r.jobTypes.includes("Rodents") ? 1 : 0;
    const groups = [
      [0, 1],
      [4, 3],
      [2, ...(offset ? [5] : []), 5 + offset],
      [6 + offset, 7 + offset, 8 + offset, 9 + offset],
      [10 + offset],
    ];
    const nav = steps
      .map(
        (x, i) =>
          `<button type="button" data-step="${i}" aria-current="${step === i ? "step" : "false"}">${symbol(x[2])}<span>${title(i)}</span></button>`,
      )
      .join("");
    app.innerHTML = `<aside><div class="summary"><small>${esc(r.reportNo)}</small><strong>${esc(r.client.name)}</strong><span>${esc(r.client.address)}</span><div>${esc(fmtDate(r.date))} · ${esc(job.tech)}</div></div>
 <nav>${nav}</nav></aside>
 <main><header><div class="line"><small>${t("STEP", "步骤")} ${step + 1} / 5</small><span id="state" role="status"></span></div>
 <div class="meter">${steps.map((_, i) => `<i class="${i <= step ? "active" : ""}"></i>`).join("")}</div>
 <div class="line"><h2 id="step-title" tabindex="-1">${title(step)}</h2>
 <label class="jump">${symbol("M9 6h12 M9 12h12 M9 18h12 M3 6h1 M3 12h1 M3 18h1")}
 <select aria-label="${t("Jump to step", "选择步骤")}">${steps.map((_, i) => `<option value="${i}" ${i === step ? "selected" : ""}>${i + 1}. ${title(i)}</option>`).join("")}</select></label></div></header>
 </main>`;
    const main = $("main");
    if (job.missingPhoto) main.insertAdjacentHTML("beforeend", `<p class="warning">${t("Some service photos could not load. Check photos before signing.", "部分服务照片加载失败，请在签署前核对。")}</p>`);
    if (last) {
      const display = (value) =>
        zh && Object.hasOwn(labels, value) ? labels[value] : value;
      const rows = [
        r.jobTypes.map(display).join(", "),
        [r.inspection, ...r.pests.map(p => [display(p.pest), display(p.level)].filter(Boolean).join(" · "))].filter(Boolean).join(", "),
        [
          r.findings,
          ...r.products.map((p) => [display(p.area), p.name, p.qty].join(" ")),
        ]
          .filter(Boolean)
          .join(" · "),
        [
          ...r.recs,
          r.recNotes,
          r.nextService,
          r.photos.length
            ? t(
                r.photos.length +
                  (r.photos.length === 1 ? " photo" : " photos"),
                r.photos.length + " 张照片",
              )
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ];
      main.insertAdjacentHTML(
        "beforeend",
        `<section class="card review">${rows.map((value, i) => `<button data-step="${i}"><strong>${title(i)}</strong><span>${esc(value || "—")}</span>${symbol("M9 6l6 6-6 6")}</button>`).join("")}
  <button class="btn sec" id="preview">${symbol("M5 3h10l4 4v14H5z M14 3v5h5 M9 13h6 M9 17h4")}${t("Preview PDF", "预览 PDF")}</button></section>`,
      );
      $("#preview").onclick = () => save("preview");
    }
    for (const idx of groups[step]) {
      const card = cards[idx];
      card.querySelector(".n").remove();
      if (!step && idx === 1) {
        for (const key of [
          "reportNo",
          "date",
          "client.name",
          "client.address",
          "client.phone",
          "client.email",
        ])
          card
            .querySelector('[data-k="' + key + '"]')
            .closest("label")
            .remove();
        card.querySelectorAll(".row:empty").forEach((el) => el.remove());
      }
      localize(card);
      main.append(card);
    }
    if (last && !["closed", "followup", "revisit"].includes(job.stage))
      main.insertAdjacentHTML(
        "beforeend",
        `<p class="warning">${t("Save your draft, then complete Final review in Service details to issue this report.", "保存草稿后，请到服务详情完成验收，再出具报告。")}</p>`,
      );
    app
      .querySelectorAll("[data-step]")
      .forEach((b) => (b.onclick = () => navigate(+b.dataset.step)));
    $(".jump select").onchange = (e) => {
      navigate(+e.target.value);
      e.target.value = step;
    };
    app
      .querySelectorAll("button.chip,.seg button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.classList.contains("on")),
      );
    const bar = $(".bar");
    bar.innerHTML = `${step ? `<button aria-label="${t("Previous step", "上一步")}" id="prev">${symbol("M15 6l-6 6 6 6")}</button>` : ""}
 <button class="btn sec" id="draft">${t("Save draft", "保存草稿")}</button>
 <button class="btn" id="next">${last ? t("Issue PDF", "出具报告") : t("Next", "下一步")}${last ? "" : symbol("M9 6l6 6-6 6")}</button>`;
    if (step) $("#prev").onclick = () => navigate(step - 1);
    $("#draft").onclick = () => save("draft");
    $("#next").onclick = () => (last ? save("issue") : navigate(step + 1));
    if (desktop) desktopLayout(app, bar);
    showStatus();
    hydratePhotos();
    bindSig();
  }
  function renderModal() {
    let m = $(".modal");
    if (m) m.remove();
    if (!S.modal) return;
    m = document.createElement("div");
    m.className = "modal";
    m.innerHTML = `<div class="box" role="dialog" aria-modal="true"><div>${esc(S.modal.text)}</div><div class="acts">${S.modal.cancel ? `<button class="btn sec sm" data-act="mno">${esc(S.modal.cancel)}</button>` : ""}<button class="btn sm ${S.modal.danger ? "del" : ""}" data-act="myes">${esc(S.modal.ok || "OK")}</button></div></div>`;
    document.body.appendChild(m);
    localize(m);
  }
  function sigBlock(kind, label) {
    const r = S.cur;
    if (kind === "tech") {
      const img = r.techSig || (!r.techSigOff && S.st.sig);
      return (
        `<div class="lb">${label}</div>` +
        (img
          ? `<img class="sigimg" src="${esc(img)}" alt="Technician signature"><button class="btn del sm" style="margin-top:8px" data-act="clrsig-tech">Clear and sign again</button>${!r.techSig ? `<div class="note">Your saved signature from Business settings.</div>` : ""}`
          : `<div class="sigbox"><canvas data-sig="tech"></canvas></div><div style="display:flex;gap:8px;margin-top:8px"><button class="btn sec sm" data-sigsave="tech">Save signature</button><button class="btn del sm" data-sigclr="tech">Clear</button></div>`)
      );
    }
    return (
      `<div class="lb">${label}</div>` +
      (r.custSig
        ? `<img class="sigimg" src="${esc(r.custSig)}" alt="Client signature"><button class="btn del sm" style="margin-top:8px" data-act="clrsig-cust">Clear and sign again</button>`
        : `<div class="sigbox"><canvas data-sig="cust"></canvas></div><div style="display:flex;gap:8px;margin-top:8px"><button class="btn sec sm" data-sigsave="cust">Save signature</button><button class="btn del sm" data-sigclr="cust">Clear</button></div>`)
    );
  }

  const prodAt = (r, a, n) =>
    r.products.findIndex((p) => p.area === a && p.name === n);
  function toggleProd(r, a, i) {
    const o = OPT.products[i],
      j = o ? prodAt(r, a, o[0]) : -1;
    if (j >= 0) r.products.splice(j, 1);
    else
      r.products.push({
        name: o ? o[0] : "",
        active: o ? o[1] : "",
        rate: "",
        qty: "",
        area: a,
        other: !o,
      });
  }
  function toggleWork(r, i) {
    const t = OPT.work[i][1],
      f = r.findings || "";
    r.findings = f.includes(t)
      ? f
          .replace(t, "")
          .replace(/\n{2,}/g, "\n")
          .trim()
      : (f.trim() ? f.trim() + "\n" : "") + t;
  }
  function prodItem(p, i) {
    return `<div class="item"><div class="ih"><span>${esc(p.name || "Other product")}</span><button class="x" data-delprod="${i}">Remove</button></div>${p.other ? `<div class="row">${inp(`products.${i}.name`, "Product name")}${inp(`products.${i}.active`, "Active constituent (your records only)")}</div>` : ""}<div class="row">${inp(`products.${i}.qty`, "Amount used", "", "e.g. 150ml")}${inp(`products.${i}.rate`, "Rate / mix (optional)")}</div></div>`;
  }
  const RB = ["Contrac Blox", "Ditrac Blox"];
  function prodCard(r) {
    const rb = r.jobTypes.includes("Rodents");
    const loose = r.products
      .map((p, i) =>
        OPT.areas.includes(p.area)
          ? ""
          : prodItem(p, i) +
            seg(`products.${i}.area`, OPT.areas, "Where was it used?"),
      )
      .join("");
    return (
      loose +
      OPT.areas
        .map((a) => {
          const its = r.products
              .map((p, i) => (p.area === a ? prodItem(p, i) : ""))
              .join(""),
            on = r.areas.includes(a);
          return `<h3 class="ar">${a}</h3><div class="chips">${OPT.usual[a]
            .filter((n) => !(rb && RB.includes(n)))
            .map(
              (n) =>
                `<button type="button" class="chip ${prodAt(r, a, n) >= 0 ? "on" : ""}" data-addprod="${OPT.products.findIndex((p) => p[0] === n)}" data-area="${a}">${esc(n)}</button>`,
            )
            .join(
              "",
            )}${its ? "" : `<button type="button" class="chip ${on ? "on" : ""}" data-chip="areas" data-v="${a}">Treated, no product</button>`}</div>
    <select class="more" data-moreprod="${a}" aria-label="More products for ${a}"><option value="">More products…</option>${OPT.products.map((p, i) => (OPT.usual[a].includes(p[0]) || (rb && RB.includes(p[0])) ? "" : `<option value="${i}">${esc(p[0])}</option>`)).join("")}<option value="-1">Other (type it in)</option></select>${its}`;
        })
        .join("") +
      inp(
        "areaNote",
        "Area notes (optional)",
        "",
        "e.g. garage and shed included",
      )
    );
  }
  function toggleJT(r, t) {
    const i = r.jobTypes.indexOf(t),
      on = i < 0;
    on ? r.jobTypes.push(t) : r.jobTypes.splice(i, 1);
    if (OPT.expect[t]) {
      const j = r.expect.indexOf(t);
      if (on && j < 0) r.expect.push(t);
      if (!on && j >= 0) r.expect.splice(j, 1);
    }
  }
  function rodentBody(r) {
    const ro = r.rodent;
    return (
      `<div class="note">Record all rodent bait here only – it won't repeat under Areas &amp; products.</div>` +
      seg(
        "rodent.kind",
        ["Rats", "Mice", "Rats & mice", "Not sure"],
        "Rodent type",
      ) +
      seg("rodent.level", OPT.level, "Activity level") +
      chips("rodent.signs", OPT.rodentSigns, "Signs found") +
      seg(
        "rodent.bait",
        ["Contrac Blox", "Ditrac Blox", "Other"],
        "Bait used",
      ) +
      (ro.bait === "Other" ? inp("rodent.baitOther", "Bait name") : "") +
      `<div class="lb">Where did you put bait? Tap each spot, then enter stations and blocks</div><div class="chips">${OPT.rodentPlaces.map((w) => `<button type="button" class="chip ${ro.place.some((p) => p.where === w) ? "on" : ""}" data-rplace="${esc(w)}">${esc(w)}</button>`).join("")}</div>` +
      ro.place
        .map(
          (p, i) =>
            `<div class="item"><div class="ih"><span>${esc(p.where)}</span></div>${p.where === "Other" ? inp(`rodent.place.${i}.name`, "Location") : ""}<div class="row">${inp(`rodent.place.${i}.st`, "Bait stations", "number")}${inp(`rodent.place.${i}.bl`, "Bait blocks (total here)", "number")}</div></div>`,
        )
        .join("") +
      ta(
        "rodent.entry",
        "Entry points found / proofing advice",
        "e.g. gap under side gate, branches touching roof",
      )
    );
  }
  function adviceBody(r) {
    return (
      r.jobTypes
        .filter((t) => OPT.typeRecs[t])
        .map((t) => chips("recs", OPT.typeRecs[t], t))
        .join("") +
      chips("recs", OPT.recs, "General") +
      ta("recNotes", "Other advice") +
      ta("reentry", "Re-entry advice")
    );
  }
  function expectBody(r) {
    return (
      `<div class="note">Prints on the report so the client knows what's normal after treatment. Picked automatically from the service type – tap to change.</div>` +
      chips("expect", Object.keys(OPT.expect)) +
      r.expect
        .map((k) =>
          OPT.expect[k] ? `<div class="sum">${esc(OPT.expect[k])}</div>` : "",
        )
        .join("") +
      ta("expectNote", "Extra note (optional)")
    );
  }
  function editView() {
    const r = S.cur;
    let n = 0;
    const C = (t, b) => card(++n, t, b);
    const pestRows = r.pests
      .map((p, i) =>
        r.jobTypes.includes("Rodents") && p.pest === "Rats / mice"
          ? ""
          : `<div class="item"><div class="ih"><span>${esc(p.pest)}</span><button class="x" data-delpest="${i}">Remove</button></div><div class="seg" style="margin-top:6px">${OPT.level.map((o) => `<button type="button" data-plevel="${i}" data-v="${esc(o)}" class="${p.level === o ? "on" + (o === "High level" ? " hi" : "") : ""}">${esc(o)}</button>`).join("")}</div><label class="f"><span>Where found</span><input data-k="pests.${i}.where" value="${esc(p.where)}" placeholder="e.g. kitchen, under eaves"></label></div>`,
      )
      .join("");

    return (
      C(
        "Service type",
        (job.source?.pest ? `<div class="source-note"><strong>${t("Booked for", "预约虫种")}</strong> ${esc(job.source.pest.split(" · ").map(v => zh && Object.hasOwn(labels,v) ? labels[v] : v).join(" · "))}</div>` : "") +
        `<div class="note">Check the service types against the work performed.</div><div class="chips" style="margin-top:8px">${OPT.jobTypes.map((t) => `<button type="button" class="chip ${r.jobTypes.includes(t) ? "on" : ""}" data-jt="${esc(t)}">${esc(t)}</button>`).join("")}</div>`,
      ) +
      C(
        "Job &amp; client",
        `<div class="note">${esc(S.st.tech)} · ${esc(S.st.phone)} · ${esc(S.st.email)}</div><div class="row">${inp("licence", "Business licence")}${inp("techLicence", "Technician licence")}</div>` +
          `<div class="row">${inp("reportNo", "Report no.")}${inp("date", "Service date", "date")}</div>${inp("time", "Treatment time", "", "e.g. 15:30–16:45")}${inp("client.name", "Client name")}<div class="row">${inp("client.phone", "Phone", "tel")}${inp("client.email", "Email", "email")}</div>${inp("client.address", "Property address", "", "Street, suburb SA postcode")}${seg("client.propType", OPT.propType, "Property type")}`,
      ) +
      C(
        "Areas &amp; products",
        (job.source?.proposal || job.source?.items?.length
          ? `<div class="source-note"><strong>${t("Quoted work · verify actual use", "初检方案与报价项目 · 请核对实际用量")}</strong><div>${esc(job.source.proposal)}</div>${esc(job.source.items.join(" · "))}</div>`
          : "") +
        `<div class="note">Tap the products used in each area.</div>` +
          prodCard(r),
      ) +
      C(
        "Weather &amp; people nearby",
        `<div class="note">Record conditions during the treatment.</div>${seg("weather.sky", ["Fine", "Partly cloudy", "Overcast", "Light rain"], "Weather")}${seg("weather.wind", ["Calm", "Light breeze", "Moderate wind"], "Wind")}${inp("weather.temp", "Temperature (°C)", "number", "e.g. 24")}${chips("people", ["No one on site during treatment", "Occupants indoors during external treatment", "Occupants kept clear of treated areas", "Pets kept away until surfaces dry"], "People nearby during treatment")}${inp("peopleDist", "Nearest person to the application (optional)", "", "e.g. more than 5 m")}`,
      ) +
      C(
        "Pests found",
        ta("inspection", t("Initial inspection findings", "初检结果")) + `${chips(
          "_pestpick",
          OPT.pests.filter(
            (p) => !(r.jobTypes.includes("Rodents") && p === "Rats / mice"),
          ),
          r.jobTypes.includes("Rodents")
            ? "Other pests seen (rodents go in Rodent baiting)"
            : "Tap the pests you saw",
        )}${pestRows}`,
      ) +
      (r.jobTypes.includes("Rodents")
        ? C("Rodent baiting", rodentBody(r))
        : "") +
      C(
        "Work carried out",
        `<div class="lb">Tap a template to add it, then edit the text if needed</div><div class="chips">${OPT.work.map(([n, t], i) => `<button type="button" class="chip ${(r.findings || "").includes(t) ? "on" : ""}" data-work="${i}">${esc(n)}</button>`).join("")}</div><label class="f"><span>What you did today</span><textarea data-k="findings" style="min-height:150px">${esc(r.findings)}</textarea></label>`,
      ) +
      C("Advice to client", adviceBody(r)) +
      C("What to expect", expectBody(r)) +
      C("Next service", inp("nextService", "Next service due", "date")) +
      C(
        "Photos",
        `<div class="photos">${r.photos.map((p, i) => `<div class="ph"><div class="im" data-pid="${esc(p.pid)}"></div><input data-k="photos.${i}.cap" value="${esc(p.cap)}" placeholder="Caption"><button data-delph="${i}">Remove</button></div>`).join("")}<label class="addph"><input type="file" accept="image/*" multiple data-addph>+ Add photos<span class="note">camera or gallery</span></label></div>`,
      ) +
      C(
        "Sign off",
        sigBlock("tech", "Technician signature") +
          (r.custOn
            ? `${inp("custName", "Client name (signing)")}${sigBlock("cust", "Client signature")}<button class="btn sec sm" style="margin-top:10px" data-act="custoff">Remove client signature section</button>`
            : `<button class="btn sec sm" style="margin-top:12px" data-act="custon">+ Add client signature</button>`),
      )
    );
  }
  async function hydratePhotos() {
    for (const el of document.querySelectorAll(".im[data-pid]")) {
      const d = await getPhoto(el.dataset.pid);
      if (d && el.isConnected) el.style.backgroundImage = `url("${d}")`;
    }
  }

  /* ---------- signatures ---------- */
  function bindSig() {
    document.querySelectorAll("canvas[data-sig]").forEach((c) => {
      const r = c.getBoundingClientRect(),
        dpr = window.devicePixelRatio || 1;
      c.width = r.width * dpr;
      c.height = r.height * dpr;
      const x = c.getContext("2d");
      x.scale(dpr, dpr);
      x.lineWidth = 2.2;
      x.lineCap = "round";
      x.strokeStyle = "#111";
      let d = false,
        drawn = false;
      const p = (e) => {
        const b = c.getBoundingClientRect();
        return [e.clientX - b.left, e.clientY - b.top];
      };
      c.onpointerdown = (e) => {
        if (document.querySelector("canvas[data-drawn]") && !c.dataset.drawn) {
          toast(t("Save the other signature first.", "请先保存另一处签名。"));
          return;
        }
        d = true;
        c.setPointerCapture(e.pointerId);
        const [a, b] = p(e);
        x.beginPath();
        x.moveTo(a, b);
      };
      c.onpointermove = (e) => {
        if (!d) return;
        const [a, b] = p(e);
        x.lineTo(a, b);
        x.stroke();
        drawn = true;
        c.dataset.drawn = "1";
      };
      c.onpointerup = c.onpointercancel = () => {
        d = false;
      };
    });
  }
  function sigData(c) {
    const w = c.width,
      h = c.height,
      px = c.getContext("2d").getImageData(0, 0, w, h).data;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++)
        if (px[(j * w + i) * 4 + 3] > 20) {
          if (i < x0) x0 = i;
          if (i > x1) x1 = i;
          if (j < y0) y0 = j;
          if (j > y1) y1 = j;
        }
    if (x1 < x0) return null;
    x0 = Math.max(0, x0 - 8);
    y0 = Math.max(0, y0 - 8);
    const cw = Math.min(w, x1 + 8) - x0,
      ch = Math.min(h, y1 + 8) - y0,
      sc = Math.min(1, 600 / cw),
      o = document.createElement("canvas");
    o.width = Math.max(1, Math.round(cw * sc));
    o.height = Math.max(1, Math.round(ch * sc));
    const x = o.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, o.width, o.height);
    x.drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
    return o.toDataURL("image/png");
  }

  /* ---------- photos ---------- */
  function shrink(file) {
    return new Promise((res, rej) => {
      const u = URL.createObjectURL(file),
        im = new Image();
      im.onload = () => {
        const m = 1100,
          sc = Math.min(1, m / Math.max(im.width, im.height)),
          c = document.createElement("canvas");
        c.width = Math.round(im.width * sc);
        c.height = Math.round(im.height * sc);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        res({ data: c.toDataURL("image/jpeg", 0.72), w: c.width, h: c.height });
      };
      im.onerror = () => {
        URL.revokeObjectURL(u);
        rej();
      };
      im.src = u;
    });
  }

  /* ---------- events ---------- */
  document.addEventListener("input", (e) => {
    const target = e.target;
    if (target.dataset.k === "custName" && S.cur.custSig) {
      S.cur.custSig = null;
      toast(t("Name changed. Please sign again.", "姓名已修改，请重新签名。"));
      target.onchange = () => render();
    }
    if (target.dataset.k && S.cur && !target.readOnly) {
      set(S.cur, target.dataset.k, target.value);
      changed();
    }
  });
  document.addEventListener("change", async (e) => {
    const target = e.target;
    if (target.dataset.moreprod && S.cur) {
      if (target.value !== "") {
        const i = +target.value,
          a = target.dataset.moreprod;
        if (i < 0 || prodAt(S.cur, a, OPT.products[i][0]) < 0)
          toggleProd(S.cur, a, i);
        changed();
        const y = scrollY;
        render();
        scrollTo(0, y);
      }
      return;
    }
    if (!target.hasAttribute("data-addph") || !S.cur) return;
    const files = [...target.files];
    target.value = "";
    if (!files.length) return;
    S.saving = true;
    $("#app").inert = true;
    $(".bar").inert = true;
    toast(t("Preparing photos…", "正在处理照片…"));
    let failed = false;
    for (const f of files) {
      try {
        const s = await shrink(f);
        const pid = uid();
        S.cur.photos.push({ pid, cap: "", w: s.w, h: s.h });
        await putPhoto(pid, s.data);
      } catch (_) {
        failed = true;
      }
    }
    S.saving = false;
    $("#app").inert = false;
    $(".bar").inert = false;
    $(".toast")?.remove();
    changed();
    render();
    if (failed)
      toast(
        t(
          "Some photos could not be added. Check the gallery.",
          "部分照片读取失败，请核对。",
        ),
      );
  });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset,
      r = S.cur;
    if (
      drawn() &&
      (d.act || d.sigsave) &&
      !d.sigclr &&
      (!d.sigsave ||
        document.querySelector(
          'canvas[data-drawn]:not([data-sig="' + d.sigsave + '"])',
        ))
    ) {
      toast(
        t(
          "Save or clear the current signature first.",
          "请先保存或清除当前签名。",
        ),
      );
      return;
    }
    if (d.act === "myes") {
      const f = S.modal.fn;
      S.modal = null;
      renderModal();
      f && f();
    } else if (d.act === "mno") {
      S.modal = null;
      renderModal();
    } else if (d.act === "clrsig-tech") {
      r.techSig = null;
      r.techSigOff = true;
      changed();
      render();
    } else if (d.act === "custon") {
      r.custOn = true;
      changed();
      render();
    } else if (d.act === "custoff") {
      r.custOn = false;
      r.custSig = null;
      changed();
      render();
    } else if (d.sigclr) {
      const c = document.querySelector(`canvas[data-sig="${d.sigclr}"]`);
      if (c) {
        c.getContext("2d").clearRect(0, 0, c.width, c.height);
        delete c.dataset.drawn;
      }
    } else if (d.act === "clrsig-cust") {
      r.custSig = null;
      changed();
      render();
    } else if (d.sigsave) {
      const c = document.querySelector(`canvas[data-sig="${d.sigsave}"]`);
      if (!c || !c.dataset.drawn) {
        toast("Sign in the box first");
        return;
      }
      const data = sigData(c);
      if (d.sigsave === "tech") {
        r.techSig = data;
        r.techSigOff = false;
        changed();
      } else {
        r.custSig = data;
        changed();
      }
      render();
    } else if (d.rplace && r) {
      const pl = r.rodent.place,
        i = pl.findIndex((p) => p.where === d.rplace);
      i < 0
        ? pl.push({ where: d.rplace, name: "", st: "", bl: "" })
        : pl.splice(i, 1);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.jt && r) {
      toggleJT(r, d.jt);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.seg && r) {
      set(r, d.seg, d.v);
      changed();
      render();
    } else if (d.chip && r) {
      if (d.chip === "_pestpick") {
        const i = r.pests.findIndex((p) => p.pest === d.v);
        if (i < 0) r.pests.push({ pest: d.v, level: "Low level", where: "" });
        else r.pests.splice(i, 1);
      } else {
        const arr = get(r, d.chip) || [];
        const i = arr.indexOf(d.v);
        i < 0 ? arr.push(d.v) : arr.splice(i, 1);
        set(r, d.chip, arr);
      }
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.plevel != null && r) {
      r.pests[+d.plevel].level = d.v;
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.delpest != null && r) {
      r.pests.splice(+d.delpest, 1);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.work != null && r) {
      toggleWork(r, +d.work);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.addprod != null && r) {
      toggleProd(r, d.area, +d.addprod);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.delprod != null && r) {
      r.products.splice(+d.delprod, 1);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    } else if (d.delph != null && r) {
      const p = r.photos.splice(+d.delph, 1)[0];
      if (p) delPhoto(p.pid);
      changed();
      const y = scrollY;
      render();
      scrollTo(0, y);
    }
  });

  /* ---------- PDF ---------- */
  /* Chinese and other non-Latin text: drawn with the phone's own font and placed as a sharp image */
  function cjk(doc) {
    const wide = (s) => /[^\x00-\xFF]/.test(s),
      cv = document.createElement("canvas"),
      cx = cv.getContext("2d"),
      PT = 25.4 / 72,
      K = 12,
      FAM =
        '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Noto Sans SC",sans-serif';
    const bold = () => /bold/i.test((doc.getFont() || {}).fontStyle || ""),
      cf = (px, b) => (b ? "700 " : "400 ") + px + "px " + FAM;
    const mw = (s) => {
      cx.font = cf(100, bold());
      return (cx.measureText(s).width / 100) * doc.getFontSize() * PT;
    };
    const oText = doc.text.bind(doc),
      oSplit = doc.splitTextToSize.bind(doc);
    doc.splitTextToSize = (t, w, o) => {
      t = String(t == null ? "" : t);
      if (!wide(t)) return oSplit(t, w, o);
      const out = [];
      t.split("\n").forEach((p) => {
        const toks = p.match(/[^\x00-\xFF]|[\x21-\xFF]+\s*|\s+/gu) || [""];
        let ln = "";
        toks.forEach((k) => {
          if (ln.trim() && mw((ln + k).trimEnd()) > w) {
            out.push(ln.trimEnd());
            ln = k.trimStart();
          } else ln += k;
        });
        out.push(ln.trimEnd());
      });
      return out;
    };
    doc.text = (t, x, y, o) => {
      if (Array.isArray(t)) {
        if (!t.some((s) => wide(String(s)))) return oText(t, x, y, o);
        const lh = doc.getFontSize() * PT * 1.15;
        t.forEach((s, i) => doc.text(s, x, y + i * lh, o));
        return doc;
      }
      t = String(t == null ? "" : t);
      if (!wide(t)) return oText(t, x, y, o);
      const w = mw(t),
        zh = doc.getFontSize() * PT,
        base = zh * 1.1,
        b = bold();
      cv.width = Math.ceil(w * K) + 4;
      cv.height = Math.ceil(zh * 1.45 * K);
      cx.clearRect(0, 0, cv.width, cv.height);
      cx.font = cf(zh * K, b);
      cx.fillStyle = doc.getTextColor() || "#000";
      cx.textBaseline = "alphabetic";
      cx.fillText(t, 0, base * K);
      const al = o && o.align,
        ax = al === "right" ? x - w : al === "center" ? x - w / 2 : x;
      doc.addImage(
        cv.toDataURL("image/png"),
        "PNG",
        ax,
        y - base,
        cv.width / K,
        cv.height / K,
      );
      return doc;
    };
    return doc;
  }
  /* k = text scale, gap = extra space above each section; both are tuned so the report fills one page */
  async function makePdf(noSig, k = 1, gap = null) {
    const r = S.cur,
      st = S.st;
    if (!window.jspdf) {
      toast("PDF tool is still loading – try again in a moment");
      return;
    }
    if (!r.client.name || !r.client.address) {
      S.modal = {
        text: "Add the client name and property address before saving the report.",
        ok: "OK",
      };
      renderModal();
      return;
    }
    if (document.querySelector("canvas[data-drawn]")) {
      S.modal = {
        text: "You've signed but not saved it. Tap Save signature (or Clear) first, then save the PDF.",
        ok: "OK",
      };
      renderModal();
      return;
    }
    const { jsPDF } = window.jspdf,
      doc = new jsPDF({ unit: "mm", format: "a4" }),
      W = 210,
      H = 297,
      M = 14,
      CW = W - 2 * M,
      LW = 45,
      ACC = [240, 162, 60],
      INK = [24, 35, 51],
      MUT = [85, 101, 122],
      L = 4.65 * k;
    let y = 12,
      heads = 0;
    cjk(doc);
    const clean = (s) =>
      String(s == null ? "" : s)
        .replace(/[–—]/g, "-")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/…/g, "...");
    const font = (sz, st2, col) => {
      doc.setFont("helvetica", st2 || "normal");
      doc.setFontSize(sz * k);
      doc.setTextColor(...(col || INK));
    };
    const rule = (pos, dashed = false) => {
      doc.setDrawColor(185, 197, 209);
      doc.setLineWidth(0.24);
      doc.setLineDashPattern(dashed ? [1, 0.9] : [], 0);
      doc.line(M, pos, W - M, pos);
      doc.setLineDashPattern([], 0);
    };
    const label = (text, x, pos) => {
      font(7.6, "bold", MUT);
      doc.text(text.toUpperCase(), x, pos, { charSpace: 0.3 });
    };
    const page = () => {
      doc.addPage();
      font(10, "bold");
      doc.text("General Pest Service Report", M, 14);
      font(9, "bold", MUT);
      doc.text(clean(r.reportNo), W - M, 14, { align: "right" });
      rule(18);
      y = 21;
    };
    const bottom = H - 19;
    const ensure = (h) => {
      if (y + h > bottom) page();
    };
    const head = (text) => {
      heads++;
      const space = gap ?? 1.1;
      ensure(14 * k + space);
      y += space + 2 * k;
      font(11, "bold");
      doc.text(text, M, y + 4 * k);
      y += 6.6 * k;
    };
    const grid = (cells) => {
      font(9.5, "bold");
      const lines = cells.map(([, v, w]) =>
        doc.splitTextToSize(clean(v || "-"), w * CW - 4),
      );
      const height = Math.max(...lines.map((a) => a.length)) * L + 7 * k;
      ensure(height);
      let x = M;
      cells.forEach(([key, , w], i) => {
        label(key, x, y + 3 * k);
        font(9.5, "bold");
        lines[i].forEach((l, j) => doc.text(l, x, y + 7.7 * k + j * L));
        x += CW * w;
      });
      y += height;
    };
    const para = (text, sz = 9.5, col = INK, indent = 0) => {
      font(sz, "normal", col);
      const lh = (L * sz) / 9.5;
      doc.splitTextToSize(clean(text), CW - indent).forEach((l, i) => {
        ensure(lh);
        if (indent && !i) {
          doc.setFillColor(...ACC);
          doc.circle(M + 1.2, y + lh * 0.56, 0.72, "F");
        }
        font(sz, "normal", col);
        doc.text(l, M + indent, y + lh * 0.8);
        y += lh;
      });
      y += 0.7 * k;
    };
    const qa = (rows) =>
      rows.filter(Boolean).forEach(([q, a]) => {
        font(9, "bold");
        const left = doc.splitTextToSize(clean(q), LW - 5);
        font(9.5);
        const right = doc.splitTextToSize(clean(a || "-"), CW - LW - 5);
        for (let i = 0; i < Math.max(left.length, right.length); i++) {
          ensure(L + 2 * k);
          if (!i) y += k;
          font(9, "bold");
          doc.text(left[i] || "", M + 3, y + 3.5 * k);
          font(9.5);
          doc.text(right[i] || "", M + LW, y + 3.5 * k);
          y += L;
        }
        y += k;
        rule(y);
      });
    const bullets = (items) => items.forEach((text) => para(text, 9.5, INK, 5));
    doc.addImage(LOGO.data, "PNG", M, 11, (LOGO.w * 13) / LOGO.h, 13);
    font(17, "bold");
    doc.text("General Pest Service Report", W - M, 17, { align: "right" });
    font(9.5, "bold", MUT);
    doc.text(clean(r.reportNo), W - M, 23, { align: "right" });
    doc.setFillColor(...ACC);
    doc.rect(M, 27, CW, 0.8, "F");
    y = 31;
    const tech = st.tech || r.tech;
    grid([
      ["Client", r.client.name, 0.3],
      ["Service address", r.client.address, 0.42],
      ["Service date", fmtDate(r.date) + "  " + (r.time || ""), 0.28],
    ]);
    grid([
      [
        "Technician",
        tech + (st.techLicence ? " · " + st.techLicence : ""),
        0.3,
      ],
      ["Service type", r.jobTypes.join(", "), 0.42],
      ["Property type", r.client.propType, 0.28],
    ]);
    y += 2;
    doc.setFillColor(235, 240, 246);
    doc.rect(M, y, CW, 8 * k, "F");
    label("Service record", M + 3, y + 5 * k);
    label("Treatment details", M + LW, y + 5 * k);
    y += 8 * k;
    const isR = r.jobTypes.includes("Rodents"),
      pa = r.pests.filter((p) => !(isR && p.pest === "Rats / mice"));
    if (r.inspection) qa([["Initial inspection", r.inspection]]);
    if (pa.length || !isR) {
      if (pa.length)
        qa(pa.map((p) => [p.pest, p.level + (p.where ? " - " + p.where : "")]));
      else if (!r.inspection) qa([["Pest activity", "None recorded"]]);
    }
    if (isR) {
      const ro = r.rodent,
        plu = (n, w) => `${n} ${w}${+n === 1 ? "" : "s"}`,
        pl = ro.place || [],
        line = (p) => {
          const a = [p.st && plu(p.st, "station"), p.bl && plu(p.bl, "block")]
            .filter(Boolean)
            .join(", ");
          return (
            (p.where === "Other" ? p.name || "Other" : p.where) +
            (a ? ": " + a : "")
          );
        },
        tS = pl.reduce((s, p) => s + (+p.st || 0), 0),
        tB = pl.reduce((s, p) => s + (+p.bl || 0), 0),
        old =
          !pl.length &&
          [
            ro.stations && plu(ro.stations, "lockable bait station"),
            ro.perStation && plu(ro.perStation, "block") + " each",
            ro.stationLoc,
          ]
            .filter(Boolean)
            .join(", "),
        lvl =
          ro.level ||
          (r.pests.find((p) => p.pest === "Rats / mice") || {}).level,
        rows = [
          ["Rodent type", ro.kind],
          ["Activity level", lvl],
          ["Signs found", ro.signs.join(", ")],
          ["Bait used", ro.bait === "Other" ? ro.baitOther : ro.bait],
          ["Bait placed", pl.map(line).join("; ") || old],
          [
            "Total",
            tS || tB
              ? [
                  tS && plu(tS, "lockable bait station"),
                  tB && plu(tB, "bait block"),
                ]
                  .filter(Boolean)
                  .join(", ")
              : "",
          ],
          ["Entry points", ro.entry],
        ].filter((x) => x[1]);
      if (rows.length) {
        head("Rodent baiting");
        qa(rows);
      }
    }

    const prods = isR
      ? r.products.filter((p) => !RB.includes(p.name))
      : r.products;
    const pl = (ps) =>
        ps
          .map((p) =>
            [p.name, p.qty, p.rate && `(${p.rate})`].filter(Boolean).join(" "),
          )
          .join(", "),
      loose = prods.filter((p) => !OPT.areas.includes(p.area));
    const used = OPT.areas
      .filter((a) => r.areas.includes(a) || prods.some((p) => p.area === a))
      .map((a) => [a, pl(prods.filter((p) => p.area === a)) || "Treated"]);
    if (loose.length) used.push(["Products", pl(loose)]);
    if (r.areaNote) used.push(["Notes", r.areaNote]);
    if (used.length) {
      qa(used);
    }
    {
      const w = r.weather || {},
        wx = [w.sky, w.wind, w.temp && String(w.temp).trim() + "°C"]
          .filter(Boolean)
          .join(", "),
        pp = [
          ...(r.people || []),
          r.peopleDist && "Nearest person: " + r.peopleDist,
        ]
          .filter(Boolean)
          .join("; ");
      if (wx || pp) {
        qa([wx && ["Weather", wx], pp && ["People nearby", pp]]);
      }
    }
    if (r.findings) {
      head("Work carried out");
      para(r.findings);
    }

    const recs = [...r.recs, r.recNotes, r.reentry].filter(Boolean);
    if (recs.length) {
      head("Recommendations");
      bullets(recs);
    }
    const exp = [
      ...r.expect.map((k) => OPT.expect[k]).filter(Boolean),
      r.expectNote,
    ].filter(Boolean);
    if (exp.length) {
      head("What to expect");
      bullets(exp);
    }

    // Reserve the acknowledgement block before fitting evidence into the remaining space.
    const signers = [
      ["Technician", tech, r.techSig || (!r.techSigOff && st.sig)],
    ];
    if (r.custOn)
      signers.push(["Client", r.custName || r.client.name, r.custSig]);
    font(9.5, "bold");
    const names = signers.map(([, name]) =>
      doc.splitTextToSize(clean(name), CW * 0.33),
    );
    const signH = 22 + 4 * Math.max(...names.map((a) => a.length));
    font(8);
    const terms = doc.splitTextToSize(clean((st.terms || "").trim()), CW);
    const block = signH + 8 + terms.length * 3.6;
    const photos = r.photos.map((p, i) => ({
      ...p,
      data: S.photoCache[p.pid],
      i,
      ratio: p.w / p.h,
    }));
    const available = bottom - y - block;
    if (
      k > 0.91 &&
      (doc.getNumberOfPages() > 1 || available < (photos.length ? 58 : 0))
    )
      return makePdf(noSig, k - 0.05, 0);
    if (!photos.length && gap === null && available > 8 && heads)
      return makePdf(noSig, k, Math.min(6, (available - 3) / heads));
    const caption = (photo, width) => {
      font(8.5, "normal", MUT);
      return doc.splitTextToSize(
        clean(photo.cap || "Photo " + (photo.i + 1)),
        width,
      );
    };
    function drawRow(row, h) {
      const gutter = 5;
      const width = (CW - gutter * (row.length - 1)) / row.length;
      const sum = row.reduce((n, p) => n + p.ratio, 0);
      const widths = row.map(
        (p) =>
          width *
          (row.length === 2
            ? Math.max(0.8, Math.min(1.2, (2 * p.ratio) / sum))
            : 1),
      );
      const offsets = widths.map(
        (_, i) => M + widths.slice(0, i).reduce((a, w) => a + w + gutter, 0),
      );
      const captions = row.map((photo, i) => caption(photo, widths[i]));
      const capH = 4 * Math.max(...captions.map((lines) => lines.length)) + 3;
      const maxHeight = Math.min(
        Math.max(30, h - capH),
        ...row.map((p, i) => widths[i] / p.ratio),
      );
      row.forEach((p, i) => {
        const x = offsets[i],
          width = widths[i],
          w = maxHeight * p.ratio;
        doc.setFillColor(241, 244, 247);
        doc.rect(x, y, width, maxHeight, "F");
        doc.addImage(p.data, "JPEG", x + (width - w) / 2, y, w, maxHeight);
      });
      y += maxHeight + 1;
      for (let line = 0; line < (capH - 3) / 4; line++) {
        ensure(4);
        font(8.5, "normal", MUT);
        captions.forEach((ls, i) =>
          doc.text(ls[line] || "", offsets[i], y + 3),
        );
        y += 4;
      }
      y += 2;
    }
    const first = photos.slice(0, photos.length === 3 ? 3 : 2);
    const firstWidth =
      first.length === 1
        ? CW
        : first.length === 3
          ? (CW - 10) / 3
          : (CW - 5) * 0.4;
    const fits =
      first.length &&
      available >=
        58 + 4 * Math.max(...first.map((p) => caption(p, firstWidth).length));
    if (fits) {
      head("Service photos");
      drawRow(first, bottom - y - block);
      photos.splice(0, first.length);
    }
    ensure(block);
    if (bottom - y - block < 30) y = bottom - block;
    rule(y + 2, true);
    y += 6;
    signers.forEach(([, name, img], i) => {
      const x = M + i * CW * 0.35;
      label(signers[i][0], x, y + 3);
      font(9.5, "bold");
      names[i].forEach((l, j) => doc.text(l, x, y + 8 + j * 4));
      if (img) {
        const p = doc.getImageProperties(img),
          scale = Math.min(48 / p.width, 12 / p.height);
        doc.addImage(
          img,
          "PNG",
          x,
          y + signH - 15,
          p.width * scale,
          p.height * scale,
        );
      }
    });
    const nx = M + CW * 0.7;
    doc.setFillColor(255, 244, 223);
    doc.rect(nx, y, CW * 0.3, 17, "F");
    doc.setFillColor(...ACC);
    doc.rect(nx, y, 1, 17, "F");
    label("Next service due", nx + 4, y + 6);
    font(11, "bold");
    doc.text(
      r.nextService ? fmtDate(r.nextService) : "As required",
      nx + 4,
      y + 12,
    );
    y += signH;
    font(8, "normal", MUT);
    terms.forEach((line) => {
      doc.text(line, M, y + 3);
      y += 3.6;
    });
    // Additional A4 sheets use the full printable height. Keep photos uncropped.
    while (photos.length) {
      page();
      head("Service photos");
      const count = Math.min(6, photos.length);
      const cols = count <= 2 ? 1 : 2;
      const pagePhotos = photos.splice(0, count);
      while (pagePhotos.length) {
        const row = pagePhotos.splice(0, cols);
        const width = row.length === 1 ? CW : (CW - 5) / 2;
        const needed =
          40 + 4 * Math.max(...row.map((p) => caption(p, width).length));
        if (bottom - y < Math.min(needed, 180)) {
          page();
          head("Service photos");
        }
        drawRow(
          row,
          Math.min(
            bottom - y,
            Math.max(
              needed,
              (bottom - y) / (1 + Math.ceil(pagePhotos.length / cols)),
            ),
          ),
        );
      }
    }
    const n = doc.getNumberOfPages(),
      foot = [
        st.business,
        st.phone,
        st.email,
        st.website,
        st.abn && "ABN " + st.abn,
        st.licence && "SA Pest Controller's Licence " + st.licence,
      ]
        .filter(Boolean)
        .join("   |   ");
    k = 1;
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.setDrawColor(...ACC);
      doc.setLineWidth(0.4);
      doc.line(M, H - 13, W - M, H - 13);
      font(8, "normal", MUT);
      doc
        .splitTextToSize(clean(foot), CW - 15)
        .forEach((line, j) => doc.text(line, M, H - 8 + 3 * j));
      if (n > 1) doc.text(`${i}/${n}`, W - M, H - 8, { align: "right" });
    }

    if (S.preview)
      for (let page = 1; page <= n; page++) {
        doc.setPage(page);
        doc.setFontSize(9);
        doc.setTextColor(143, 82, 0);
        doc.text("DRAFT", M, 7);
      }
    return doc.output("blob");
  }

  const params = new URLSearchParams(location.search),
    id = params.get("id"),
    zh = params.get("lang") === "zh";
  const t = (en, cn) => (zh ? cn : en),
    api = "/api/services/" + encodeURIComponent(id) + "/pest-report";
  let job,
    dirty = false;
  function changed() {
    dirty = true;
    showStatus();
    if (step !== 4 && (S.cur.techSig || S.cur.custSig)) {
      S.cur.techSig = S.cur.custSig = null;
      toast(
        t("Report changed. Please sign again.", "报告已修改，请重新签名。"),
      );
    }
  }
  function putPhoto(pid, data) {
    S.photoCache[pid] = data;
  }
  function getPhoto(pid) {
    return S.photoCache[pid];
  }
  function delPhoto(pid) {
    delete S.photoCache[pid];
  }
  function drawn() {
    return !!$("canvas[data-drawn]");
  }
  function closeReport() {
    if (
      !S.saving &&
      (!(dirty || drawn()) ||
        confirm(t("Discard unsaved changes?", "放弃未保存的修改？")))
    )
      parent.postMessage("close-pest", location.origin);
  }
  $("#close").onclick = closeReport;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeReport();
  });
  function issued() {
    if (desktop) $(".top #state")?.remove();
    $(".bar")?.remove();
    $("#app").innerHTML =
      `<section class="card issued"><small>${esc(job.code)}</small><h2>${t("Report issued", "报告已出具")}</h2><p>${esc(job.client.name)} · ${esc(job.client.address)}</p>
 <div class="archive-actions">
 <button class="btn" id="open-pdf">${t("Print / Save PDF", "打印 / 保存 PDF")}</button>
 <button class="btn sec" data-send="share">${t("Share", "分享")}</button>
 <button class="btn sec" data-send="email">${t("Email", "发送邮件")}</button></div></section>`;
    for (const button of document.querySelectorAll("[data-send]")) {
      button.onclick = () => parent.postMessage({action:button.dataset.send, version:job.version}, location.origin);
    }
    $("#open-pdf").onclick = async () => {
      const tab = window.open("about:blank", "_blank");
      try {
        const res = await parent.fetch(api + "?pdf=1", { cache: "no-store" });
        if (!res.ok) throw Error();
        const url = URL.createObjectURL(await res.blob());
        if (tab) {
          tab.opener = null;
          tab.location.replace(url);
        } else {
          const link = document.createElement("a");
          link.href = url;
          link.download = "GP-" + job.code + ".pdf";
          link.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000);
      } catch {
        tab?.close();
        toast(t("Could not open PDF. Try again.", "无法打开 PDF，请重试。"));
      }
    };
    scrollTo(0, 0);
  }
  async function send(action, file) {
    const body = new FormData();
    for (const k of ["revision", "version"]) body.set(k, job[k]);
    body.set("action", action);
    body.set(action === "issue" ? "pdf" : "draft", file);
    const res = await parent.fetch(api, { method: "POST", body });
    if (res.status === 409)
      throw Error(
        t(
          "This service changed. Reopen the latest version.",
          "服务单或报告已更新，请重新打开。",
        ),
      );
    if (res.status === 413)
      throw Error(
        t(
          "Too many photos. Remove some and retry.",
          "照片过多，请减少后重试。",
        ),
      );
    if (!res.ok)
      throw Error(
        t(
          "Could not save. Check your connection and login.",
          "保存失败，请检查网络和登录状态。",
        ),
      );
    job.version = (await res.json()).version;
    dirty = false;
    showStatus();
  }
  async function save(action) {
    if (S.saving) return;
    if (drawn())
      return toast(
        t("Save or clear the signature first.", "请先保存或清除签名。"),
      );
    const r = S.cur;
    if (action === "issue") {
      if (!["closed", "followup", "revisit"].includes(job.stage))
        return toast(
          t(
            "Save a draft and complete Final review first.",
            "请保存草稿并先完成最终验收。",
          ),
        );
      if (r.custOn && (!r.custName.trim() || !r.custSig))
        return toast(
          t(
            "Enter a name and save the client signature or remove that section.",
            "请填写姓名并保存客户签名，或移除客户签名部分。",
          ),
        );
      if (
        !r.jobTypes.length ||
        !r.findings.trim() ||
        !r.client.name.trim() ||
        !r.client.address.trim() ||
        !r.date
      )
        return toast(
          t(
            "Check the service type, client, address, date and work carried out.",
            "请核对服务类型、客户、地址、日期和施工内容。",
          ),
        );
      if (
        !confirm(
          t(
            (r.techSig ? "" : "No technician signature. ") +
              "Issue and lock this PDF? You cannot edit it afterwards.",
            (r.techSig ? "" : "未附技术员签名。") +
              "确认出具并锁定报告？之后无法修改。",
          ),
        )
      )
        return;
    }
    S.saving = true;
    $("#app").inert = true;
    $(".bar").inert = true;
    try {
      Object.assign(S.st, { techLicence: r.techLicence, licence: r.licence });
      S.preview = action === "preview";
      const pdf = action === "draft" ? null : await makePdf(true);
      if (action !== "draft" && !pdf) return;
      if (action === "preview") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(pdf);
        a.download = "Preview-" + job.code + ".pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        return;
      }
      toast(t("Saving…", "保存中…"));
      if (dirty || !job.version)
        await send(
          "draft",
          new Blob([JSON.stringify({ ...r, images: S.photoCache })]),
        );
      if (action === "issue") {
        await send(action, pdf);
        parent.postMessage("issued-pest", location.origin);
        issued();
        toast(t("Report issued", "已出具报告"));
      } else toast(t("Draft saved", "草稿已保存"));
    } catch (e) {
      toast(e.message, 5500);
    } finally {
      S.saving = false;
      $("#app").inert = false;
      if ($(".bar")) $(".bar").inert = false;
    }
  }
  // Match booking categories, never infer observed activity or actual chemical use.
  function bookedTypes(value) {
    const names = [
      ["Termites", /^(?:termites?|white ants?|白蚁)$/i],
      ["Ants", /^(?:(?:black |sugar |garden )?ants?|蚂蚁|黑蚁)$/i],
      ["Rodents", /^(?:rodents?(?: \(rats and mice\))?|rats?|mice|mouse|rats and mice|鼠类（大鼠和小鼠）|大鼠|小鼠|老鼠|鼠类)$/i],
      ["Spiders", /^(?:(?:redback )?spiders?|蜘蛛|红背蜘蛛)$/i],
      ["Cockroaches", /^(?:(?:german |american )?(?:cock)?roach(?:es)?|蟑螂)$/i],
      ["Fleas", /^(?:fleas?|跳蚤)$/i],
      ["Wasps", /^(?:wasps?|黄蜂)$/i],
      ["Moths", /^(?:moths?|飞蛾)$/i],
      ["Bed bugs", /^(?:bed[ -]?bugs?|臭虫|床虱)$/i],
      ["Silverfish", /^(?:silverfish|衣鱼|蠹鱼)$/i],
      ["General pest", /^(?:general pest(?: control)?|一般虫害)$/i],
    ];
    return [...new Set(value.split(/[·,，、;；/&+]/).map(part =>
      names.find(([, pattern]) => pattern.test(part.trim()))?.[0]).filter(Boolean))];
  }

  async function importService(r, source) {
    if (!source) return;
    if (!job.report) {
      r.jobTypes = bookedTypes(source.pest);
      r.inspection = source.inspection;
      r.custName = job.client.name;
      r.importedPhotos = [];
    }
    // A draft may predate final review. Preserve edits, removals and signed drafts.
    if (!r.importedPhotos || r.techSig || r.custSig) return;
    if (!r.finalImported && job.result) {
      if (!r.findings) r.findings = job.result;
      if (!r.recNotes) r.recNotes = source.followUp;
      r.finalImported = true;
    }
    for (const phase of ["before", "after"]) {
      for (const url of source.photos[phase]) {
        if (r.importedPhotos.includes(url)) continue;
        try {
          const res = await parent.fetch(url, {cache:"no-store"});
          if (!res.ok) throw Error();
          const image = await shrink(await res.blob());
          const pid = uid();
          putPhoto(pid, image.data);
          r.photos.push({pid, cap:phase === "before" ? "Before treatment" : "After treatment", w:image.w, h:image.h});
          r.importedPhotos.push(url);
        } catch {
          job.missingPhoto = true;
        }
      }
    }
  }

  async function init() {
    const res = await parent.fetch(api, { cache: "no-store" });
    if (!res.ok) throw Error();
    job = await res.json();
    if (job.issued) return issued();
    const { company, client, tech } = job;
    Object.assign(S.st, {
      business: company.name,
      phone: company.phone,
      email: company.email,
      tech,
    });
    const r =
      job.report ||
      Object.assign(blank(), {
        id,
        reportNo: "GP-" + job.code,
        date: job.day,
        time: job.time,
        findings: job.result,
      });
    if (!job.report) Object.assign(r.client, client);
    S.photoCache = r.images || {};
    delete r.images;
    await importService(r, job.source);
    S.cur = norm(r);
    S.cur.tech = tech;
    const bar = document.createElement("div");
    bar.className = "bar";
    document.body.append(bar);
    render();
  }
  function localize(root) {
    for (const key of ["reportNo", "date", "client.name", "client.address"])
      root
        .querySelectorAll('[data-k="' + key + '"]')
        .forEach((el) => (el.readOnly = true));
    if (!zh) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.parentElement.closest(".source-note") && !n.parentElement.closest("strong")) continue;
      if (n.parentElement.closest("textarea,.sum,.ih")) continue;
      const key = n.data.trim();
      if (Object.hasOwn(labels, key)) n.data = n.data.replace(key, labels[key]);
    }
  }
  const labels = {
    "Other pests seen (rodents go in Rodent baiting)":
      "其他虫害（鼠类请在灭鼠部分填写）",
    "Rodent type": "鼠类类型",
    "Activity level": "活动程度",
    "Signs found": "发现迹象",
    "Bait used": "使用的诱饵",
    "Bait name": "诱饵名称",
    "Entry points found / proofing advice": "入口及封堵建议",
    "Where did you put bait? Tap each spot, then enter stations and blocks":
      "选择投饵位置，填写饵站及饵块数量",
    "Bait stations": "饵站数量",
    "Bait blocks (total here)": "此处饵块总数",
    "Nearest person to the application (optional)": "最近人员距离（选填）",
    "No one on site during treatment": "施工时现场无人",
    "Occupants indoors during external treatment": "室外施工时住户在室内",
    "Occupants kept clear of treated areas": "住户远离处理区域",
    "Pets kept away until surfaces dry": "表面干燥前宠物远离处理区域",
    "Other product": "其他药剂",
    "Product name": "药剂名称",
    "Active constituent (your records only)": "有效成分（仅作内部记录）",
    "Record all rodent bait here only – it won't repeat under Areas & products.":
      "灭鼠诱饵请只在这里记录。",
    Termites: "白蚁", Moths: "飞蛾", "Bed bugs": "臭虫", Silverfish: "衣鱼",
    "Redback spiders": "红背蜘蛛", "Rats / mice": "大鼠和小鼠",
    Spiders: "蜘蛛",
    Cockroaches: "蟑螂",
    Rodents: "鼠类",
    Ants: "蚂蚁",
    "General pest": "一般虫害",
    Fleas: "跳蚤",
    Wasps: "黄蜂",
    House: "独立住宅",
    Townhouse: "联排住宅",
    "Unit / apartment": "公寓",
    Commercial: "商业场所",
    "Shed / outbuilding only": "附属建筑",
    "Roof void": "屋顶夹层",
    Internal: "室内",
    External: "室外",
    Subfloor: "地板下方",
    "Treated, no product": "已处理，未用药",
    General: "通用建议",
    Fine: "晴",
    "Partly cloudy": "多云",
    Overcast: "阴",
    "Light rain": "小雨",
    Calm: "无风",
    "Light breeze": "微风",
    "Moderate wind": "中等风力",
    "People nearby during treatment": "施工时周边人员",
    "Tap the pests you saw": "选择现场发现的虫害",
    "Client name (signing)": "客户签名姓名",
    "Remove client signature section": "移除客户签名",
    "Clear and sign again": "清除并重签",
    "What was this job for?": "服务内容",
    "Record conditions during the treatment.": "记录施工时的现场情况。",
    "Extra note (optional)": "补充说明（选填）",
    "Area notes (optional)": "区域备注（选填）",
    "Other (type it in)": "手动输入",
    "camera or gallery": "拍照或从相册选择",
    "Prints on the report so the client knows what's normal after treatment. Picked automatically from the service type – tap to change.":
      "根据服务类型预选。请核对将印在客户报告上的英文说明。",
    "General Pest Report": "一般除虫报告",
    Close: "关闭",
    "Service type": "服务类型",
    "Job & client": "服务与客户",
    "Areas & products": "处理区域与药剂",
    "Weather & people nearby": "天气与现场人员",
    "Pests found": "发现的虫害",
    "Rodent baiting": "鼠害处理",
    "Work carried out": "实际施工内容",
    "Advice to client": "给客户的建议",
    "What to expect": "处理后注意事项",
    "Next service": "下次服务",
    Photos: "现场照片",
    "Sign off": "签名确认",
    "Client name": "客户姓名",
    Phone: "电话",
    Email: "邮箱",
    "Property address": "服务地址",
    "Property type": "物业类型",
    "Report no.": "报告编号",
    "Treatment time": "施工时间",
    "Service date": "服务日期",
    "Business licence": "公司执照号",
    "Technician licence": "技术员执照号",
    "Save signature": "保存签名",
    Clear: "清除",
    "Technician signature": "技术员签名",
    "Client signature": "客户签名",
    "+ Add client signature": "添加客户签名",
    "Where found": "发现位置",
    Weather: "天气",
    Wind: "风力",
    "Temperature (°C)": "温度 (°C)",
    "What you did today": "施工记录",
    "Next service due": "下次服务日期",
    Remove: "移除",
    "Re-entry advice": "重新进入现场的注意事项",
    "Other advice": "其他建议",
    "Amount used": "用量",
    "Rate / mix (optional)": "配比（选填）",
    "Low level": "轻度",
    "Medium level": "中度",
    "High level": "重度",
    "+ Add photos": "添加照片",
    "More products…": "更多药剂…",
    "Tap the products used in each area.": "按区域选择实际使用的药剂。",
    "Tap a template to add it, then edit the text if needed":
      "选择模板后，请按实际施工情况修改。",
    "Check the service types against the work performed.":
      "请按实际施工内容核对服务类型，可多选。",
  };
  // Desktop editor only. Keep the same controls, field bindings and validation.
  function desktopLayout(app, bar) {
    const r = S.cur;
    const close = $("#close");
    close.ariaLabel = t("Close", "关闭");
    close.innerHTML = symbol("M6 6l12 12 M18 6L6 18");
    $(".top h1 small").textContent = r.reportNo;
    $(".top #state")?.remove();
    $(".top").insertBefore(app.querySelector("#state"), close);
    const meta = [
      [
        "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
        r.client.address,
      ],
      ["M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4", fmtDate(r.date)],
      ["M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-3q0-5 8-5t8 5v3", job.tech],
    ];
    $(".summary").innerHTML =
      `<small>${t("CLIENT", "客户")}</small><strong>${esc(r.client.name)}</strong>${meta.map(([path, val]) => `<p>${symbol(path)}${esc(val)}</p>`).join("")}`;
    $("nav").ariaLabel = t("Report steps", "报告步骤");
    app.querySelectorAll("nav button").forEach((b, i) => {
      b.firstElementChild.remove();
      b.insertAdjacentHTML("afterbegin", `<b>${i + 1}</b>`);
    });
    const main = $("main");
    main.dataset.index = step;
    const intro = main.querySelector(".note");
    if (!step && intro) {
      intro.textContent = t(
        "Check the service types against the work performed.",
        "请按实际施工内容核对服务类型，可多选。",
      );
      const jobCard = main.querySelector(".card:last-child");
      jobCard.querySelector("h2").textContent = t("Visit details", "上门信息");
      jobCard.querySelector(".note").remove();
      const row = jobCard.querySelector(".row");
      row.prepend(row.nextElementSibling);
      row.classList.add("visit-fields");
    }
    if (step === 2) {
      main.querySelectorAll(".ar").forEach((h) => {
        const group = document.createElement("div");
        group.className = "product-area";
        h.before(group);
        group.append(h);
        while (group.nextElementSibling?.matches(".chips,select.more,.item"))
          group.append(group.nextElementSibling);
      });
    }
    if (step === 3 && zh) {
      main
        .querySelector("h2")
        .insertAdjacentHTML(
          "afterend",
          '<div class="note">勾选的英文建议会原文显示在客户报告中。</div>',
        );
    }
    if (step === 4) {
      const sign = main.querySelector(".card:last-of-type");
      const blocks = document.createElement("div");
      blocks.className = "signatures";
      const tech = document.createElement("div"),
        client = document.createElement("div");
      let group = tech;
      for (const el of [...sign.children].slice(1)) {
        if (el.matches("label.f,[data-act=custon]")) group = client;
        group.append(el);
      }
      if (r.custOn) {
        client.prepend(client.querySelector("label.f"));
        tech.insertAdjacentHTML(
          "afterbegin",
          `<div class="tech-name">${t("Technician", "技术员")}<strong>${esc(job.tech)}</strong></div>`,
        );
        client.append(client.querySelector("[data-act=custoff]"));
      }
      main.querySelector("header").append($("#preview"));
      const treatment = main.querySelector('.review [data-step="2"] span');
      if (r.products.length) {
        treatment.textContent = r.findings;
        for (const product of r.products) {
          const line = document.createElement("span");
          line.className = "product-line";
          const area = zh ? labels[product.area] || product.area : product.area;
          line.textContent = [area, product.name, String(product.qty || "").replace(/ /g, "\u00a0")].filter(Boolean).join(" · ");
          treatment.append(line);
        }
      }
      blocks.append(tech, client);
      sign.append(blocks);
    }
    if (zh) {
      main
        .querySelectorAll(".ih button,[data-delph]")
        .forEach((b) => (b.textContent = "移除"));
      main
        .querySelectorAll('[placeholder="Caption"]')
        .forEach((el) => (el.placeholder = "照片说明"));
    }
    if (step) $("#prev").append(t("Previous", "上一步"));
    $("#draft").insertAdjacentHTML(
      "afterbegin",
      symbol("M4 3h13l4 4v14H4z M8 3v6h8V3 M8 21v-8h9v8"),
    );
    bar.querySelector("#next").title =
      step === 4 ? t("Issue PDF", "出具报告") : title(step + 1);
  }
  const desktop = params.get("desktop") === "1";
  if (desktop) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "desktop.css?v=boron2";
    document.head.append(link);
  }
  localize($(".top"));
  if (zh) document.documentElement.lang = "zh-CN";
  init().catch(
    () =>
      ($("#app").textContent = t(
        "Could not open the report. Close and retry.",
        "无法打开报告，请关闭后重试。",
      )),
  );
}
