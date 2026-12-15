(function (global) {
  "use strict";

  const C = global.QTConstants;

  const UNIFORM_COLS = C.BUDGET_UNIFORM_SIZES || ["3", "4", "5", "3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "6", "7", "Đo may"];
  const SHOE_COLS = C.SHOE_SIZES || ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44"];
  const HAT_COLS = C.HAT_SIZES || ["54", "55", "56", "57", "58", "59"];

  const viewState = {
    subTab: "appendix1", // "appendix1" | "appendix3"
    year: 2026,
    unitId: "ALL",
    includeSubUnits: true,
    app3: {
      rowMode: "grouped", // "grouped" | "split"
      classification: "ALL", // "ALL" | "Đo may" | "Hàng loạt" | "Dùng chung"
      targetGroup: "ALL", // "ALL" | "SQ_QNCN" | "HSQ_CS" | "CNVQP"
      gender: "ALL", // "ALL" | "Nam" | "Nữ"
      sizeView: "all", // "all" | "uniform" | "shoe" | "hat" | "compact"
      includeDischarged: false,
      search: ""
    }
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function roundQty(v) {
    return Math.round((Number(v) || 0) * 10000) / 10000;
  }

  function roundMoney(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  function fmtNum(n, digits) {
    const val = roundQty(n);
    if (val === 0) return "0";
    return val.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: digits !== undefined ? digits : 2
    });
  }

  function fmtThousand(val) {
    const num = roundMoney(val);
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  function getAvailableYears(snap) {
    const yrs = new Set([2025, 2026, 2027, Number(viewState.year)]);
    (snap.entitlementPackages || []).forEach((p) => yrs.add(Number(p.year)));
    (snap.budgetPlans || []).forEach((b) => yrs.add(Number(b.year)));
    return Array.from(yrs).filter((y) => !Number.isNaN(y)).sort((a, b) => a - b);
  }

  function getScopedPersonnel(snap, unitId, includeSubUnits) {
    if (!unitId || unitId === "ALL") return snap.personnel || [];
    const allowed = includeSubUnits
      ? global.QTDB.getDescendantUnitIds(unitId)
      : new Set([unitId]);
    return (snap.personnel || []).filter((p) => allowed.has(p.unitId));
  }

  function getOrEmptyPlan(year, unitScopeId) {
    const existing = global.QTDB.getBudgetPlan(year, unitScopeId);
    if (existing) return existing;
    return {
      id: `budget_${year}_${unitScopeId}`,
      year: Number(year),
      unitScopeId: unitScopeId || "ALL",
      appendix1Adj: {},
      appendix1Notes: {},
      specialRows: [],
      appendix3Overrides: {}
    };
  }

  // =========================================================================
  // PHỤ LỤC I: YẾU TỐ QUÂN SỐ, BẾP ĂN
  // =========================================================================

  const OFFICER_RANKS = [
    { key: "4*", label: "Đại tướng (4*)", group: "Cấp Tướng" },
    { key: "3*", label: "Thượng tướng (3*)", group: "Cấp Tướng" },
    { key: "2*", label: "Trung tướng (2*)", group: "Cấp Tướng" },
    { key: "1*", label: "Thiếu tướng (1*)", group: "Cấp Tướng" },
    { key: "4//", label: "Đại tá (4//)", group: "Cấp Tá" },
    { key: "3//", label: "Thượng tá (3//)", group: "Cấp Tá" },
    { key: "2//", label: "Trung tá (2//)", group: "Cấp Tá" },
    { key: "1//", label: "Thiếu tá (1//)", group: "Cấp Tá" },
    { key: "4/", label: "Đại úy (4/)", group: "Cấp Úy" },
    { key: "3/", label: "Thượng úy (3/)", group: "Cấp Úy" },
    { key: "2/", label: "Trung úy (2/)", group: "Cấp Úy" },
    { key: "1/", label: "Thiếu úy (1/)", group: "Cấp Úy" }
  ];

  const QNCN_RANKS = [
    { key: "4//CN", base: "4//", label: "Đại tá QNCN (4//CN)", group: "Cấp Tá QNCN" },
    { key: "3//CN", base: "3//", label: "Thượng tá QNCN (3//CN)", group: "Cấp Tá QNCN" },
    { key: "2//CN", base: "2//", label: "Trung tá QNCN (2//CN)", group: "Cấp Tá QNCN" },
    { key: "1//CN", base: "1//", label: "Thiếu tá QNCN (1//CN)", group: "Cấp Tá QNCN" },
    { key: "4/CN", base: "4/", label: "Đại úy QNCN (4/CN)", group: "Cấp Úy QNCN" },
    { key: "3/CN", base: "3/", label: "Thượng úy QNCN (3/CN)", group: "Cấp Úy QNCN" },
    { key: "2/CN", base: "2/", label: "Trung úy QNCN (2/CN)", group: "Cấp Úy QNCN" },
    { key: "1/CN", base: "1/", label: "Thiếu úy QNCN (1/CN)", group: "Cấp Úy QNCN" }
  ];

  function isCnvqpVcqp(p) {
    const r = String(p.rank || "").toUpperCase();
    const n = String(p.note || "").toLowerCase();
    return r === "VCQP" || n.includes("vcqp") || n.includes("viên chức");
  }

  function computeAppendix1Model(snap, year, unitScopeId, includeSubUnits, plan) {
    const Y = Number(year);
    const unitsMap = new Map((snap.units || []).map((u) => [u.id, u]));
    const scoped = getScopedPersonnel(snap, unitScopeId, includeSubUnits);
    const adjMap = plan.appendix1Adj || {};
    const notesMap = plan.appendix1Notes || {};

    // Quân số có 1-1-Y: nhập ngũ trước năm Y và không phải diện "Chuyển đến" trong năm Y
    const startStrength = scoped.filter((p) => (Number(p.enlistYear) || 0) < Y && p.status !== "Chuyển đến");
    // Quân số hiện có dùng cho chỉ tiêu "Trong đó" (đang tại ngũ / chuyển đến)
    const activeInYear = scoped.filter((p) => p.status !== "Ra quân/Xuất ngũ");

    const makeRow = (id, tt, label, matchedList, opts) => {
      const options = opts || {};
      const autoCount = matchedList.length;
      const adj = Number(adjMap[id]) || 0;
      return {
        id,
        tt,
        label,
        level: options.level || 1, // 0 = section total, 1 = group, 2 = sub-item
        editable: options.editable !== false,
        autoCount,
        adj,
        finalCount: autoCount + adj,
        note: notesMap[id] !== undefined ? notesMap[id] : (options.defaultNote || ""),
        matched: matchedList
      };
    };

    // --- I. QUÂN SỐ CÓ 1-1-Y ---
    const sqStart = startStrength.filter((p) => p.category === "Sĩ quan chỉ huy");
    const sqRows = [];
    const sqGroupDefs = [
      { key: "sq_tuong", tt: "1.1", label: "Cấp Tướng", groupName: "Cấp Tướng" },
      { key: "sq_ta", tt: "1.2", label: "Cấp Tá", groupName: "Cấp Tá" },
      { key: "sq_uy", tt: "1.3", label: "Cấp Úy", groupName: "Cấp Úy" }
    ];
    sqGroupDefs.forEach((g) => {
      const ranksInGroup = OFFICER_RANKS.filter((r) => r.group === g.groupName);
      const subRows = ranksInGroup.map((r) =>
        makeRow(`sq_${r.key}`, "•", r.label, sqStart.filter((p) => p.rank === r.key), { level: 2 })
      );
      const groupMatched = sqStart.filter((p) => ranksInGroup.some((r) => r.key === p.rank));
      const groupAdjSum = subRows.reduce((s, r) => s + r.adj, 0);
      sqRows.push({
        id: g.key,
        tt: g.tt,
        label: g.label,
        level: 1,
        editable: false,
        autoCount: groupMatched.length,
        adj: groupAdjSum,
        finalCount: groupMatched.length + groupAdjSum,
        note: notesMap[g.key] || "",
        matched: groupMatched,
        isGroupHeader: true
      });
      subRows.forEach((sr) => sqRows.push(sr));
    });
    const sqTotalAuto = sqStart.length;
    const sqTotalAdj = sqRows.filter((r) => r.level === 2).reduce((s, r) => s + r.adj, 0);
    const sqHeaderRow = {
      id: "grp_sq",
      tt: "1",
      label: "Sĩ quan (SQ)",
      level: 0,
      editable: false,
      autoCount: sqTotalAuto,
      adj: sqTotalAdj,
      finalCount: sqTotalAuto + sqTotalAdj,
      note: "",
      matched: sqStart
    };

    // 2. QNCN
    const qncnStart = startStrength.filter((p) => p.category === "QNCN");
    const qncnRows = [];
    const qncnGroupDefs = [
      { key: "qncn_ta", tt: "2.1", label: "QNCN Cấp Tá", groupName: "Cấp Tá QNCN" },
      { key: "qncn_uy", tt: "2.2", label: "QNCN Cấp Úy", groupName: "Cấp Úy QNCN" }
    ];
    qncnGroupDefs.forEach((g) => {
      const ranksInGroup = QNCN_RANKS.filter((r) => r.group === g.groupName);
      const subRows = ranksInGroup.map((r) =>
        makeRow(`qncn_${r.key}`, "•", r.label, qncnStart.filter((p) => p.rank === r.key), { level: 2 })
      );
      const groupMatched = qncnStart.filter((p) => ranksInGroup.some((r) => r.key === p.rank));
      const groupAdjSum = subRows.reduce((s, r) => s + r.adj, 0);
      qncnRows.push({
        id: g.key,
        tt: g.tt,
        label: g.label,
        level: 1,
        editable: false,
        autoCount: groupMatched.length,
        adj: groupAdjSum,
        finalCount: groupMatched.length + groupAdjSum,
        note: notesMap[g.key] || "",
        matched: groupMatched,
        isGroupHeader: true
      });
      subRows.forEach((sr) => qncnRows.push(sr));
    });
    const qncnTotalAuto = qncnStart.length;
    const qncnTotalAdj = qncnRows.filter((r) => r.level === 2).reduce((s, r) => s + r.adj, 0);
    const qncnHeaderRow = {
      id: "grp_qncn",
      tt: "2",
      label: "Quân nhân chuyên nghiệp (QNCN)",
      level: 0,
      editable: false,
      autoCount: qncnTotalAuto,
      adj: qncnTotalAdj,
      finalCount: qncnTotalAuto + qncnTotalAdj,
      note: "",
      matched: qncnStart
    };

    // 3. HSQ-BS theo năm nhập ngũ, đợt 1 / đợt 2
    const hsqStart = startStrength.filter((p) => p.category === "HSQ-BS");
    const hsqYearsSet = new Set([Y - 2, Y - 1]);
    hsqStart.forEach((p) => {
      if (p.enlistYear) hsqYearsSet.add(Number(p.enlistYear));
    });
    const hsqYears = Array.from(hsqYearsSet).filter((y) => y < Y).sort((a, b) => a - b);
    const hsqRows = [];
    hsqYears.forEach((ey, yIdx) => {
      const yearLabel = ey === Y - 1 ? `Năm ${ey} (năm thứ 2)` : (ey === Y - 2 ? `Năm ${ey} (chờ xuất ngũ)` : `Năm ${ey}`);
      ["Đợt 1", "Đợt 2"].forEach((batch, bIdx) => {
        const id = `hsq_${ey}_${bIdx + 1}`;
        const matched = hsqStart.filter((p) => Number(p.enlistYear) === ey && (p.enlistBatch || "Đợt 1") === batch);
        hsqRows.push(makeRow(id, `3.${yIdx * 2 + bIdx + 1}`, `HSQ-BS nhập ngũ ${yearLabel} - ${batch}`, matched, { level: 2 }));
      });
    });
    const hsqTotalAdj = hsqRows.reduce((s, r) => s + r.adj, 0);
    const hsqHeaderRow = {
      id: "grp_hsq",
      tt: "3",
      label: "Hạ sĩ quan - Binh sĩ (HSQ-BS có 1-1)",
      level: 0,
      editable: false,
      autoCount: hsqStart.length,
      adj: hsqTotalAdj,
      finalCount: hsqStart.length + hsqTotalAdj,
      note: "",
      matched: hsqStart
    };

    // 4. CNVQP (VCQP, CNQP)
    const cnvqpStart = startStrength.filter((p) => p.category === "CNVQP");
    const vcqpMatched = cnvqpStart.filter((p) => isCnvqpVcqp(p));
    const cnqpMatched = cnvqpStart.filter((p) => !isCnvqpVcqp(p));
    const cnvqpRows = [
      makeRow("cnvqp_vcqp", "4.1", "Viên chức Quốc phòng (VCQP)", vcqpMatched, { level: 2 }),
      makeRow("cnvqp_cnqp", "4.2", "Công nhân Quốc phòng (CNQP)", cnqpMatched, { level: 2 })
    ];
    const cnvqpTotalAdj = cnvqpRows.reduce((s, r) => s + r.adj, 0);
    const cnvqpHeaderRow = {
      id: "grp_cnvqp",
      tt: "4",
      label: "Công nhân & Viên chức Quốc phòng (CNVQP)",
      level: 0,
      editable: false,
      autoCount: cnvqpStart.length,
      adj: cnvqpTotalAdj,
      finalCount: cnvqpStart.length + cnvqpTotalAdj,
      note: "",
      matched: cnvqpStart
    };

    // 5. Học viên đào tạo sĩ quan (năm 1 đến năm 5+)
    const hvStart = startStrength.filter((p) => p.category === "Học viên");
    const hvRows = [1, 2, 3, 4, 5].map((yrIdx) => {
      const matched = hvStart.filter((p) => {
        const sy = Y - (Number(p.enlistYear) || Y) + 1;
        return yrIdx === 5 ? sy >= 5 : sy === yrIdx;
      });
      const lbl = yrIdx === 5 ? "Học viên đào tạo sĩ quan - Năm 5+" : `Học viên đào tạo sĩ quan - Năm ${yrIdx}`;
      return makeRow(`hv_nam_${yrIdx}`, `5.${yrIdx}`, lbl, matched, { level: 2 });
    });
    const hvTotalAdj = hvRows.reduce((s, r) => s + r.adj, 0);
    const hvHeaderRow = {
      id: "grp_hv",
      tt: "5",
      label: "Học viên đào tạo sĩ quan",
      level: 0,
      editable: false,
      autoCount: hvStart.length,
      adj: hvTotalAdj,
      finalCount: hvStart.length + hvTotalAdj,
      note: "",
      matched: hvStart
    };

    const startTotalAuto = startStrength.length;
    const startTotalAdj = sqTotalAdj + qncnTotalAdj + hsqTotalAdj + cnvqpTotalAdj + hvTotalAdj;
    const startTotalFinal = startTotalAuto + startTotalAdj;

    // Matrix 12 rank grades (4*..1/) for Sĩ quan & QNCN
    const rankMatrix = OFFICER_RANKS.map((r) => {
      const sqList = sqStart.filter((p) => p.rank === r.key);
      const qncnList = qncnStart.filter((p) => p.rank === `${r.key}CN`);
      const sqAdjVal = Number(adjMap[`sq_${r.key}`]) || 0;
      const qncnAdjVal = Number(adjMap[`qncn_${r.key}CN`]) || 0;
      return {
        rankKey: r.key,
        label: r.label,
        group: r.group,
        sqCount: sqList.length + sqAdjVal,
        qncnCount: qncnList.length + qncnAdjVal,
        total: sqList.length + sqAdjVal + qncnList.length + qncnAdjVal
      };
    });

    // --- TRONG ĐÓ (PH/CCĐ lần đầu, Vùng rét) ---
    const phCcdMatched = activeInYear.filter((p) => Number(p.firstCommissionYear) === Y);
    const zone1Matched = activeInYear.filter((p) => global.QTRuleEngine.resolvePersonnelClimateZone(p, unitsMap) === "Vùng rét 1");
    const zone2Matched = activeInYear.filter((p) => global.QTRuleEngine.resolvePersonnelClimateZone(p, unitsMap) === "Vùng rét 2");
    const zoneDamMatched = activeInYear.filter((p) => global.QTRuleEngine.resolvePersonnelClimateZone(p, unitsMap) === "Khu rét đậm");
    const zoneOtherMatched = activeInYear.filter((p) => {
      const z = global.QTRuleEngine.resolvePersonnelClimateZone(p, unitsMap);
      return z !== "Vùng rét 1" && z !== "Vùng rét 2" && z !== "Khu rét đậm";
    });

    const detailRows = [
      makeRow("ph_ccd_first", "a", `PH SQ, CCĐ QNCN lần đầu năm ${Y}`, phCcdMatched, { level: 1 }),
      makeRow("zone_ret_1", "b.1", "Quân số đóng quân tại Vùng rét 1", zone1Matched, { level: 1 }),
      makeRow("zone_ret_2", "b.2", "Quân số đóng quân tại Vùng rét 2", zone2Matched, { level: 1 }),
      makeRow("zone_ret_dam", "b.3", "Quân số đóng quân tại Khu rét đậm", zoneDamMatched, { level: 1 }),
      makeRow("zone_other", "b.4", "Quân số các khu vực khác (Phía Bắc / Trung / Nam)", zoneOtherMatched, { level: 1 })
    ];

    // --- II. QUÂN SỐ TĂNG ---
    const incTuyensinh = scoped.filter((p) => p.category === "Học viên" && Number(p.enlistYear) === Y && p.status !== "Chuyển đến");
    const incCsmD1 = scoped.filter((p) => p.category === "HSQ-BS" && Number(p.enlistYear) === Y && (p.enlistBatch || "Đợt 1") === "Đợt 1" && p.status !== "Chuyển đến");
    const incCsmD2 = scoped.filter((p) => p.category === "HSQ-BS" && Number(p.enlistYear) === Y && p.enlistBatch === "Đợt 2" && p.status !== "Chuyển đến");
    const incTransfer = scoped.filter((p) => p.status === "Chuyển đến");
    const incOther = scoped.filter((p) => p.category !== "HSQ-BS" && p.category !== "Học viên" && Number(p.enlistYear) === Y && p.status !== "Chuyển đến");

    const increaseRows = [
      makeRow("inc_tuyensinh", "1", `Tuyển sinh (Học viên nhập học năm ${Y})`, incTuyensinh, { level: 1 }),
      makeRow("inc_csm_d1", "2", `Chiến sĩ mới nhập ngũ Đợt 1 năm ${Y}`, incCsmD1, { level: 1 }),
      makeRow("inc_csm_d2", "3", `Chiến sĩ mới nhập ngũ Đợt 2 năm ${Y}`, incCsmD2, { level: 1 }),
      makeRow("inc_transfer", "4", "Quân nhân chuyển đến từ đơn vị khác", incTransfer, { level: 1 }),
      makeRow("inc_other", "5", "Tăng khác (Tuyển dụng / Bổ sung)", incOther, { level: 1 })
    ];
    const increaseTotalAuto = increaseRows.reduce((s, r) => s + r.autoCount, 0);
    const increaseTotalAdj = increaseRows.reduce((s, r) => s + r.adj, 0);
    const increaseTotalFinal = increaseTotalAuto + increaseTotalAdj;

    // --- III. QUÂN SỐ GIẢM ---
    const decSqQncn = scoped.filter((p) => p.status === "Ra quân/Xuất ngũ" && p.category !== "HSQ-BS");
    const decHsqH1 = scoped.filter((p) => p.status === "Ra quân/Xuất ngũ" && p.category === "HSQ-BS" && (p.enlistBatch || "Đợt 1") === "Đợt 1");
    const decHsqH2 = scoped.filter((p) => p.status === "Ra quân/Xuất ngũ" && p.category === "HSQ-BS" && p.enlistBatch !== "Đợt 1");

    const decreaseRows = [
      makeRow("dec_sq_qncn", "1", "SQ, QNCN, CNVQP ra quân / nghỉ hưu / chuyển đi", decSqQncn, { level: 1 }),
      makeRow("dec_hsq_6t_dau", "2", "HSQ-BS xuất ngũ 6 tháng đầu năm (Đợt 1)", decHsqH1, { level: 1 }),
      makeRow("dec_hsq_6t_cuoi", "3", "HSQ-BS xuất ngũ 6 tháng cuối năm (Đợt 2)", decHsqH2, { level: 1 }),
      makeRow("dec_other", "4", "Giảm khác", [], { level: 1 })
    ];
    const decreaseTotalAuto = decreaseRows.reduce((s, r) => s + r.autoCount, 0);
    const decreaseTotalAdj = decreaseRows.reduce((s, r) => s + r.adj, 0);
    const decreaseTotalFinal = decreaseTotalAuto + decreaseTotalAdj;

    const endTotalAuto = startTotalAuto + increaseTotalAuto - decreaseTotalAuto;
    const endTotalFinal = startTotalFinal + increaseTotalFinal - decreaseTotalFinal;

    return {
      year: Y,
      scopedCount: scoped.length,
      section1: {
        rows: [
          sqHeaderRow, ...sqRows,
          qncnHeaderRow, ...qncnRows,
          hsqHeaderRow, ...hsqRows,
          cnvqpHeaderRow, ...cnvqpRows,
          hvHeaderRow, ...hvRows
        ],
        totalAuto: startTotalAuto,
        totalAdj: startTotalAdj,
        totalFinal: startTotalFinal,
        summaryGroups: {
          sq: sqHeaderRow.finalCount,
          qncn: qncnHeaderRow.finalCount,
          hsq: hsqHeaderRow.finalCount,
          cnvqp: cnvqpHeaderRow.finalCount,
          hv: hvHeaderRow.finalCount
        }
      },
      rankMatrix,
      detailRows,
      increase: {
        rows: increaseRows,
        totalAuto: increaseTotalAuto,
        totalAdj: increaseTotalAdj,
        totalFinal: increaseTotalFinal
      },
      decrease: {
        rows: decreaseRows,
        totalAuto: decreaseTotalAuto,
        totalAdj: decreaseTotalAdj,
        totalFinal: decreaseTotalFinal
      },
      endStrength: {
        auto: endTotalAuto,
        final: endTotalFinal
      },
      specialRows: Array.isArray(plan.specialRows) ? plan.specialRows : []
    };
  }

  function renderAppendix1(host, snap, plan) {
    const model = computeAppendix1Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, plan);

    const renderStandardRow = (r) => {
      const trCls = r.level === 0 ? "app1-grp-row" : (r.isGroupHeader ? "app1-subgrp-row" : "");
      const padLeft = r.level === 2 ? "padding-left:28px;" : (r.level === 1 ? "padding-left:14px;" : "");
      const autoCell = r.autoCount > 0
        ? `<button type="button" class="link-count-btn" data-drill-id="${esc(r.id)}" title="Xem danh sách quân nhân">${r.autoCount}</button>`
        : `<span class="text-muted">0</span>`;

      const adjCell = r.editable
        ? `<input type="number" step="1" class="cell-num-input app1-adj-input ${r.adj !== 0 ? "nonzero" : ""}" data-row-id="${esc(r.id)}" value="${r.adj === 0 ? "" : r.adj}" placeholder="0" />`
        : `<span class="hint-text">${r.adj !== 0 ? (r.adj > 0 ? `+${r.adj}` : r.adj) : "—"}</span>`;

      const noteCell = r.editable
        ? `<input type="text" class="cell-text-input app1-note-input" data-row-id="${esc(r.id)}" value="${esc(r.note)}" placeholder="Ghi chú..." />`
        : `<span class="hint-text">${esc(r.note)}</span>`;

      return `
        <tr class="${trCls}">
          <td class="text-center font-mono">${esc(r.tt)}</td>
          <td style="${padLeft}">${r.level === 0 || r.isGroupHeader ? `<strong>${esc(r.label)}</strong>` : esc(r.label)}</td>
          <td class="text-center">${autoCell}</td>
          <td class="text-center">${adjCell}</td>
          <td class="text-center"><strong>${r.finalCount}</strong></td>
          <td>${noteCell}</td>
        </tr>
      `;
    };

    const matrixRowsHtml = model.rankMatrix.map((m) => `
      <tr>
        <td>${esc(m.label)}</td>
        <td class="text-center">${m.sqCount || "—"}</td>
        <td class="text-center">${m.qncnCount || "—"}</td>
        <td class="text-center"><strong>${m.total || "—"}</strong></td>
      </tr>
    `).join("");

    const matrixTotals = model.rankMatrix.reduce(
      (acc, m) => ({
        sq: acc.sq + m.sqCount,
        qncn: acc.qncn + m.qncnCount,
        total: acc.total + m.total
      }),
      { sq: 0, qncn: 0, total: 0 }
    );

    const specialRowsHtml = model.specialRows.map((sp, idx) => `
      <tr>
        <td class="text-center font-mono">${idx + 1}</td>
        <td><span class="badge badge-neutral">${esc(sp.group || "Đặc thù")}</span></td>
        <td><strong>${esc(sp.name)}</strong></td>
        <td class="text-center"><strong>${fmtNum(sp.quantity)}</strong></td>
        <td class="text-center">${esc(sp.uom || "Người")}</td>
        <td>${esc(sp.note || "")}</td>
        <td class="td-actions no-print">
          <button type="button" class="btn btn-outline btn-sm" data-edit-sp="${esc(sp.id)}">Sửa</button>
          <button type="button" class="btn btn-soft-danger btn-sm" data-del-sp="${esc(sp.id)}">Xóa</button>
        </td>
      </tr>
    `).join("");

    host.innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-label">Quân số có 1-1-${model.year}</div>
          <div class="stat-value">${model.section1.totalFinal}</div>
          <div class="stat-meta">SQ: ${model.section1.summaryGroups.sq} · QNCN: ${model.section1.summaryGroups.qncn} · HSQ-BS: ${model.section1.summaryGroups.hsq} · CNVQP: ${model.section1.summaryGroups.cnvqp} · HV: ${model.section1.summaryGroups.hv}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Quân số Tăng năm ${model.year}</div>
          <div class="stat-value" style="color:var(--success);">+${model.increase.totalFinal}</div>
          <div class="stat-meta">Chiến sĩ mới, tuyển sinh, chuyển đến</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Quân số Giảm năm ${model.year}</div>
          <div class="stat-value" style="color:var(--danger);">-${model.decrease.totalFinal}</div>
          <div class="stat-meta">Ra quân, xuất ngũ 6 tháng đầu/cuối năm</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Quân số cuối kỳ dự toán</div>
          <div class="stat-value">${model.endStrength.final}</div>
          <div class="stat-meta">Công thức: Có 1-1 + Tăng - Giảm (${model.specialRows.length} chỉ tiêu đặc thù/bếp ăn)</div>
        </div>
      </div>

      <div class="sheet-header-block">
        <div class="sheet-header-left">
          <div><strong>PHỤ LỤC I</strong></div>
          <div>DỰ TOÁN NGÂN SÁCH QUÂN TRANG</div>
        </div>
        <div class="sheet-header-center">
          <h2>YẾU TỐ QUÂN SỐ, BẾP ĂN NĂM ${model.year}</h2>
          <div class="sheet-meta">
            Tổng hợp tự động từ CSDL Quân nhân · Bấm vào số màu xanh ở cột "Tự động" để kiểm tra danh sách cá nhân
          </div>
        </div>
      </div>

      <div class="budget-app1-grid">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">I, II, III. Tổng hợp Quân số theo Chỉ tiêu chuẩn</h2>
            <span class="hint-text">Có thể nhập thêm điều chỉnh ở cột "Điều chỉnh (+/-)"</span>
          </div>
          <div class="table-wrap">
            <table class="budget-table">
              <thead>
                <tr>
                  <th class="text-center" style="width:52px;">TT</th>
                  <th>CHỈ TIÊU QUÂN SỐ</th>
                  <th class="text-center" style="width:95px;">Tự động<br/>(CSDL)</th>
                  <th class="text-center" style="width:105px;">Điều chỉnh<br/>bổ sung (+/-)</th>
                  <th class="text-center" style="width:95px;">Tổng<br/>dự toán</th>
                  <th style="min-width:170px;">Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                <tr class="budget-section-row">
                  <td colspan="6"><strong>I. QUÂN SỐ CÓ 1-1-${model.year}</strong></td>
                </tr>
                ${model.section1.rows.map(renderStandardRow).join("")}
                <tr class="dist-grand-row">
                  <td colspan="2" class="text-right"><strong>TỔNG QUÂN SỐ CÓ 1-1-${model.year} (I)</strong></td>
                  <td class="text-center"><strong>${model.section1.totalAuto}</strong></td>
                  <td class="text-center"><strong>${model.section1.totalAdj >= 0 && model.section1.totalAdj !== 0 ? "+" + model.section1.totalAdj : model.section1.totalAdj}</strong></td>
                  <td class="text-center"><strong>${model.section1.totalFinal}</strong></td>
                  <td></td>
                </tr>

                <tr class="budget-section-row">
                  <td colspan="6"><strong>TRONG ĐÓ: CHỈ TIÊU CHI TIẾT PHONG HÀM, CHUYỂN CHẾ ĐỘ &amp; VÙNG RÉT</strong></td>
                </tr>
                ${model.detailRows.map(renderStandardRow).join("")}

                <tr class="budget-section-row">
                  <td colspan="6"><strong>II. QUÂN SỐ TĂNG TRONG NĂM ${model.year}</strong></td>
                </tr>
                ${model.increase.rows.map(renderStandardRow).join("")}
                <tr class="dist-subtotal-row">
                  <td colspan="2" class="text-right"><strong>CỘNG QUÂN SỐ TĂNG (II)</strong></td>
                  <td class="text-center"><strong>${model.increase.totalAuto}</strong></td>
                  <td class="text-center"><strong>${model.increase.totalAdj}</strong></td>
                  <td class="text-center"><strong>${model.increase.totalFinal}</strong></td>
                  <td></td>
                </tr>

                <tr class="budget-section-row">
                  <td colspan="6"><strong>III. QUÂN SỐ GIẢM TRONG NĂM ${model.year}</strong></td>
                </tr>
                ${model.decrease.rows.map(renderStandardRow).join("")}
                <tr class="dist-subtotal-row">
                  <td colspan="2" class="text-right"><strong>CỘNG QUÂN SỐ GIẢM (III)</strong></td>
                  <td class="text-center"><strong>${model.decrease.totalAuto}</strong></td>
                  <td class="text-center"><strong>${model.decrease.totalAdj}</strong></td>
                  <td class="text-center"><strong>${model.decrease.totalFinal}</strong></td>
                  <td></td>
                </tr>

                <tr class="dist-grand-row">
                  <td colspan="2" class="text-right"><strong>QUÂN SỐ CUỐI KỲ DỰ TOÁN (I + II - III)</strong></td>
                  <td class="text-center"><strong>${model.endStrength.auto}</strong></td>
                  <td class="text-center"><strong>${model.endStrength.final - model.endStrength.auto}</strong></td>
                  <td class="text-center"><strong>${model.endStrength.final}</strong></td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Chi tiết Quân hàm (4* → 1/)</h2>
              <span class="badge badge-neutral">SQ &amp; QNCN</span>
            </div>
            <div class="table-wrap">
              <table class="budget-table">
                <thead>
                  <tr>
                    <th>Cấp bậc quân hàm</th>
                    <th class="text-center">Sĩ quan</th>
                    <th class="text-center">QNCN</th>
                    <th class="text-center">Cộng</th>
                  </tr>
                </thead>
                <tbody>
                  ${matrixRowsHtml}
                  <tr class="dist-grand-row">
                    <td><strong>Tổng cộng SQ + QNCN</strong></td>
                    <td class="text-center"><strong>${matrixTotals.sq}</strong></td>
                    <td class="text-center"><strong>${matrixTotals.qncn}</strong></td>
                    <td class="text-center"><strong>${matrixTotals.total}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="card-title">IV. Yếu tố Bếp ăn &amp; Chỉ tiêu đặc thù ngoài danh sách</h2>
              <button type="button" class="btn btn-primary btn-sm no-print" id="btn-add-special-row">+ Thêm chỉ tiêu</button>
            </div>
            <div class="table-wrap">
              <table class="budget-table">
                <thead>
                  <tr>
                    <th class="text-center" style="width:42px;">TT</th>
                    <th>Nhóm</th>
                    <th>Tên chỉ tiêu đặc thù / Bếp ăn</th>
                    <th class="text-center">Số lượng</th>
                    <th class="text-center">ĐVT</th>
                    <th>Ghi chú</th>
                    <th class="text-right no-print">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  ${specialRowsHtml || `<tr><td colspan="7" class="empty-state">Chưa có chỉ tiêu đặc thù nào (VD: Huấn luyện DBĐV, Dã ngoại, Bếp ăn...). Hãy nhấn "+ Thêm chỉ tiêu".</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind drilldown
    host.querySelectorAll("[data-drill-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const allRows = [
          ...model.section1.rows,
          ...model.detailRows,
          ...model.increase.rows,
          ...model.decrease.rows
        ];
        const row = allRows.find((r) => r.id === btn.dataset.drillId);
        if (row) openDrilldownModal(row, snap);
      });
    });

    // Bind inline adjustments & notes
    const saveCurrentApp1 = async () => {
      const nextAdj = Object.assign({}, plan.appendix1Adj || {});
      const nextNotes = Object.assign({}, plan.appendix1Notes || {});
      host.querySelectorAll(".app1-adj-input").forEach((inp) => {
        const val = Number(inp.value);
        if (!Number.isNaN(val) && val !== 0) nextAdj[inp.dataset.rowId] = val;
        else delete nextAdj[inp.dataset.rowId];
      });
      host.querySelectorAll(".app1-note-input").forEach((inp) => {
        const val = inp.value.trim();
        if (val) nextNotes[inp.dataset.rowId] = val;
        else delete nextNotes[inp.dataset.rowId];
      });
      await global.QTDB.saveBudgetPlan({
        year: viewState.year,
        unitScopeId: viewState.unitId,
        appendix1Adj: nextAdj,
        appendix1Notes: nextNotes
      });
    };

    host.querySelectorAll(".app1-adj-input").forEach((inp) => {
      inp.addEventListener("change", async () => {
        await saveCurrentApp1();
        render();
      });
    });

    host.querySelectorAll(".app1-note-input").forEach((inp) => {
      inp.addEventListener("change", async () => {
        await saveCurrentApp1();
        global.QTApp.toast("Đã lưu ghi chú Phụ lục I.");
      });
    });

    // Special rows CRUD
    document.getElementById("btn-add-special-row").addEventListener("click", () => openSpecialRowModal(null, plan));
    host.querySelectorAll("[data-edit-sp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sp = (plan.specialRows || []).find((x) => x.id === btn.dataset.editSp);
        if (sp) openSpecialRowModal(sp, plan);
      });
    });
    host.querySelectorAll("[data-del-sp]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const sp = (plan.specialRows || []).find((x) => x.id === btn.dataset.delSp);
        if (!sp) return;
        const ok = await global.QTApp.confirmDialog("Xóa chỉ tiêu đặc thù?", `Bạn chắc chắn muốn xóa "${sp.name}"?`, true);
        if (!ok) return;
        const nextSpecial = (plan.specialRows || []).filter((x) => x.id !== sp.id);
        await global.QTDB.saveBudgetPlan({
          year: viewState.year,
          unitScopeId: viewState.unitId,
          specialRows: nextSpecial
        });
        global.QTApp.toast("Đã xóa chỉ tiêu đặc thù.");
        render();
      });
    });
  }

  function openDrilldownModal(row, snap) {
    const unitMap = new Map((snap.units || []).map((u) => [u.id, u]));
    const rowsHtml = (row.matched || []).map((p, i) => {
      const u = unitMap.get(p.unitId);
      const cz = global.QTRuleEngine.resolvePersonnelClimateZone(p, unitMap);
      return `
        <tr>
          <td class="text-center">${i + 1}</td>
          <td><strong>${esc(p.fullName)}</strong></td>
          <td class="text-center"><span class="badge badge-neutral">${esc(p.rank)}</span></td>
          <td>${u ? esc(u.name) : "—"}</td>
          <td>${esc(p.category)}</td>
          <td class="text-center">${p.enlistYear} (${esc(p.enlistBatch)})</td>
          <td>${esc(cz)}</td>
          <td>${esc(p.status)}</td>
        </tr>
      `;
    }).join("");

    global.QTApp.openModal({
      title: `Chi tiết quân số: ${row.label} (${row.matched.length} người)`,
      size: "lg",
      hideCancel: true,
      confirmText: "Đóng",
      bodyHtml: `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="text-center">TT</th>
                <th>Họ và tên</th>
                <th class="text-center">Cấp bậc</th>
                <th>Đơn vị</th>
                <th>Đối tượng</th>
                <th class="text-center">Nhập ngũ</th>
                <th>Vùng khí hậu</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `
    });
  }

  function openSpecialRowModal(existing, plan) {
    const isEdit = Boolean(existing);
    const groups = ["Bếp ăn", "Huấn luyện / DBĐV / Dã ngoại", "Quân số tăng đặc thù", "Quân số giảm đặc thù", "Chỉ tiêu khác"];
    const grpOpts = groups.map((g) => `<option value="${esc(g)}" ${existing && existing.group === g ? "selected" : ""}>${esc(g)}</option>`).join("");

    global.QTApp.openModal({
      title: isEdit ? "Chỉnh sửa Chỉ tiêu đặc thù / Bếp ăn" : "Thêm Chỉ tiêu đặc thù / Bếp ăn",
      size: "md",
      confirmText: "Lưu chỉ tiêu",
      bodyHtml: `
        <div class="form-grid">
          <div class="form-field">
            <label>Nhóm chỉ tiêu</label>
            <select id="sp-group" class="select">${grpOpts}</select>
          </div>
          <div class="form-field">
            <label>Đơn vị tính</label>
            <input id="sp-uom" class="input" value="${esc(existing ? existing.uom : "Người")}" placeholder="VD: Người, Bếp, Lượt người..." />
          </div>
          <div class="form-field full">
            <label>Tên chỉ tiêu *</label>
            <input id="sp-name" class="input" value="${esc(existing ? existing.name : "")}" placeholder="VD: Huấn luyện dự bị động viên, Bếp ăn dã ngoại..." />
          </div>
          <div class="form-field">
            <label>Số lượng *</label>
            <input id="sp-qty" type="number" min="0" step="any" class="input" value="${existing ? Number(existing.quantity) : 0}" />
          </div>
          <div class="form-field">
            <label>Ghi chú</label>
            <input id="sp-note" class="input" value="${esc(existing ? existing.note : "")}" placeholder="Mô tả thêm..." />
          </div>
        </div>
      `,
      onConfirm: async () => {
        const group = document.getElementById("sp-group").value;
        const uom = document.getElementById("sp-uom").value.trim() || "Người";
        const name = document.getElementById("sp-name").value.trim();
        const quantity = Number(document.getElementById("sp-qty").value) || 0;
        const note = document.getElementById("sp-note").value.trim();
        if (!name) {
          global.QTApp.toast("Vui lòng nhập tên chỉ tiêu.", "error");
          return;
        }
        const list = Array.isArray(plan.specialRows) ? [...plan.specialRows] : [];
        if (isEdit) {
          const idx = list.findIndex((x) => x.id === existing.id);
          if (idx >= 0) list[idx] = Object.assign({}, list[idx], { group, uom, name, quantity, note });
        } else {
          list.push({ id: global.QTDB.uid("sp"), group, uom, name, quantity, note });
        }
        await global.QTDB.saveBudgetPlan({
          year: viewState.year,
          unitScopeId: viewState.unitId,
          specialRows: list
        });
        global.QTApp.closeModal();
        global.QTApp.toast(isEdit ? "Đã cập nhật chỉ tiêu đặc thù." : "Đã thêm chỉ tiêu đặc thù.");
        render();
      }
    });
  }

  // =========================================================================
  // PHỤ LỤC III: NHU CẦU QUÂN TRANG THƯỜNG XUYÊN & CỠ SỐ
  // =========================================================================

  function mapTargetGroup(category) {
    if (category === "HSQ-BS") return "HSQ_CS";
    if (category === "CNVQP") return "CNVQP";
    return "SQ_QNCN"; // Sĩ quan chỉ huy, QNCN, Học viên
  }

  function mapTargetLabel(tg) {
    if (tg === "HSQ_CS") return "HSQ-CS";
    if (tg === "CNVQP") return "CNVQP";
    return "SQ/QNCN";
  }

  function resolveProcurementForm(item, person) {
    if (item.sizeGroup === "Quân phục" && (item.classification === "Đo may" || person.uniformSize === "Đo may")) {
      return "Đo may";
    }
    if (item.classification === "Đo may") return "Đo may";
    if (item.classification === "Hàng loạt") return "Hàng loạt";
    return "Dùng chung";
  }

  function computeAppendix3Model(snap, year, unitScopeId, includeSubUnits, opts, plan) {
    const Y = Number(year);
    const unitsMap = new Map((snap.units || []).map((u) => [u.id, u]));
    const itemsMap = new Map((snap.items || []).map((i) => [i.id, i]));
    const scoped = getScopedPersonnel(snap, unitScopeId, includeSubUnits);
    const baseEligible = opts.includeDischarged
      ? scoped
      : scoped.filter((p) => p.status !== "Ra quân/Xuất ngũ");
    const eligiblePeople = baseEligible.filter((p) => {
      const tg = mapTargetGroup(p.category);
      if (opts.targetGroup !== "ALL" && tg !== opts.targetGroup) return false;
      if (opts.gender !== "ALL" && p.gender !== opts.gender) return false;
      return true;
    });

    const evalContext = {
      packages: snap.entitlementPackages || [],
      overrides: snap.entitlementOverrides || [],
      itemsMap,
      unitMap: unitsMap,
      allocationMap: global.QTRuleEngine.buildCohortAllocation(eligiblePeople, Y, {
        packages: snap.entitlementPackages || [],
        unitMap: unitsMap,
        includeDischarged: Boolean(opts.includeDischarged)
      }),
      getPriceFn: global.QTDB.getCurrentItemPrice
    };

    const rowMap = new Map();
    const overrides = plan.appendix3Overrides || {};

    eligiblePeople.forEach((p) => {
      const tg = mapTargetGroup(p.category);

      const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, Y, evalContext);
      ev.lines.forEach((line) => {
        if (!line.item || line.finalQty <= 0) return;
        const item = line.item;
        const form = resolveProcurementForm(item, p);

        if (opts.classification !== "ALL" && form !== opts.classification) return;

        const rowKey = opts.rowMode === "split"
          ? `${item.id}__${form}__${tg}__${p.gender}`
          : item.id;

        if (!rowMap.has(rowKey)) {
          rowMap.set(rowKey, {
            rowKey,
            item,
            formLabel: opts.rowMode === "split" ? form : item.classification,
            targetLabel: opts.rowMode === "split" ? `${mapTargetLabel(tg)} (${p.gender})` : "Tổng hợp",
            hasTailorInGroup: false,
            ratioSet: new Set(),
            personSet: new Set(),
            sizeCounts: {},
            demandTotal: 0,
            demandSqQncn: 0,
            demandHsqCs: 0,
            demandCnvqp: 0,
            demandNam: 0,
            demandNu: 0,
            unitPriceThousand: (Number(line.unitPrice) || 0) / 1000
          });
        }

        const row = rowMap.get(rowKey);
        if (form === "Đo may") row.hasTailorInGroup = true;
        (line.ratios || [line.entitlementRatio || 100]).forEach((rt) => row.ratioSet.add(Number(rt) || 100));
        row.personSet.add(p.id);
        row.demandTotal += line.finalQty;
        if (tg === "SQ_QNCN") row.demandSqQncn += line.finalQty;
        else if (tg === "HSQ_CS") row.demandHsqCs += line.finalQty;
        else row.demandCnvqp += line.finalQty;

        if (p.gender === "Nữ") row.demandNu += line.finalQty;
        else row.demandNam += line.finalQty;

        // Phân bổ cỡ số tự động
        let sz = "";
        if (item.sizeGroup === "Quân phục") {
          sz = p.uniformSize || "4b";
        } else if (item.sizeGroup === "Giày dép") {
          sz = String(p.shoeSize || "40");
        } else if (item.sizeGroup === "Mũ") {
          sz = String(p.hatSize || "56");
        }
        if (sz) {
          row.sizeCounts[sz] = (row.sizeCounts[sz] || 0) + line.finalQty;
        }
      });
    });

    const q = (opts.search || "").trim().toLowerCase();
    const rows = Array.from(rowMap.values())
      .filter((r) => {
        if (!q) return true;
        return `${r.item.code} ${r.item.name} ${r.formLabel} ${r.targetLabel}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const cmp = a.item.code.localeCompare(b.item.code, "vi");
        if (cmp !== 0) return cmp;
        return a.rowKey.localeCompare(b.rowKey, "vi");
      })
      .map((r) => {
        const ovr = overrides[r.rowKey] || {};
        const qtAssured = r.personSet.size;
        const qlNotified = ovr.qlNotified !== undefined && ovr.qlNotified !== "" ? Math.max(0, roundQty(ovr.qlNotified)) : qtAssured;
        const demandTotal = roundQty(r.demandTotal);
        const stockQty = Math.max(0, roundQty(ovr.stockQty));
        const rawCash = Math.max(0, roundQty(ovr.cashQty));
        const remainingNeed = Math.max(0, roundQty(demandTotal - stockQty));
        const cashQty = Math.min(rawCash, remainingNeed);
        const inKindQty = Math.max(0, roundQty(remainingNeed - cashQty));

        const pK = r.unitPriceThousand;
        const amountDemand = roundMoney(demandTotal * pK);
        const amountStock = roundMoney(stockQty * pK);
        const amountInKind = roundMoney(inKindQty * pK);
        const amountCash = roundMoney(cashQty * pK);
        const amountProposed = roundMoney((inKindQty + cashQty) * pK);

        const cleanSizeCounts = {};
        Object.entries(r.sizeCounts || {}).forEach(([k, v]) => {
          cleanSizeCounts[k] = roundQty(v);
        });

        const ratiosArr = Array.from(r.ratioSet || []).filter((x) => x > 0).sort((a, b) => a - b);
        const ratioNumeric = ratiosArr.length === 1 ? ratiosArr[0] : (ratiosArr.length > 0 ? Math.min(...ratiosArr) : 100);
        const ratioLabel = ratiosArr.length === 0 ? "100%" : (ratiosArr.length === 1 ? `${ratiosArr[0]}%` : `${ratiosArr.join("/")}%`);

        return Object.assign({}, r, {
          sizeCounts: cleanSizeCounts,
          demandTotal,
          demandSqQncn: roundQty(r.demandSqQncn),
          demandHsqCs: roundQty(r.demandHsqCs),
          demandCnvqp: roundQty(r.demandCnvqp),
          demandNam: roundQty(r.demandNam),
          demandNu: roundQty(r.demandNu),
          qtAssured,
          qlNotified,
          ratioNumeric,
          ratioLabel,
          stockQty,
          cashQty,
          inKindQty,
          amountDemand,
          amountStock,
          amountInKind,
          amountCash,
          amountProposed
        });
      });

    // Tính dòng Tổng cộng tất cả các cột
    const totals = {
      qlNotified: 0,
      qtAssured: 0,
      sizeCounts: {},
      demandTotal: 0,
      demandSqQncn: 0,
      demandHsqCs: 0,
      demandCnvqp: 0,
      demandNam: 0,
      demandNu: 0,
      stockQty: 0,
      inKindQty: 0,
      cashQty: 0,
      amountDemand: 0,
      amountStock: 0,
      amountInKind: 0,
      amountCash: 0,
      amountProposed: 0
    };

    const allSizeCols = [...UNIFORM_COLS, ...SHOE_COLS, ...HAT_COLS];
    allSizeCols.forEach((sz) => { totals.sizeCounts[sz] = 0; });

    rows.forEach((r) => {
      totals.qlNotified = roundQty(totals.qlNotified + r.qlNotified);
      totals.qtAssured = roundQty(totals.qtAssured + r.qtAssured);
      allSizeCols.forEach((sz) => {
        totals.sizeCounts[sz] = roundQty(totals.sizeCounts[sz] + (Number(r.sizeCounts[sz]) || 0));
      });
      totals.demandTotal = roundQty(totals.demandTotal + r.demandTotal);
      totals.demandSqQncn = roundQty(totals.demandSqQncn + r.demandSqQncn);
      totals.demandHsqCs = roundQty(totals.demandHsqCs + r.demandHsqCs);
      totals.demandCnvqp = roundQty(totals.demandCnvqp + r.demandCnvqp);
      totals.demandNam = roundQty(totals.demandNam + r.demandNam);
      totals.demandNu = roundQty(totals.demandNu + r.demandNu);
      totals.stockQty = roundQty(totals.stockQty + r.stockQty);
      totals.inKindQty = roundQty(totals.inKindQty + r.inKindQty);
      totals.cashQty = roundQty(totals.cashQty + r.cashQty);
      totals.amountDemand = roundMoney(totals.amountDemand + r.amountDemand);
      totals.amountStock = roundMoney(totals.amountStock + r.amountStock);
      totals.amountInKind = roundMoney(totals.amountInKind + r.amountInKind);
      totals.amountCash = roundMoney(totals.amountCash + r.amountCash);
      totals.amountProposed = roundMoney(totals.amountProposed + r.amountProposed);
    });

    return {
      year: Y,
      eligibleCount: eligiblePeople.length,
      rows,
      totals
    };
  }

  function renderAppendix3(host, snap, plan) {
    const model = computeAppendix3Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, viewState.app3, plan);

    const showUniform = viewState.app3.sizeView === "all" || viewState.app3.sizeView === "uniform";
    const showShoe = viewState.app3.sizeView === "all" || viewState.app3.sizeView === "shoe";
    const showHat = viewState.app3.sizeView === "all" || viewState.app3.sizeView === "hat";

    const visibleSizeCols = [
      ...(showUniform ? UNIFORM_COLS : []),
      ...(showShoe ? SHOE_COLS : []),
      ...(showHat ? HAT_COLS : [])
    ];

    const sizeGroupHeaders = [
      showUniform ? `<th colspan="${UNIFORM_COLS.length}" class="text-center th-sz-group">Quân phục (${UNIFORM_COLS.length})</th>` : "",
      showShoe ? `<th colspan="${SHOE_COLS.length}" class="text-center th-sz-group">Giày (${SHOE_COLS.length})</th>` : "",
      showHat ? `<th colspan="${HAT_COLS.length}" class="text-center th-sz-group">Mũ (${HAT_COLS.length})</th>` : ""
    ].join("");

    const sizeSubHeaders = visibleSizeCols.map((sz) => `<th class="text-center th-sz">${esc(sz)}</th>`).join("");
    const sizeTotalColspan = visibleSizeCols.length;

    const rowsHtml = model.rows.map((r, idx) => {
      const formBadgeCls = r.formLabel === "Đo may"
        ? "badge-amber"
        : (r.formLabel === "Hàng loạt" ? "badge-blue" : "badge-neutral");

      const sizeCells = visibleSizeCols.map((sz) => {
        const v = Number(r.sizeCounts[sz]) || 0;
        const matchesGroup =
          (r.item.sizeGroup === "Quân phục" && UNIFORM_COLS.includes(sz)) ||
          (r.item.sizeGroup === "Giày dép" && SHOE_COLS.includes(sz)) ||
          (r.item.sizeGroup === "Mũ" && HAT_COLS.includes(sz));
        if (!matchesGroup) return `<td class="text-center sz-na"></td>`;
        return `<td class="text-center ${v > 0 ? "sz-nonzero" : "sz-zero"}">${v > 0 ? v : ""}</td>`;
      }).join("");

      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td class="col-item-stick">
            <div style="font-weight:600;">${esc(r.item.name)}</div>
            <div class="hint-text font-mono">${esc(r.item.code)}${r.hasTailorInGroup && r.formLabel !== "Đo may" ? " · có ĐM" : ""}</div>
          </td>
          <td class="text-center">${esc(r.item.unitOfMeasure)}</td>
          <td class="text-center">
            <span class="badge ${formBadgeCls}">${esc(r.formLabel)}</span>
            ${viewState.app3.rowMode === "split" ? `<div class="hint-text" style="margin-top:2px;">${esc(r.targetLabel)}</div>` : ""}
          </td>
          <td class="text-center">
            <span class="badge ${r.ratioNumeric < 100 ? "badge-amber" : "badge-neutral"}">${esc(r.ratioLabel)}</span>
          </td>
          <td class="col-cell-input">
            <input type="number" min="0" step="any" class="cell-num-input app3-ql-input ${r.qlNotified !== r.qtAssured ? "nonzero" : ""}"
              data-row-key="${esc(r.rowKey)}" value="${r.qlNotified}" title="Quân số quân lực thông báo" />
          </td>
          <td class="text-center"><strong>${r.qtAssured}</strong></td>
          ${sizeCells}
          <td class="text-right th-demand-col"><strong>${fmtNum(r.demandTotal)}</strong></td>
          <td class="text-right">${r.demandSqQncn ? fmtNum(r.demandSqQncn) : ""}</td>
          <td class="text-right">${r.demandHsqCs ? fmtNum(r.demandHsqCs) : ""}</td>
          <td class="text-right">${r.demandCnvqp ? fmtNum(r.demandCnvqp) : ""}</td>
          <td class="text-right">${r.demandNam ? fmtNum(r.demandNam) : ""}</td>
          <td class="text-right">${r.demandNu ? fmtNum(r.demandNu) : ""}</td>
          <td class="col-cell-input">
            <input type="number" min="0" step="any" class="cell-num-input app3-stock-input ${r.stockQty > 0 ? "nonzero" : ""}"
              data-row-key="${esc(r.rowKey)}" value="${r.stockQty === 0 ? "" : r.stockQty}" placeholder="0" />
          </td>
          <td class="text-right th-inkind-col"><strong>${fmtNum(r.inKindQty)}</strong></td>
          <td class="col-cell-input">
            <input type="number" min="0" step="any" class="cell-num-input recover app3-cash-input ${r.cashQty > 0 ? "nonzero" : ""}"
              data-row-key="${esc(r.rowKey)}" value="${r.cashQty === 0 ? "" : r.cashQty}" placeholder="0" />
          </td>
          <td class="text-right font-mono">${fmtThousand(r.unitPriceThousand)}</td>
          <td class="text-right font-mono">${fmtThousand(r.amountDemand)}</td>
          <td class="text-right font-mono">${fmtThousand(r.amountStock)}</td>
          <td class="text-right font-mono th-inkind-col"><strong>${fmtThousand(r.amountInKind)}</strong></td>
          <td class="text-right font-mono">${fmtThousand(r.amountCash)}</td>
          <td class="text-right font-mono th-total-money-col"><strong>${fmtThousand(r.amountProposed)}</strong></td>
        </tr>
      `;
    }).join("");

    const t = model.totals;
    const totalSizeCells = visibleSizeCols.map((sz) => {
      const v = t.sizeCounts[sz] || 0;
      return `<td class="text-center"><strong>${v > 0 ? v : ""}</strong></td>`;
    }).join("");

    host.innerHTML = `
      <div class="stats-grid" style="margin-bottom:16px;">
        <div class="stat-card">
          <div class="stat-label">Mặt hàng có Nhu cầu</div>
          <div class="stat-value">${model.rows.length}</div>
          <div class="stat-meta">Quân số xét bảo đảm: ${model.eligibleCount} quân nhân</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Tổng Giá trị Nhu cầu</div>
          <div class="stat-value">${fmtThousand(t.amountDemand)}</div>
          <div class="stat-meta">Đơn vị tính: 1.000 đồng (${fmtNum(t.demandTotal)} đơn vị hiện vật)</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Đối trừ Tồn kho</div>
          <div class="stat-value" style="color:var(--info);">${fmtThousand(t.amountStock)}</div>
          <div class="stat-meta">1.000 đồng (${fmtNum(t.stockQty)} sản phẩm sẵn có)</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Đề nghị Bảo đảm (Hiện vật + Tiền)</div>
          <div class="stat-value" style="color:var(--primary);">${fmtThousand(t.amountProposed)}</div>
          <div class="stat-meta">Hiện vật: ${fmtThousand(t.amountInKind)} · Tiền mặt/TTV: ${fmtThousand(t.amountCash)} (nghìn đ)</div>
        </div>
      </div>

      <div class="toolbar no-print">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="app3-search" placeholder="Tìm mặt hàng..." value="${esc(viewState.app3.search)}" />
            <select id="app3-row-mode" class="select" title="Chế độ gộp hoặc tách dòng">
              <option value="grouped" ${viewState.app3.rowMode === "grouped" ? "selected" : ""}>Gộp theo Mặt hàng</option>
              <option value="split" ${viewState.app3.rowMode === "split" ? "selected" : ""}>Tách Đối tượng &amp; Đo may / Hàng loạt</option>
            </select>
            <select id="app3-cls-filter" class="select">
              <option value="ALL" ${viewState.app3.classification === "ALL" ? "selected" : ""}>Hình thức: Tất cả</option>
              <option value="Đo may" ${viewState.app3.classification === "Đo may" ? "selected" : ""}>Chỉ Đo may</option>
              <option value="Hàng loạt" ${viewState.app3.classification === "Hàng loạt" ? "selected" : ""}>Chỉ Hàng loạt</option>
              <option value="Dùng chung" ${viewState.app3.classification === "Dùng chung" ? "selected" : ""}>Dùng chung</option>
            </select>
            <select id="app3-target-filter" class="select">
              <option value="ALL" ${viewState.app3.targetGroup === "ALL" ? "selected" : ""}>Đối tượng: Tất cả</option>
              <option value="SQ_QNCN" ${viewState.app3.targetGroup === "SQ_QNCN" ? "selected" : ""}>SQ / QNCN</option>
              <option value="HSQ_CS" ${viewState.app3.targetGroup === "HSQ_CS" ? "selected" : ""}>HSQ-CS</option>
              <option value="CNVQP" ${viewState.app3.targetGroup === "CNVQP" ? "selected" : ""}>CNVQP</option>
            </select>
            <select id="app3-gender-filter" class="select">
              <option value="ALL" ${viewState.app3.gender === "ALL" ? "selected" : ""}>Giới tính: Tất cả</option>
              <option value="Nam" ${viewState.app3.gender === "Nam" ? "selected" : ""}>Nam</option>
              <option value="Nữ" ${viewState.app3.gender === "Nữ" ? "selected" : ""}>Nữ</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="app3-size-view" class="select" title="Hiển thị các cột cỡ số">
              <option value="all" ${viewState.app3.sizeView === "all" ? "selected" : ""}>Cỡ số: Hiện tất cả (31 cột)</option>
              <option value="uniform" ${viewState.app3.sizeView === "uniform" ? "selected" : ""}>Chỉ cỡ Quân phục</option>
              <option value="shoe" ${viewState.app3.sizeView === "shoe" ? "selected" : ""}>Chỉ cỡ Giày</option>
              <option value="hat" ${viewState.app3.sizeView === "hat" ? "selected" : ""}>Chỉ cỡ Mũ</option>
              <option value="compact" ${viewState.app3.sizeView === "compact" ? "selected" : ""}>Thu gọn cột cỡ số</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" id="btn-sync-ql-from-app1" title="Đặt Quân số quân lực thông báo bằng Quân số bảo đảm quân trang">
              🔄 Đồng bộ QS thông báo
            </button>
          </div>
        </div>
      </div>

      <div class="sheet-header-block">
        <div class="sheet-header-left">
          <div><strong>PHỤ LỤC III</strong></div>
          <div>DỰ TOÁN NGÂN SÁCH QUÂN TRANG</div>
        </div>
        <div class="sheet-header-center">
          <h2>NHU CẦU QUÂN TRANG THƯỜNG XUYÊN &amp; CỠ SỐ NĂM ${model.year}</h2>
          <div class="sheet-meta">
            Tự động tổng hợp từ Tiêu chuẩn năm (Giai đoạn 2) &amp; Cỡ số cá nhân · Đơn vị tiền: <strong>1.000 đồng</strong>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="budget-table app3-table">
            <thead>
              <tr>
                <th rowspan="3" class="text-center">TT</th>
                <th rowspan="3" class="col-item-stick">MẶT HÀNG</th>
                <th rowspan="3" class="text-center">ĐVT</th>
                <th rowspan="3" class="text-center">Hình thức /<br/>Đối tượng</th>
                <th rowspan="3" class="text-center">Tỷ lệ<br/>BĐ (%)</th>
                <th colspan="2" rowspan="2" class="text-center th-grp-qs">I. QUÂN SỐ BẢO ĐẢM QUÂN TRANG</th>
                ${sizeTotalColspan > 0 ? `<th colspan="${sizeTotalColspan}" class="text-center th-grp-sz">II. CỠ SỐ QUÂN TRANG</th>` : ""}
                <th colspan="6" class="text-center th-grp-demand">III. NHU CẦU</th>
                <th rowspan="3" class="text-center th-grp-stock">IV. TỒN<br/>KHO</th>
                <th colspan="2" rowspan="2" class="text-center th-grp-propose">V. ĐỀ NGHỊ BẢO ĐẢM</th>
                <th rowspan="3" class="text-right">Giá KH<br/>(1.000đ)</th>
                <th colspan="5" rowspan="2" class="text-center th-grp-money">THÀNH TIỀN (1.000đ)</th>
              </tr>
              <tr>
                ${sizeGroupHeaders}
                <th rowspan="2" class="text-right th-demand-col">Cộng</th>
                <th colspan="5" class="text-center">Trong đó</th>
              </tr>
              <tr>
                <th class="text-center th-sub">QS QL<br/>thông báo</th>
                <th class="text-center th-sub">QS BĐ<br/>quân trang</th>
                ${sizeSubHeaders}
                <th class="text-right th-sub">SQ/<br/>QNCN</th>
                <th class="text-right th-sub">HSQ-<br/>CS</th>
                <th class="text-right th-sub">CNVQP</th>
                <th class="text-right th-sub">Nam</th>
                <th class="text-right th-sub">Nữ</th>
                <th class="text-right th-sub th-inkind-col">Nhận<br/>hiện vật</th>
                <th class="text-center th-sub">Nhận tiền<br/>mặt/TTV</th>
                <th class="text-right th-sub">Nhu cầu</th>
                <th class="text-right th-sub">Tồn kho</th>
                <th class="text-right th-sub th-inkind-col">Nhận<br/>hiện vật</th>
                <th class="text-right th-sub">Tiền mặt/<br/>TTV</th>
                <th class="text-right th-sub th-total-money-col">Cộng<br/>Đề nghị</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="${22 + sizeTotalColspan}" class="empty-state">Không có mặt hàng nào phát sinh nhu cầu theo bộ lọc hiện tại.</td></tr>`}
              ${model.rows.length > 0 ? `
                <tr class="dist-grand-row">
                  <td colspan="5" class="text-right"><strong>TỔNG CỘNG</strong></td>
                  <td class="text-center"><strong>${fmtNum(t.qlNotified)}</strong></td>
                  <td class="text-center"><strong>${fmtNum(t.qtAssured)}</strong></td>
                  ${totalSizeCells}
                  <td class="text-right"><strong>${fmtNum(t.demandTotal)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.demandSqQncn)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.demandHsqCs)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.demandCnvqp)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.demandNam)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.demandNu)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.stockQty)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.inKindQty)}</strong></td>
                  <td class="text-right"><strong>${fmtNum(t.cashQty)}</strong></td>
                  <td class="text-right">—</td>
                  <td class="text-right font-mono"><strong>${fmtThousand(t.amountDemand)}</strong></td>
                  <td class="text-right font-mono"><strong>${fmtThousand(t.amountStock)}</strong></td>
                  <td class="text-right font-mono"><strong>${fmtThousand(t.amountInKind)}</strong></td>
                  <td class="text-right font-mono"><strong>${fmtThousand(t.amountCash)}</strong></td>
                  <td class="text-right font-mono"><strong>${fmtThousand(t.amountProposed)}</strong></td>
                </tr>
              ` : ""}
            </tbody>
          </table>
        </div>
      </div>
    `;

    // Bind filters
    const searchEl = document.getElementById("app3-search");
    searchEl.addEventListener("input", (e) => {
      viewState.app3.search = e.target.value;
      render();
      const el = document.getElementById("app3-search");
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    document.getElementById("app3-row-mode").addEventListener("change", (e) => {
      viewState.app3.rowMode = e.target.value;
      render();
    });
    document.getElementById("app3-cls-filter").addEventListener("change", (e) => {
      viewState.app3.classification = e.target.value;
      render();
    });
    document.getElementById("app3-target-filter").addEventListener("change", (e) => {
      viewState.app3.targetGroup = e.target.value;
      render();
    });
    document.getElementById("app3-gender-filter").addEventListener("change", (e) => {
      viewState.app3.gender = e.target.value;
      render();
    });
    document.getElementById("app3-size-view").addEventListener("change", (e) => {
      viewState.app3.sizeView = e.target.value;
      render();
    });

    document.getElementById("btn-sync-ql-from-app1").addEventListener("click", async () => {
      const nextOvr = Object.assign({}, plan.appendix3Overrides || {});
      model.rows.forEach((r) => {
        const cur = Object.assign({}, nextOvr[r.rowKey] || {});
        delete cur.qlNotified;
        nextOvr[r.rowKey] = cur;
      });
      await global.QTDB.saveBudgetPlan({
        year: viewState.year,
        unitScopeId: viewState.unitId,
        appendix3Overrides: nextOvr
      });
      global.QTApp.toast("Đã đồng bộ Quân số thông báo theo Quân số bảo đảm.");
      render();
    });

    const saveApp3RowInput = async (rowKey, field, rawVal) => {
      const nextOvr = Object.assign({}, plan.appendix3Overrides || {});
      const cur = Object.assign({}, nextOvr[rowKey] || {});
      const val = Math.max(0, Number(rawVal) || 0);
      cur[field] = val;
      nextOvr[rowKey] = cur;
      await global.QTDB.saveBudgetPlan({
        year: viewState.year,
        unitScopeId: viewState.unitId,
        appendix3Overrides: nextOvr
      });
      render();
    };

    host.querySelectorAll(".app3-ql-input").forEach((inp) => {
      inp.addEventListener("change", () => saveApp3RowInput(inp.dataset.rowKey, "qlNotified", inp.value));
    });
    host.querySelectorAll(".app3-stock-input").forEach((inp) => {
      inp.addEventListener("change", () => saveApp3RowInput(inp.dataset.rowKey, "stockQty", inp.value));
    });
    host.querySelectorAll(".app3-cash-input").forEach((inp) => {
      inp.addEventListener("change", () => saveApp3RowInput(inp.dataset.rowKey, "cashQty", inp.value));
    });
  }

  // =========================================================================
  // MAIN RENDER
  // =========================================================================

  function render() {
    const container = document.getElementById("tab-budget");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const years = getAvailableYears(snap);
    const unitsSorted = global.QTDB.getUnitsSorted();
    const plan = getOrEmptyPlan(viewState.year, viewState.unitId);

    const yearOpts = years
      .map((y) => `<option value="${y}" ${Number(viewState.year) === y ? "selected" : ""}>Năm ${y}</option>`)
      .join("");
    const unitOpts = unitsSorted
      .map((u) => `<option value="${esc(u.id)}" ${viewState.unitId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`)
      .join("");

    container.innerHTML = `
      <div class="toolbar no-print">
        <div class="toolbar-row">
          <div class="subtab-nav">
            <button type="button" class="subtab-btn ${viewState.subTab === "appendix1" ? "active" : ""}" data-budget-tab="appendix1">
              📋 Phụ lục I: Yếu tố Quân số, Bếp ăn
            </button>
            <button type="button" class="subtab-btn ${viewState.subTab === "appendix3" ? "active" : ""}" data-budget-tab="appendix3">
              📦 Phụ lục III: Nhu cầu Quân trang &amp; Cỡ số
            </button>
          </div>

          <div class="filter-group">
            <select id="budget-year-select" class="select">${yearOpts}</select>
            <select id="budget-unit-select" class="select">
              <option value="ALL">Toàn đơn vị (Tất cả)</option>
              ${unitOpts}
            </select>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;">
              <input type="checkbox" id="budget-subunits-chk" ${viewState.includeSubUnits ? "checked" : ""} />
              Gồm đơn vị con
            </label>
            <button type="button" class="btn btn-outline btn-sm" id="btn-budget-export-xlsx">📊 Xuất Excel (.xlsx)</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-budget-export-docx">📄 Xuất Word (.docx)</button>
            <button type="button" class="btn btn-outline btn-sm" id="btn-budget-snapshot">🔒 Chốt kỳ Snapshot</button>
            <button type="button" class="btn btn-primary btn-sm" id="btn-budget-print">🖨️ In Phụ lục (A4)</button>
          </div>
        </div>
      </div>

      <div id="budget-subcontent" class="print-sheet"></div>

      <div class="print-signatures">
        <div>
          <div><strong>NGƯỜI LẬP BIỂU</strong></div>
          <div class="sig-note">(Ký, ghi rõ họ tên)</div>
        </div>
        <div>
          <div><strong>TRỢ LÝ QUÂN NHU</strong></div>
          <div class="sig-note">(Ký, ghi rõ họ tên)</div>
        </div>
        <div>
          <div><strong>CHỦ NHIỆM HẬU CẦN - KỸ THUẬT</strong></div>
          <div class="sig-note">(Ký, đóng dấu)</div>
        </div>
      </div>
    `;

    container.querySelectorAll("[data-budget-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewState.subTab = btn.dataset.budgetTab;
        render();
      });
    });

    document.getElementById("budget-year-select").addEventListener("change", (e) => {
      viewState.year = Number(e.target.value);
      render();
    });
    document.getElementById("budget-unit-select").addEventListener("change", (e) => {
      viewState.unitId = e.target.value;
      render();
    });
    document.getElementById("budget-subunits-chk").addEventListener("change", (e) => {
      viewState.includeSubUnits = e.target.checked;
      render();
    });

    document.getElementById("btn-budget-print").addEventListener("click", () => window.print());
    const getUnitLabel = () => viewState.unitId === "ALL" ? "Toàn đơn vị" : (global.QTDB.getUnitById(viewState.unitId)?.name || "");
    document.getElementById("btn-budget-export-xlsx").addEventListener("click", () => {
      const app1 = computeAppendix1Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, plan);
      const app3 = computeAppendix3Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, viewState.app3, plan);
      const blob = global.QTExcel.exportBudgetToExcel(app1, app3, {
        year: viewState.year,
        unitName: getUnitLabel()
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `du-toan-quan-trang-${viewState.year}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      global.QTApp.toast(`Đã xuất Excel Phụ lục I & III năm ${viewState.year}.`);
    });
    document.getElementById("btn-budget-export-docx").addEventListener("click", () => {
      const app1 = computeAppendix1Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, plan);
      const app3 = computeAppendix3Model(snap, viewState.year, viewState.unitId, viewState.includeSubUnits, viewState.app3, plan);
      const blob = global.QTDocx.exportBudgetReportToDocx(app1, app3, {
        year: viewState.year,
        unitName: getUnitLabel()
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bao-cao-nhu-cau-quan-trang-${viewState.year}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      global.QTApp.toast(`Đã xuất Word (.docx) Báo cáo Nhu cầu & Dự toán năm ${viewState.year}.`);
    });
    document.getElementById("btn-budget-snapshot").addEventListener("click", () => {
      if (global.QTUISnapshots) {
        global.QTUISnapshots.openCreateSnapshotModal({
          periodType: "Năm",
          year: viewState.year,
          unitScopeId: viewState.unitId,
          code: `CHOT-DUTOAN-${viewState.year}`,
          name: `Chốt Dự toán & Nhu cầu Quân trang năm ${viewState.year} (${getUnitLabel()})`
        });
      }
    });

    const subHost = document.getElementById("budget-subcontent");
    if (viewState.subTab === "appendix1") {
      renderAppendix1(subHost, snap, plan);
    } else {
      renderAppendix3(subHost, snap, plan);
    }
  }

  global.QTUIBudget = {
    render,
    computeAppendix1Model,
    computeAppendix3Model
  };
})(window);
