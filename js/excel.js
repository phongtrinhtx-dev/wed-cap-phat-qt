(function (global) {
  "use strict";

  // Zero-dependency offline .xlsx (OOXML ZIP) multi-sheet exporter & importer + CSV parser

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function xmlEscape(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetters(colIndex) {
    let n = colIndex + 1;
    let s = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function buildSheetXml(rows) {
    const rowXml = rows.map((row, rIdx) => {
      const rNum = rIdx + 1;
      const isHeader = rIdx === 0;
      const cells = row.map((val, cIdx) => {
        const ref = colLetters(cIdx) + rNum;
        if (val === null || val === undefined || val === "") {
          return `<c r="${ref}"${isHeader ? ' s="1"' : ""}/>`;
        }
        if (typeof val === "number" && Number.isFinite(val)) {
          return `<c r="${ref}"${isHeader ? ' s="1"' : ""}><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"${isHeader ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`;
      }).join("");
      return `<row r="${rNum}">${cells}</row>`;
    }).join("");

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowXml}</sheetData>
</worksheet>`;
  }

  function buildZip(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encoder.encode(entry.name);
      const dataBytes = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
      const crc = crc32(dataBytes);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      lv.setUint16(8, 0, true); // Store (no compression)
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5421, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, dataBytes);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
  }

  function createWorkbookBlob(sheets) {
    // sheets: [{ name: string, rows: any[][] }]
    const contentTypesOverrides = sheets.map((_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    ).join("");

    const sheetDefs = sheets.map((s, i) =>
      `<sheet name="${xmlEscape(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    ).join("");

    const wbRels = sheets.map((_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    ).join("");

    const entries = [
      {
        name: "[Content_Types].xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`
      },
      {
        name: "_rels/.rels",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
      },
      {
        name: "xl/workbook.xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetDefs}</sheets>
</workbook>`
      },
      {
        name: "xl/_rels/workbook.xml.rels",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${wbRels}
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
      },
      {
        name: "xl/styles.xml",
        data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F513B"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
  </cellXfs>
</styleSheet>`
      }
    ];

    sheets.forEach((s, i) => {
      entries.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: buildSheetXml(s.rows)
      });
    });

    return buildZip(entries);
  }

  // --- XLSX Reader (supports Store & Deflate via DecompressionStream) ---
  async function inflateRaw(bytes) {
    if (typeof global.DecompressionStream === "undefined") {
      throw new Error("Trình duyệt không hỗ trợ giải nén DEFLATE cho file .xlsx.");
    }
    const ds = new global.DecompressionStream("deflate-raw");
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  async function unzipEntries(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    const decoder = new TextDecoder("utf-8");

    // Locate EOCD
    let eocdOffset = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset === -1) throw new Error("Không phải tệp .xlsx/ZIP hợp lệ.");

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const map = {};

    let ptr = cdOffset;
    for (let idx = 0; idx < totalEntries; idx++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const compression = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localOffset = view.getUint32(ptr + 42, true);
      const fileName = decoder.decode(bytes.slice(ptr + 46, ptr + 46 + nameLen));
      ptr += 46 + nameLen + extraLen + commentLen;

      if (fileName.endsWith("/")) continue;

      const lNameLen = view.getUint16(localOffset + 26, true);
      const lExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lNameLen + lExtraLen;
      const slice = bytes.slice(dataStart, dataStart + compSize);

      let outBytes;
      if (compression === 0) {
        outBytes = slice;
      } else if (compression === 8) {
        outBytes = await inflateRaw(slice);
      } else {
        throw new Error(`Không hỗ trợ phương thức nén ZIP (${compression}).`);
      }
      map[fileName] = outBytes;
    }
    return map;
  }

  function colToIndex(ref) {
    const letters = (ref || "").replace(/[0-9]/g, "");
    let idx = 0;
    for (let i = 0; i < letters.length; i++) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  }

  async function parseXlsxFile(arrayBuffer) {
    const files = await unzipEntries(arrayBuffer);
    const decoder = new TextDecoder("utf-8");
    const parser = new DOMParser();

    const sharedStrings = [];
    if (files["xl/sharedStrings.xml"]) {
      const ssDoc = parser.parseFromString(decoder.decode(files["xl/sharedStrings.xml"]), "application/xml");
      const sis = ssDoc.getElementsByTagName("si");
      for (let i = 0; i < sis.length; i++) {
        const ts = sis[i].getElementsByTagName("t");
        let text = "";
        for (let j = 0; j < ts.length; j++) text += ts[j].textContent || "";
        sharedStrings.push(text);
      }
    }

    const wbDoc = parser.parseFromString(decoder.decode(files["xl/workbook.xml"]), "application/xml");
    const relsDoc = parser.parseFromString(decoder.decode(files["xl/_rels/workbook.xml.rels"]), "application/xml");

    const relMap = {};
    const rels = relsDoc.getElementsByTagName("Relationship");
    for (let i = 0; i < rels.length; i++) {
      const id = rels[i].getAttribute("Id");
      let target = rels[i].getAttribute("Target") || "";
      if (!target.startsWith("xl/")) target = "xl/" + target.replace(/^\/+/, "");
      relMap[id] = target;
    }

    const sheetsResult = {};
    const sheetNodes = wbDoc.getElementsByTagName("sheet");
    for (let i = 0; i < sheetNodes.length; i++) {
      const name = sheetNodes[i].getAttribute("name") || `Sheet${i + 1}`;
      const rId = sheetNodes[i].getAttribute("r:id") || sheetNodes[i].getAttribute("id");
      const path = relMap[rId] || `xl/worksheets/sheet${i + 1}.xml`;
      if (!files[path]) continue;

      const sDoc = parser.parseFromString(decoder.decode(files[path]), "application/xml");
      const rowNodes = sDoc.getElementsByTagName("row");
      const rows = [];
      for (let r = 0; r < rowNodes.length; r++) {
        const rowArr = [];
        const cells = rowNodes[r].getElementsByTagName("c");
        for (let c = 0; c < cells.length; c++) {
          const cell = cells[c];
          const ref = cell.getAttribute("r");
          const colIdx = ref ? colToIndex(ref) : c;
          const type = cell.getAttribute("t");
          let val = "";
          if (type === "s") {
            const v = cell.getElementsByTagName("v")[0];
            val = v ? (sharedStrings[parseInt(v.textContent, 10)] ?? "") : "";
          } else if (type === "inlineStr") {
            const ts = cell.getElementsByTagName("t");
            for (let t = 0; t < ts.length; t++) val += ts[t].textContent || "";
          } else {
            const v = cell.getElementsByTagName("v")[0];
            val = v ? v.textContent : "";
          }
          rowArr[colIdx] = val;
        }
        rows.push(rowArr);
      }
      sheetsResult[name] = rows;
    }
    return sheetsResult;
  }

  function parseCsvText(text) {
    const cleaned = text.replace(/^\uFEFF/, "");
    const firstLine = cleaned.split(/\r?\n/)[0] || "";
    const delimiter = (firstLine.split(";").length > firstLine.split(",").length) ? ";" : ",";
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inQuotes) {
        if (ch === '"' && cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(field.trim());
          field = "";
        } else if (ch === "\n" || ch === "\r") {
          if (ch === "\r" && cleaned[i + 1] === "\n") i++;
          row.push(field.trim());
          if (row.some((cell) => cell !== "")) rows.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    if (field !== "" || row.length > 0) {
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) rows.push(row);
    }
    return rows;
  }

  // --- Domain Excel Export & Import ---
  function exportAllToExcel() {
    const snap = global.QTDB.getSnapshot();
    const unitMap = new Map(snap.units.map((u) => [u.id, u]));
    const itemMap = new Map(snap.items.map((i) => [i.id, i]));
    const customFields = snap.meta.customSizeFields || [];

    const unitRows = [
      ["Mã đơn vị", "Tên đơn vị", "Thứ tự sắp xếp", "Mã đơn vị cấp trên", "Tên đơn vị cấp trên", "Vùng khí hậu", "Ghi chú"]
    ];
    global.QTDB.getUnitsSorted().forEach((u) => {
      const parent = u.parentId ? unitMap.get(u.parentId) : null;
      unitRows.push([
        u.code,
        u.name,
        Number(u.sortOrder) || 0,
        parent ? parent.code : "",
        parent ? parent.name : "",
        u.climateZone || "",
        u.note || ""
      ]);
    });

    const persHeaders = [
      "Số hiệu/Mã QN", "Họ và tên", "Cấp bậc", "Mã đơn vị", "Tên đơn vị", "Đối tượng",
      "Giới tính", "Năm nhập ngũ", "Đợt nhập ngũ", "Năm PH/CCĐ lần đầu", "Trạng thái",
      "Cỡ Quân phục", "Thông số Đo may", "Cỡ Giày/Dép", "Cỡ Mũ",
      ...customFields.map((f) => f.label),
      "Ghi chú"
    ];
    const persRows = [persHeaders];
    snap.personnel.forEach((p) => {
      const unit = unitMap.get(p.unitId);
      const tailorStr = p.tailorSpecs && Object.values(p.tailorSpecs).some(Boolean)
        ? JSON.stringify(p.tailorSpecs)
        : "";
      persRows.push([
        p.serviceNumber || "",
        p.fullName,
        p.rank,
        unit ? unit.code : "",
        unit ? unit.name : "",
        p.category,
        p.gender,
        Number(p.enlistYear) || "",
        p.enlistBatch,
        p.firstCommissionYear ? Number(p.firstCommissionYear) : "",
        p.status,
        p.uniformSize || "",
        tailorStr,
        p.shoeSize || "",
        p.hatSize || "",
        ...customFields.map((f) => (p.customSizes && p.customSizes[f.id]) || ""),
        p.note || ""
      ]);
    });

    const itemRows = [
      ["Mã mặt hàng", "Tên mặt hàng", "Đơn vị tính", "Nhóm cỡ số", "Phân loại", "Đơn giá hiện hành (đồng)", "Ngày áp dụng hiện hành", "Ghi chú"]
    ];
    snap.items.forEach((item) => {
      const cur = global.QTDB.getCurrentItemPrice(item.id);
      itemRows.push([
        item.code,
        item.name,
        item.unitOfMeasure,
        item.sizeGroup,
        item.classification,
        cur ? Number(cur.unitPrice) : 0,
        cur ? cur.effectiveDate : "",
        item.note || ""
      ]);
    });

    const priceRows = [
      ["Mã mặt hàng", "Tên mặt hàng", "Thời điểm áp dụng", "Đợt/Kỳ giá", "Đơn giá kế hoạch (đồng)", "Ghi chú"]
    ];
    snap.itemPrices
      .slice()
      .sort((a, b) => String(a.itemId).localeCompare(b.itemId) || String(b.effectiveDate).localeCompare(a.effectiveDate))
      .forEach((p) => {
        const it = itemMap.get(p.itemId);
        priceRows.push([
          it ? it.code : p.itemId,
          it ? it.name : "",
          p.effectiveDate,
          p.batchLabel || "",
          Number(p.unitPrice) || 0,
          p.note || ""
        ]);
      });

    const pkgRows = [
      ["Năm", "Mã gói", "Tên gói tiêu chuẩn", "Loại gói", "Ưu tiên", "Nhóm cấp bậc", "Đối tượng", "Giới tính", "Vùng khí hậu", "Mốc thời gian", "Mã mặt hàng", "Tên mặt hàng", "Định mức/năm"]
    ];
    (snap.entitlementPackages || []).forEach((pkg) => {
      const c = pkg.conditions || {};
      (pkg.items || []).forEach((line) => {
        const it = itemMap.get(line.itemId);
        pkgRows.push([
          Number(pkg.year),
          pkg.code,
          pkg.name,
          pkg.packageType === "SUPPLEMENT" ? "Bổ sung" : "Chính",
          Number(pkg.priority) || 0,
          (c.rankGroups || []).join(", ") || "Tất cả",
          (c.categories || []).join(", ") || "Tất cả",
          (c.genders || []).join(", ") || "Tất cả",
          (c.climateZones || []).join(", ") || "Tất cả",
          c.timeRule || "ALL",
          it ? it.code : line.itemId,
          it ? it.name : "",
          Number(line.quantity) || 0
        ]);
      });
    });

    const persMap = new Map(snap.personnel.map((p) => [p.id, p]));
    const activeYear = (snap.meta && snap.meta.activeEntitlementYear) || 2026;
    const tcRows = [
      ["Năm", "Mã đơn vị", "Đơn vị", "Họ và tên", "Cấp bậc", "Đối tượng", "Vùng khí hậu", "Gói áp dụng", "Mã mặt hàng", "Tên mặt hàng", "ĐVT", "Định mức gốc", "Thực hưởng", "Chênh lệch", "Đơn giá (đồng)", "Thành tiền (đồng)", "Lý do ngoại lệ"]
    ];
    if (global.QTRuleEngine) {
      const ctx = {
        packages: snap.entitlementPackages || [],
        overrides: snap.entitlementOverrides || [],
        itemsMap: itemMap,
        unitMap,
        getPriceFn: global.QTDB.getCurrentItemPrice
      };
      snap.personnel
        .filter((p) => p.status !== "Ra quân/Xuất ngũ")
        .forEach((p) => {
          const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, activeYear, ctx);
          const u = unitMap.get(p.unitId);
          const pkgNames = ev.matchedPackages.map((m) => m.pkg.code).join(" + ");
          ev.lines.forEach((l) => {
            tcRows.push([
              activeYear,
              u ? u.code : "",
              u ? u.name : "",
              p.fullName,
              p.rank,
              p.category,
              ev.climateZone,
              pkgNames,
              l.item ? l.item.code : l.itemId,
              l.item ? l.item.name : "",
              l.item ? l.item.unitOfMeasure : "",
              l.baseQty,
              l.finalQty,
              l.deltaQty,
              l.unitPrice,
              l.lineTotal,
              l.overrideReason || ""
            ]);
          });
        });
    }

    const histRows = [
      ["Năm", "Thời gian", "Quân nhân", "Cấp bậc", "Loại thao tác", "Mã mặt hàng", "Tên mặt hàng", "SL cũ", "SL mới", "Lý do", "Người thực hiện"]
    ];
    (snap.entitlementHistory || []).forEach((h) => {
      const p = persMap.get(h.personnelId);
      const it = itemMap.get(h.itemId);
      histRows.push([
        Number(h.year),
        h.timestamp,
        p ? p.fullName : h.personnelId,
        p ? p.rank : "",
        h.actionType,
        it ? it.code : h.itemId,
        it ? it.name : "",
        Number(h.oldQty) || 0,
        Number(h.newQty) || 0,
        h.reason || "",
        h.actor || ""
      ]);
    });

    return createWorkbookBlob([
      { name: "DonVi", rows: unitRows },
      { name: "QuanNhan", rows: persRows },
      { name: "MatHang", rows: itemRows },
      { name: "LichSuGia", rows: priceRows },
      { name: "GoiTieuChuan", rows: pkgRows },
      { name: "TieuChuanQuanNhan", rows: tcRows },
      { name: "LichSuHieuChinhTC", rows: histRows }
    ]);
  }

  function rowsToObjects(rows) {
    if (!rows || rows.length < 2) return [];
    const headers = rows[0].map((h) => String(h || "").trim());
    return rows.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = r[idx] !== undefined ? r[idx] : "";
      });
      return obj;
    }).filter((o) => Object.values(o).some((v) => String(v).trim() !== ""));
  }

  async function importWorkbookSheets(sheetsObj) {
    const db = global.QTDB;
    const snap = db.getSnapshot();
    const summary = { units: 0, personnel: 0, items: 0, prices: 0, errors: [] };

    const findSheet = (candidates) => {
      const keys = Object.keys(sheetsObj);
      for (const cand of candidates) {
        const match = keys.find((k) => k.toLowerCase().replace(/\s+/g, "") === cand.toLowerCase());
        if (match) return sheetsObj[match];
      }
      return null;
    };

    // 1. Units
    const unitSheet = findSheet(["DonVi", "Đơnvị", "Units"]);
    if (unitSheet) {
      const objs = rowsToObjects(unitSheet);
      const pendingParents = [];
      for (const row of objs) {
        const code = String(row["Mã đơn vị"] || row.code || "").trim().toUpperCase();
        const name = String(row["Tên đơn vị"] || row.name || "").trim();
        if (!code || !name) continue;
        const existing = snap.units.find((u) => u.code.toUpperCase() === code);
        try {
          const saved = await db.saveUnit({
            id: existing ? existing.id : undefined,
            code,
            name,
            sortOrder: parseInt(row["Thứ tự sắp xếp"] || row.sortOrder || 99, 10) || 99,
            parentId: null,
            climateZone: String(row["Vùng khí hậu"] || row.climateZone || ""),
            note: String(row["Ghi chú"] || row.note || "")
          });
          const pCode = String(row["Mã đơn vị cấp trên"] || row.parentCode || "").trim().toUpperCase();
          if (pCode) pendingParents.push({ unit: saved, pCode });
          summary.units++;
        } catch (e) {
          summary.errors.push(`Đơn vị ${code}: ${e.message}`);
        }
      }
      for (const item of pendingParents) {
        const parent = db.getSnapshot().units.find((u) => u.code.toUpperCase() === item.pCode);
        if (parent && parent.id !== item.unit.id) {
          try {
            await db.saveUnit(Object.assign({}, item.unit, { parentId: parent.id }));
          } catch (e) {
            summary.errors.push(`Đơn vị cha ${item.unit.code}: ${e.message}`);
          }
        }
      }
    }

    // 2. Personnel
    const persSheet = findSheet(["QuanNhan", "Quânnhân", "Personnel"]);
    if (persSheet) {
      const objs = rowsToObjects(persSheet);
      const unitsNow = db.getSnapshot().units;
      const customFields = db.getSnapshot().meta.customSizeFields || [];
      for (const row of objs) {
        const fullName = String(row["Họ và tên"] || row.fullName || "").trim();
        if (!fullName) continue;
        const unitCode = String(row["Mã đơn vị"] || row.unitCode || "").trim().toUpperCase();
        const unitName = String(row["Tên đơn vị"] || row.unitName || "").trim().toLowerCase();
        const unit = unitsNow.find((u) => u.code.toUpperCase() === unitCode) ||
          unitsNow.find((u) => u.name.toLowerCase() === unitName) ||
          unitsNow[0];
        if (!unit) {
          summary.errors.push(`Quân nhân ${fullName}: Không tìm thấy đơn vị.`);
          continue;
        }
        let tailorSpecs = {};
        const rawTailor = row["Thông số Đo may"] || row.tailorSpecs;
        if (rawTailor && typeof rawTailor === "string" && rawTailor.trim().startsWith("{")) {
          try { tailorSpecs = JSON.parse(rawTailor); } catch (_) {}
        }
        const customSizes = {};
        customFields.forEach((f) => {
          if (row[f.label] !== undefined && row[f.label] !== "") {
            customSizes[f.id] = String(row[f.label]);
          }
        });
        const svcNo = String(row["Số hiệu/Mã QN"] || row.serviceNumber || "").trim();
        const existing = svcNo
          ? db.getSnapshot().personnel.find((p) => p.serviceNumber === svcNo)
          : db.getSnapshot().personnel.find((p) => p.fullName === fullName && p.unitId === unit.id);

        try {
          await db.savePersonnel({
            id: existing ? existing.id : undefined,
            serviceNumber: svcNo,
            fullName,
            rank: String(row["Cấp bậc"] || row.rank || "HSQ-BS").trim(),
            unitId: unit.id,
            category: String(row["Đối tượng"] || row.category || "HSQ-BS").trim(),
            gender: String(row["Giới tính"] || row.gender || "Nam").trim(),
            enlistYear: parseInt(row["Năm nhập ngũ"] || row.enlistYear || new Date().getFullYear(), 10),
            enlistBatch: String(row["Đợt nhập ngũ"] || row.enlistBatch || "Đợt 1").trim(),
            firstCommissionYear: row["Năm PH/CCĐ lần đầu"] || row.firstCommissionYear || null,
            status: String(row["Trạng thái"] || row.status || "Tại ngũ").trim(),
            uniformSize: String(row["Cỡ Quân phục"] || row.uniformSize || "4b").trim(),
            shoeSize: String(row["Cỡ Giày/Dép"] || row.shoeSize || "40").trim(),
            hatSize: String(row["Cỡ Mũ"] || row.hatSize || "56").trim(),
            tailorSpecs,
            customSizes,
            note: String(row["Ghi chú"] || row.note || "")
          });
          summary.personnel++;
        } catch (e) {
          summary.errors.push(`Quân nhân ${fullName}: ${e.message}`);
        }
      }
    }

    // 3. Items
    const itemSheet = findSheet(["MatHang", "Mặthàng", "Items"]);
    if (itemSheet) {
      const objs = rowsToObjects(itemSheet);
      for (const row of objs) {
        const code = String(row["Mã mặt hàng"] || row.code || "").trim().toUpperCase();
        const name = String(row["Tên mặt hàng"] || row.name || "").trim();
        if (!code || !name) continue;
        const existing = db.getSnapshot().items.find((i) => i.code.toUpperCase() === code);
        try {
          await db.saveItem({
            id: existing ? existing.id : undefined,
            code,
            name,
            unitOfMeasure: String(row["Đơn vị tính"] || row.unitOfMeasure || "Bộ").trim(),
            sizeGroup: String(row["Nhóm cỡ số"] || row.sizeGroup || "Không cỡ số").trim(),
            classification: String(row["Phân loại"] || row.classification || "Hàng loạt").trim(),
            note: String(row["Ghi chú"] || row.note || "")
          });
          summary.items++;
        } catch (e) {
          summary.errors.push(`Mặt hàng ${code}: ${e.message}`);
        }
      }
    }

    // 4. Price History
    const priceSheet = findSheet(["LichSuGia", "Lịchsửgiá", "Prices", "ItemPrices"]);
    if (priceSheet) {
      const objs = rowsToObjects(priceSheet);
      const itemsNow = db.getSnapshot().items;
      for (const row of objs) {
        const code = String(row["Mã mặt hàng"] || row.itemCode || "").trim().toUpperCase();
        const it = itemsNow.find((i) => i.code.toUpperCase() === code);
        if (!it) continue;
        const effectiveDate = String(row["Thời điểm áp dụng"] || row.effectiveDate || "").trim();
        const unitPrice = Number(row["Đơn giá kế hoạch (đồng)"] ?? row.unitPrice);
        if (!effectiveDate || Number.isNaN(unitPrice)) continue;

        const dup = db.getSnapshot().itemPrices.find(
          (p) => p.itemId === it.id && p.effectiveDate === effectiveDate && Number(p.unitPrice) === Math.round(unitPrice)
        );
        if (dup) continue;
        try {
          await db.addItemPrice({
            itemId: it.id,
            effectiveDate,
            batchLabel: String(row["Đợt/Kỳ giá"] || row.batchLabel || "").trim(),
            unitPrice,
            note: String(row["Ghi chú"] || row.note || "")
          });
          summary.prices++;
        } catch (e) {
          summary.errors.push(`Giá ${code}: ${e.message}`);
        }
      }
    }

    return summary;
  }

  function exportDistributionBatchToExcel(batch, model) {
    const issueLabels = model.issueItems.map((it) => `[CP] ${it.name} (${it.unitOfMeasure})`);
    const recoverLabels = model.recoverItems.map((it) => `[TH] ${it.name} (${it.unitOfMeasure})`);

    const dsRows = [
      [
        "TT", "Họ và tên", "Nhập ngũ", "Cấp bậc",
        "Cỡ Quân phục", "Cỡ Giày, dép", "Cỡ Mũ",
        ...issueLabels,
        ...recoverLabels,
        "Ký nhận", "Ghi chú"
      ]
    ];

    model.renderRows.forEach((row) => {
      if (row.kind === "unit-header") {
        const u = row.unit;
        dsRows.push([
          "",
          `ĐƠN VỊ: ${u ? u.name : "Khác"} (${u ? u.code : ""}) - ${row.count} quân nhân`
        ]);
      } else if (row.kind === "page-subtotal" || row.kind === "carry-forward" || row.kind === "brought-forward" || row.kind === "grand-total") {
        dsRows.push([
          "",
          row.label,
          "", "", "", "", "",
          ...model.issueItems.map((it) => row.issue[it.id] || 0),
          ...model.recoverItems.map((it) => row.recover[it.id] || 0),
          "", ""
        ]);
      } else {
        const p = row.person;
        dsRows.push([
          row.tt,
          p.fullName,
          Number(p.enlistYear) || "",
          p.rank,
          p.uniformSize || "",
          p.shoeSize || "",
          p.hatSize || "",
          ...model.issueItems.map((it) => Number(row.issue[it.id]) || 0),
          ...model.recoverItems.map((it) => Number(row.recover[it.id]) || 0),
          "",
          row.note || ""
        ]);
      }
    });

    const UNIFORM_COLS = ["3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "3", "4", "5", "6", "7", "Đo may"];
    const SHOE_COLS = global.QTConstants.SHOE_SIZES;
    const HAT_COLS = global.QTConstants.HAT_SIZES;
    const allSizeCols = [...UNIFORM_COLS, ...SHOE_COLS, ...HAT_COLS];

    const szRows = [
      ["Nhóm", "Tên quân trang", "ĐVT", ...allSizeCols, "Cộng"]
    ];
    model.sizeGroups.forEach((grp) => {
      grp.rows.forEach((r) => {
        szRows.push([
          grp.label,
          r.item.name,
          r.item.unitOfMeasure,
          ...allSizeCols.map((sz) => r.counts[sz] || 0),
          r.total
        ]);
      });
    });

    return createWorkbookBlob([
      { name: "DanhSachCapPhat", rows: dsRows },
      { name: "TongHopCoSo", rows: szRows }
    ]);
  }

  global.QTExcel = {
    exportAllToExcel,
    exportDistributionBatchToExcel,
    parseXlsxFile,
    parseCsvText,
    importWorkbookSheets
  };
})(window);
