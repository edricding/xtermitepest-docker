// Render at 200 dpi so mixed Chinese and Latin text uses the device's glyphs.
async function buildReport(job, r, draft) {
  const pdf = new window.jspdf.jsPDF({
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const sheet = document.createElement("canvas");
  sheet.width = 1654;
  sheet.height = 2339;
  const ctx = sheet.getContext("2d"),
    ink = "#172638",
    muted = "#46596e",
    accent = "#ee9928";
  ctx.scale(sheet.width / 827, sheet.height / 1169);
  let y,
    page = 1;
  const image = async (src) => {
    if (!/^data:image\/(png|jpeg);base64,/.test(src))
      throw Error(t("Invalid report image.", "报告图片无效。"));
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  };
  const logo = await image(LOGO.data);
  function box(x, top, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, top, w, h);
  }
  function text(
    value,
    x,
    top,
    size = 16,
    weight = 400,
    color = ink,
    align = "left",
  ) {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px Arial, sans-serif";
    ctx.textAlign = align;
    ctx.textBaseline = "top";
    ctx.fillText(value, x, top);
  }
  function lines(value, width = 730, size = 16) {
    ctx.font = "400 " + size + "px Arial, sans-serif";
    const out = [];
    for (const line of String(value).split("\n")) {
      let part = "";
      for (const word of line.split(/(\s+|[\u3000-\u9fff])/u)) {
        if (ctx.measureText(part + word).width > width) {
          if (part.trim()) out.push(part.trimEnd());
          part = "";
        }
        for (const ch of word) {
          if (ctx.measureText(part + ch).width > width) {
            out.push(part);
            part = "";
          }
          part += ch;
        }
      }
      if (part.trim()) out.push(part.trimEnd());
    }
    return out;
  }
  function begin() {
    box(0, 0, 827, 1169, "white");
    ctx.drawImage(logo, 46, 37, 168, 42);
    text("GENERAL PEST REPORT", 781, 38, 22, 700, ink, "right");
    text(
      (draft ? "DRAFT   /   " : "") + r.reportNo,
      781,
      67,
      14,
      700,
      draft ? "#ad4800" : muted,
      "right",
    );
    box(46, 98, 735, 2, accent);
    y = 119;
  }
  function finish() {
    box(46, 1106, 735, 1, "#cad4df");
    text(
      [job.company.phone, job.company.email].filter(Boolean).join("   /   "),
      46,
      1122,
      12,
      400,
      muted,
    );
    text(
      (draft ? "DRAFT     " : "") + r.reportNo + "     /     " + page,
      781,
      1122,
      12,
      700,
      muted,
      "right",
    );
    if (page > 1) pdf.addPage();
    pdf.addImage(sheet.toDataURL("image/jpeg", 0.94), "JPEG", 0, 0, 210, 297);
  }
  function room(h) {
    if (y + h > 1092) {
      finish();
      page++;
      begin();
    }
  }
  function section(title) {
    room(108);
    y += 12;
    box(46, y, 735, 40, ink);
    box(46, y, 6, 40, accent);
    text(title, 64, y + 11, 16, 700, "white");
    y += 58;
  }
  function row(title, value) {
    if (!String(value ?? "").trim()) return;
    const parts = lines(value, 552);
    if (!parts.length) return;
    room(30);
    text(title, 46, y, 14, 700, muted);
    for (const line of parts) {
      room(24);
      text(line, 225, y);
      y += 24;
    }
    y += 5;
    box(46,y,735,1,"#e4eaf0");
    y += 10;
  }
  const join = (items) =>
    items.filter((x) => String(x ?? "").trim()).join(" · ");
  begin();
  section("SERVICE DETAILS");
  row("Customer", r.client.name);
  row("Service address", r.client.address);
  row("Visit", join([r.date, r.time, "Adelaide time", r.client.propType]));
  row("Technician", join([r.tech, r.techLicence]));
  row("Business licence", r.licence);
  section("INSPECTION & TREATMENT");
  row("Target pests", join([...r.jobTypes, r.otherPest, ...r.pests]));
  row("Pest issues", r.inspection);
  row("Site observations", r.observations);
  row(
    "Conditions",
    join([
      r.weather?.sky,
      r.weather?.wind,
      r.weather?.temp && r.weather.temp + " °C",
    ]),
  );
  row("Site precautions", r.precautions);
  row("Work completed", r.findings);
  row("Areas and method", join([...r.areas, r.areaNote]));
  row(
    "Rodent management",
    join([r.baitNotes, ...Object.values(r.rodent || {}).flat()]),
  );
  row("People present", join([...(r.people || []), r.peopleDist]));
  if (r.products.length) {
    section("PRODUCTS APPLIED");
    for (const [i, p] of r.products.entries())
      row(
        "Product " + (i + 1),
        join([
          p.name,
          p.registration && "Reg. " + p.registration,
          p.active,
          p.target,
          p.area,
          p.method,
          p.qty,
          p.rate,
        ]),
      );
  }
  if (
    [
      r.reentry,
      r.recNotes,
      r.followUp,
      r.nextService,
      r.expectNote,
      ...(r.recs || []),
      ...(r.expect || []),
    ].some(Boolean)
  ) {
    section("SAFETY & AFTERCARE");
    row("Re-entry and safety", r.reentry);
    row("Recommendations", join([...(r.recs || []), r.recNotes]));
    row("What to expect", join([...(r.expect || []), r.expectNote]));
    row("Follow-up", r.followUp);
    row("Next visit", r.nextService);
  }
  function fit(img, x, top, w, h) {
    const k = Math.min(w / img.width, h / img.height),
      a = img.width * k,
      b = img.height * k;
    ctx.drawImage(img, x + (w - a) / 2, top + (h - b) / 2, a, b);
  }
  const signs = [
    [r.techSig, "Technician", r.tech],
    [r.custOn && r.custSig, "Customer", r.custName],
  ].filter((s) => s[0]);
  if (signs.length) {
    const labels = signs.map(([, role, name]) =>
      lines(role + " · " + name, 335, 13),
    );
    const h = 84 + Math.max(...labels.map((l) => l.length)) * 17;
    room(h);
    for (const [i, [src]] of signs.entries()) {
      const x = 46 + i * 374;
      fit(await image(src), x, y, 180, 60);
      box(x, y + 62, 338, 1, "#cad4df");
      labels[i].forEach((line, j) =>
        text(line, x, y + 68 + 17 * j, 13, 400, muted),
      );
    }
    y += h;
  }
  for (let i = 0; i < r.photos.length; ) {
    const count = r.photos.length - i;
    room(1100);
    section("APPENDIX   /   PHOTO ATTACHMENTS");
    const rows = Math.min(
      Math.ceil(count / 2),
      2,
    );
    const rowH = Math.min(count===1?820:440, Math.floor((1092 - y) / rows));
    for (let j = 0; j < rows && i < r.photos.length; j++) {
      const cols = Math.min(2, r.photos.length - i),
        w = cols === 1 ? 735 : 360;
      const group = r.photos.slice(i, i + cols);
      for (const [k, p] of group.entries()) {
        const x = 46 + k * 375;
        box(x, y, w, rowH - 48, "#f6f8fa");
        fit(await image(r.images[p.pid]), x, y, w, rowH - 48);
        const caption = i + k + 1 + ". " + (p.cap || "Site photo");
        text(
          lines(caption, w, 13).length > 1 ? "Photo " + (i + k + 1) : caption,
          x,
          y + rowH - 39,
          13,
          400,
          muted,
        );
      }
      y += rowH;
      i += cols;
    }
  }
  r.photos.forEach((p, i) => {
    if (lines(i + 1 + ". " + p.cap, 360, 13).length > 1)
      row("Photo " + (i + 1), p.cap);
  });
  finish();
  return pdf.output("blob");
}
