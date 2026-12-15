(function (global) {
  "use strict";

  const C = global.QTConstants;

  const viewState = {
    selectedSnapshotId: null,
    filterPeriod: "ALL",
    search: "",
    detailTab: "frozen" // "frozen" | "diff"
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function fmtThousand(val) {
    const num = Math.round((Number(val) || 0) * 1000) / 1000;
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  function fmtNum(val) {
    const num = Math.round((Number(val) || 0) * 10000) / 10000;
    return num.toLocaleString("vi-VN", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function computeModelsFromFrozen(snapRec) {
    const f = snapRec.frozenData || {};
    const yr = Number(snapRec.year) || 2026;
    const scope = snapRec.unitScopeId || "ALL";
    const plan = f.budgetPlan || { appendix1Adj: {}, appendix1Notes: {}, specialRows: [], appendix3Overrides: {} };

    // Build price resolver bound to frozen itemPrices (never touches live prices!)
    const frozenPrices = f.itemPrices || [];
    const getFrozenPrice = (itemId, asOfDate) => {
      const list = frozenPrices
        .filter((p) => p.itemId === itemId)
        .sort((a, b) => String(b.effectiveDate).localeCompare(String(a.effectiveDate)));
      if (list.length === 0) return null;
      if (!asOfDate) return list[0];
      const valid = list.filter((p) => String(p.effectiveDate) <= String(asOfDate));
      return valid.length > 0 ? valid[0] : list[list.length - 1];
    };

    // Evaluate Appendix 1 & Appendix 3 directly against frozenData
    const app1 = global.QTUIBudget.computeAppendix1Model(f, yr, scope, true, plan);

    // Temporarily evaluate Appendix 3 using frozen prices
    const unitsMap = new Map((f.units || []).map((u) => [u.id, u]));
    const itemsMap = new Map((f.items || []).map((i) => [i.id, i]));

    const allowedUnits = scope !== "ALL" ? (() => {
      const set = new Set([scope]);
      let added = true;
      while (added) {
        added = false;
        (f.units || []).forEach((u) => {
          if (u.parentId && set.has(u.parentId) && !set.has(u.id)) {
            set.add(u.id);
            added = true;
          }
        });
      }
      return set;
    })() : null;

    const eligible = (f.personnel || []).filter((p) => {
      if (allowedUnits && !allowedUnits.has(p.unitId)) return false;
      return p.status !== "Ra quân/Xuất ngũ";
    });

    const evalCtx = {
      packages: f.entitlementPackages || [],
      overrides: f.entitlementOverrides || [],
      itemsMap,
      unitMap: unitsMap,
      allocationMap: global.QTRuleEngine.buildCohortAllocation(eligible, yr, {
        packages: f.entitlementPackages || [],
        unitMap: unitsMap
      }),
      getPriceFn: getFrozenPrice
    };

    const rowMap = new Map();
    const overrides = plan.appendix3Overrides || {};
    eligible.forEach((p) => {
      const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, yr, evalCtx);
      const tg = p.category === "HSQ-BS" ? "HSQ_CS" : (p.category === "CNVQP" ? "CNVQP" : "SQ_QNCN");
      ev.lines.forEach((line) => {
        if (!line.item || line.finalQty <= 0) return;
        const item = line.item;
        if (!rowMap.has(item.id)) {
          rowMap.set(item.id, {
            rowKey: item.id,
            item,
            formLabel: item.classification,
            targetLabel: "Tổng hợp",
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
        const row = rowMap.get(item.id);
        (line.ratios || [line.entitlementRatio || 100]).forEach((rt) => row.ratioSet.add(Number(rt) || 100));
        row.personSet.add(p.id);
        row.demandTotal += line.finalQty;
        if (tg === "SQ_QNCN") row.demandSqQncn += line.finalQty;
        else if (tg === "HSQ_CS") row.demandHsqCs += line.finalQty;
        else row.demandCnvqp += line.finalQty;
        if (p.gender === "Nữ") row.demandNu += line.finalQty;
        else row.demandNam += line.finalQty;

        let sz = "";
        if (item.sizeGroup === "Quân phục") sz = p.uniformSize || "4b";
        else if (item.sizeGroup === "Giày dép") sz = String(p.shoeSize || "40");
        else if (item.sizeGroup === "Mũ") sz = String(p.hatSize || "56");
        if (sz) row.sizeCounts[sz] = (row.sizeCounts[sz] || 0) + line.finalQty;
      });
    });

    const rows = Array.from(rowMap.values())
      .sort((a, b) => a.item.code.localeCompare(b.item.code, "vi"))
      .map((r) => {
        const rQ = (v) => Math.round((Number(v) || 0) * 10000) / 10000;
        const rM = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
        const ovr = overrides[r.rowKey] || {};
        const qtAssured = r.personSet.size;
        const qlNotified = ovr.qlNotified !== undefined && ovr.qlNotified !== "" ? Math.max(0, rQ(ovr.qlNotified)) : qtAssured;
        const demandTotal = rQ(r.demandTotal);
        const stockQty = Math.max(0, rQ(ovr.stockQty));
        const remNeed = Math.max(0, rQ(demandTotal - stockQty));
        const cashQty = Math.min(Math.max(0, rQ(ovr.cashQty)), remNeed);
        const inKindQty = Math.max(0, rQ(remNeed - cashQty));
        const pK = r.unitPriceThousand;
        const cleanSz = {};
        Object.entries(r.sizeCounts || {}).forEach(([k, v]) => { cleanSz[k] = rQ(v); });
        const ratiosArr = Array.from(r.ratioSet || []).filter((x) => x > 0).sort((a, b) => a - b);
        const ratioNumeric = ratiosArr.length === 1 ? ratiosArr[0] : (ratiosArr.length > 0 ? Math.min(...ratiosArr) : 100);
        const ratioLabel = ratiosArr.length === 0 ? "100%" : (ratiosArr.length === 1 ? `${ratiosArr[0]}%` : `${ratiosArr.join("/")}%`);
        return Object.assign({}, r, {
          sizeCounts: cleanSz,
          demandTotal,
          demandSqQncn: rQ(r.demandSqQncn),
          demandHsqCs: rQ(r.demandHsqCs),
          demandCnvqp: rQ(r.demandCnvqp),
          demandNam: rQ(r.demandNam),
          demandNu: rQ(r.demandNu),
          qtAssured, qlNotified, ratioNumeric, ratioLabel, stockQty, cashQty, inKindQty,
          amountDemand: rM(demandTotal * pK),
          amountStock: rM(stockQty * pK),
          amountInKind: rM(inKindQty * pK),
          amountCash: rM(cashQty * pK),
          amountProposed: rM((inKindQty + cashQty) * pK)
        });
      });

    const totals = {
      qlNotified: 0, qtAssured: 0, sizeCounts: {},
      demandTotal: 0, demandSqQncn: 0, demandHsqCs: 0, demandCnvqp: 0, demandNam: 0, demandNu: 0,
      stockQty: 0, inKindQty: 0, cashQty: 0,
      amountDemand: 0, amountStock: 0, amountInKind: 0, amountCash: 0, amountProposed: 0
    };
    const rQ = (v) => Math.round((Number(v) || 0) * 10000) / 10000;
    const rM = (v) => Math.round((Number(v) || 0) * 1000) / 1000;
    rows.forEach((r) => {
      totals.qlNotified = rQ(totals.qlNotified + r.qlNotified);
      totals.qtAssured = rQ(totals.qtAssured + r.qtAssured);
      Object.entries(r.sizeCounts).forEach(([k, v]) => {
        totals.sizeCounts[k] = rQ((totals.sizeCounts[k] || 0) + v);
      });
      totals.demandTotal = rQ(totals.demandTotal + r.demandTotal);
      totals.demandSqQncn = rQ(totals.demandSqQncn + r.demandSqQncn);
      totals.demandHsqCs = rQ(totals.demandHsqCs + r.demandHsqCs);
      totals.demandCnvqp = rQ(totals.demandCnvqp + r.demandCnvqp);
      totals.demandNam = rQ(totals.demandNam + r.demandNam);
      totals.demandNu = rQ(totals.demandNu + r.demandNu);
      totals.stockQty = rQ(totals.stockQty + r.stockQty);
      totals.inKindQty = rQ(totals.inKindQty + r.inKindQty);
      totals.cashQty = rQ(totals.cashQty + r.cashQty);
      totals.amountDemand = rM(totals.amountDemand + r.amountDemand);
      totals.amountStock = rM(totals.amountStock + r.amountStock);
      totals.amountInKind = rM(totals.amountInKind + r.amountInKind);
      totals.amountCash = rM(totals.amountCash + r.amountCash);
      totals.amountProposed = rM(totals.amountProposed + r.amountProposed);
    });

    const app3 = { year: yr, eligibleCount: eligible.length, rows, totals };
    const distModel = f.distributionBatch && global.QTUIDistribution && global.QTUIDistribution.buildSheetModel
      ? global.QTUIDistribution.buildSheetModel(f.distributionBatch, f)
      : null;

    return { app1, app3, distModel, batch: f.distributionBatch || null };
  }

  function render() {
    const container = document.getElementById("tab-snapshots");
    if (!container) return;

    const liveSnap = global.QTDB.getSnapshot();
    const snapshots = (liveSnap.snapshots || [])
      .slice()
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const q = viewState.search.trim().toLowerCase();
    const filtered = snapshots.filter((s) => {
      if (viewState.filterPeriod !== "ALL" && s.periodType !== viewState.filterPeriod) return false;
      if (q && !`${s.code} ${s.name} ${s.actor || ""} ${s.year}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!viewState.selectedSnapshotId || !filtered.some((s) => s.id === viewState.selectedSnapshotId)) {
      viewState.selectedSnapshotId = filtered.length > 0 ? filtered[0].id : null;
    }

    const active = filtered.find((s) => s.id === viewState.selectedSnapshotId) || null;
    const openBatches = (liveSnap.distributionBatches || []).filter((b) => b.status !== "Đã chốt sổ").length;

    const listRowsHtml = filtered.map((s) => {
      const isSelected = active && active.id === s.id;
      const periodCls = s.periodType === "Năm" ? "badge-green" : (s.periodType === "Quý" ? "badge-blue" : "badge-amber");
      return `
        <tr class="${isSelected ? "snap-row-selected" : ""}" data-select-snap="${esc(s.id)}" style="cursor:pointer;">
          <td class="font-mono"><strong>${esc(s.code)}</strong></td>
          <td>
            <div style="font-weight:600;">${esc(s.name)}</div>
            <div class="hint-text">Người chốt: ${esc(s.actor || "—")} · ${new Date(s.createdAt).toLocaleString("vi-VN")}</div>
          </td>
          <td><span class="badge ${periodCls}">${esc(s.periodType)}</span></td>
          <td class="text-center">${s.year}${s.quarter && s.quarter !== "Cả năm" ? ` · ${esc(s.quarter)}` : ""}</td>
          <td class="td-actions">
            <button type="button" class="btn btn-outline btn-sm" data-select-snap="${esc(s.id)}">Tra cứu</button>
            <button type="button" class="btn btn-soft-danger btn-sm" data-del-snap="${esc(s.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join("");

    let detailHtml = "";
    if (active) {
      const frozenModels = computeModelsFromFrozen(active);
      const fApp1 = frozenModels.app1;
      const fApp3 = frozenModels.app3;

      // Compute current live models for same year & scope for comparison
      const livePlan = global.QTDB.getBudgetPlan(active.year, active.unitScopeId || "ALL") || {
        appendix1Adj: {}, appendix1Notes: {}, specialRows: [], appendix3Overrides: {}
      };
      const lApp1 = global.QTUIBudget.computeAppendix1Model(liveSnap, active.year, active.unitScopeId || "ALL", true, livePlan);
      const lApp3 = global.QTUIBudget.computeAppendix3Model(liveSnap, active.year, active.unitScopeId || "ALL", true, {
        rowMode: "grouped", classification: "ALL", targetGroup: "ALL", gender: "ALL", sizeView: "all", includeDischarged: false, search: ""
      }, livePlan);

      const frozenRowsHtml = fApp3.rows.map((r, i) => `
        <tr>
          <td class="text-center">${i + 1}</td>
          <td class="font-mono">${esc(r.item.code)}</td>
          <td><strong>${esc(r.item.name)}</strong></td>
          <td class="text-center">${esc(r.item.unitOfMeasure)}</td>
          <td class="text-center"><span class="badge ${r.ratioNumeric < 100 ? "badge-amber" : "badge-neutral"}">${esc(r.ratioLabel || "100%")}</span></td>
          <td class="text-center">${r.qtAssured}</td>
          <td class="text-right"><strong>${fmtNum(r.demandTotal)}</strong></td>
          <td class="text-right">${fmtNum(r.stockQty)}</td>
          <td class="text-right">${fmtNum(r.inKindQty)}</td>
          <td class="text-right">${fmtNum(r.cashQty)}</td>
          <td class="text-right font-mono">${fmtThousand(r.unitPriceThousand)}</td>
          <td class="text-right font-mono"><strong>${fmtThousand(r.amountProposed)}</strong></td>
        </tr>
      `).join("");

      // Diff comparison by itemId
      const frozenByItem = new Map(fApp3.rows.map((r) => [r.item.id, r]));
      const liveByItem = new Map(lApp3.rows.map((r) => [r.item.id, r]));
      const allItemIds = Array.from(new Set([...frozenByItem.keys(), ...liveByItem.keys()]));
      const diffRowsHtml = allItemIds.map((iid) => {
        const fr = frozenByItem.get(iid);
        const lv = liveByItem.get(iid);
        const item = (lv && lv.item) || (fr && fr.item);
        const fQty = fr ? fr.demandTotal : 0;
        const lQty = lv ? lv.demandTotal : 0;
        const dQty = lQty - fQty;
        const fPrice = fr ? fr.unitPriceThousand : 0;
        const lPrice = lv ? lv.unitPriceThousand : 0;
        const dPrice = lPrice - fPrice;
        const fAmt = fr ? fr.amountProposed : 0;
        const lAmt = lv ? lv.amountProposed : 0;
        const dAmt = lAmt - fAmt;
        const hasDiff = Math.abs(dQty) > 0.001 || Math.abs(dPrice) > 0.01 || Math.abs(dAmt) > 0.01;
        return `
          <tr class="${hasDiff ? "diff-row-changed" : ""}">
            <td class="font-mono">${esc(item.code)}</td>
            <td><strong>${esc(item.name)}</strong></td>
            <td class="text-right">${fmtNum(fQty)}</td>
            <td class="text-right">${fmtNum(lQty)}</td>
            <td class="text-right ${dQty > 0 ? "text-success" : (dQty < 0 ? "text-danger" : "")}"><strong>${dQty > 0 ? "+" + fmtNum(dQty) : fmtNum(dQty)}</strong></td>
            <td class="text-right font-mono">${fmtThousand(fPrice)}</td>
            <td class="text-right font-mono">${fmtThousand(lPrice)}</td>
            <td class="text-right font-mono ${dPrice > 0 ? "text-danger" : ""}">${dPrice > 0 ? "+" + fmtThousand(dPrice) : fmtThousand(dPrice)}</td>
            <td class="text-right font-mono">${fmtThousand(fAmt)}</td>
            <td class="text-right font-mono">${fmtThousand(lAmt)}</td>
            <td class="text-right font-mono"><strong>${dAmt > 0 ? "+" + fmtThousand(dAmt) : fmtThousand(dAmt)}</strong></td>
          </tr>
        `;
      }).join("");

      detailHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">🔒 [${esc(active.code)}] ${esc(active.name)}</h2>
              <div class="hint-text">
                Kỳ chốt: <strong>${esc(active.periodType)}</strong> (${active.year}${active.quarter && active.quarter !== "Cả năm" ? " · " + esc(active.quarter) : ""})
                · Thời điểm lưu: <strong>${new Date(active.createdAt).toLocaleString("vi-VN")}</strong>
                · Người chốt: <strong>${esc(active.actor || "—")}</strong>
              </div>
              ${active.note ? `<div class="hint-text" style="margin-top:2px;">Ghi chú: ${esc(active.note)}</div>` : ""}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="btn-snap-export-xlsx">📊 Xuất Excel Snapshot (.xlsx)</button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-snap-export-docx">📄 Xuất Word Snapshot (.docx)</button>
            </div>
          </div>
          <div class="card-body">
            <div class="stats-grid" style="margin-bottom:14px;">
              <div class="stat-card">
                <div class="stat-label">Quân số tại thời điểm chốt</div>
                <div class="stat-value">${fApp1.endStrength.final}</div>
                <div class="stat-meta">Có 1-1: ${fApp1.section1.totalFinal} · Tăng: +${fApp1.increase.totalFinal} · Giảm: -${fApp1.decrease.totalFinal}</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Tổng Nhu cầu đã chốt</div>
                <div class="stat-value">${fmtNum(fApp3.totals.demandTotal)}</div>
                <div class="stat-meta">${fApp3.rows.length} mặt hàng · Hiện vật: ${fmtNum(fApp3.totals.inKindQty)} · Tiền mặt: ${fmtNum(fApp3.totals.cashQty)}</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Giá trị Đề nghị đã chốt</div>
                <div class="stat-value">${fmtThousand(fApp3.totals.amountProposed)}</div>
                <div class="stat-meta">Đơn vị: 1.000đ (theo đơn giá tại mốc chốt)</div>
              </div>
              <div class="stat-card">
                <div class="stat-label">Chênh lệch so với Hiện tại</div>
                <div class="stat-value" style="color:${lApp3.totals.amountProposed - fApp3.totals.amountProposed >= 0 ? "var(--warning)" : "var(--info)"};">
                  ${lApp3.totals.amountProposed - fApp3.totals.amountProposed >= 0 ? "+" : ""}${fmtThousand(lApp3.totals.amountProposed - fApp3.totals.amountProposed)}
                </div>
                <div class="stat-meta">QS hiện tại: ${lApp1.endStrength.final} · Nhu cầu hiện tại: ${fmtNum(lApp3.totals.demandTotal)}</div>
              </div>
            </div>

            <div class="subtab-nav" style="margin-bottom:12px;">
              <button type="button" class="subtab-btn ${viewState.detailTab === "frozen" ? "active" : ""}" data-snap-dtab="frozen">
                📋 Dữ liệu đóng băng tại kỳ chốt (${fApp3.rows.length} MH)
              </button>
              <button type="button" class="subtab-btn ${viewState.detailTab === "diff" ? "active" : ""}" data-snap-dtab="diff">
                ⚖️ Đối chiếu Snapshot vs Dữ liệu hiện tại
              </button>
            </div>

            ${viewState.detailTab === "frozen" ? `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th class="text-center">TT</th>
                      <th>Mã MH</th>
                      <th>Mặt hàng</th>
                      <th class="text-center">ĐVT</th>
                      <th class="text-center">Tỷ lệ BĐ</th>
                      <th class="text-center">QS BĐ</th>
                      <th class="text-right">Nhu cầu</th>
                      <th class="text-right">Tồn kho</th>
                      <th class="text-right">Hiện vật</th>
                      <th class="text-right">Tiền mặt</th>
                      <th class="text-right">Giá KH (1.000đ)</th>
                      <th class="text-right">TT Đề nghị (1.000đ)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${frozenRowsHtml}
                    <tr class="dist-grand-row">
                      <td colspan="6" class="text-right"><strong>TỔNG CỘNG ĐÃ CHỐT</strong></td>
                      <td class="text-right"><strong>${fmtNum(fApp3.totals.demandTotal)}</strong></td>
                      <td class="text-right"><strong>${fmtNum(fApp3.totals.stockQty)}</strong></td>
                      <td class="text-right"><strong>${fmtNum(fApp3.totals.inKindQty)}</strong></td>
                      <td class="text-right"><strong>${fmtNum(fApp3.totals.cashQty)}</strong></td>
                      <td class="text-right">—</td>
                      <td class="text-right font-mono"><strong>${fmtThousand(fApp3.totals.amountProposed)}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ` : `
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Mã MH</th>
                      <th>Mặt hàng</th>
                      <th class="text-right">SL Chốt</th>
                      <th class="text-right">SL Hiện tại</th>
                      <th class="text-right">Chênh SL</th>
                      <th class="text-right">Giá Chốt</th>
                      <th class="text-right">Giá Hiện tại</th>
                      <th class="text-right">Chênh Giá</th>
                      <th class="text-right">TT Chốt</th>
                      <th class="text-right">TT Hiện tại</th>
                      <th class="text-right">Chênh TT (1.000đ)</th>
                    </tr>
                  </thead>
                  <tbody>${diffRowsHtml}</tbody>
                </table>
              </div>
            `}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="snap-search" placeholder="Tìm mã, tên kỳ chốt..." value="${esc(viewState.search)}" />
            <select id="snap-filter-period" class="select">
              <option value="ALL">Tất cả loại kỳ</option>
              ${C.SNAPSHOT_PERIOD_TYPES.map((t) => `<option value="${esc(t)}" ${viewState.filterPeriod === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
            </select>
            <span class="badge badge-neutral">Đang mở đồng bộ động: ${openBatches} đợt cấp phát</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline" id="btn-force-sync-all" title="Đồng bộ lại toàn bộ các đợt Đang lập từ Bước 1–2">🔄 Đồng bộ động ngay</button>
            <button type="button" class="btn btn-primary" id="btn-create-snapshot">🔒 Chốt kỳ &amp; Lưu Snapshot</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Lịch sử Snapshot Quyết toán (${filtered.length})</h2>
          <span class="hint-text">Dữ liệu đã chốt được đóng băng hoàn toàn, không bị ảnh hưởng khi sửa quân nhân hoặc đơn giá năm sau</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã Snapshot</th>
                <th>Tên kỳ chốt / Người thực hiện</th>
                <th>Loại kỳ</th>
                <th class="text-center">Năm / Quý</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${listRowsHtml || `<tr><td colspan="5" class="empty-state">Chưa có Snapshot nào. Nhấn "Chốt kỳ & Lưu Snapshot" để đóng băng dữ liệu quyết toán.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>

      ${detailHtml}
    `;

    const searchEl = document.getElementById("snap-search");
    searchEl.addEventListener("input", (e) => {
      viewState.search = e.target.value;
      render();
      const el = document.getElementById("snap-search");
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
    document.getElementById("snap-filter-period").addEventListener("change", (e) => {
      viewState.filterPeriod = e.target.value;
      render();
    });
    document.getElementById("btn-create-snapshot").addEventListener("click", () => openCreateSnapshotModal());
    document.getElementById("btn-force-sync-all").addEventListener("click", async () => {
      const n = await global.QTDB.syncOpenDistributionBatches({ forceAll: true });
      global.QTApp.refreshAll();
      global.QTApp.toast(`Đã đồng bộ động ${n} đợt cấp phát đang lập theo Bước 1 & Bước 2.`);
    });

    container.querySelectorAll("[data-select-snap]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("[data-del-snap]")) return;
        viewState.selectedSnapshotId = el.dataset.selectSnap;
        render();
      });
    });

    container.querySelectorAll("[data-del-snap]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const s = snapshots.find((x) => x.id === btn.dataset.delSnap);
        if (!s) return;
        const ok = await global.QTApp.confirmDialog("Xóa Snapshot đã lưu?", `Xóa bản lưu trữ "${s.code} - ${s.name}"?`, true);
        if (!ok) return;
        await global.QTDB.deleteSnapshot(s.id);
        global.QTApp.refreshAll();
        global.QTApp.toast(`Đã xóa Snapshot ${s.code}.`);
      });
    });

    container.querySelectorAll("[data-snap-dtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewState.detailTab = btn.dataset.snapDtab;
        render();
      });
    });

    if (active) {
      const models = computeModelsFromFrozen(active);
      document.getElementById("btn-snap-export-xlsx").addEventListener("click", () => {
        const blob = models.distModel && models.batch
          ? global.QTExcel.exportDistributionBatchToExcel(models.batch, models.distModel, { unitTitle: `SNAPSHOT: ${active.code}` })
          : global.QTExcel.exportBudgetToExcel(models.app1, models.app3, { year: active.year, unitName: `${active.code} (Snapshot)` });
        downloadBlob(blob, `snapshot-${active.code.toLowerCase()}.xlsx`);
        global.QTApp.toast(`Đã xuất Excel từ Snapshot ${active.code}.`);
      });
      document.getElementById("btn-snap-export-docx").addEventListener("click", () => {
        const blob = models.distModel && models.batch
          ? global.QTDocx.exportDistributionBatchToDocx(models.batch, models.distModel, { unitTitle: `SNAPSHOT: ${active.code}` })
          : global.QTDocx.exportBudgetReportToDocx(models.app1, models.app3, { year: active.year, unitName: `${active.code} (Snapshot)` });
        downloadBlob(blob, `snapshot-${active.code.toLowerCase()}.docx`);
        global.QTApp.toast(`Đã xuất Word (.docx) từ Snapshot ${active.code}.`);
      });
    }
  }

  function openCreateSnapshotModal(preset) {
    const p = preset || {};
    const snap = global.QTDB.getSnapshot();
    const units = global.QTDB.getUnitsSorted();
    const batches = snap.distributionBatches || [];

    const periodType = p.periodType || (p.batchId ? "Đợt cấp phát" : "Năm");
    const year = p.year || snap.meta.activeEntitlementYear || 2026;
    const defaultCode = p.code || `CHOT-${year}-${new Date().toISOString().slice(5, 10).replace("-", "")}`;
    const defaultName = p.name || `Chốt kỳ & Quyết toán Quân trang năm ${year}`;

    const periodOpts = C.SNAPSHOT_PERIOD_TYPES.map((t) => `<option value="${esc(t)}" ${periodType === t ? "selected" : ""}>${esc(t)}</option>`).join("");
    const quarterOpts = C.SNAPSHOT_QUARTERS.map((q) => `<option value="${esc(q)}">${esc(q)}</option>`).join("");
    const unitOpts = units.map((u) => `<option value="${esc(u.id)}" ${p.unitScopeId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`).join("");
    const batchOpts = batches.map((b) => `<option value="${esc(b.id)}" ${p.batchId === b.id ? "selected" : ""}>[${esc(b.code)}] ${esc(b.name)}</option>`).join("");

    global.QTApp.openModal({
      title: "Chốt kỳ & Lưu trữ Snapshot Quyết toán",
      size: "md",
      confirmText: "🔒 Chốt & Lưu Snapshot",
      bodyHtml: `
        <p class="hint-text" style="margin-bottom:12px;">
          Toàn bộ danh sách quân nhân, cỡ số, tiêu chuẩn, đơn giá hiện hành và dự toán sẽ được đóng băng nguyên trạng để phục vụ đối chiếu quyết toán về sau.
        </p>
        <div class="form-grid">
          <div class="form-field">
            <label for="cs-code">Mã Snapshot <span class="req">*</span></label>
            <input id="cs-code" class="input" value="${esc(defaultCode)}" />
          </div>
          <div class="form-field">
            <label for="cs-period">Loại kỳ chốt</label>
            <select id="cs-period" class="select">${periodOpts}</select>
          </div>
          <div class="form-field full">
            <label for="cs-name">Tên kỳ chốt / Quyết toán <span class="req">*</span></label>
            <input id="cs-name" class="input" value="${esc(defaultName)}" />
          </div>
          <div class="form-field">
            <label for="cs-year">Năm quyết toán</label>
            <input id="cs-year" type="number" class="input" value="${year}" min="2000" max="2100" />
          </div>
          <div class="form-field">
            <label for="cs-quarter">Quý / Kỳ</label>
            <select id="cs-quarter" class="select">${quarterOpts}</select>
          </div>
          <div class="form-field">
            <label for="cs-unit">Phạm vi Đơn vị</label>
            <select id="cs-unit" class="select">
              <option value="ALL">Toàn đơn vị</option>
              ${unitOpts}
            </select>
          </div>
          <div class="form-field">
            <label for="cs-batch">Đợt Cấp phát đính kèm (nếu có)</label>
            <select id="cs-batch" class="select">
              <option value="">— Không đính kèm đợt —</option>
              ${batchOpts}
            </select>
          </div>
          <div class="form-field full">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
              <input type="checkbox" id="cs-lock-batch" checked />
              <span>Khóa sổ Đợt cấp phát đính kèm thành <strong>"Đã chốt sổ"</strong> (ngừng đồng bộ động)</span>
            </label>
          </div>
          <div class="form-field">
            <label for="cs-actor">Người thực hiện chốt</label>
            <input id="cs-actor" class="input" value="Trợ lý Quân nhu" />
          </div>
          <div class="form-field">
            <label for="cs-note">Ghi chú quyết toán</label>
            <input id="cs-note" class="input" placeholder="Ghi chú thêm..." />
          </div>
        </div>
      `,
      onConfirm: async () => {
        try {
          const rec = await global.QTDB.createSnapshot({
            code: document.getElementById("cs-code").value,
            name: document.getElementById("cs-name").value,
            periodType: document.getElementById("cs-period").value,
            year: document.getElementById("cs-year").value,
            quarter: document.getElementById("cs-quarter").value,
            unitScopeId: document.getElementById("cs-unit").value,
            batchId: document.getElementById("cs-batch").value || null,
            lockBatch: document.getElementById("cs-lock-batch").checked,
            actor: document.getElementById("cs-actor").value,
            note: document.getElementById("cs-note").value
          });
          viewState.selectedSnapshotId = rec.id;
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(`Đã chốt kỳ & lưu Snapshot ${rec.code}.`);
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  global.QTUISnapshots = {
    render,
    openCreateSnapshotModal,
    computeModelsFromFrozen
  };
})(window);
