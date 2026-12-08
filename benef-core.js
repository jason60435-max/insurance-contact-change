/* 受益人變更申請書填寫核心 — 搭配 benef-layout.json
   瀏覽器：window.BenefCore；Node：module.exports */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BenefCore = factory();
})(this, function () {
  const KINDS = ["身故", "生存", "滿期", "祝壽"];
  const LIVE = ["生存", "滿期", "祝壽"];
  const KIND_NAME = { 身故: "身故", 生存: "生存／還本", 滿期: "滿期", 祝壽: "祝壽" };
  const COMPANIES = ["台灣", "凱基", "富邦", "安達", "友邦", "遠雄", "全球", "國泰"];
  const ALIASES = {
    "台灣": "台灣", "臺灣": "台灣", "台灣人壽": "台灣", "臺灣人壽": "台灣",
    "國泰": "國泰", "國泰人壽": "國泰", "國寶": "國泰", "幸福": "國泰",
    "凱基": "凱基", "凱基人壽": "凱基", "富邦": "富邦", "富邦人壽": "富邦",
    "安達": "安達", "安達人壽": "安達", "友邦": "友邦", "友邦人壽": "友邦",
    "遠雄": "遠雄", "遠雄人壽": "遠雄", "全球": "全球", "全球人壽": "全球",
  };
  // 配偶、直系血親、法定繼承人 — 其他關係需說明原因
  const DIRECT = ["本人", "配偶", "子女", "兒子", "女兒", "子", "女", "父母", "父", "母", "父親", "母親",
    "祖父母", "祖父", "祖母", "外祖父", "外祖母", "孫子女", "孫子", "孫女", "外孫", "外孫女", "兄弟姊妹", "兄", "弟", "姊", "妹", "法定繼承人"];
  const isDirect = (rel) => !rel || DIRECT.includes(String(rel).trim());

  const AGENCY = { 名稱: "詮國保險經紀人股份有限公司", 地址: "320桃園市中壢區新興路102巷12號3樓" };

  /* ---------- 資料整理 ---------- */
  function parseBirth(s) {
    s = String(s || "").trim();
    if (!s) return null;
    const parts = s.replace(/民國/g, "").match(/\d+/g) || [];
    let y, m, d;
    if (parts.length >= 3) [y, m, d] = parts.map(Number);
    else if (parts.length === 1) {
      const t = parts[0];
      if (t.length === 8) [y, m, d] = [+t.slice(0, 4), +t.slice(4, 6), +t.slice(6)];
      else if (t.length === 7) [y, m, d] = [+t.slice(0, 3), +t.slice(3, 5), +t.slice(5)];
      else if (t.length === 6) [y, m, d] = [+t.slice(0, 2), +t.slice(2, 4), +t.slice(4)];
      else return null;
    } else return null;
    if (y > 1911) y -= 1911;
    if (!(y > 0 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    return { y: String(y), m: String(m).padStart(2, "0"), d: String(d).padStart(2, "0") };
  }
  const fmtBirth = (b, f) => !b ? "" : f === "斜線" ? `${b.y}/${b.m}/${b.d}` : `${b.y}年${b.m}月${b.d}日`;
  const fmtMobile = (p) => {
    const d = String(p || "").replace(/\D/g, "");
    return d.length === 10 && d.startsWith("09") ? `${d.slice(0, 4)}-${d.slice(4, 7)}-${d.slice(7)}` : String(p || "").trim();
  };
  const nat = (b) => (b.國籍 && b.國籍 !== "中華民國") ? (b.國籍其他 || b.國籍) : "中華民國";
  const splitZip = (a) => { const m = String(a || "").trim().match(/^(\d{3,6})\s*(.*)$/); return m ? [m[1], m[2]] : ["", String(a || "").trim()]; };

  /* 一組受益人的分配：均分 / 順位（同順位多人才填比例） */
  function alloc(g) {
    const bs = g.受益人 || [], n = bs.length;
    const blank = bs.map(() => ({ 順位: "", 比例: "" }));
    if (n <= 1) return { mode: "", rows: blank };
    if (g.方式 !== "順位") return { mode: "均分", rows: blank };
    const cnt = {};
    bs.forEach((b) => (cnt[b.順位] = (cnt[b.順位] || 0) + 1));
    const multi = Object.keys(cnt).length > 1;
    const rows = bs.map((b) => ({ 順位: multi ? String(b.順位) : "", 比例: cnt[b.順位] >= 2 ? String(b.比例 ?? "") : "" }));
    const usePct = rows.some((r) => r.比例);
    return { mode: multi ? "順位" : usePct ? "比例" : "均分", rows };
  }
  const rankPct = (r) => [r.順位 ? `順位${r.順位}` : "", r.比例 ? `${r.比例}%` : ""].filter(Boolean).join(" ");

  /* 檢查（畫面與套印共用） */
  function check(cs) {
    const warn = [];
    const who = cs.要保人 || {};
    const id = String(who.身分證字號 || "").trim().toUpperCase();
    if (!who.姓名) warn.push("沒有填要保人姓名");
    if (id && !/^[A-Z][0-9]{9}$/.test(id)) warn.push("要保人身分證格式不是 1 英文 + 9 數字，請確認");
    (cs.受益人組 || []).forEach((g, gi) => {
      const tag = `${(g.種類 || []).map((k) => KIND_NAME[k]).join("／") || `第${gi + 1}組`}受益人`;
      if (!(g.種類 || []).length) warn.push(`${tag}：沒有勾選保險金種類`);
      if (!(g.受益人 || []).length) warn.push(`${tag}：還沒有受益人`);
      (g.受益人 || []).forEach((b, i) => {
        const nm = b.姓名 || `第 ${i + 1} 位`;
        if (!b.姓名) warn.push(`${tag}：第 ${i + 1} 位沒有姓名`);
        const bid = String(b.身分證字號 || "").trim().toUpperCase();
        if (!bid) warn.push(`${tag}：${nm} 沒有身分證字號`);
        else if (/^[A-Z]/.test(bid) && !/^[A-Z][0-9A-D]\d{8}$/.test(bid)) warn.push(`${tag}：${nm} 身分證字號格式請確認（${bid}）`);
        if (b.生日 && !parseBirth(b.生日)) warn.push(`${tag}：${nm} 生日看不懂（${b.生日}），請用 75/03/12 或 1986/03/12`);
        if (!b.生日) warn.push(`${tag}：${nm} 沒有生日`);
        if (!b.關係) warn.push(`${tag}：${nm} 沒有填與被保險人關係`);
        if ((g.種類 || []).includes("身故") && !isDirect(b.關係) && !b.原因) warn.push(`${tag}：${nm}（${b.關係}）非配偶／直系血親／法定繼承人，多數保險公司要求說明原因`);
      });
      if (g.方式 === "順位" && (g.受益人 || []).length > 1) {
        const sum = {}, cnt = {};
        g.受益人.forEach((b) => { sum[b.順位] = (sum[b.順位] || 0) + Number(b.比例 || 0); cnt[b.順位] = (cnt[b.順位] || 0) + 1; });
        for (const r of Object.keys(sum)) if (cnt[r] > 1 && Math.round(sum[r]) !== 100) warn.push(`${tag}：第 ${r} 順位比例加總是 ${sum[r]}%，不是 100%`);
        g.受益人.forEach((b) => { if (cnt[b.順位] > 1 && !(Number(b.比例) > 0 && Number.isInteger(Number(b.比例)))) warn.push(`${tag}：${b.姓名 || "受益人"} 的比例請填整數`); });
      }
    });
    return warn;
  }

  /* ---------- 分配到表單的各區段 ---------- */
  function plan(cs, CL) {
    const secs = CL.區段, used = secs.map(() => ({ g: null, n: 0 }));
    const placed = [], over = [], secMeta = secs.map(() => ({ kinds: new Set(), g: null }));
    (cs.受益人組 || []).forEach((g, gi) => {
      const al = alloc(g);
      const bySec = new Map();
      for (const k of g.種類 || []) {
        const i = secs.findIndex((s) => s.種類.includes(k));
        if (i < 0) { over.push({ g, gi, al, kinds: [k], list: g.受益人.map((b, j) => j) }); continue; }
        if (!bySec.has(i)) bySec.set(i, []);
        bySec.get(i).push(k);
      }
      for (const [i, kinds] of bySec) {
        const s = secs[i], u = used[i], idxs = g.受益人.map((b, j) => j);
        if (s.逐列種類) {
          const room = s.列.length - u.n, take = idxs.slice(0, room);
          take.forEach((j, t) => placed.push({ sec: i, row: u.n + t, g, gi, al, j, kinds }));
          u.n += take.length;
          if (idxs.length > take.length) over.push({ g, gi, al, kinds, list: idxs.slice(take.length), cont: take.length > 0 });
        } else if (!u.g) {
          u.g = g; secMeta[i].g = g; secMeta[i].al = al; kinds.forEach((k) => secMeta[i].kinds.add(k));
          const take = idxs.slice(0, s.列.length);
          take.forEach((j, t) => placed.push({ sec: i, row: t, g, gi, al, j, kinds }));
          if (idxs.length > take.length) over.push({ g, gi, al, kinds, list: idxs.slice(take.length), cont: true });
        } else if (u.g === g) {
          kinds.forEach((k) => secMeta[i].kinds.add(k));
        } else over.push({ g, gi, al, kinds, list: idxs });
      }
    });
    return { placed, over, secMeta };
  }

  function benefLine(b, r, kinds, withBank) {
    const bt = parseBirth(b.生日);
    const parts = [b.姓名, String(b.身分證字號 || "").toUpperCase(), bt ? fmtBirth(bt, "斜線") : "", nat(b), b.關係, rankPct(r),
      b.地址 ? `地址:${b.地址}` : "", b.電話 ? `電話:${fmtMobile(b.電話)}` : ""];
    if (withBank && (b.銀行 || b.帳號)) parts.push(`帳戶:${[b.銀行, b.分行, b.帳號].filter(Boolean).join(" ")}`);
    return parts.filter(Boolean).join(" ");
  }
  function overText(over) {
    return over.map((o) => {
      const head = `【${o.kinds.map((k) => KIND_NAME[k]).join("／")}受益人${o.cont ? "（續）" : ""}】`;
      const bank = o.kinds.some((k) => LIVE.includes(k));
      return head + o.list.map((j) => `${j + 1}.${benefLine(o.g.受益人[j], o.al.rows[j], o.kinds, bank)}`).join("；");
    }).join(" ");
  }

  /* ---------- 繪圖 ---------- */
  function painter(PDFLib, doc, font, color) {
    const pages = doc.getPages();
    const tl = (s, sz) => font.widthOfTextAtSize(s, sz);
    const fit = (s, size, width, min = 5) => { let sz = size; while (sz > min && tl(s, sz) > width) sz -= 0.25; return [sz, tl(s, sz)]; };
    const warn = [];
    function draw(spec, val, label) {
      if (val === undefined || val === null || val === false || val === "") return;
      const page = pages[spec.頁], H = page.getHeight();
      const text = (s, x, y, size) => page.drawText(s, { x, y: H - y, size, font, color });
      if (spec.t === "勾") {
        const cx = spec.x, cy = spec.y, s = 4.2;
        const pts = [[cx - s * 0.9, cy], [cx - s * 0.25, cy + s * 0.8], [cx + s, cy - s * 0.9]];
        for (let i = 0; i < 2; i++)
          page.drawLine({ start: { x: pts[i][0], y: H - pts[i][1] }, end: { x: pts[i + 1][0], y: H - pts[i + 1][1] },
            thickness: 1.3, color, lineCap: PDFLib.LineCapStyle.Round });
      } else if (spec.t === "文字") {
        const s = String(val), width = spec.x1 - spec.x0;
        const [sz, w] = fit(s, spec.字, width);
        if (w > width + 0.5) warn.push(`「${s}」太長，超出${label || ""}欄位，請確認`);
        const x = spec.齊 === "中" ? spec.x0 + (width - w) / 2 : spec.齊 === "右" ? spec.x1 - w : spec.x0;
        text(s, x, spec.y, sz);
      } else if (spec.t === "格子") {
        const s = String(val).replace(/[^0-9A-Za-z]/g, "").toUpperCase();
        const cap = spec.組.reduce((a, g) => a + g[2], 0);
        if (s.length > cap) warn.push(`「${label || ""}」${s.length} 碼超過格子數 ${cap}，多的沒填`);
        let i = 0;
        for (const [x0, step, n] of spec.組)
          for (let k = 0; k < n && i < s.length; k++, i++) text(s[i], x0 + step * k + (step - tl(s[i], spec.字)) / 2, spec.y, spec.字);
      } else if (spec.t === "多行") {
        const s = String(val);
        let sz = spec.字, chunks, rest;
        if (s.includes("\n")) {
          const parts = s.split("\n").slice(0, spec.行.length);
          while (sz > 5 && parts.some((t, i) => tl(t, sz) > spec.行[i][1] - spec.行[i][0])) sz -= 0.25;
          parts.forEach((t, i) => text(t, spec.行[i][0], spec.行[i][2], sz));
          if (s.split("\n").length > spec.行.length) warn.push(`${label || "內容"}行數超過，部分沒印到`);
          return;
        }
        for (;;) {
          rest = s; chunks = [];
          for (const [x0, x1, y] of spec.行) {
            if (!rest) break;
            let cut = rest.length;
            while (cut > 0 && tl(rest.slice(0, cut), sz) > x1 - x0) cut--;
            chunks.push([x0, y, rest.slice(0, cut)]); rest = rest.slice(cut);
          }
          if (!rest || sz <= 5.5) break;
          sz -= 0.25;
        }
        if (rest) warn.push(`${label || "內容"}放不下，「${rest.slice(0, 40)}${rest.length > 40 ? "…" : ""}」沒印到，請另紙補充`);
        for (const [x0, y, part] of chunks) text(part, x0, y, sz);
      }
    }
    return { draw, warn, pages, tl, fit };
  }

  function rowValues(b, r, CL, withBank) {
    const bt = parseBirth(b.生日), v = {};
    v.姓名 = b.姓名 || "";
    v.身分證 = String(b.身分證字號 || "").trim().toUpperCase();
    v.生日 = bt ? fmtBirth(bt, CL.生日格式 || "年月日") : (b.生日 || "");
    if (bt) { v.生日年 = bt.y; v.生日月 = bt.m; v.生日日 = bt.d; }
    const foreign = b.國籍 && b.國籍 !== "中華民國";
    v.國籍本國 = !foreign; v.國籍其他 = !!foreign; v.國籍其他文字 = foreign ? (b.國籍其他 || "") : ""; v.國籍 = nat(b);
    v.關係 = b.關係 || "";
    v.原因 = b.原因 || "";
    const tel = fmtMobile(b.電話);
    v.地址 = b.地址 || ""; v.電話 = tel;
    v.地址電話 = [b.地址, tel].filter(Boolean).join("　");
    v.聯絡 = [b.地址, tel].filter(Boolean).join("\n");
    v.勾其他聯絡 = !!(b.地址 || tel);
    v.Email = String(b.Email || "").trim().toUpperCase().replace(/0/g, "Ø");
    if (withBank) { v.銀行 = b.銀行 || ""; v.分行 = b.分行 || ""; v.帳號 = b.帳號 || ""; }
    v.順位 = r.順位; v.比例 = r.比例; v.順位比例 = rankPct(r);
    v.勾順位 = !!r.順位; v.勾比例 = !!r.比例;
    return v;
  }

  /* ---------- 國泰附件：受益人聯絡電話、住(居)所地址 ---------- */
  async function addCathayAttachment(PDFLib, doc, font, color, cs, entry) {
    const page = doc.addPage([595.32, 841.92]), H = 841.92, black = PDFLib.rgb(0, 0, 0);
    const t = (s, x, y, sz, c = black) => page.drawText(String(s), { x, y: H - y, size: sz, font, color: c });
    const fitW = (s, sz, w) => { while (sz > 5 && font.widthOfTextAtSize(String(s), sz) > w) sz -= 0.25; return sz; };
    t("國泰人壽　保險契約內容變更申請書附件", 150, 60, 14);
    t("受益人聯絡電話、住(居)所地址", 205, 82, 13);
    t("保單號碼：", 40, 115, 10.5); t(entry.保單號碼 || "", 95, 115, 10.5, color);
    t("要保人：", 300, 115, 10.5); t((cs.要保人 || {}).姓名 || "", 345, 115, 10.5, color);
    let y = 140;
    page.drawLine({ start: { x: 36, y: H - y }, end: { x: 559, y: H - y }, thickness: 0.8, color: black });
    const cols = [["序", 36, 22], ["姓名", 58, 80], ["身分證字號", 138, 80], ["出生日期", 218, 66], ["國籍", 284, 60], ["關係", 344, 60], ["順位／比例", 404, 155]];
    y += 14; cols.forEach(([n, x]) => t(n, x + 2, y, 9)); y += 6;
    page.drawLine({ start: { x: 36, y: H - y }, end: { x: 559, y: H - y }, thickness: 0.5, color: black });
    let seq = 0;
    for (const g of cs.受益人組 || []) {
      const al = alloc(g), kinds = (g.種類 || []).map((k) => KIND_NAME[k]).join("、");
      if (y < 760) { y += 17; t(`【${kinds}保險金受益人】${al.mode === "均分" ? "（均分）" : ""}`, 40, y, 10, color); y += 2; }
      (g.受益人 || []).forEach((b, j) => {
        seq++;
        if (y > 760) return;
        const bt = parseBirth(b.生日);
        const vals = [String(seq), b.姓名 || "", String(b.身分證字號 || "").toUpperCase(), bt ? fmtBirth(bt, "斜線") : (b.生日 || ""), nat(b), b.關係 || "", rankPct(al.rows[j])];
        y += 15;
        cols.forEach(([n, x, w], i) => t(vals[i], x + 2, y, fitW(vals[i], 9.5, w - 4), color));
        y += 14;
        t("住(居)所地址：", 58, y, 9); t(b.地址 || "", 122, y, fitW(b.地址 || "", 9.5, 290), color);
        t("聯絡電話：", 420, y, 9); t(fmtMobile(b.電話), 465, y, 9.5, color);
        if (LIVE.some((k) => (g.種類 || []).includes(k)) && (b.銀行 || b.帳號)) {
          y += 13; const acct = [b.銀行, b.分行, b.帳號].filter(Boolean).join("　");
          t("匯款帳戶：", 58, y, 9); t(acct, 105, y, fitW(acct, 9.5, 450), color);
        }
        if (b.原因) { y += 13; t("指定原因：", 58, y, 9); t(b.原因, 105, y, fitW(b.原因, 9.5, 450), color); }
        y += 7;
        page.drawLine({ start: { x: 36, y: H - y }, end: { x: 559, y: H - y }, thickness: 0.3, color: black });
      });
    }
    t("本附件為同一保單之契約內容變更申請書附件，與申請書併同送件。", 40, Math.min(y + 28, 790), 9);
    t("要保人簽名：______________________", 300, Math.min(y + 60, 815), 10.5);
    return seq;
  }

  /* ---------- 國泰委託書 ---------- */
  async function cathayAuth(PDFLib, fontkit, authBytes, fontBytes, CL, cs, entry, color) {
    const ad = await PDFLib.PDFDocument.load(authBytes, { ignoreEncryption: true });
    ad.registerFontkit(fontkit);
    const font = await ad.embedFont(fontBytes, { subset: true });
    const P = painter(PDFLib, ad, font, color), F = CL.委託書欄位;
    const who = cs.要保人 || {}, sp = cs.業務員 || {};
    const kinds = [...new Set((cs.受益人組 || []).flatMap((g) => g.種類 || []))].map((k) => KIND_NAME[k]);
    const v = {
      公司: AGENCY.名稱.replace("股份有限公司", "\n股份有限公司"), 業務員姓名: sp.姓名 || "", 保單號碼: entry.保單號碼 || "",
      申請項目: `受益人變更（${kinds.join("、")}保險金受益人）`,
      委託人身分證: String(who.身分證字號 || "").toUpperCase(), 委託人住址: who.地址 || "", 委託人電話: fmtMobile(who.電話),
      受託人登錄字號: sp.登錄字號 || "", 受託人住址: AGENCY.地址, 受託人電話: fmtMobile(sp.電話), 送件單位地址: AGENCY.地址,
    };
    for (const [k, spec] of Object.entries(F)) P.draw(spec, v[k], k);
    const w = P.warn;
    if (!who.地址 || !who.電話) w.push("國泰委託書：要保人（委託人）住址或電話沒填，請補上");
    if (!sp.姓名) w.push("國泰委託書：業務員姓名沒填");
    return { doc: ad, warn: w };
  }

  /* ---------- 填一家 ---------- */
  async function fillOne(cs, entry, L, deps) {
    const { PDFLib, fontkit, formBytes, fontBytes, authBytes } = deps;
    const key = ALIASES[String(entry.公司 || "").trim()];
    if (!key || !L.公司[key]) throw new Error(`不認得的保險公司「${entry.公司}」`);
    const CL = L.公司[key], F = CL.欄位;
    const doc = await PDFLib.PDFDocument.load(formBytes, { ignoreEncryption: true });
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(fontBytes, { subset: true });
    const color = PDFLib.rgb(...(L.顏色 || [0, 0.2, 0.75]));
    const P = painter(PDFLib, doc, font, color);
    const warn = P.warn;
    const who = cs.要保人 || {}, sp = cs.業務員 || {};
    const groups = cs.受益人組 || [];
    const allKinds = new Set(groups.flatMap((g) => g.種類 || []));

    /* 表頭與固定欄位 */
    const v = {
      保單號碼: entry.保單號碼 || "", 要保人姓名: who.姓名 || "", 要保人身分證: String(who.身分證字號 || "").trim().toUpperCase(),
      被保險人: entry.被保險人 || "",
    };
    for (const k of Object.keys(F)) if (k.startsWith("勾.") && !k.startsWith("勾.直系") && k !== "勾.其他") v[k] = true;
    if (CL.合作) {
      v["業務員.登錄字號"] = String(sp.登錄字號 || "").trim();
      v["業務員.電話"] = fmtMobile(sp.電話);
      v["業務員.單位"] = v["業務員.送件單位"] = CL.業務員單位 || "";
    }
    // 身故受益人非配偶、直系血親、法定繼承人的原因
    const deadBs = groups.filter((g) => (g.種類 || []).includes("身故")).flatMap((g) => g.受益人 || []);
    const odd = deadBs.filter((b) => !isDirect(b.關係) || b.原因);
    if (odd.length) {
      v.原因 = odd.map((b) => `${b.姓名}（${b.關係}）：${b.原因 || ""}`).join("；");
      v.原因關係 = [...new Set(odd.map((b) => b.關係))].join("、");
      v.原因說明 = odd.map((b) => b.原因).filter(Boolean).join("；");
    }
    if (deadBs.length) { v["勾.直系是"] = !deadBs.some((b) => !isDirect(b.關係)); v["勾.直系否"] = !v["勾.直系是"]; }

    /* 受益人 */
    const { placed, over, secMeta } = plan(cs, CL);
    for (const p of placed) {
      const s = CL.區段[p.sec], spec = s.列[p.row], b = p.g.受益人[p.j];
      const r = s.不分配 ? { 順位: "", 比例: "" } : p.al.rows[p.j];
      const rv = rowValues(b, r, CL, p.kinds.some((k) => LIVE.includes(k)));
      if (spec.郵遞區號) { const [z, rest] = splitZip(rv.地址); rv.郵遞區號 = z; rv.地址 = rest; }
      if (!s.不分配 && p.al.mode === "均分") rv.均分 = true;
      if (s.逐列種類) for (const k of p.kinds) draw0(spec.種類勾?.[k], true);
      if (spec.種類勾 && spec.種類勾.t) draw0(spec.種類勾, true);
      for (const [k, sp2] of Object.entries(spec)) if (k !== "種類勾") P.draw(sp2, rv[k], `${b.姓名}的${k}`);
    }
    secMeta.forEach((m, i) => {
      const s = CL.區段[i];
      if (!m.g) return;
      if (s.均分 && m.al.mode === "均分") P.draw(s.均分, true);
      if (s.種類勾) for (const k of m.kinds) P.draw(s.種類勾[k], true);
      if (s.方式勾 && m.al.mode) P.draw(s.方式勾[m.al.mode], true);
    });
    function draw0(spec, val) { if (spec) P.draw(spec, val); }

    /* 超過表格列數 → 其他欄（國泰 → 附件） */
    let attach = false;
    if (key === "國泰") {
      const hasContact = groups.some((g) => (g.受益人 || []).some((b) => b.地址 || b.電話));
      attach = over.length > 0 || hasContact;
      if (attach) {
        v["勾.其他"] = true;
        const n = groups.reduce((a, g) => a + (g.受益人 || []).length, 0);
        v.其他 = `受益人變更：受益人共${n}位${over.length ? "（表格不敷使用）" : ""}，聯絡電話、住(居)所地址詳附件`;
      }
    } else if (over.length) {
      const n = over.reduce((a, o) => a + o.list.length, 0);
      if (!CL.其他) warn.push(`受益人超過表格列數，多出的 ${n} 位這家表單沒有其他欄，請另紙補充`);
      else { v.其他 = overText(over); v["勾.其他"] = true; warn.push(`受益人超過表格列數，多出的 ${n} 位寫在「其他」欄，請確認`); }
    }
    for (const [k, spec] of Object.entries(F)) P.draw(spec, v[k], k);
    if (CL.其他 && v.其他) P.draw(CL.其他, v.其他, "其他欄");

    /* 輸出頁 */
    let keepPages = CL.輸出頁.slice();
    if (CL.生存類頁 && !LIVE.some((k) => allKinds.has(k))) keepPages = keepPages.filter((p) => !CL.生存類頁.includes(p));
    if (CL.生存類頁 && !allKinds.has("身故") && key === "富邦") keepPages = keepPages.filter((p) => p !== 6);
    if (CL.其他頁 && v.其他 && !keepPages.includes(CL.其他頁)) keepPages = [...keepPages, CL.其他頁].sort((x, y) => x - y);
    const keep = new Set(keepPages.map((p) => p - 1));
    const n0 = P.pages.length;
    if (attach) await addCathayAttachment(PDFLib, doc, font, color, cs, entry);
    for (let i = n0 - 1; i >= 0; i--) if (!keep.has(i)) doc.removePage(i);

    /* 國泰：原國寶／幸福保單 → 合併委託書 */
    if (key === "國泰" && entry.原國寶幸福) {
      if (!authBytes) throw new Error("國泰委託書檔案沒有載入");
      const A = await cathayAuth(PDFLib, fontkit, authBytes, fontBytes, CL, cs, entry, color);
      const [pg] = await doc.copyPages(A.doc, [0]);
      doc.addPage(pg);
      warn.push(...A.warn);
    }

    if (!entry.保單號碼) warn.unshift("沒有填保單號碼");
    if (["凱基", "富邦", "安達"].includes(key) && !entry.被保險人) warn.push("沒有填被保險人姓名");
    const bytes = await doc.save();
    const filename = entry.檔名 || `${who.姓名 || "要保人"}-${CL.全名}-${cs.日期 || rocToday()}受益人變更.pdf`;
    return { key, 全名: CL.全名, bytes, filename, warn, pages: doc.getPageCount() };
  }

  function rocToday() {
    const t = new Date();
    return `${t.getFullYear() - 1911}${String(t.getMonth() + 1).padStart(2, "0")}${String(t.getDate()).padStart(2, "0")}`;
  }

  return { KINDS, LIVE, KIND_NAME, COMPANIES, ALIASES, AGENCY, DIRECT, isDirect, parseBirth, fmtBirth, alloc, check, plan, fillOne, rocToday };
});
