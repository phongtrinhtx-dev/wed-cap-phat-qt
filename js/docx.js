(function (global) {
  "use strict";

  // Zero-dependency offline Word (.docx - OOXML WordprocessingML) exporter
  // Standard A4 Landscape, Times New Roman, repeating table headers (<w:tblHeader/>), merged cells & signature block

  function xmlEsc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function fmtNum(n, dec) {
    const val = Math.round((Number(n) || 0) * 10000) / 10000;
    if (val === 0) return "0";
    return val.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: dec !== undefined ? dec : 2
    });
  }

  function wParagraph(text, opts) {
    const o = opts || {};
    const align = o.align ? `<w:jc w:val="${o.align}"/>` : "";
    const spacing = `<w:spacing w:before="${o.before || 0}" w:after="${o.after !== undefined ? o.after : 40}" w:line="240" w:lineRule="auto"/>`;
    const keepNext = o.keepNext ? "<w:keepNext/>" : "";
    const sz = o.size || 20; // half-points: 20 = 10pt, 24 = 12pt, 26 = 13pt
    const bold = o.bold ? "<w:b/><w:bCs/>" : "";
    const italic = o.italic ? "<w:i/><w:iCs/>" : "";
    const color = o.color ? `<w:color w:val="${o.color}"/>` : "";

    const lines = String(text == null ? "" : text).split("\n");
    const runs = lines.map((ln, idx) => {
      const br = idx > 0 ? "<w:br/>" : "";
      return `${br}<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${bold}${italic}${color}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${xmlEsc(ln)}</w:t></w:r>`;
    }).join("");

    return `<w:p><w:pPr>${spacing}${align}${keepNext}</w:pPr>${runs}</w:p>`;
  }

  function wCell(text, opts) {
    const o = opts || {};
    const span = o.colSpan && o.colSpan > 1 ? `<w:gridSpan w:val="${o.colSpan}"/>` : "";
    let vMerge = "";
    if (o.vMerge === "restart") vMerge = `<w:vMerge w:val="restart"/>`;
    else if (o.vMerge === "continue") vMerge = `<w:vMerge/>`;

    const fill = o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : "";
    const vAlign = `<w:vAlign w:val="${o.vAlign || "center"}"/>`;
    const widthXml = o.widthDxa ? `<w:tcW w:w="${o.widthDxa}" w:type="dxa"/>` : "";
    const content = o.rawParagraphs
      ? o.rawParagraphs
      : wParagraph(text, {
        bold: o.bold,
        italic: o.italic,
        size: o.size || 18, // 9pt for wide tables
        align: o.align || "left",
        color: o.color,
        before: 10,
        after: 10
      });

    return `<w:tc><w:tcPr>${widthXml}${span}${vMerge}${fill}${vAlign}</w:tcPr>${content}</w:tc>`;
  }

  function wTable(rows, opts) {
    const o = opts || {};
    const headerCount = o.headerRows || 0;
    const bordersXml = o.noBorders
      ? `<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`
      : `<w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="475569"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>
        </w:tblBorders>`;

    const cellMar = `<w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar>`;
    const tblPr = `<w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblLayout w:type="autofit"/>${bordersXml}${cellMar}</w:tblPr>`;

    const colWidths = Array.isArray(o.colWidths) ? o.colWidths : [];
    const tblGrid = colWidths.length > 0
      ? `<w:tblGrid>${colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`
      : "";

    const rowsXml = rows.map((cells, rIdx) => {
      const isHeader = rIdx < headerCount;
      const trPr = `<w:trPr>${isHeader ? "<w:tblHeader/>" : ""}<w:cantSplit/></w:trPr>`;
      return `<w:tr>${trPr}${cells.join("")}</w:tr>`;
    }).join("");

    return `<w:tbl>${tblPr}${tblGrid}${rowsXml}</w:tbl>`;
  }

  function buildAdminHeaderXml(unitTitle, subTitle) {
    return wTable([
      [
        wCell("", {
          rawParagraphs:
            wParagraph(unitTitle || "ĐƠN VỊ: TRUNG ĐOÀN 101", { bold: true, size: 22, align: "center", after: 20 }) +
            wParagraph(subTitle || "BAN HẬU CẦN - KỸ THUẬT / QUÂN NHU", { bold: true, size: 20, align: "center", after: 0 })
        }),
        wCell("", {
          rawParagraphs:
            wParagraph("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true, size: 22, align: "center", after: 20 }) +
            wParagraph("Độc lập - Tự do - Hạnh phúc", { bold: true, italic: true, size: 21, align: "center", after: 0 })
        })
      ]
    ], { noBorders: true, colWidths: [7600, 7800] });
  }

  function buildSignatureBlockXml(dateStr) {
    const dParts = String(dateStr || new Date().toISOString().slice(0, 10)).split("-");
    const dateLine = dParts.length === 3
      ? `Ngày ${dParts[2]} tháng ${dParts[1]} năm ${dParts[0]}`
      : "Ngày ...... tháng ...... năm 20......";

    return (
      wParagraph("", { after: 80 }) +
      wTable([
        [
          wCell("", { rawParagraphs: wParagraph("", { size: 20 }) }),
          wCell("", { rawParagraphs: wParagraph("", { size: 20 }) }),
          wCell("", { rawParagraphs: wParagraph(dateLine, { italic: true, size: 20, align: "center", after: 40 }) })
        ],
        [
          wCell("", {
            rawParagraphs:
              wParagraph("TRỢ LÝ QUÂN NHU", { bold: true, size: 21, align: "center", keepNext: true, after: 20 }) +
              wParagraph("(Ký, ghi rõ họ tên)", { italic: true, size: 19, align: "center", after: 700 })
          }),
          wCell("", {
            rawParagraphs:
              wParagraph("CHỦ NHIỆM HẬU CẦN", { bold: true, size: 21, align: "center", keepNext: true, after: 20 }) +
              wParagraph("(Ký, ghi rõ họ tên)", { italic: true, size: 19, align: "center", after: 700 })
          }),
          wCell("", {
            rawParagraphs:
              wParagraph("CHỈ HUY ĐƠN VỊ", { bold: true, size: 21, align: "center", keepNext: true, after: 20 }) +
              wParagraph("(Ký tên, đóng dấu)", { italic: true, size: 19, align: "center", after: 700 })
          })
        ]
      ], { noBorders: true, colWidths: [5100, 5100, 5200] })
    );
  }

  function buildDocxBlob(bodyXml) {
    const buildZip = global.QTExcel && global.QTExcel.buildZip;
    if (!buildZip) throw new Error("Thiếu module đóng gói ZIP (QTExcel.buildZip).");

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
      <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const zipBlob = buildZip([
      { name: "[Content_Types].xml", data: contentTypesXml },
      { name: "_rels/.rels", data: rootRelsXml },
      { name: "word/_rels/document.xml.rels", data: docRelsXml },
      { name: "word/styles.xml", data: stylesXml },
      { name: "word/document.xml", data: documentXml }
    ]);

    return new Blob([zipBlob], {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    });
  }

  // =========================================================================
  // MẪU WORD 1: DANH SÁCH CẤP PHÁT, THU HỒI QUÂN TRANG & TỔNG HỢP CỠ SỐ
  // =========================================================================

  function exportDistributionBatchToDocx(batch, model, metaInfo) {
    const info = metaInfo || {};
    const issueItems = model.issueItems || [];
    const recoverItems = model.recoverItems || [];
    const totalItemCols = issueItems.length + recoverItems.length;
    const hasGroups = Boolean(model.hasAllocationGroups);
    const fullCols = 9 + (hasGroups ? 1 : 0) + totalItemCols;

    const buildHeaderRows = () => {
      const r1 = [
        wCell("TT", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }),
        wCell("HỌ VÀ TÊN", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }),
        wCell("Nhập ngũ", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }),
        wCell("Cấp bậc", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }),
        wCell("CỠ SỐ", { bold: true, align: "center", fill: "EDF2EE", colSpan: 3, size: 17 })
      ];
      if (totalItemCols > 0) {
        r1.push(wCell("MẶT HÀNG CẤP PHÁT, THU HỒI", { bold: true, align: "center", fill: "EDF2EE", colSpan: totalItemCols, size: 17 }));
      }
      if (hasGroups) {
        r1.push(wCell("Tổ hợp cấp phát", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }));
      }
      r1.push(wCell("Ký nhận", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }));
      r1.push(wCell("Ghi chú", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 17 }));

      const r2 = [
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "restart", fill: "EDF2EE", colSpan: 3 }) // giữ khoảng cỡ số tầng 2
      ];
      if (issueItems.length > 0) {
        r2.push(wCell("CẤP PHÁT", { bold: true, align: "center", fill: "D8EFE2", color: "14432D", colSpan: issueItems.length, size: 17 }));
      }
      if (recoverItems.length > 0) {
        r2.push(wCell("THU HỒI", { bold: true, align: "center", fill: "FDE6D8", color: "9A3412", colSpan: recoverItems.length, size: 17 }));
      }
      if (hasGroups) {
        r2.push(wCell("", { vMerge: "continue", fill: "EDF2EE" }));
      }
      r2.push(wCell("", { vMerge: "continue", fill: "EDF2EE" }));
      r2.push(wCell("", { vMerge: "continue", fill: "EDF2EE" }));

      const r3 = [
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("Q.Phục", { bold: true, align: "center", fill: "EDF2EE", size: 16 }),
        wCell("Giày", { bold: true, align: "center", fill: "EDF2EE", size: 16 }),
        wCell("Mũ", { bold: true, align: "center", fill: "EDF2EE", size: 16 }),
        ...issueItems.map((it) => {
          const rm = model.itemRatioMap && model.itemRatioMap[it.id];
          const grpList = (model.itemGroupMap && model.itemGroupMap[it.id]) || [];
          const ratioTxt = rm && rm.minRatio < 100 ? `\n[TL ${rm.ratioLabel}: ${rm.receivedCount}/${rm.eligibleCount} QN]` : "";
          const grpTxt = grpList.length > 0 ? `\n[${grpList.map((g) => g.optionName).join(", ")}]` : "";
          return wCell(`${it.name}\n(${it.unitOfMeasure})${ratioTxt}${grpTxt}`, { bold: true, align: "center", fill: "F0F9F3", size: 15 });
        }),
        ...recoverItems.map((it) => wCell(`${it.name}\n(${it.unitOfMeasure})`, { bold: true, align: "center", fill: "FFF7ED", size: 15 })),
        ...(hasGroups ? [wCell("", { vMerge: "continue", fill: "EDF2EE" })] : []),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" })
      ];
      return [r1, r2, r3];
    };

    const tableRows = [...buildHeaderRows()];
    model.renderRows.forEach((row) => {
      if (row.kind === "unit-header") {
        const u = row.unit;
        tableRows.push([
          wCell(`ĐƠN VỊ: ${u ? u.name : "Khác"} (${u ? u.code : ""}) - ${row.count} quân nhân`, {
            bold: true, fill: "EEF4EF", color: "14432D", colSpan: fullCols, size: 18
          })
        ]);
      } else if (row.kind === "page-subtotal" || row.kind === "carry-forward" || row.kind === "brought-forward" || row.kind === "grand-total") {
        const fill = row.kind === "grand-total" ? "DCFCE7" : (row.kind === "carry-forward" ? "FFFBEB" : "F8FAF8");
        tableRows.push([
          wCell(row.label, { bold: true, align: "right", fill, colSpan: 7, size: 17 }),
          ...issueItems.map((it) => wCell(row.issue[it.id] || 0, { bold: true, align: "right", fill, size: 17 })),
          ...recoverItems.map((it) => wCell(row.recover[it.id] || 0, { bold: true, align: "right", fill, size: 17 })),
          ...(hasGroups ? [wCell("", { fill })] : []),
          wCell("", { fill }),
          wCell("", { fill })
        ]);
      } else {
        const p = row.person;
        tableRows.push([
          wCell(row.tt, { align: "center", size: 17 }),
          wCell(p.fullName, { bold: true, size: 17 }),
          wCell(p.enlistYear || "", { align: "center", size: 17 }),
          wCell(p.rank, { align: "center", size: 17 }),
          wCell(p.uniformSize || "", { align: "center", size: 17 }),
          wCell(p.shoeSize || "", { align: "center", size: 17 }),
          wCell(p.hatSize || "", { align: "center", size: 17 }),
          ...issueItems.map((it) => wCell((Number(row.issue[it.id]) || 0) || "", { align: "right", size: 17 })),
          ...recoverItems.map((it) => wCell((Number(row.recover[it.id]) || 0) || "", { align: "right", size: 17 })),
          ...(hasGroups ? [wCell(row.groupSummaryText || "—", { align: "center", size: 16 })] : []),
          wCell("", { size: 17 }),
          wCell(row.note || "", { size: 16 })
        ]);
      }
    });

    // Size summary table (render active non-zero size columns or full grouped)
    const UNIFORM_COLS = ["3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "3", "4", "5", "6", "7", "Đo may"];
    const SHOE_COLS = global.QTConstants.SHOE_SIZES;
    const HAT_COLS = global.QTConstants.HAT_SIZES;
    const allSzCols = [...UNIFORM_COLS, ...SHOE_COLS, ...HAT_COLS];

    const szTableRows = [
      [
        wCell("Nhóm", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("Tên quân trang", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("Cỡ Quân phục", { bold: true, align: "center", fill: "EDF2EE", colSpan: UNIFORM_COLS.length, size: 16 }),
        wCell("Cỡ Giày, dép", { bold: true, align: "center", fill: "EDF2EE", colSpan: SHOE_COLS.length, size: 16 }),
        wCell("Cỡ Mũ", { bold: true, align: "center", fill: "EDF2EE", colSpan: HAT_COLS.length, size: 16 }),
        wCell("Cộng", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 })
      ],
      [
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        ...allSzCols.map((sz) => wCell(sz, { bold: true, align: "center", fill: "EDF2EE", size: 14 })),
        wCell("", { vMerge: "continue", fill: "EDF2EE" })
      ]
    ];

    model.sizeGroups.forEach((grp) => {
      grp.rows.forEach((r, idx) => {
        szTableRows.push([
          idx === 0
            ? wCell(grp.label, { bold: true, align: "center", fill: "F4F7F5", vMerge: "restart", size: 16 })
            : wCell("", { vMerge: "continue", fill: "F4F7F5" }),
          wCell(`${r.item.name} (${r.item.unitOfMeasure})`, { size: 15 }),
          ...allSzCols.map((sz) => {
            const v = r.counts[sz] || 0;
            return wCell(v > 0 ? v : "", { align: "center", bold: v > 0, fill: v > 0 ? "F0FDF4" : "", size: 15 });
          }),
          wCell(r.total, { bold: true, align: "right", fill: "DCFCE7", size: 16 })
        ]);
      });
    });

    const bodyXml =
      buildAdminHeaderXml(info.unitTitle, info.subTitle) +
      wParagraph((batch.name || "DANH SÁCH CẤP PHÁT, THU HỒI QUÂN TRANG").toUpperCase(), { bold: true, size: 26, align: "center", before: 120, after: 40 }) +
      wParagraph(`Mã đợt: ${batch.code} · Năm: ${batch.year} · Ngày lập: ${batch.batchDate} · Quân số: ${model.people.length} đồng chí`, { italic: true, size: 20, align: "center", after: 120 }) +
      wTable(tableRows, { headerRows: 3 }) +
      wParagraph("BẢNG TỔNG HỢP CỠ SỐ QUÂN TRANG THỰC CẤP", { bold: true, size: 22, before: 180, after: 60, keepNext: true }) +
      (szTableRows.length > 2 ? wTable(szTableRows, { headerRows: 2 }) : wParagraph("(Chưa có mặt hàng phân cỡ số)", { italic: true, size: 19 })) +
      ((model.noSizeSummary || []).length > 0
        ? wParagraph("Mặt hàng dùng chung (không phân cỡ số): " + model.noSizeSummary.map((x) => `${x.item.name}: ${x.total} ${x.item.unitOfMeasure}`).join("; "), { size: 19, before: 80 })
        : "") +
      buildSignatureBlockXml(batch.batchDate);

    return buildDocxBlob(bodyXml);
  }

  // =========================================================================
  // MẪU WORD 2: BÁO CÁO TỔNG HỢP NHU CẦU QUÂN TRANG & PHỤ LỤC DỰ TOÁN
  // =========================================================================

  function exportBudgetReportToDocx(app1, app3, metaInfo) {
    const info = metaInfo || {};
    const yr = app1.year || info.year || 2026;

    // Bảng tóm tắt Phụ lục I
    const p1TableRows = [
      [
        wCell("TT", { bold: true, align: "center", fill: "EDF2EE", size: 18 }),
        wCell("CHỈ TIÊU QUÂN SỐ, BẾP ĂN", { bold: true, align: "center", fill: "EDF2EE", size: 18 }),
        wCell("Tự động (CSDL)", { bold: true, align: "center", fill: "EDF2EE", size: 18 }),
        wCell("Điều chỉnh (+/-)", { bold: true, align: "center", fill: "EDF2EE", size: 18 }),
        wCell("Tổng dự toán", { bold: true, align: "center", fill: "EDF2EE", size: 18 }),
        wCell("Ghi chú", { bold: true, align: "center", fill: "EDF2EE", size: 18 })
      ]
    ];

    const pushSection = (lbl) => {
      p1TableRows.push([wCell(lbl, { bold: true, fill: "DCEBE1", color: "143D29", colSpan: 6, size: 18 })]);
    };
    const pushP1Rows = (rows) => {
      rows.forEach((r) => {
        const fill = r.level === 0 ? "F2F7F4" : (r.isGroupHeader ? "F8FAF9" : "");
        const bold = r.level === 0 || r.isGroupHeader;
        p1TableRows.push([
          wCell(r.tt, { align: "center", bold, fill, size: 17 }),
          wCell((r.level === 2 ? "   " : "") + r.label, { bold, fill, size: 17 }),
          wCell(r.autoCount, { align: "center", bold, fill, size: 17 }),
          wCell(r.adj || 0, { align: "center", bold, fill, size: 17 }),
          wCell(r.finalCount, { align: "center", bold: true, fill, size: 17 }),
          wCell(r.note || "", { fill, size: 17 })
        ]);
      });
    };

    pushSection(`I. QUÂN SỐ CÓ 1-1-${yr}`);
    pushP1Rows(app1.section1.rows);
    p1TableRows.push([
      wCell(`TỔNG QUÂN SỐ CÓ 1-1-${yr} (I)`, { bold: true, align: "right", fill: "DCFCE7", colSpan: 2, size: 18 }),
      wCell(app1.section1.totalAuto, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell(app1.section1.totalAdj, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell(app1.section1.totalFinal, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell("", { fill: "DCFCE7" })
    ]);

    pushSection("TRONG ĐÓ: PH/CCĐ LẦN ĐẦU & VÙNG RÉT");
    pushP1Rows(app1.detailRows);

    pushSection(`II. QUÂN SỐ TĂNG TRONG NĂM ${yr}`);
    pushP1Rows(app1.increase.rows);
    p1TableRows.push([
      wCell("CỘNG QUÂN SỐ TĂNG (II)", { bold: true, align: "right", fill: "F8FAF8", colSpan: 2, size: 18 }),
      wCell(app1.increase.totalAuto, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell(app1.increase.totalAdj, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell(app1.increase.totalFinal, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell("", { fill: "F8FAF8" })
    ]);

    pushSection(`III. QUÂN SỐ GIẢM TRONG NĂM ${yr}`);
    pushP1Rows(app1.decrease.rows);
    p1TableRows.push([
      wCell("CỘNG QUÂN SỐ GIẢM (III)", { bold: true, align: "right", fill: "F8FAF8", colSpan: 2, size: 18 }),
      wCell(app1.decrease.totalAuto, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell(app1.decrease.totalAdj, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell(app1.decrease.totalFinal, { bold: true, align: "center", fill: "F8FAF8", size: 18 }),
      wCell("", { fill: "F8FAF8" })
    ]);
    p1TableRows.push([
      wCell("QUÂN SỐ CUỐI KỲ DỰ TOÁN (I + II - III)", { bold: true, align: "right", fill: "DCFCE7", colSpan: 2, size: 18 }),
      wCell(app1.endStrength.auto, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell(app1.endStrength.final - app1.endStrength.auto, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell(app1.endStrength.final, { bold: true, align: "center", fill: "DCFCE7", size: 18 }),
      wCell("", { fill: "DCFCE7" })
    ]);

    let specialXml = "";
    if ((app1.specialRows || []).length > 0) {
      const spRows = [
        [
          wCell("TT", { bold: true, align: "center", fill: "EDF2EE", size: 17 }),
          wCell("Nhóm", { bold: true, align: "center", fill: "EDF2EE", size: 17 }),
          wCell("Tên chỉ tiêu đặc thù / Bếp ăn", { bold: true, align: "center", fill: "EDF2EE", size: 17 }),
          wCell("Số lượng", { bold: true, align: "center", fill: "EDF2EE", size: 17 }),
          wCell("ĐVT", { bold: true, align: "center", fill: "EDF2EE", size: 17 }),
          wCell("Ghi chú", { bold: true, align: "center", fill: "EDF2EE", size: 17 })
        ]
      ];
      app1.specialRows.forEach((sp, i) => {
        spRows.push([
          wCell(i + 1, { align: "center", size: 17 }),
          wCell(sp.group, { size: 17 }),
          wCell(sp.name, { bold: true, size: 17 }),
          wCell(fmtNum(sp.quantity), { align: "right", bold: true, size: 17 }),
          wCell(sp.uom || "", { align: "center", size: 17 }),
          wCell(sp.note || "", { size: 17 })
        ]);
      });
      specialXml =
        wParagraph("IV. YẾU TỐ BẾP ĂN & CHỈ TIÊU ĐẶC THÙ", { bold: true, size: 21, before: 140, after: 50, keepNext: true }) +
        wTable(spRows, { headerRows: 1 });
    }

    // Phần II: Phụ lục III (2-tier header repeating via <w:tblHeader/>)
    const p3TableRows = [
      [
        wCell("TT", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("MẶT HÀNG", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("ĐVT", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("Hình thức", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("Tỷ lệ BĐ (%)", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("QS BĐQT", { bold: true, align: "center", fill: "E0F2FE", colSpan: 2, size: 16 }),
        wCell("Phân bổ Cỡ số tóm tắt", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("NHU CẦU", { bold: true, align: "center", fill: "DCFCE7", colSpan: 6, size: 16 }),
        wCell("Tồn kho", { bold: true, align: "center", fill: "FEF3C7", vMerge: "restart", size: 16 }),
        wCell("ĐỀ NGHỊ BẢO ĐẢM", { bold: true, align: "center", fill: "E0E7FF", colSpan: 2, size: 16 }),
        wCell("Giá KH\n(1.000đ)", { bold: true, align: "center", fill: "EDF2EE", vMerge: "restart", size: 16 }),
        wCell("THÀNH TIỀN (1.000đ)", { bold: true, align: "center", fill: "F3E8FF", colSpan: 3, size: 16 })
      ],
      [
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("QL TB", { bold: true, align: "center", fill: "E0F2FE", size: 15 }),
        wCell("BĐ QT", { bold: true, align: "center", fill: "E0F2FE", size: 15 }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("Cộng", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("SQ/QNCN", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("HSQ-CS", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("CNVQP", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("Nam", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("Nữ", { bold: true, align: "center", fill: "DCFCE7", size: 15 }),
        wCell("", { vMerge: "continue", fill: "FEF3C7" }),
        wCell("Hiện vật", { bold: true, align: "center", fill: "E0E7FF", size: 15 }),
        wCell("Tiền/TTV", { bold: true, align: "center", fill: "E0E7FF", size: 15 }),
        wCell("", { vMerge: "continue", fill: "EDF2EE" }),
        wCell("Nhu cầu", { bold: true, align: "center", fill: "F3E8FF", size: 15 }),
        wCell("Hiện vật", { bold: true, align: "center", fill: "F3E8FF", size: 15 }),
        wCell("Cộng ĐN", { bold: true, align: "center", fill: "F3E8FF", size: 15 })
      ]
    ];

    app3.rows.forEach((r, idx) => {
      const szSummary = Object.entries(r.sizeCounts || {})
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${k}:${v}`)
        .join(", ");

      p3TableRows.push([
        wCell(idx + 1, { align: "center", size: 16 }),
        wCell(`${r.item.name}`, { bold: true, size: 16 }),
        wCell(r.item.unitOfMeasure, { align: "center", size: 16 }),
        wCell(r.targetLabel && r.targetLabel !== "Tổng hợp" ? `${r.formLabel} (${r.targetLabel})` : r.formLabel, { align: "center", size: 15 }),
        wCell(r.ratioLabel || "100%", { align: "center", bold: (r.ratioNumeric || 100) < 100, size: 15 }),
        wCell(r.qlNotified, { align: "center", size: 16 }),
        wCell(r.qtAssured, { align: "center", bold: true, size: 16 }),
        wCell(szSummary || "—", { size: 15 }),
        wCell(fmtNum(r.demandTotal), { align: "right", bold: true, fill: "F0FDF4", size: 16 }),
        wCell(r.demandSqQncn || "", { align: "right", size: 15 }),
        wCell(r.demandHsqCs || "", { align: "right", size: 15 }),
        wCell(r.demandCnvqp || "", { align: "right", size: 15 }),
        wCell(r.demandNam || "", { align: "right", size: 15 }),
        wCell(r.demandNu || "", { align: "right", size: 15 }),
        wCell(fmtNum(r.stockQty || 0), { align: "right", size: 16 }),
        wCell(fmtNum(r.inKindQty), { align: "right", bold: true, size: 16 }),
        wCell(fmtNum(r.cashQty || 0), { align: "right", size: 16 }),
        wCell(fmtNum(r.unitPriceThousand, 2), { align: "right", size: 15 }),
        wCell(fmtNum(r.amountDemand, 2), { align: "right", size: 15 }),
        wCell(fmtNum(r.amountInKind, 2), { align: "right", size: 15 }),
        wCell(fmtNum(r.amountProposed, 2), { align: "right", bold: true, fill: "FAF5FF", size: 16 })
      ]);
    });

    const t = app3.totals;
    p3TableRows.push([
      wCell("TỔNG CỘNG", { bold: true, align: "right", fill: "DCFCE7", colSpan: 5, size: 16 }),
      wCell(fmtNum(t.qlNotified), { bold: true, align: "center", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.qtAssured), { bold: true, align: "center", fill: "DCFCE7", size: 16 }),
      wCell("", { fill: "DCFCE7" }),
      wCell(fmtNum(t.demandTotal), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.demandSqQncn), { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.demandHsqCs), { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.demandCnvqp), { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.demandNam), { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.demandNu), { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.stockQty), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.inKindQty), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.cashQty), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell("—", { bold: true, align: "right", fill: "DCFCE7", size: 15 }),
      wCell(fmtNum(t.amountDemand, 2), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.amountInKind, 2), { bold: true, align: "right", fill: "DCFCE7", size: 16 }),
      wCell(fmtNum(t.amountProposed, 2), { bold: true, align: "right", fill: "DCFCE7", size: 16 })
    ]);

    const bodyXml =
      buildAdminHeaderXml(info.unitTitle, info.subTitle) +
      wParagraph(`BÁO CÁO TỔNG HỢP DỰ TOÁN & NHU CẦU QUÂN TRANG NĂM ${yr}`, { bold: true, size: 26, align: "center", before: 120, after: 30 }) +
      wParagraph(`Phạm vi: ${info.unitName || "Toàn đơn vị"} · Ngày xuất: ${new Date().toISOString().slice(0, 10)}`, { italic: true, size: 20, align: "center", after: 120 }) +
      wParagraph("PHỤ LỤC I: YẾU TỐ QUÂN SỐ, BẾP ĂN", { bold: true, size: 22, after: 60, keepNext: true }) +
      wTable(p1TableRows, { headerRows: 1 }) +
      specialXml +
      `<w:p><w:r><w:br w:type="page"/></w:r></w:p>` +
      wParagraph(`PHỤ LỤC III: NHU CẦU QUÂN TRANG THƯỜNG XUYÊN & CỠ SỐ NĂM ${yr}`, { bold: true, size: 22, after: 30, keepNext: true }) +
      wParagraph("Đơn vị tính tiền: 1.000 đồng", { italic: true, size: 19, after: 60, keepNext: true }) +
      wTable(p3TableRows, { headerRows: 2 }) +
      buildSignatureBlockXml(new Date().toISOString().slice(0, 10));

    return buildDocxBlob(bodyXml);
  }

  global.QTDocx = {
    exportDistributionBatchToDocx,
    exportBudgetReportToDocx
  };
})(window);
