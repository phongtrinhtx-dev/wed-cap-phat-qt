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

  function buildSheetXml(sheet) {
    const rows = Array.isArray(sheet) ? sheet : (sheet.rows || []);
    const merges = Array.isArray(sheet.merges) ? sheet.merges : [];
    const cols = Array.isArray(sheet.cols) ? sheet.cols : [];
    const isRich = !Array.isArray(sheet);

    const colsXml = cols.length > 0
      ? `<cols>${cols.map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";

    const rowXml = rows.map((row, rIdx) => {
      const rNum = rIdx + 1;
      const isHeader = !isRich && rIdx === 0;
      const cells = row.map((cell, cIdx) => {
        const ref = colLetters(cIdx) + rNum;
        if (cell !== null && typeof cell === "object" && !Array.isArray(cell)) {
          const styleAttr = cell.s !== undefined ? ` s="${cell.s}"` : "";
          if (cell.f) {
            const valPart = (cell.v !== undefined && cell.v !== null && cell.v !== "" && Number.isFinite(Number(cell.v)))
              ? `<v>${Number(cell.v)}</v>`
              : "";
            return `<c r="${ref}"${styleAttr}><f>${xmlEscape(cell.f)}</f>${valPart}</c>`;
          }
          const v = cell.v;
          if (v === null || v === undefined || v === "") {
            return `<c r="${ref}"${styleAttr}/>`;
          }
          if (typeof v === "number" && Number.isFinite(v)) {
            return `<c r="${ref}"${styleAttr}><v>${v}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEscape(v)}</t></is></c>`;
        }

        if (cell === null || cell === undefined || cell === "") {
          return `<c r="${ref}"${isHeader ? ' s="1"' : ""}/>`;
        }
        if (typeof cell === "number" && Number.isFinite(cell)) {
          return `<c r="${ref}"${isHeader ? ' s="1"' : ""}><v>${cell}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"${isHeader ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`;
      }).join("");
      return `<row r="${rNum}">${cells}</row>`;
    }).join("");

    const mergeXml = merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${xmlEscape(m)}"/>`).join("")}</mergeCells>`
      : "";

    const pageSetupXml = isRich && sheet.landscape
      ? `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>`
      : "";

    const sheetPrXml = isRich && sheet.landscape
      ? `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
      : "";

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetPrXml}
  ${colsXml}
  <sheetData>${rowXml}</sheetData>
  ${mergeXml}
  ${pageSetupXml}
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
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0.##"/>
    <numFmt numFmtId="165" formatCode="#,##0.##"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><name val="Times New Roman"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Times New Roman"/></font>
    <font><b/><sz val="10"/><color rgb="FF18221D"/><name val="Times New Roman"/></font>
    <font><b/><sz val="13"/><color rgb="FF18221D"/><name val="Times New Roman"/></font>
    <font><i/><sz val="10"/><color rgb="FF334155"/><name val="Times New Roman"/></font>
    <font><b/><sz val="10"/><color rgb="FF14432D"/><name val="Times New Roman"/></font>
    <font><b/><sz val="10"/><color rgb="FF9A3412"/><name val="Times New Roman"/></font>
  </fonts>
  <fills count="10">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F513B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F0EB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD8EFE2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFDE6D8"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF4EF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE0F2FE"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="20">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="2" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="2" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`
      }
    ];

    sheets.forEach((s, i) => {
      entries.push({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: buildSheetXml(s)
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
      ["Năm", "Mã gói", "Tên gói tiêu chuẩn", "Loại gói", "Ưu tiên", "Nhóm cấp bậc", "Đối tượng", "Giới tính", "Vùng khí hậu", "Mốc thời gian", "Mã mặt hàng", "Tên mặt hàng", "Định mức/năm", "Tỷ lệ bảo đảm (%)", "Định mức BQ/người", "Nhóm ràng buộc / Tổ hợp (<100%)"]
    ];
    (snap.entitlementPackages || []).forEach((pkg) => {
      const c = pkg.conditions || {};
      const grpIdx = global.QTRuleEngine && global.QTRuleEngine.getPackageGroupItemIndex
        ? global.QTRuleEngine.getPackageGroupItemIndex(pkg)
        : new Map();
      (pkg.items || []).forEach((rawLine) => {
        const line = global.QTRuleEngine && global.QTRuleEngine.normalizePackageLine
          ? global.QTRuleEngine.normalizePackageLine(rawLine)
          : { itemId: rawLine.itemId, quantity: Number(rawLine.quantity) || 0, entitlementRatio: Number(rawLine.entitlementRatio) || 100 };
        if (!line) return;
        const it = itemMap.get(line.itemId);
        const avgNorm = Math.round(line.quantity * (line.entitlementRatio / 100) * 10000) / 10000;
        const gInfo = grpIdx.get(line.itemId);
        const grpLabel = gInfo ? `${gInfo.group.groupId}: ${gInfo.group.groupName} → ${gInfo.option.optionName} (${gInfo.option.ratio}%)` : "";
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
          line.quantity,
          line.entitlementRatio,
          avgNorm,
          grpLabel
        ]);
      });
    });

    const persMap = new Map(snap.personnel.map((p) => [p.id, p]));
    const activeYear = (snap.meta && snap.meta.activeEntitlementYear) || 2026;
    const tcRows = [
      ["Năm", "Mã đơn vị", "Đơn vị", "Họ và tên", "Cấp bậc", "Đối tượng", "Vùng khí hậu", "Gói áp dụng", "Tổ hợp cấp phát", "Mã mặt hàng", "Tên mặt hàng", "ĐVT", "Tỷ lệ bảo đảm (%)", "Định mức gốc", "Thực hưởng", "Chênh lệch", "Đơn giá (đồng)", "Thành tiền (đồng)", "Lý do ngoại lệ"]
    ];
    if (global.QTRuleEngine) {
      const ctx = {
        packages: snap.entitlementPackages || [],
        overrides: snap.entitlementOverrides || [],
        itemsMap: itemMap,
        unitMap,
        allocationMap: global.QTRuleEngine.buildCohortAllocation(snap.personnel || [], activeYear, {
          packages: snap.entitlementPackages || [],
          unitMap
        }),
        getPriceFn: global.QTDB.getCurrentItemPrice
      };
      snap.personnel
        .filter((p) => p.status !== "Ra quân/Xuất ngũ")
        .forEach((p) => {
          const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, activeYear, ctx);
          const u = unitMap.get(p.unitId);
          const pkgNames = ev.matchedPackages.map((m) => m.pkg.code).join(" + ");
          ev.lines.forEach((l) => {
            const grpCell = l.groupId ? `${l.groupId}: ${l.optionName || l.selectedOptionName || ""}` : "";
            tcRows.push([
              activeYear,
              u ? u.code : "",
              u ? u.name : "",
              p.fullName,
              p.rank,
              p.category,
              ev.climateZone,
              pkgNames,
              grpCell,
              l.item ? l.item.code : l.itemId,
              l.item ? l.item.name : "",
              l.item ? l.item.unitOfMeasure : "",
              l.entitlementRatio || 100,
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

  function cCell(v, s, f) {
    const obj = { v, s: s !== undefined ? s : 5 };
    if (f) obj.f = f;
    return obj;
  }

  function exportDistributionBatchToExcel(batch, model, metaInfo) {
    const info = metaInfo || {};
    const issueItems = model.issueItems || [];
    const recoverItems = model.recoverItems || [];
    const totalItemCols = issueItems.length + recoverItems.length;
    const hasGroups = Boolean(model.hasAllocationGroups);
    const extraGroupCol = hasGroups ? 1 : 0;
    const totalCols = 9 + extraGroupCol + totalItemCols;
    const lastColLetter = colLetters(totalCols - 1);

    const dsRows = [];
    const merges = [];

    // Administrative Header Rows (1..4)
    const r1 = new Array(totalCols).fill(cCell("", 0));
    r1[0] = cCell(info.unitTitle || "ĐƠN VỊ: TRUNG ĐOÀN 101", 15);
    const midSplit = Math.max(4, Math.floor(totalCols / 2));
    r1[midSplit] = cCell("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", 15);
    dsRows.push(r1);
    merges.push(`A1:${colLetters(Math.min(3, midSplit - 1))}1`);
    merges.push(`${colLetters(midSplit)}1:${lastColLetter}1`);

    const r2 = new Array(totalCols).fill(cCell("", 0));
    r2[0] = cCell("BAN HẬU CẦN - KỸ THUẬT / QUÂN NHU", 16);
    r2[midSplit] = cCell("Độc lập - Tự do - Hạnh phúc", 16);
    dsRows.push(r2);
    merges.push(`A2:${colLetters(Math.min(3, midSplit - 1))}2`);
    merges.push(`${colLetters(midSplit)}2:${lastColLetter}2`);

    const r3 = new Array(totalCols).fill(cCell("", 0));
    r3[0] = cCell((batch.name || "DANH SÁCH CẤP PHÁT, THU HỒI QUÂN TRANG").toUpperCase(), 3);
    dsRows.push(r3);
    merges.push(`A3:${lastColLetter}3`);

    const r4 = new Array(totalCols).fill(cCell("", 0));
    r4[0] = cCell(`Mã đợt: ${batch.code} · Năm: ${batch.year} · Ngày lập: ${batch.batchDate} · Quân số: ${model.people.length}`, 4);
    dsRows.push(r4);
    merges.push(`A4:${lastColLetter}4`);

    // Table Header Rows (5, 6, 7) - 2/3-tier merged headers
    const h5 = new Array(totalCols).fill(cCell("", 2));
    const h6 = new Array(totalCols).fill(cCell("", 2));
    const h7 = new Array(totalCols).fill(cCell("", 2));

    ["TT", "HỌ VÀ TÊN", "Nhập ngũ", "Cấp bậc"].forEach((lbl, idx) => {
      h5[idx] = cCell(lbl, 2);
      merges.push(`${colLetters(idx)}5:${colLetters(idx)}7`);
    });
    h5[4] = cCell("CỠ SỐ", 2);
    merges.push("E5:G6");
    h7[4] = cCell("Quân phục", 2);
    h7[5] = cCell("Giày, dép", 2);
    h7[6] = cCell("Mũ", 2);

    const itemStartCol = 7;
    if (totalItemCols > 0) {
      h5[itemStartCol] = cCell("MẶT HÀNG CẤP PHÁT, THU HỒI", 2);
      merges.push(`${colLetters(itemStartCol)}5:${colLetters(itemStartCol + totalItemCols - 1)}5`);
      if (issueItems.length > 0) {
        h6[itemStartCol] = cCell("CẤP PHÁT", 13);
        merges.push(`${colLetters(itemStartCol)}6:${colLetters(itemStartCol + issueItems.length - 1)}6`);
        issueItems.forEach((it, idx) => {
          const rm = model.itemRatioMap && model.itemRatioMap[it.id];
          const grpList = (model.itemGroupMap && model.itemGroupMap[it.id]) || [];
          const ratioTxt = rm && rm.minRatio < 100 ? `\n[TL ${rm.ratioLabel}: ${rm.receivedCount}/${rm.eligibleCount} QN]` : "";
          const grpTxt = grpList.length > 0 ? `\n[${grpList.map((g) => g.optionName).join(", ")}]` : "";
          h7[itemStartCol + idx] = cCell(`${it.name}\n(${it.unitOfMeasure})${ratioTxt}${grpTxt}`, 13);
        });
      }
      if (recoverItems.length > 0) {
        const recStart = itemStartCol + issueItems.length;
        h6[recStart] = cCell("THU HỒI", 14);
        merges.push(`${colLetters(recStart)}6:${colLetters(recStart + recoverItems.length - 1)}6`);
        recoverItems.forEach((it, idx) => {
          h7[recStart + idx] = cCell(`${it.name}\n(${it.unitOfMeasure})`, 14);
        });
      }
    }

    const groupCol = itemStartCol + totalItemCols;
    if (hasGroups) {
      h5[groupCol] = cCell("Tổ hợp cấp phát", 2);
      merges.push(`${colLetters(groupCol)}5:${colLetters(groupCol)}7`);
    }
    const signCol = groupCol + extraGroupCol;
    const noteCol = signCol + 1;
    h5[signCol] = cCell("Ký nhận", 2);
    h5[noteCol] = cCell("Ghi chú", 2);
    merges.push(`${colLetters(signCol)}5:${colLetters(signCol)}7`);
    merges.push(`${colLetters(noteCol)}5:${colLetters(noteCol)}7`);

    dsRows.push(h5, h6, h7);

    // Data rows + exact SUM formulas for Cộng / Mang sang / Tổng cộng
    let pagePersonRows = [];
    const subtotalRows = [];
    let lastCarryRow = null;
    let lastBroughtRow = null;

    model.renderRows.forEach((row) => {
      const rNum = dsRows.length + 1;
      if (row.kind === "unit-header") {
        const u = row.unit;
        const arr = new Array(totalCols).fill(cCell("", 9));
        arr[0] = cCell(`ĐƠN VỊ: ${u ? u.name : "Khác"} (${u ? u.code : ""}) - ${row.count} quân nhân`, 9);
        dsRows.push(arr);
        merges.push(`A${rNum}:${lastColLetter}${rNum}`);
      } else if (row.kind === "page-subtotal") {
        const arr = new Array(totalCols).fill(cCell("", 10));
        arr[0] = cCell(row.label, 10);
        merges.push(`A${rNum}:G${rNum}`);
        const firstP = pagePersonRows.length > 0 ? pagePersonRows[0] : rNum;
        const lastP = pagePersonRows.length > 0 ? pagePersonRows[pagePersonRows.length - 1] : rNum;
        issueItems.forEach((it, idx) => {
          const cL = colLetters(itemStartCol + idx);
          const f = pagePersonRows.length > 0 ? `SUM(${cL}${firstP}:${cL}${lastP})` : undefined;
          arr[itemStartCol + idx] = cCell(row.issue[it.id] || 0, 10, f);
        });
        recoverItems.forEach((it, idx) => {
          const cL = colLetters(itemStartCol + issueItems.length + idx);
          const f = pagePersonRows.length > 0 ? `SUM(${cL}${firstP}:${cL}${lastP})` : undefined;
          arr[itemStartCol + issueItems.length + idx] = cCell(row.recover[it.id] || 0, 10, f);
        });
        subtotalRows.push(rNum);
        pagePersonRows = [];
        dsRows.push(arr);
      } else if (row.kind === "carry-forward") {
        const arr = new Array(totalCols).fill(cCell("", 10));
        arr[0] = cCell(row.label, 10);
        merges.push(`A${rNum}:G${rNum}`);
        const curSub = subtotalRows[subtotalRows.length - 1];
        const prevB = lastBroughtRow;
        for (let k = 0; k < totalItemCols; k++) {
          const cL = colLetters(itemStartCol + k);
          const cached = k < issueItems.length
            ? (row.issue[issueItems[k].id] || 0)
            : (row.recover[recoverItems[k - issueItems.length].id] || 0);
          const f = curSub ? (prevB ? `${cL}${prevB}+${cL}${curSub}` : `${cL}${curSub}`) : undefined;
          arr[itemStartCol + k] = cCell(cached, 10, f);
        }
        lastCarryRow = rNum;
        dsRows.push(arr);
      } else if (row.kind === "brought-forward") {
        const arr = new Array(totalCols).fill(cCell("", 10));
        arr[0] = cCell(row.label, 10);
        merges.push(`A${rNum}:G${rNum}`);
        for (let k = 0; k < totalItemCols; k++) {
          const cL = colLetters(itemStartCol + k);
          const cached = k < issueItems.length
            ? (row.issue[issueItems[k].id] || 0)
            : (row.recover[recoverItems[k - issueItems.length].id] || 0);
          const f = lastCarryRow ? `${cL}${lastCarryRow}` : undefined;
          arr[itemStartCol + k] = cCell(cached, 10, f);
        }
        lastBroughtRow = rNum;
        dsRows.push(arr);
      } else if (row.kind === "grand-total") {
        const arr = new Array(totalCols).fill(cCell("", 11));
        arr[0] = cCell(row.label, 11);
        merges.push(`A${rNum}:G${rNum}`);
        for (let k = 0; k < totalItemCols; k++) {
          const cL = colLetters(itemStartCol + k);
          const cached = k < issueItems.length
            ? (row.issue[issueItems[k].id] || 0)
            : (row.recover[recoverItems[k - issueItems.length].id] || 0);
          let f;
          if (subtotalRows.length > 0) {
            f = `SUM(${subtotalRows.map((sr) => `${cL}${sr}`).join(",")})`;
          } else if (pagePersonRows.length > 0) {
            f = `SUM(${cL}${pagePersonRows[0]}:${cL}${pagePersonRows[pagePersonRows.length - 1]})`;
          }
          arr[itemStartCol + k] = cCell(cached, 11, f);
        }
        dsRows.push(arr);
      } else {
        const p = row.person;
        const arr = [
          cCell(row.tt, 6),
          cCell(p.fullName, 5),
          cCell(Number(p.enlistYear) || "", 6),
          cCell(p.rank, 6),
          cCell(p.uniformSize || "", 6),
          cCell(p.shoeSize || "", 6),
          cCell(p.hatSize || "", 6),
          ...issueItems.map((it) => cCell(Number(row.issue[it.id]) || 0, 7)),
          ...recoverItems.map((it) => cCell(Number(row.recover[it.id]) || 0, 7)),
          ...(hasGroups ? [cCell(row.groupSummaryText || "—", 6)] : []),
          cCell("", 6),
          cCell(row.note || "", 5)
        ];
        pagePersonRows.push(rNum);
        dsRows.push(arr);
      }
    });

    // Append BẢNG TỔNG HỢP CỠ SỐ immediately below main table + Signature Block
    const UNIFORM_COLS = ["3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "3", "4", "5", "6", "7", "Đo may"];
    const SHOE_COLS = global.QTConstants.SHOE_SIZES;
    const HAT_COLS = global.QTConstants.HAT_SIZES;
    const allSizeCols = [...UNIFORM_COLS, ...SHOE_COLS, ...HAT_COLS];
    const szTotalCols = 3 + allSizeCols.length + 1;

    dsRows.push([]);
    const szTitleRow = dsRows.length + 1;
    dsRows.push([cCell("BẢNG TỔNG HỢP CỠ SỐ QUÂN TRANG THỰC CẤP", 3)]);
    merges.push(`A${szTitleRow}:${colLetters(Math.min(szTotalCols - 1, 14))}${szTitleRow}`);

    const szH1Row = dsRows.length + 1;
    const szH1 = new Array(szTotalCols).fill(cCell("", 2));
    const szH2 = new Array(szTotalCols).fill(cCell("", 2));
    szH1[0] = cCell("Nhóm", 2);
    szH1[1] = cCell("Tên quân trang", 2);
    szH1[2] = cCell("ĐVT", 2);
    merges.push(`A${szH1Row}:A${szH1Row + 1}`);
    merges.push(`B${szH1Row}:B${szH1Row + 1}`);
    merges.push(`C${szH1Row}:C${szH1Row + 1}`);

    szH1[3] = cCell("Cỡ Quân phục", 2);
    merges.push(`${colLetters(3)}${szH1Row}:${colLetters(3 + UNIFORM_COLS.length - 1)}${szH1Row}`);
    const shoeStartIdx = 3 + UNIFORM_COLS.length;
    szH1[shoeStartIdx] = cCell("Cỡ Giày, dép", 2);
    merges.push(`${colLetters(shoeStartIdx)}${szH1Row}:${colLetters(shoeStartIdx + SHOE_COLS.length - 1)}${szH1Row}`);
    const hatStartIdx = shoeStartIdx + SHOE_COLS.length;
    szH1[hatStartIdx] = cCell("Cỡ Mũ", 2);
    merges.push(`${colLetters(hatStartIdx)}${szH1Row}:${colLetters(hatStartIdx + HAT_COLS.length - 1)}${szH1Row}`);
    const szSumColIdx = szTotalCols - 1;
    szH1[szSumColIdx] = cCell("Cộng", 2);
    merges.push(`${colLetters(szSumColIdx)}${szH1Row}:${colLetters(szSumColIdx)}${szH1Row + 1}`);

    allSizeCols.forEach((sz, i) => {
      szH2[3 + i] = cCell(sz, 2);
    });
    dsRows.push(szH1, szH2);

    const szDataRows = [];
    model.sizeGroups.forEach((grp) => {
      if (grp.rows.length === 0) return;
      const grpStartRow = dsRows.length + 1;
      grp.rows.forEach((r) => {
        const rNum = dsRows.length + 1;
        const sumFormula = `SUM(${colLetters(3)}${rNum}:${colLetters(szSumColIdx - 1)}${rNum})`;
        dsRows.push([
          cCell(grp.label, 17),
          cCell(r.item.name, 5),
          cCell(r.item.unitOfMeasure, 6),
          ...allSizeCols.map((sz) => cCell(r.counts[sz] || 0, 7)),
          cCell(r.total, 11, sumFormula)
        ]);
        szDataRows.push(rNum);
      });
      if (grp.rows.length > 1) {
        merges.push(`A${grpStartRow}:A${dsRows.length}`);
      }
    });

    if (szDataRows.length > 0) {
      const szTotRow = dsRows.length + 1;
      const firstSzR = szDataRows[0];
      const lastSzR = szDataRows[szDataRows.length - 1];
      const totArr = [cCell("TỔNG CỘNG CỠ SỐ", 11), cCell("", 11), cCell("", 11)];
      merges.push(`A${szTotRow}:C${szTotRow}`);
      for (let c = 3; c <= szSumColIdx; c++) {
        const cL = colLetters(c);
        totArr.push(cCell(0, 11, `SUM(${cL}${firstSzR}:${cL}${lastSzR})`));
      }
      dsRows.push(totArr);
    }

    if ((model.noSizeSummary || []).length > 0) {
      dsRows.push([cCell("Mặt hàng dùng chung (không phân cỡ số):", 18)]);
      model.noSizeSummary.forEach((x) => {
        dsRows.push([cCell("", 6), cCell(x.item.name, 5), cCell(x.item.unitOfMeasure, 6), cCell(x.total, 7)]);
      });
    }

    // Signature block at bottom of Sheet 1
    dsRows.push([]);
    const sigDateRow = dsRows.length + 1;
    const dParts = String(batch.batchDate || new Date().toISOString().slice(0, 10)).split("-");
    const dateTxt = dParts.length === 3 ? `Ngày ${dParts[2]} tháng ${dParts[1]} năm ${dParts[0]}` : "Ngày ... tháng ... năm ...";
    const sigRowArr = new Array(totalCols).fill(cCell("", 0));
    sigRowArr[Math.max(5, totalCols - 4)] = cCell(dateTxt, 16);
    dsRows.push(sigRowArr);
    merges.push(`${colLetters(Math.max(5, totalCols - 4))}${sigDateRow}:${lastColLetter}${sigDateRow}`);

    const sigTitles = new Array(totalCols).fill(cCell("", 0));
    const sigNotes = new Array(totalCols).fill(cCell("", 0));
    const c1 = 1;
    const c2 = Math.max(4, Math.floor(totalCols / 2));
    const c3 = Math.max(7, totalCols - 3);
    sigTitles[c1] = cCell("TRỢ LÝ QUÂN NHU", 15);
    sigTitles[c2] = cCell("CHỦ NHIỆM HẬU CẦN", 15);
    sigTitles[c3] = cCell("CHỈ HUY ĐƠN VỊ", 15);
    sigNotes[c1] = cCell("(Ký, ghi rõ họ tên)", 16);
    sigNotes[c2] = cCell("(Ký, ghi rõ họ tên)", 16);
    sigNotes[c3] = cCell("(Ký tên, đóng dấu)", 16);
    dsRows.push(sigTitles, sigNotes);

    // Sheet 2: Standalone Size Summary
    const szRows = [
      [cCell("Nhóm", 1), cCell("Tên quân trang", 1), cCell("ĐVT", 1), cCell("Tỷ lệ BĐ (%)", 1), ...allSizeCols.map((s) => cCell(s, 1)), cCell("Cộng", 1)]
    ];
    model.sizeGroups.forEach((grp) => {
      grp.rows.forEach((r) => {
        const rn = szRows.length + 1;
        const rm = model.itemRatioMap && model.itemRatioMap[r.item.id];
        szRows.push([
          cCell(grp.label, 17),
          cCell(r.item.name, 5),
          cCell(r.item.unitOfMeasure, 6),
          cCell(rm ? rm.ratioLabel : "100%", 6),
          ...allSizeCols.map((sz) => cCell(r.counts[sz] || 0, 7)),
          cCell(r.total, 11, `SUM(${colLetters(4)}${rn}:${colLetters(4 + allSizeCols.length - 1)}${rn})`)
        ]);
      });
    });

    const dsColWidths = [5, 22, 9, 9, 8, 8, 7, ...issueItems.map(() => 13), ...recoverItems.map(() => 11), ...(hasGroups ? [18] : []), 12, 18];

    return createWorkbookBlob([
      { name: "DanhSachCapPhat", rows: dsRows, merges, cols: dsColWidths, landscape: true },
      { name: "TongHopCoSo", rows: szRows, cols: [10, 24, 8, 12, ...allSizeCols.map(() => 5), 9], landscape: true }
    ]);
  }

  function exportBudgetToExcel(app1, app3, metaInfo) {
    const info = metaInfo || {};
    const yr = app1.year || info.year || 2026;

    // Sheet 1: Phụ lục I - Yếu tố Quân số, Bếp ăn (với công thức Excel thật)
    const p1Rows = [];
    const p1Merges = [];
    p1Rows.push([cCell(info.unitTitle || "ĐƠN VỊ: TRUNG ĐOÀN 101", 15), cCell("", 0), cCell("", 0), cCell("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", 15)]);
    p1Merges.push("A1:B1", "D1:F1");
    p1Rows.push([cCell(`PHỤ LỤC I: YẾU TỐ QUÂN SỐ, BẾP ĂN NĂM ${yr} (${info.unitName || "Toàn đơn vị"})`, 3)]);
    p1Merges.push("A2:F2");
    p1Rows.push([]);
    p1Rows.push([
      cCell("TT", 1),
      cCell("Chỉ tiêu quân số", 1),
      cCell("Tự động (CSDL)", 1),
      cCell("Điều chỉnh (+/-)", 1),
      cCell("Tổng dự toán", 1),
      cCell("Ghi chú", 1)
    ]);

    const pushP1Section = (title) => {
      const rn = p1Rows.length + 1;
      p1Rows.push([cCell(title, 9), cCell("", 9), cCell("", 9), cCell("", 9), cCell("", 9), cCell("", 9)]);
      p1Merges.push(`A${rn}:F${rn}`);
    };

    pushP1Section(`I. QUÂN SỐ CÓ 1-1-${yr}`);
    const s1LeafRows = [];
    app1.section1.rows.forEach((r) => {
      const rn = p1Rows.length + 1;
      if (r.level === 0 || r.isGroupHeader) {
        p1Rows.push([cCell(r.tt, 17), cCell(r.label, 18), cCell(r.autoCount, 10), cCell(r.adj, 10), cCell(r.finalCount, 10, `C${rn}+D${rn}`), cCell(r.note || "", 5)]);
      } else {
        p1Rows.push([cCell(r.tt, 6), cCell(r.label, 5), cCell(r.autoCount, 7), cCell(r.adj, 7), cCell(r.finalCount, 7, `C${rn}+D${rn}`), cCell(r.note || "", 5)]);
        s1LeafRows.push(rn);
      }
    });
    const rTotal1 = p1Rows.length + 1;
    const sumRefs1 = s1LeafRows.length > 0 ? s1LeafRows.map((x) => `C${x}`).join(",") : "0";
    const sumAdj1 = s1LeafRows.length > 0 ? s1LeafRows.map((x) => `D${x}`).join(",") : "0";
    p1Rows.push([
      cCell("", 11),
      cCell(`TỔNG QUÂN SỐ CÓ 1-1-${yr} (I)`, 11),
      cCell(app1.section1.totalAuto, 11, s1LeafRows.length > 0 ? `SUM(${sumRefs1})` : undefined),
      cCell(app1.section1.totalAdj, 11, s1LeafRows.length > 0 ? `SUM(${sumAdj1})` : undefined),
      cCell(app1.section1.totalFinal, 11, `C${rTotal1}+D${rTotal1}`),
      cCell("", 11)
    ]);
    p1Merges.push(`A${rTotal1}:B${rTotal1}`);

    pushP1Section("TRONG ĐÓ: PH/CCĐ LẦN ĐẦU & VÙNG RÉT");
    app1.detailRows.forEach((r) => {
      const rn = p1Rows.length + 1;
      p1Rows.push([cCell(r.tt, 6), cCell(r.label, 5), cCell(r.autoCount, 7), cCell(r.adj, 7), cCell(r.finalCount, 7, `C${rn}+D${rn}`), cCell(r.note || "", 5)]);
    });

    pushP1Section(`II. QUÂN SỐ TĂNG TRONG NĂM ${yr}`);
    const incStart = p1Rows.length + 1;
    app1.increase.rows.forEach((r) => {
      const rn = p1Rows.length + 1;
      p1Rows.push([cCell(r.tt, 6), cCell(r.label, 5), cCell(r.autoCount, 7), cCell(r.adj, 7), cCell(r.finalCount, 7, `C${rn}+D${rn}`), cCell(r.note || "", 5)]);
    });
    const incEnd = p1Rows.length;
    const rTotal2 = p1Rows.length + 1;
    p1Rows.push([
      cCell("", 10),
      cCell("CỘNG QUÂN SỐ TĂNG (II)", 10),
      cCell(app1.increase.totalAuto, 10, `SUM(C${incStart}:C${incEnd})`),
      cCell(app1.increase.totalAdj, 10, `SUM(D${incStart}:D${incEnd})`),
      cCell(app1.increase.totalFinal, 10, `C${rTotal2}+D${rTotal2}`),
      cCell("", 10)
    ]);
    p1Merges.push(`A${rTotal2}:B${rTotal2}`);

    pushP1Section(`III. QUÂN SỐ GIẢM TRONG NĂM ${yr}`);
    const decStart = p1Rows.length + 1;
    app1.decrease.rows.forEach((r) => {
      const rn = p1Rows.length + 1;
      p1Rows.push([cCell(r.tt, 6), cCell(r.label, 5), cCell(r.autoCount, 7), cCell(r.adj, 7), cCell(r.finalCount, 7, `C${rn}+D${rn}`), cCell(r.note || "", 5)]);
    });
    const decEnd = p1Rows.length;
    const rTotal3 = p1Rows.length + 1;
    p1Rows.push([
      cCell("", 10),
      cCell("CỘNG QUÂN SỐ GIẢM (III)", 10),
      cCell(app1.decrease.totalAuto, 10, `SUM(C${decStart}:C${decEnd})`),
      cCell(app1.decrease.totalAdj, 10, `SUM(D${decStart}:D${decEnd})`),
      cCell(app1.decrease.totalFinal, 10, `C${rTotal3}+D${rTotal3}`),
      cCell("", 10)
    ]);
    p1Merges.push(`A${rTotal3}:B${rTotal3}`);

    const rEndStr = p1Rows.length + 1;
    p1Rows.push([
      cCell("", 11),
      cCell("QUÂN SỐ CUỐI KỲ DỰ TOÁN (I + II - III)", 11),
      cCell(app1.endStrength.auto, 11, `C${rTotal1}+C${rTotal2}-C${rTotal3}`),
      cCell(app1.endStrength.final - app1.endStrength.auto, 11, `D${rTotal1}+D${rTotal2}-D${rTotal3}`),
      cCell(app1.endStrength.final, 11, `E${rTotal1}+E${rTotal2}-E${rTotal3}`),
      cCell("", 11)
    ]);
    p1Merges.push(`A${rEndStr}:B${rEndStr}`);

    p1Rows.push([]);
    p1Rows.push([cCell("Mã", 2), cCell("Chi tiết Quân hàm (4* → 1/)", 2), cCell("Sĩ quan", 2), cCell("QNCN", 2), cCell("Cộng", 2), cCell("", 2)]);
    const mStart = p1Rows.length + 1;
    app1.rankMatrix.forEach((m) => {
      const rn = p1Rows.length + 1;
      p1Rows.push([cCell(m.rankKey, 6), cCell(m.label, 5), cCell(m.sqCount, 7), cCell(m.qncnCount, 7), cCell(m.total, 7, `C${rn}+D${rn}`), cCell("", 5)]);
    });
    const mEnd = p1Rows.length;
    p1Rows.push([
      cCell("", 11),
      cCell("Tổng cộng SQ + QNCN", 11),
      cCell(0, 11, `SUM(C${mStart}:C${mEnd})`),
      cCell(0, 11, `SUM(D${mStart}:D${mEnd})`),
      cCell(0, 11, `SUM(E${mStart}:E${mEnd})`),
      cCell("", 11)
    ]);

    p1Rows.push([]);
    p1Rows.push([cCell("TT", 2), cCell("Nhóm chỉ tiêu đặc thù / Bếp ăn", 2), cCell("Tên chỉ tiêu", 2), cCell("Số lượng", 2), cCell("ĐVT", 2), cCell("Ghi chú", 2)]);
    (app1.specialRows || []).forEach((sp, i) => {
      p1Rows.push([cCell(i + 1, 6), cCell(sp.group, 5), cCell(sp.name, 5), cCell(Number(sp.quantity) || 0, 7), cCell(sp.uom || "", 6), cCell(sp.note || "", 5)]);
    });

    p1Rows.push([]);
    p1Rows.push([cCell("TRỢ LÝ QUÂN NHU", 15), cCell("", 0), cCell("CHỦ NHIỆM HẬU CẦN", 15), cCell("", 0), cCell("CHỈ HUY ĐƠN VỊ", 15)]);
    p1Rows.push([cCell("(Ký, ghi rõ họ tên)", 16), cCell("", 0), cCell("(Ký, ghi rõ họ tên)", 16), cCell("", 0), cCell("(Ký tên, đóng dấu)", 16)]);

    // Sheet 2: Phụ lục III - Nhu cầu Quân trang & Cỡ số (3-tier merged headers + real Excel formulas)
    const C = global.QTConstants;
    const uCols = C.BUDGET_UNIFORM_SIZES || ["3", "4", "5", "3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "6", "7", "Đo may"];
    const sCols = C.SHOE_SIZES || [];
    const hCols = C.HAT_SIZES || [];
    const allSizeCols = [...uCols, ...sCols, ...hCols];

    const colIdx = {
      tt: 0, code: 1, name: 2, uom: 3, form: 4, ratio: 5,
      ql: 6, qt: 7,
      sizeStart: 8,
      sizeEnd: 8 + allSizeCols.length - 1
    };
    const dStart = colIdx.sizeEnd + 1;
    colIdx.demandTotal = dStart;
    colIdx.sqQncn = dStart + 1;
    colIdx.hsqCs = dStart + 2;
    colIdx.cnvqp = dStart + 3;
    colIdx.nam = dStart + 4;
    colIdx.nu = dStart + 5;
    colIdx.stock = dStart + 6;
    colIdx.inKind = dStart + 7;
    colIdx.cash = dStart + 8;
    colIdx.price = dStart + 9;
    colIdx.amtDemand = dStart + 10;
    colIdx.amtStock = dStart + 11;
    colIdx.amtInKind = dStart + 12;
    colIdx.amtCash = dStart + 13;
    colIdx.amtProposed = dStart + 14;
    const p3TotalCols = colIdx.amtProposed + 1;
    const p3LastCol = colLetters(p3TotalCols - 1);

    const p3Rows = [];
    const p3Merges = [];
    const tRow1 = new Array(p3TotalCols).fill(cCell("", 0));
    tRow1[0] = cCell(`PHỤ LỤC III: NHU CẦU QUÂN TRANG THƯỜNG XUYÊN & CỠ SỐ NĂM ${yr} (${info.unitName || "Toàn đơn vị"})`, 3);
    p3Rows.push(tRow1);
    p3Merges.push(`A1:${p3LastCol}1`);

    const tRow2 = new Array(p3TotalCols).fill(cCell("", 0));
    tRow2[0] = cCell("Đơn vị tính tiền: 1.000 đồng · Tổng hợp tự động theo tiêu chuẩn năm & cỡ số quân nhân", 4);
    p3Rows.push(tRow2);
    p3Merges.push(`A2:${p3LastCol}2`);

    // 3-tier headers on rows 3, 4, 5
    const hA = new Array(p3TotalCols).fill(cCell("", 2));
    const hB = new Array(p3TotalCols).fill(cCell("", 2));
    const hC = new Array(p3TotalCols).fill(cCell("", 2));
    ["TT", "Mã MH", "MẶT HÀNG", "ĐVT", "Hình thức / Đối tượng", "Tỷ lệ bảo đảm (%)"].forEach((lbl, idx) => {
      hA[idx] = cCell(lbl, 2);
      p3Merges.push(`${colLetters(idx)}3:${colLetters(idx)}5`);
    });
    hA[colIdx.ql] = cCell("I. QUÂN SỐ BĐQT", 19);
    p3Merges.push(`${colLetters(colIdx.ql)}3:${colLetters(colIdx.qt)}4`);
    hC[colIdx.ql] = cCell("QS QL thông báo", 19);
    hC[colIdx.qt] = cCell("QS BĐ quân trang", 19);

    hA[colIdx.sizeStart] = cCell("II. CỠ SỐ QUÂN TRANG", 2);
    p3Merges.push(`${colLetters(colIdx.sizeStart)}3:${colLetters(colIdx.sizeEnd)}3`);
    hB[colIdx.sizeStart] = cCell("Quân phục", 2);
    p3Merges.push(`${colLetters(colIdx.sizeStart)}4:${colLetters(colIdx.sizeStart + uCols.length - 1)}4`);
    hB[colIdx.sizeStart + uCols.length] = cCell("Giày", 2);
    p3Merges.push(`${colLetters(colIdx.sizeStart + uCols.length)}4:${colLetters(colIdx.sizeStart + uCols.length + sCols.length - 1)}4`);
    hB[colIdx.sizeStart + uCols.length + sCols.length] = cCell("Mũ", 2);
    p3Merges.push(`${colLetters(colIdx.sizeStart + uCols.length + sCols.length)}4:${colLetters(colIdx.sizeEnd)}4`);
    allSizeCols.forEach((sz, idx) => { hC[colIdx.sizeStart + idx] = cCell(sz, 2); });

    hA[colIdx.demandTotal] = cCell("III. NHU CẦU", 13);
    p3Merges.push(`${colLetters(colIdx.demandTotal)}3:${colLetters(colIdx.nu)}3`);
    hB[colIdx.demandTotal] = cCell("Cộng", 13);
    p3Merges.push(`${colLetters(colIdx.demandTotal)}4:${colLetters(colIdx.demandTotal)}5`);
    hB[colIdx.sqQncn] = cCell("Trong đó", 13);
    p3Merges.push(`${colLetters(colIdx.sqQncn)}4:${colLetters(colIdx.nu)}4`);
    ["SQ/QNCN", "HSQ-CS", "CNVQP", "Nam", "Nữ"].forEach((lbl, idx) => { hC[colIdx.sqQncn + idx] = cCell(lbl, 13); });

    hA[colIdx.stock] = cCell("IV. TỒN KHO", 14);
    p3Merges.push(`${colLetters(colIdx.stock)}3:${colLetters(colIdx.stock)}5`);

    hA[colIdx.inKind] = cCell("V. ĐỀ NGHỊ BẢO ĐẢM", 19);
    p3Merges.push(`${colLetters(colIdx.inKind)}3:${colLetters(colIdx.cash)}4`);
    hC[colIdx.inKind] = cCell("Nhận hiện vật", 19);
    hC[colIdx.cash] = cCell("Nhận tiền mặt/TTV", 19);

    hA[colIdx.price] = cCell("Giá KH\n(1.000đ)", 2);
    p3Merges.push(`${colLetters(colIdx.price)}3:${colLetters(colIdx.price)}5`);

    hA[colIdx.amtDemand] = cCell("THÀNH TIỀN (1.000đ)", 2);
    p3Merges.push(`${colLetters(colIdx.amtDemand)}3:${colLetters(colIdx.amtProposed)}4`);
    ["Nhu cầu", "Tồn kho", "Nhận hiện vật", "Tiền mặt/TTV", "Cộng Đề nghị"].forEach((lbl, idx) => {
      hC[colIdx.amtDemand + idx] = cCell(lbl, 2);
    });

    p3Rows.push(hA, hB, hC);

    const p3DataStart = p3Rows.length + 1;
    app3.rows.forEach((r, idx) => {
      const rn = p3Rows.length + 1;
      const cDem = colLetters(colIdx.demandTotal);
      const cSq = colLetters(colIdx.sqQncn);
      const cCnv = colLetters(colIdx.cnvqp);
      const cSto = colLetters(colIdx.stock);
      const cInK = colLetters(colIdx.inKind);
      const cCas = colLetters(colIdx.cash);
      const cPrc = colLetters(colIdx.price);
      const cAmtInK = colLetters(colIdx.amtInKind);
      const cAmtCas = colLetters(colIdx.amtCash);

      p3Rows.push([
        cCell(idx + 1, 6),
        cCell(r.item.code, 6),
        cCell(r.item.name, 5),
        cCell(r.item.unitOfMeasure, 6),
        cCell(r.targetLabel && r.targetLabel !== "Tổng hợp" ? `${r.formLabel} · ${r.targetLabel}` : r.formLabel, 6),
        cCell(r.ratioLabel || "100%", 6),
        cCell(r.qlNotified, 7),
        cCell(r.qtAssured, 7),
        ...allSizeCols.map((sz) => cCell(r.sizeCounts[sz] || 0, 7)),
        cCell(r.demandTotal, 11, `SUM(${cSq}${rn}:${cCnv}${rn})`),
        cCell(r.demandSqQncn, 7),
        cCell(r.demandHsqCs, 7),
        cCell(r.demandCnvqp, 7),
        cCell(r.demandNam, 7),
        cCell(r.demandNu, 7),
        cCell(r.stockQty, 7),
        cCell(r.inKindQty, 7, `MAX(0,${cDem}${rn}-${cSto}${rn}-${cCas}${rn})`),
        cCell(r.cashQty, 7),
        cCell(Number(r.unitPriceThousand.toFixed(3)), 8),
        cCell(Number(r.amountDemand.toFixed(3)), 8, `${cDem}${rn}*${cPrc}${rn}`),
        cCell(Number(r.amountStock.toFixed(3)), 8, `${cSto}${rn}*${cPrc}${rn}`),
        cCell(Number(r.amountInKind.toFixed(3)), 8, `${cInK}${rn}*${cPrc}${rn}`),
        cCell(Number(r.amountCash.toFixed(3)), 8, `${cCas}${rn}*${cPrc}${rn}`),
        cCell(Number(r.amountProposed.toFixed(3)), 12, `${cAmtInK}${rn}+${cAmtCas}${rn}`)
      ]);
    });
    const p3DataEnd = p3Rows.length;

    const t = app3.totals;
    if (app3.rows.length > 0) {
      const totRow = [
        cCell("TỔNG CỘNG", 11), cCell("", 11), cCell("", 11), cCell("", 11), cCell("", 11), cCell("", 11)
      ];
      const pushSumCol = (c, cached, isDec) => {
        const cL = colLetters(c);
        totRow.push(cCell(cached, isDec ? 12 : 11, `SUM(${cL}${p3DataStart}:${cL}${p3DataEnd})`));
      };
      pushSumCol(colIdx.ql, t.qlNotified, false);
      pushSumCol(colIdx.qt, t.qtAssured, false);
      allSizeCols.forEach((sz, idx) => pushSumCol(colIdx.sizeStart + idx, t.sizeCounts[sz] || 0, false));
      pushSumCol(colIdx.demandTotal, t.demandTotal, false);
      pushSumCol(colIdx.sqQncn, t.demandSqQncn, false);
      pushSumCol(colIdx.hsqCs, t.demandHsqCs, false);
      pushSumCol(colIdx.cnvqp, t.demandCnvqp, false);
      pushSumCol(colIdx.nam, t.demandNam, false);
      pushSumCol(colIdx.nu, t.demandNu, false);
      pushSumCol(colIdx.stock, t.stockQty, false);
      pushSumCol(colIdx.inKind, t.inKindQty, false);
      pushSumCol(colIdx.cash, t.cashQty, false);
      totRow.push(cCell("—", 11));
      pushSumCol(colIdx.amtDemand, Number(t.amountDemand.toFixed(3)), true);
      pushSumCol(colIdx.amtStock, Number(t.amountStock.toFixed(3)), true);
      pushSumCol(colIdx.amtInKind, Number(t.amountInKind.toFixed(3)), true);
      pushSumCol(colIdx.amtCash, Number(t.amountCash.toFixed(3)), true);
      pushSumCol(colIdx.amtProposed, Number(t.amountProposed.toFixed(3)), true);

      const totRn = p3Rows.length + 1;
      p3Rows.push(totRow);
      p3Merges.push(`A${totRn}:F${totRn}`);
    }

    // Signature block on Sheet 2
    p3Rows.push([]);
    const p3Sig1 = new Array(p3TotalCols).fill(cCell("", 0));
    const p3Sig2 = new Array(p3TotalCols).fill(cCell("", 0));
    p3Sig1[2] = cCell("TRỢ LÝ QUÂN NHU", 15);
    p3Sig1[colIdx.demandTotal] = cCell("CHỦ NHIỆM HẬU CẦN", 15);
    p3Sig1[colIdx.amtInKind] = cCell("CHỈ HUY ĐƠN VỊ", 15);
    p3Sig2[2] = cCell("(Ký, ghi rõ họ tên)", 16);
    p3Sig2[colIdx.demandTotal] = cCell("(Ký, ghi rõ họ tên)", 16);
    p3Sig2[colIdx.amtInKind] = cCell("(Ký tên, đóng dấu)", 16);
    p3Rows.push(p3Sig1, p3Sig2);

    const p1Cols = [7, 42, 16, 16, 16, 26];
    const p3Cols = [5, 13, 24, 7, 16, 12, 10, 10, ...allSizeCols.map(() => 5), 10, 9, 9, 9, 8, 8, 9, 10, 10, 11, 13, 13, 13, 13, 14];

    return createWorkbookBlob([
      { name: "PhuLuc_I_QuanSo_BepAn", rows: p1Rows, merges: p1Merges, cols: p1Cols, landscape: true },
      { name: "PhuLuc_III_NhuCau_CoSo", rows: p3Rows, merges: p3Merges, cols: p3Cols, landscape: true }
    ]);
  }

  global.QTExcel = {
    exportAllToExcel,
    exportDistributionBatchToExcel,
    exportBudgetToExcel,
    parseXlsxFile,
    parseCsvText,
    importWorkbookSheets,
    buildZip
  };
})(window);
