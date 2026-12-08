/* 個人資料＋受益人同時變更：每家決定用「合併表單」或「分開兩張」
   台灣、凱基、富邦、友邦、遠雄 → 受益人變更申請書上一併填聯絡資料（一份 PDF）
   安達、全球、臺銀 → 聯絡資料變更、受益人變更各一份 PDF（臺銀只有聯絡資料）
   國泰 → 目前只有受益人變更（地址變更表單尚未加入）
   瀏覽器：window.Combo；Node：module.exports */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Combo = factory();
})(this, function () {
  const PHONE = ["住家電話", "公司電話", "公司分機", "行動電話"];

  /* 這家要不要改聯絡資料（有填變更內容，且沒有全部略過） */
  function wantsContact(cs, entry) {
    const ch = Object.assign({}, cs.變更內容 || {});
    for (const k of entry.略過 || []) delete ch[k];
    return Object.values(ch).some((v) => String(v || "").trim());
  }

  /* deps = {PDFLib, fontkit, FC, BC, L 聯絡資料座標, BL 受益人座標, CL 合併座標, fontBytes, getBytes(url) → ArrayBuffer}
     回傳 [{全名, bytes, filename, warn}] */
  async function fillCompany(cs, entry, deps) {
    const { PDFLib, fontkit, FC, BC, L, BL, CL, fontBytes, getBytes } = deps;
    const who = (cs.要保人 || {}).姓名 || "要保人", day = cs.日期 || BC.rocToday();
    const key = BC.ALIASES[entry.公司] || FC.ALIASES[entry.公司];
    const contact = wantsContact(cs, entry) && entry.聯絡資料 !== false;
    const benef = !!BL.公司[key] && entry.受益人 !== false && (cs.受益人組 || []).some((g) => (g.受益人 || []).length);
    const out = [];
    const bOpts = async (B, formBytes) => ({
      PDFLib, fontkit, formBytes, fontBytes: fontBytes.slice(0),
      authBytes: B.委託書 && entry.原國寶幸福 ? (await getBytes(B.委託書)).slice(0) : null,
      attachBytes: B.附件 ? (await getBytes(B.附件.表單)).slice(0) : null,
    });

    if (benef && contact && CL.公司[key]) {
      // 合併：先在受益人變更申請書上填聯絡資料，再填受益人
      const C = CL.公司[key], B = BL.公司[key];
      const one = { 顏色: CL.顏色, 公司: { [key]: C } };
      const r1 = await FC.fillOne(cs, Object.assign({}, entry, { 公司: key }), one,
        { PDFLib, fontkit, formBytes: (await getBytes(C.表單)).slice(0), fontBytes: fontBytes.slice(0) });
      const e2 = Object.assign({}, entry, { 保留頁: C.保留頁, 檔名: `${who}-${B.全名}-${day}受益人及聯絡資訊變更.pdf` });
      const r2 = await BC.fillOne(cs, e2, BL, await bOpts(B, r1.bytes));
      out.push({ 全名: B.全名, bytes: r2.bytes, filename: r2.filename, warn: [...r1.warn, ...r2.warn] });
      return out;
    }
    if (benef) {
      const B = BL.公司[key];
      const r = await BC.fillOne(cs, entry, BL, await bOpts(B, (await getBytes(B.表單)).slice(0)));
      out.push({ 全名: B.全名 + (contact ? "（受益人）" : ""), bytes: r.bytes, filename: r.filename, warn: r.warn });
    }
    if (contact) {
      if (L.公司[key]) {
        const r = await FC.fillOne(Object.assign({}, cs, { 事項: "聯絡資訊變更" }), Object.assign({}, entry, { 公司: key, 檔名: undefined }), L,
          { PDFLib, fontkit, formBytes: (await getBytes(L.公司[key].表單)).slice(0), fontBytes: fontBytes.slice(0) });
        if (!entry.保單號碼 && !L.公司[key].無保單號碼 && key !== "富邦") r.warn.unshift("沒有填保單號碼");
        out.push({ 全名: L.公司[key].全名 + (benef ? "（聯絡資料）" : ""), bytes: r.bytes, filename: r.filename, warn: r.warn });
      } else if (out.length) {
        out[0].warn.unshift(`${out[0].全名.replace(/（.*）/, "")}的地址／電話／E-mail 變更表單還沒加入，這次只產生受益人變更`);
      }
    }
    return out;
  }

  return { wantsContact, fillCompany, PHONE };
});
