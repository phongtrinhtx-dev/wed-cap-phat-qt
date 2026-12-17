(function (global) {
  "use strict";

  const C = global.QTConstants;

  const UNIFORM_COLS = ["3a", "3b", "3c", "4a", "4b", "4c", "5a", "5b", "5c", "3", "4", "5", "6", "7", "Đo may"];
  const SHOE_COLS = C.SHOE_SIZES; // 35..44
  const HAT_COLS = C.HAT_SIZES;   // 54..59

  const viewState = {
    selectedBatchId: null,
    itemSearch: ""
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function normalizeVi(str) {
    if (global.QTRuleEngine && global.QTRuleEngine.normalizeVi) {
      return global.QTRuleEngine.normalizeVi(str);
    }
    return String(str == null ? "" : str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  function getYearEntitlementItemMeta(snap, targetYear) {
    const yr = Number(targetYear);
    const allowedItemIds = new Set();
    const itemGroupMeta = new Map();
    const activePkgs = (snap.entitlementPackages || []).filter(
      (p) => Number(p.year) === yr && p.isActive !== false
    );

    activePkgs.forEach((pkg) => {
      const grpIdx = global.QTRuleEngine && global.QTRuleEngine.getPackageGroupItemIndex
        ? global.QTRuleEngine.getPackageGroupItemIndex(pkg)
        : new Map();
      (pkg.items || []).forEach((rawLine) => {
        const iid = rawLine && rawLine.itemId ? String(rawLine.itemId) : "";
        if (!iid) return;
        allowedItemIds.add(iid);
        const gInfo = grpIdx.get(iid);
        if (gInfo) {
          if (!itemGroupMeta.has(iid)) itemGroupMeta.set(iid, []);
          const list = itemGroupMeta.get(iid);
          if (!list.some((x) => x.pkgId === pkg.id && x.groupId === gInfo.group.groupId)) {
            list.push({
              pkgId: pkg.id,
              pkgCode: pkg.code,
              groupId: gInfo.group.groupId,
              groupName: gInfo.group.groupName,
              optionId: gInfo.option.optionId,
              optionName: gInfo.option.optionName,
              ratio: gInfo.option.ratio
            });
          }
        }
      });
    });

    return { allowedItemIds, itemGroupMeta, activePkgs };
  }

  function getSortedBatchPersonnel(batch, snap) {
    const unitMap = new Map(snap.units.map((u) => [u.id, u]));
    const allowedIds = new Set(batch.personnelIds || []);
    return snap.personnel
      .filter((p) => allowedIds.has(p.id))
      .sort((a, b) => {
        const ua = unitMap.get(a.unitId);
        const ub = unitMap.get(b.unitId);
        const sa = ua ? (Number(ua.sortOrder) || 0) : 9999;
        const sb = ub ? (Number(ub.sortOrder) || 0) : 9999;
        if (sa !== sb) return sa - sb;
        return String(a.fullName).localeCompare(String(b.fullName), "vi");
      });
  }

  function buildSheetModel(batch, snap) {
    const unitMap = new Map(snap.units.map((u) => [u.id, u]));
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    const people = getSortedBatchPersonnel(batch, snap);

    const issueItems = (batch.issueItemIds || []).map((id) => itemsMap.get(id)).filter(Boolean);
    const recoverItems = (batch.recoverItemIds || []).map((id) => itemsMap.get(id)).filter(Boolean);
    const entries = batch.entries || {};

    const unitCounts = new Map();
    people.forEach((p) => unitCounts.set(p.unitId, (unitCounts.get(p.unitId) || 0) + 1));

    const rowsPerPage = Number(batch.rowsPerPage) || 0;
    const renderRows = [];

    const zeroMap = (items) => {
      const m = {};
      items.forEach((it) => { m[it.id] = 0; });
      return m;
    };

    let pageNum = 1;
    let pageRowCount = 0;
    let lastUnitId = null;
    let pageIssue = zeroMap(issueItems);
    let pageRecover = zeroMap(recoverItems);
    let totalIssue = zeroMap(issueItems);
    let totalRecover = zeroMap(recoverItems);

    people.forEach((p, idx) => {
      if (rowsPerPage > 0 && pageRowCount >= rowsPerPage) {
        renderRows.push({
          kind: "page-subtotal",
          label: `Cộng trang ${pageNum}`,
          issue: Object.assign({}, pageIssue),
          recover: Object.assign({}, pageRecover)
        });
        renderRows.push({
          kind: "carry-forward",
          label: `Mang sang trang ${pageNum + 1}`,
          issue: Object.assign({}, totalIssue),
          recover: Object.assign({}, totalRecover)
        });
        pageNum++;
        pageRowCount = 0;
        pageIssue = zeroMap(issueItems);
        pageRecover = zeroMap(recoverItems);
        renderRows.push({
          kind: "brought-forward",
          label: `Từ trang ${pageNum - 1} chuyển sang`,
          issue: Object.assign({}, totalIssue),
          recover: Object.assign({}, totalRecover)
        });
        // Re-show unit header on new page
        lastUnitId = null;
      }

      if (p.unitId !== lastUnitId) {
        lastUnitId = p.unitId;
        const u = unitMap.get(p.unitId);
        renderRows.push({
          kind: "unit-header",
          unit: u,
          count: unitCounts.get(p.unitId) || 0
        });
      }

      const pEntry = entries[p.id] || { issue: {}, recover: {}, note: "" };
      const pIssue = pEntry.issue || {};
      const pRecover = pEntry.recover || {};

      const roundQ = (v) => Math.round((Number(v) || 0) * 10000) / 10000;
      issueItems.forEach((it) => {
        const q = roundQ(pIssue[it.id]);
        pageIssue[it.id] = roundQ(pageIssue[it.id] + q);
        totalIssue[it.id] = roundQ(totalIssue[it.id] + q);
      });
      recoverItems.forEach((it) => {
        const q = roundQ(pRecover[it.id]);
        pageRecover[it.id] = roundQ(pageRecover[it.id] + q);
        totalRecover[it.id] = roundQ(totalRecover[it.id] + q);
      });

      renderRows.push({
        kind: "person",
        tt: idx + 1,
        person: p,
        issue: pIssue,
        recover: pRecover,
        note: pEntry.note || ""
      });
      pageRowCount++;
    });

    if (people.length > 0) {
      if (rowsPerPage > 0 && pageNum > 1) {
        renderRows.push({
          kind: "page-subtotal",
          label: `Cộng trang ${pageNum}`,
          issue: Object.assign({}, pageIssue),
          recover: Object.assign({}, pageRecover)
        });
      }
      renderRows.push({
        kind: "grand-total",
        label: "TỔNG CỘNG",
        issue: Object.assign({}, totalIssue),
        recover: Object.assign({}, totalRecover)
      });
    }

    // Build Size Summary (Bảng TỔNG HỢP CỠ SỐ) from actual issued quantities
    const sizeGroups = [
      { key: "Quân phục", label: "Q.Phục", rows: [] },
      { key: "Giày dép", label: "Giày", rows: [] },
      { key: "Mũ", label: "Mũ", rows: [] }
    ];
    const noSizeSummary = [];

    issueItems.forEach((it) => {
      const counts = {};
      let rowTotal = 0;

      people.forEach((p) => {
        const q = Math.round((Number((entries[p.id] && entries[p.id].issue && entries[p.id].issue[it.id]) || 0)) * 10000) / 10000;
        if (q <= 0) return;
        rowTotal = Math.round((rowTotal + q) * 10000) / 10000;

        let sz = "";
        if (it.sizeGroup === "Quân phục") sz = p.uniformSize || "4b";
        else if (it.sizeGroup === "Giày dép") sz = String(p.shoeSize || "40");
        else if (it.sizeGroup === "Mũ") sz = String(p.hatSize || "56");

        if (sz) counts[sz] = Math.round(((counts[sz] || 0) + q) * 10000) / 10000;
      });

      if (it.sizeGroup === "Không cỡ số") {
        noSizeSummary.push({ item: it, total: rowTotal });
      } else {
        const grp = sizeGroups.find((g) => g.key === it.sizeGroup);
        if (grp) grp.rows.push({ item: it, counts, total: rowTotal });
      }
    });

    // Compute entitlementRatio & allocationGroups metadata per issue item and person
    const itemRatioMap = {};
    issueItems.forEach((it) => {
      itemRatioMap[it.id] = { ratios: new Set(), receivedCount: 0, eligibleCount: 0, ratioLabel: "100%", minRatio: 100 };
    });

    const yearMeta = getYearEntitlementItemMeta(snap, batch.year);
    const itemGroupMap = {};
    yearMeta.itemGroupMeta.forEach((arr, iid) => {
      itemGroupMap[iid] = arr;
    });

    const personGroupMap = {};
    const activeGroupRegistry = new Map();
    const isClosedBatch = batch.status === "Đã chốt sổ";

    if (global.QTRuleEngine && people.length > 0) {
      const allocMap = global.QTRuleEngine.buildCohortAllocation(people, batch.year, {
        packages: snap.entitlementPackages || [],
        unitMap,
        includeDischarged: Boolean(batch.includeDischarged)
      });
      people.forEach((p) => {
        const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, batch.year, {
          packages: snap.entitlementPackages || [],
          overrides: snap.entitlementOverrides || [],
          itemsMap,
          unitMap,
          allocationMap: allocMap,
          includeDischarged: Boolean(batch.includeDischarged),
          getPriceFn: null
        });
        const pEntry = entries[p.id] || {};
        const pIssue = pEntry.issue || {};

        let pGroups = ev.groupAllocations || [];
        if (isClosedBatch && Array.isArray(pEntry.groupAllocations) && pEntry.groupAllocations.length > 0) {
          pGroups = pEntry.groupAllocations.map((savedG) => {
            const liveG = pGroups.find((lg) => lg.pkgId === savedG.pkgId && lg.groupId === savedG.groupId);
            return Object.assign({}, liveG || {}, savedG);
          });
        }
        personGroupMap[p.id] = pGroups;

        pGroups.forEach((g) => {
          const gKey = `${g.pkgId}__${g.groupId}`;
          if (!activeGroupRegistry.has(gKey)) {
            activeGroupRegistry.set(gKey, {
              pkgId: g.pkgId,
              pkgCode: g.pkgCode || "",
              pkgName: g.pkgName || "",
              groupId: g.groupId,
              groupName: g.groupName,
              options: (g.options || []).map((o) => ({
                optionId: o.optionId,
                optionName: o.optionName,
                ratio: o.ratio,
                itemIds: o.itemIds || [],
                count: 0
              })),
              noneCount: 0
            });
          }
          const reg = activeGroupRegistry.get(gKey);
          if (g.selectedOptionId) {
            const optReg = reg.options.find((o) => o.optionId === g.selectedOptionId);
            if (optReg) optReg.count++;
          } else {
            reg.noneCount++;
          }
        });

        issueItems.forEach((it) => {
          const rm = itemRatioMap[it.id];
          const matchedLine = ev.lines.find((l) => l.itemId === it.id);
          const skippedLine = (ev.percentageSkipped || []).find((x) => x.itemId === it.id);
          if (matchedLine) {
            rm.eligibleCount++;
            (matchedLine.ratios || [matchedLine.entitlementRatio || 100]).forEach((rt) => rm.ratios.add(Number(rt) || 100));
          } else if (skippedLine) {
            rm.eligibleCount++;
            rm.ratios.add(Number(skippedLine.pct) || 100);
          }
          if ((Number(pIssue[it.id]) || 0) > 0) {
            rm.receivedCount++;
          }
        });
      });
    }
    Object.values(itemRatioMap).forEach((rm) => {
      const arr = Array.from(rm.ratios).filter((x) => x > 0).sort((a, b) => a - b);
      rm.minRatio = arr.length > 0 ? arr[0] : 100;
      rm.ratioLabel = arr.length === 0 ? "100%" : (arr.length === 1 ? `${arr[0]}%` : `${arr.join("/")}%`);
    });

    const activeGroups = Array.from(activeGroupRegistry.values());
    const hasAllocationGroups = activeGroups.length > 0;

    // Attach group summary text onto each person row for Excel/Docx/UI reuse
    renderRows.forEach((r) => {
      if (r.kind === "person" && r.person) {
        const gs = personGroupMap[r.person.id] || [];
        r.groupAllocations = gs;
        r.groupSummaryText = gs.map((g) => g.selectedOptionName).join(" | ");
      }
    });

    return {
      people,
      issueItems,
      recoverItems,
      renderRows,
      totalIssue,
      totalRecover,
      sizeGroups,
      noSizeSummary,
      itemRatioMap,
      itemGroupMap,
      personGroupMap,
      activeGroups,
      hasAllocationGroups,
      totalPages: pageNum
    };
  }

  function render() {
    const container = document.getElementById("tab-distribution");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const batches = (snap.distributionBatches || [])
      .slice()
      .sort((a, b) => String(b.batchDate || "").localeCompare(String(a.batchDate || "")) || a.code.localeCompare(b.code));

    if (!viewState.selectedBatchId || !batches.some((b) => b.id === viewState.selectedBatchId)) {
      viewState.selectedBatchId = batches.length > 0 ? batches[0].id : null;
    }

    const activeBatch = batches.find((b) => b.id === viewState.selectedBatchId) || null;
    const batchOpts = batches
      .map((b) => `<option value="${esc(b.id)}" ${activeBatch && activeBatch.id === b.id ? "selected" : ""}>[${esc(b.code)}] ${esc(b.name)} (${b.batchDate})</option>`)
      .join("");

    if (!activeBatch) {
      container.innerHTML = `
        <div class="toolbar no-print">
          <div class="toolbar-row">
            <strong>Chưa có đợt cấp phát / thu hồi nào</strong>
            <button class="btn btn-primary" id="btn-new-batch">+ Tạo Đợt Cấp phát / Thu hồi</button>
          </div>
        </div>
        <div class="card">
          <div class="empty-state">Hãy nhấn "+ Tạo Đợt Cấp phát / Thu hồi" để lập danh sách cấp phát và thu hồi quân trang.</div>
        </div>
      `;
      document.getElementById("btn-new-batch").addEventListener("click", () => openBatchConfigModal(null));
      return;
    }

    const model = buildSheetModel(activeBatch, snap);
    const searchNorm = normalizeVi(viewState.itemSearch);
    const searchTokens = searchNorm ? searchNorm.split(/\s+/).filter(Boolean) : [];
    const matchesItemSearch = (it) => {
      if (searchTokens.length === 0) return true;
      const grpList = (model.itemGroupMap && model.itemGroupMap[it.id]) || [];
      const grpText = grpList.map((g) => `${g.groupName} ${g.optionName}`).join(" ");
      const hay = normalizeVi(`${it.code} ${it.name} ${it.unitOfMeasure} ${grpText}`);
      return searchTokens.every((tk) => hay.includes(tk));
    };

    const visibleIssueItems = model.issueItems.filter(matchesItemSearch);
    const visibleRecoverItems = model.recoverItems.filter(matchesItemSearch);
    const totalItemCols = visibleIssueItems.length + visibleRecoverItems.length;
    const extraGroupCol = model.hasAllocationGroups ? 1 : 0;
    const fullColspan = 9 + extraGroupCol + totalItemCols; // TT, Name, Year, Rank, 3 sizes, items..., [Group], Sign, Note

    const issueHeadersHtml = visibleIssueItems.map((it) => {
      const rm = model.itemRatioMap && model.itemRatioMap[it.id];
      const grpList = (model.itemGroupMap && model.itemGroupMap[it.id]) || [];
      const ratioHtml = rm && rm.minRatio < 100
        ? `<div class="th-item-uom" style="color:var(--warning);font-weight:700;" title="Áp dụng tỷ lệ ${esc(rm.ratioLabel)} quân số (${rm.receivedCount}/${rm.eligibleCount} QN thực nhận)">TL ${esc(rm.ratioLabel)} (${rm.receivedCount}/${rm.eligibleCount} QN)</div>`
        : "";
      const grpHtml = grpList.length > 0
        ? `<div class="th-item-uom" style="color:var(--info);font-weight:700;" title="Nhóm ràng buộc: ${esc(grpList.map((g) => `${g.groupName} → ${g.optionName}`).join("; "))}">🔗 ${esc(grpList.map((g) => `${g.optionName} (${g.ratio}%)`).join(", "))}</div>`
        : "";
      return `
      <th class="col-item col-issue" title="${esc(it.code)} - ${esc(it.name)} (${esc(it.unitOfMeasure)})${rm && rm.minRatio < 100 ? ` · Tỷ lệ ${rm.ratioLabel}` : ""}">
        <div class="th-item-name">${esc(it.name)}</div>
        <div class="th-item-uom">(${esc(it.unitOfMeasure)})</div>
        ${ratioHtml}${grpHtml}
      </th>
    `;
    }).join("");

    const recoverHeadersHtml = visibleRecoverItems.map((it, idx) => {
      const grpList = (model.itemGroupMap && model.itemGroupMap[it.id]) || [];
      const grpHtml = grpList.length > 0
        ? `<div class="th-item-uom" style="color:var(--info);font-weight:700;">🔗 ${esc(grpList.map((g) => g.optionName).join(", "))}</div>`
        : "";
      return `
      <th class="col-item col-recover ${idx === 0 ? "col-recover-start" : ""}" title="THU HỒI: ${esc(it.code)} - ${esc(it.name)}">
        <div class="th-item-name">${esc(it.name)}</div>
        <div class="th-item-uom">(${esc(it.unitOfMeasure)})</div>
        ${grpHtml}
      </th>
    `;
    }).join("");

    const renderSummaryCells = (issueMap, recoverMap) => {
      const iCells = visibleIssueItems.map((it) => `<td class="text-right"><strong>${issueMap[it.id] || 0}</strong></td>`).join("");
      const rCells = visibleRecoverItems.map((it, idx) => `<td class="text-right ${idx === 0 ? "col-recover-start" : ""}"><strong>${recoverMap[it.id] || 0}</strong></td>`).join("");
      return iCells + rCells;
    };

    const bodyRowsHtml = model.renderRows.map((row) => {
      if (row.kind === "unit-header") {
        const u = row.unit;
        return `
          <tr class="dist-unit-row">
            <td colspan="${fullColspan}">
              🏛️ <strong>${u ? esc(u.name) : "Đơn vị khác"}</strong>
              <span class="hint-text">(${u ? esc(u.code) : ""} · Thứ tự #${u ? u.sortOrder : "?"} · ${row.count} quân nhân)</span>
            </td>
          </tr>
        `;
      }
      if (row.kind === "page-subtotal" || row.kind === "carry-forward" || row.kind === "brought-forward" || row.kind === "grand-total") {
        const cls = row.kind === "grand-total"
          ? "dist-grand-row"
          : (row.kind === "carry-forward" ? "dist-carry-row" : "dist-subtotal-row");
        return `
          <tr class="${cls}">
            <td colspan="7" class="text-right"><strong>${esc(row.label)}</strong></td>
            ${renderSummaryCells(row.issue, row.recover)}
            ${model.hasAllocationGroups ? "<td></td>" : ""}
            <td></td>
            <td></td>
          </tr>
        `;
      }

      const p = row.person;
      const issueCells = visibleIssueItems.map((it) => {
        const val = Number(row.issue[it.id]) || 0;
        return `
          <td class="col-cell-input">
            <input type="number" min="0" step="any" class="cell-num-input ${val > 0 ? "nonzero" : ""}"
              data-pid="${esc(p.id)}" data-side="issue" data-iid="${esc(it.id)}"
              value="${val === 0 ? "" : val}" placeholder="0" aria-label="${esc(p.fullName)} - ${esc(it.name)}" ${activeBatch.status === "Đã chốt sổ" ? "disabled" : ""} />
          </td>
        `;
      }).join("");

      const recoverCells = visibleRecoverItems.map((it, idx) => {
        const val = Number(row.recover[it.id]) || 0;
        return `
          <td class="col-cell-input ${idx === 0 ? "col-recover-start" : ""}">
            <input type="number" min="0" step="any" class="cell-num-input recover ${val > 0 ? "nonzero" : ""}"
              data-pid="${esc(p.id)}" data-side="recover" data-iid="${esc(it.id)}"
              value="${val === 0 ? "" : val}" placeholder="0" aria-label="Thu hồi ${esc(p.fullName)} - ${esc(it.name)}" ${activeBatch.status === "Đã chốt sổ" ? "disabled" : ""} />
          </td>
        `;
      }).join("");

      let groupCellHtml = "";
      if (model.hasAllocationGroups) {
        const pGroups = row.groupAllocations || [];
        if (pGroups.length === 0) {
          groupCellHtml = `<td class="text-center text-muted">—</td>`;
        } else {
          const selectors = pGroups.map((g) => {
            const autoOpt = (g.options || []).find((o) => o.optionId === g.autoOptionId);
            const autoLabel = autoOpt ? autoOpt.optionName : "Không nhận";
            const curVal = g.isManual ? (g.selectedOptionId || "NONE") : "__AUTO__";
            if (activeBatch.status === "Đã chốt sổ") {
              return `<span class="badge ${g.selectedOptionId ? "badge-blue" : "badge-neutral"}">${esc(g.selectedOptionName)}</span>`;
            }
            return `
              <select class="select dist-group-select" style="font-size:11.5px;padding:3px 6px;min-width:145px;"
                data-grp-pid="${esc(p.id)}" data-grp-pkg="${esc(g.pkgId)}" data-grp-id="${esc(g.groupId)}"
                title="${esc(g.groupName)}">
                <option value="__AUTO__" ${curVal === "__AUTO__" ? "selected" : ""}>🤖 Tự động (${esc(autoLabel)})</option>
                ${(g.options || []).map((o) => `
                  <option value="${esc(o.optionId)}" ${curVal === o.optionId ? "selected" : ""}>${esc(o.optionName)} (${o.ratio}%)</option>
                `).join("")}
                <option value="NONE" ${curVal === "NONE" ? "selected" : ""}>🚫 Không nhận</option>
              </select>
            `;
          }).join("<div style='height:3px;'></div>");
          groupCellHtml = `<td style="padding:3px 5px;vertical-align:middle;">${selectors}</td>`;
        }
      }

      return `
        <tr>
          <td class="text-center">${row.tt}</td>
          <td class="col-name"><strong>${esc(p.fullName)}</strong></td>
          <td class="text-center">${p.enlistYear}</td>
          <td class="text-center">${esc(p.rank)}</td>
          <td class="text-center">${esc(p.uniformSize || "")}</td>
          <td class="text-center">${esc(p.shoeSize || "")}</td>
          <td class="text-center">${esc(p.hatSize || "")}</td>
          ${issueCells}
          ${recoverCells}
          ${groupCellHtml}
          <td class="col-sign"></td>
          <td class="col-note">
            <input type="text" class="cell-text-input" data-pid="${esc(p.id)}" data-side="note" value="${esc(row.note)}" placeholder="Ghi chú..." />
          </td>
        </tr>
      `;
    }).join("");

    // Size summary table columns: 15 uniform + 10 shoe + 6 hat = 31 size columns + Group + Item Name + Cộng
    const allSizeCols = [...UNIFORM_COLS, ...SHOE_COLS, ...HAT_COLS];
    const sizeSummaryRowsHtml = [];

    model.sizeGroups.forEach((grp) => {
      if (grp.rows.length === 0) return;
      grp.rows.forEach((r, idx) => {
        const cells = allSizeCols.map((sz) => {
          const v = r.counts[sz] || 0;
          return `<td class="text-center ${v > 0 ? "sz-nonzero" : "sz-zero"}">${v > 0 ? v : ""}</td>`;
        }).join("");
        sizeSummaryRowsHtml.push(`
          <tr>
            ${idx === 0 ? `<td rowspan="${grp.rows.length}" class="sz-group-cell"><strong>${esc(grp.label)}</strong></td>` : ""}
            <td class="sz-item-name">${esc(r.item.name)} <span class="hint-text">(${esc(r.item.unitOfMeasure)})</span></td>
            ${cells}
            <td class="text-right"><strong>${r.total}</strong></td>
          </tr>
        `);
      });
    });

    const noSizeHtml = model.noSizeSummary.length > 0
      ? `
        <div class="no-size-summary">
          <strong>Mặt hàng dùng chung (không phân cỡ số):</strong>
          ${model.noSizeSummary.map((x) => `<span class="badge badge-neutral" style="margin:2px 4px;">${esc(x.item.name)}: <strong>${x.total}</strong> ${esc(x.item.unitOfMeasure)}</span>`).join("")}
        </div>
      `
      : "";

    const itemsMapForGroups = new Map(snap.items.map((i) => [i.id, i]));
    const activeGroupsBannerHtml = model.activeGroups.length > 0
      ? `
        <div class="card no-print" style="margin-bottom:12px;padding:10px 14px;background:#f4f9f6;border-color:var(--primary);">
          <div style="font-weight:700;color:var(--primary);margin-bottom:4px;">🔗 Nhóm cấp phát đi kèm / Loại trừ lẫn nhau đang áp dụng trong đợt (${model.activeGroups.length})</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:12.5px;">
            ${model.activeGroups.map((g) => {
        const optsDesc = g.options.map((o) => {
          const names = o.itemIds.map((id) => {
            const it = itemsMapForGroups.get(id);
            return it ? it.name : id;
          });
          return `<span class="badge badge-blue">${esc(o.optionName)} (${o.ratio}%): <strong>${o.count} QN</strong></span> [${names.map((n) => esc(n)).join(" + ")}]`;
        }).join(" &nbsp;↔&nbsp; ");
        const nonePart = g.noneCount > 0 ? ` · <span class="badge badge-neutral">Không nhận: ${g.noneCount} QN</span>` : "";
        return `<div><strong>${esc(g.groupName)}</strong> (${esc(g.pkgCode)}): ${optsDesc}${nonePart}</div>`;
      }).join("")}
          </div>
        </div>
      `
      : "";

    container.innerHTML = `
      <div class="toolbar no-print">
        <div class="toolbar-row">
          <div class="filter-group">
            <label for="dist-batch-select" style="font-weight:600;">Đợt Cấp phát / Thu hồi:</label>
            <select id="dist-batch-select" class="select" style="min-width:260px;">${batchOpts}</select>
            <input type="search" id="dist-item-search" class="input search-input" style="min-width:220px;"
              placeholder="🔍 Lọc cột mặt hàng theo tên (VD: ao chit gau)..." value="${esc(viewState.itemSearch)}" />
            ${searchTokens.length > 0 ? `<span class="badge badge-blue">Đang hiện ${totalItemCols}/${model.issueItems.length + model.recoverItems.length} cột</span>` : ""}
            <label for="dist-rows-page" style="font-size:12.5px;color:var(--text-secondary);">Ngắt trang:</label>
            <select id="dist-rows-page" class="select">
              <option value="0" ${Number(activeBatch.rowsPerPage) === 0 ? "selected" : ""}>Không ngắt trang</option>
              <option value="8" ${Number(activeBatch.rowsPerPage) === 8 ? "selected" : ""}>8 dòng / trang</option>
              <option value="15" ${Number(activeBatch.rowsPerPage) === 15 ? "selected" : ""}>15 dòng / trang</option>
              <option value="20" ${Number(activeBatch.rowsPerPage) === 20 ? "selected" : ""}>20 dòng / trang</option>
              <option value="25" ${Number(activeBatch.rowsPerPage) === 25 ? "selected" : ""}>25 dòng / trang</option>
            </select>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <span class="badge ${activeBatch.status === "Đã chốt sổ" ? "badge-amber" : "badge-green"}">
              ${activeBatch.status === "Đã chốt sổ" ? "🔒 Đã chốt sổ" : "🔄 Đồng bộ động"}
            </span>
            <button class="btn btn-outline btn-sm" id="btn-autofill-entitlements" title="Tự động điền lại cột Cấp phát theo Tiêu chuẩn năm (Bước 2)" ${activeBatch.status === "Đã chốt sổ" ? "disabled" : ""}>🔄 Điền từ Tiêu chuẩn</button>
            <button class="btn btn-outline btn-sm" id="btn-edit-batch">⚙️ Cấu hình đợt</button>
            <button class="btn btn-outline btn-sm" id="btn-new-batch">+ Tạo đợt mới</button>
            <button class="btn btn-soft-danger btn-sm" id="btn-del-batch">Xóa đợt</button>
            <button class="btn btn-outline btn-sm" id="btn-export-batch-xlsx">📊 Xuất Excel (.xlsx)</button>
            <button class="btn btn-outline btn-sm" id="btn-export-batch-docx">📄 Xuất Word (.docx)</button>
            <button class="btn btn-outline btn-sm" id="btn-snapshot-batch">🔒 Chốt kỳ</button>
            <button class="btn btn-primary btn-sm" id="btn-print-sheet">🖨️ In biểu mẫu (A4)</button>
          </div>
        </div>
      </div>

      ${activeGroupsBannerHtml}

      <div class="print-sheet">
        <div class="sheet-header-block">
          <div class="sheet-header-left">
            <div><strong>ĐƠN VỊ: TRUNG ĐOÀN 101</strong></div>
            <div>BAN HẬU CẦN - KỸ THUẬT / QUÂN NHU</div>
          </div>
          <div class="sheet-header-center">
            <h2>${esc(activeBatch.name.toUpperCase())}</h2>
            <div class="sheet-meta">
              Mã đợt: <strong>${esc(activeBatch.code)}</strong> · Năm: <strong>${activeBatch.year}</strong> · Ngày lập: <strong>${esc(activeBatch.batchDate)}</strong> · Quân số: <strong>${model.people.length}</strong> (${model.issueItems.length} cột cấp phát / ${model.recoverItems.length} cột thu hồi)
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;">
          <div class="table-wrap">
            <table class="dist-table" id="dist-main-table">
              <thead>
                <tr>
                  <th rowspan="3" class="text-center">TT</th>
                  <th rowspan="3">HỌ VÀ TÊN</th>
                  <th rowspan="3" class="text-center">Nhập<br/>ngũ</th>
                  <th rowspan="3" class="text-center">Cấp<br/>bậc</th>
                  <th colspan="3" rowspan="2" class="text-center">CỠ SỐ</th>
                  ${totalItemCols > 0 ? `<th colspan="${totalItemCols}" class="text-center">MẶT HÀNG CẤP PHÁT, THU HỒI</th>` : ""}
                  ${model.hasAllocationGroups ? `<th rowspan="3" class="text-center" style="min-width:155px;">Tổ hợp<br/>cấp phát</th>` : ""}
                  <th rowspan="3" class="text-center col-sign-th">Ký nhận</th>
                  <th rowspan="3" class="col-note-th">Ghi chú</th>
                </tr>
                <tr>
                  ${visibleIssueItems.length > 0 ? `<th colspan="${visibleIssueItems.length}" class="text-center th-group-issue">CẤP PHÁT</th>` : ""}
                  ${visibleRecoverItems.length > 0 ? `<th colspan="${visibleRecoverItems.length}" class="text-center th-group-recover col-recover-start">THU HỒI</th>` : ""}
                </tr>
                <tr>
                  <th class="text-center th-sub">Quân<br/>phục</th>
                  <th class="text-center th-sub">Giày,<br/>dép</th>
                  <th class="text-center th-sub">Mũ</th>
                  ${issueHeadersHtml}
                  ${recoverHeadersHtml}
                </tr>
              </thead>
              <tbody>
                ${bodyRowsHtml || `<tr><td colspan="${fullColspan}" class="empty-state">Chưa có quân nhân nào trong đợt này.</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">BẢNG TỔNG HỢP CỠ SỐ QUÂN TRANG THỰC CẤP</h3>
            <span class="hint-text">Tự động cộng dồn theo số lượng thực cấp và cỡ số của từng quân nhân</span>
          </div>
          <div class="table-wrap">
            <table class="size-summary-table" id="dist-size-summary">
              <thead>
                <tr>
                  <th rowspan="2">Nhóm</th>
                  <th rowspan="2">Tên quân trang</th>
                  <th colspan="${UNIFORM_COLS.length}" class="text-center">Cỡ Quân phục</th>
                  <th colspan="${SHOE_COLS.length}" class="text-center">Cỡ Giày, dép</th>
                  <th colspan="${HAT_COLS.length}" class="text-center">Cỡ Mũ</th>
                  <th rowspan="2" class="text-right">Cộng</th>
                </tr>
                <tr>
                  ${UNIFORM_COLS.map((s) => `<th class="text-center th-sz">${esc(s)}</th>`).join("")}
                  ${SHOE_COLS.map((s) => `<th class="text-center th-sz">${esc(s)}</th>`).join("")}
                  ${HAT_COLS.map((s) => `<th class="text-center th-sz">${esc(s)}</th>`).join("")}
                </tr>
              </thead>
              <tbody>
                ${sizeSummaryRowsHtml.join("") || `<tr><td colspan="${allSizeCols.length + 3}" class="empty-state">Chưa có mặt hàng phân cỡ số trong phần Cấp phát.</td></tr>`}
              </tbody>
            </table>
          </div>
          ${noSizeHtml}
        </div>

        <div class="print-signatures">
          <div>
            <div><strong>NGƯỜI LẬP BIỂU</strong></div>
            <div class="sig-note">(Ký, ghi rõ họ tên)</div>
          </div>
          <div>
            <div><strong>TRƯỞNG BAN QUÂN NHU</strong></div>
            <div class="sig-note">(Ký, ghi rõ họ tên)</div>
          </div>
          <div>
            <div><strong>THỦ TRƯỞNG ĐƠN VỊ</strong></div>
            <div class="sig-note">(Ký, đóng dấu)</div>
          </div>
        </div>
      </div>
    `;

    // Wire toolbar events
    document.getElementById("dist-batch-select").addEventListener("change", (e) => {
      viewState.selectedBatchId = e.target.value;
      render();
    });

    const itemSearchEl = document.getElementById("dist-item-search");
    if (itemSearchEl) {
      itemSearchEl.addEventListener("input", (e) => {
        viewState.itemSearch = e.target.value;
        render();
        const nextInp = document.getElementById("dist-item-search");
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
        }
      });
    }

    document.getElementById("dist-rows-page").addEventListener("change", async (e) => {
      activeBatch.rowsPerPage = Number(e.target.value);
      await global.QTDB.saveDistributionBatch(activeBatch);
      render();
    });

    document.getElementById("btn-new-batch").addEventListener("click", () => openBatchConfigModal(null));
    document.getElementById("btn-edit-batch").addEventListener("click", () => openBatchConfigModal(activeBatch));
    document.getElementById("btn-print-sheet").addEventListener("click", () => global.print());
    document.getElementById("btn-export-batch-xlsx").addEventListener("click", () => {
      const blob = global.QTExcel.exportDistributionBatchToExcel(activeBatch, model);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeBatch.code.toLowerCase()}-${activeBatch.batchDate}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      global.QTApp.toast(`Đã xuất Excel biểu mẫu ${activeBatch.code}.`);
    });
    document.getElementById("btn-export-batch-docx").addEventListener("click", () => {
      const blob = global.QTDocx.exportDistributionBatchToDocx(activeBatch, model);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeBatch.code.toLowerCase()}-${activeBatch.batchDate}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      global.QTApp.toast(`Đã xuất Word (.docx) biểu mẫu ${activeBatch.code}.`);
    });
    document.getElementById("btn-snapshot-batch").addEventListener("click", () => {
      if (global.QTUISnapshots) {
        global.QTUISnapshots.openCreateSnapshotModal({
          periodType: "Đợt cấp phát",
          year: activeBatch.year,
          batchId: activeBatch.id,
          code: `CHOT-${activeBatch.code}`,
          name: `Chốt sổ ${activeBatch.name}`
        });
      }
    });

    document.getElementById("btn-del-batch").addEventListener("click", async () => {
      const ok = await global.QTApp.confirmDialog(
        "Xóa đợt cấp phát / thu hồi?",
        `Bạn chắc chắn muốn xóa đợt "${activeBatch.code} - ${activeBatch.name}"?`,
        true
      );
      if (!ok) return;
      await global.QTDB.deleteDistributionBatch(activeBatch.id);
      viewState.selectedBatchId = null;
      global.QTApp.refreshAll();
      global.QTApp.toast(`Đã xóa đợt ${activeBatch.code}.`);
    });

    document.getElementById("btn-autofill-entitlements").addEventListener("click", async () => {
      const ok = await global.QTApp.confirmDialog(
        "Điền lại định mức từ Tiêu chuẩn năm?",
        `Các ô số lượng Cấp phát của đợt "${activeBatch.code}" sẽ được điền lại theo quy tắc & ngoại lệ của Năm ${activeBatch.year} (phần Thu hồi và Ghi chú được giữ nguyên).`
      );
      if (!ok) return;
      autoFillBatchFromEntitlements(activeBatch, snap);
      await global.QTDB.saveDistributionBatch(activeBatch);
      render();
      global.QTApp.toast("Đã tự động điền định mức từ Tiêu chuẩn năm.");
    });

    // Live spreadsheet cell edits (commit on change/blur or debounced input without breaking focus)
    const tableEl = document.getElementById("dist-main-table");
    let saveTimer = null;

    const persistCell = (inputEl) => {
      const pid = inputEl.dataset.pid;
      const side = inputEl.dataset.side;
      const iid = inputEl.dataset.iid;
      if (!activeBatch.entries[pid]) {
        activeBatch.entries[pid] = { issue: {}, recover: {}, note: "", manualIssue: {} };
      }
      if (side === "note") {
        activeBatch.entries[pid].note = inputEl.value;
      } else {
        const rawVal = Number(inputEl.value);
        const val = (Number.isFinite(rawVal) && rawVal > 0)
          ? Math.round(rawVal * 10000) / 10000
          : 0;
        if (!activeBatch.entries[pid][side]) activeBatch.entries[pid][side] = {};
        activeBatch.entries[pid][side][iid] = val;
        if (side === "issue") {
          if (!activeBatch.entries[pid].manualIssue) activeBatch.entries[pid].manualIssue = {};
          activeBatch.entries[pid].manualIssue[iid] = true;
        }
        inputEl.classList.toggle("nonzero", val > 0);
      }
      clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        await global.QTDB.saveDistributionBatch(activeBatch);
      }, 250);
    };

    tableEl.querySelectorAll(".cell-num-input").forEach((inp) => {
      inp.addEventListener("input", () => persistCell(inp));
      inp.addEventListener("change", async () => {
        clearTimeout(saveTimer);
        persistCell(inp);
        await global.QTDB.saveDistributionBatch(activeBatch);
        // Re-render summaries when user finishes editing cell
        const focusMeta = { pid: inp.dataset.pid, side: inp.dataset.side, iid: inp.dataset.iid };
        render();
        const nextFocus = document.querySelector(
          `.cell-num-input[data-pid="${focusMeta.pid}"][data-side="${focusMeta.side}"][data-iid="${focusMeta.iid}"]`
        );
        if (nextFocus) nextFocus.focus();
      });
    });

    tableEl.querySelectorAll(".cell-text-input").forEach((inp) => {
      inp.addEventListener("input", () => persistCell(inp));
      inp.addEventListener("change", async () => {
        clearTimeout(saveTimer);
        persistCell(inp);
        await global.QTDB.saveDistributionBatch(activeBatch);
      });
    });

    tableEl.querySelectorAll(".dist-group-select").forEach((sel) => {
      sel.addEventListener("change", async () => {
        const pid = sel.dataset.grpPid;
        const pkgId = sel.dataset.grpPkg;
        const groupId = sel.dataset.grpId;
        const optVal = sel.value;
        try {
          const res = await global.QTDB.setPersonnelGroupOption(
            activeBatch.year,
            pid,
            pkgId,
            groupId,
            optVal,
            "Đổi tổ hợp tại Cấp phát & Thu hồi"
          );
          render();
          global.QTApp.toast(
            res
              ? `Đã chuyển tổ hợp thành "${res.selectedOptionName}" và đồng bộ danh sách cấp phát / dự toán.`
              : "Đã cập nhật tổ hợp cấp phát."
          );
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      });
    });
  }

  function autoFillBatchFromEntitlements(batch, snap) {
    const unitMap = new Map(snap.units.map((u) => [u.id, u]));
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    const entries = batch.entries || {};
    const issueIds = batch.issueItemIds || [];
    const batchPersonnel = (batch.personnelIds || [])
      .map((pid) => snap.personnel.find((x) => x.id === pid))
      .filter(Boolean);
    const allocationMap = global.QTRuleEngine.buildCohortAllocation(batchPersonnel, batch.year, {
      packages: snap.entitlementPackages || [],
      unitMap,
      includeDischarged: Boolean(batch.includeDischarged)
    });

    (batch.personnelIds || []).forEach((pid) => {
      const p = snap.personnel.find((x) => x.id === pid);
      if (!p) return;
      if (!entries[pid]) entries[pid] = { issue: {}, recover: {}, note: "", manualIssue: {} };
      const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, batch.year, {
        packages: snap.entitlementPackages || [],
        overrides: snap.entitlementOverrides || [],
        itemsMap,
        unitMap,
        allocationMap,
        includeDischarged: Boolean(batch.includeDischarged),
        getPriceFn: null
      });
      const newIssue = {};
      ev.lines.forEach((l) => {
        if (issueIds.includes(l.itemId) && l.finalQty > 0) {
          newIssue[l.itemId] = l.finalQty;
        }
      });
      entries[pid].issue = newIssue;
      entries[pid].manualIssue = {};
      entries[pid].groupAllocations = (ev.groupAllocations || []).map((g) => ({
        pkgId: g.pkgId,
        groupId: g.groupId,
        groupName: g.groupName,
        selectedOptionId: g.selectedOptionId,
        selectedOptionName: g.selectedOptionName,
        isManual: Boolean(g.isManual)
      }));
    });
    batch.entries = entries;
  }

  function openBatchConfigModal(batch) {
    const isEdit = Boolean(batch);
    const snap = global.QTDB.getSnapshot();
    const unitsSorted = global.QTDB.getUnitsSorted();

    const defaultYear = batch ? Number(batch.year) : (Number(snap.meta && snap.meta.activeEntitlementYear) || 2026);
    const selectedIssue = new Set((batch && batch.issueItemIds) || []);
    const selectedRecover = new Set((batch && batch.recoverItemIds) || []);
    const selectedUnits = new Set((batch && batch.unitFilterIds) || []);
    let itemSearchQuery = "";

    const itemsSortedAll = snap.items.slice().sort((a, b) => a.code.localeCompare(b.code, "vi"));

    const getModalYear = () => {
      const yEl = document.getElementById("bc-year");
      return yEl ? (parseInt(yEl.value, 10) || defaultYear) : defaultYear;
    };

    const getFilteredModalItems = () => {
      const yr = getModalYear();
      const yearMeta = getYearEntitlementItemMeta(snap, yr);
      const standardItems = itemsSortedAll.filter((it) => yearMeta.allowedItemIds.has(it.id));
      const hiddenOutOfStdCount = itemsSortedAll.length - standardItems.length;

      const qNorm = normalizeVi(itemSearchQuery);
      const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
      const matchedItems = tokens.length === 0
        ? standardItems
        : standardItems.filter((it) => {
          const grpList = yearMeta.itemGroupMeta.get(it.id) || [];
          const grpText = grpList.map((g) => `${g.groupName} ${g.optionName}`).join(" ");
          const hay = normalizeVi(`${it.code} ${it.name} ${it.unitOfMeasure} ${grpText}`);
          return tokens.every((tk) => hay.includes(tk));
        });

      return { yr, yearMeta, standardItems, matchedItems, hiddenOutOfStdCount };
    };

    const renderItemChecklists = () => {
      const { yr, yearMeta, standardItems, matchedItems, hiddenOutOfStdCount } = getFilteredModalItems();
      const issueHost = document.getElementById("bc-issue-list");
      const recoverHost = document.getElementById("bc-recover-list");
      const metaEl = document.getElementById("bc-items-meta");
      if (!issueHost || !recoverHost) return;

      if (metaEl) {
        metaEl.innerHTML = standardItems.length > 0
          ? `Hiển thị <strong>${matchedItems.length}</strong>/${standardItems.length} mặt hàng thuộc Tiêu chuẩn năm <strong>${yr}</strong>` +
            ` <span class="hint-text">(đã ẩn ${hiddenOutOfStdCount} mặt hàng danh mục gốc không có trong Tiêu chuẩn năm ${yr})</span>`
          : `<span style="color:var(--danger);font-weight:600;">⚠️ Chưa có Gói Tiêu chuẩn năm nào đang kích hoạt cho năm ${yr} (đã ẩn ${hiddenOutOfStdCount} mặt hàng ngoài tiêu chuẩn).</span>`;
      }

      const buildItemChecklist = (name, selectedSet) => {
        if (standardItems.length === 0) {
          return `<div class="empty-state" style="padding:12px;">Chưa có mặt hàng nào trong Tiêu chuẩn năm ${yr}. Hãy cấu hình gói ở tab "Tiêu chuẩn năm" trước.</div>`;
        }
        if (matchedItems.length === 0) {
          return `<div class="empty-state" style="padding:12px;">Không tìm thấy mặt hàng thuộc Tiêu chuẩn năm ${yr} khớp "${esc(itemSearchQuery)}".</div>`;
        }
        return matchedItems.map((it) => {
          const grpList = yearMeta.itemGroupMeta.get(it.id) || [];
          const grpBadge = grpList.length > 0
            ? grpList.map((g) => `<span class="badge badge-amber" style="font-size:10.5px;padding:1px 6px;" title="${esc(g.groupName)} (${esc(g.pkgCode)})">🔗 ${esc(g.groupName)} · ${esc(g.optionName)} (${g.ratio}%)</span>`).join(" ")
            : "";
          return `
            <label class="chk-pill">
              <input type="checkbox" name="${name}" value="${esc(it.id)}" ${selectedSet.has(it.id) ? "checked" : ""} />
              <span>${esc(it.name)} <small class="text-muted">(${esc(it.code)})</small></span>
              ${grpBadge}
            </label>
          `;
        }).join("");
      };

      issueHost.innerHTML = buildItemChecklist("bc-issue", selectedIssue);
      recoverHost.innerHTML = buildItemChecklist("bc-recover", selectedRecover);

      issueHost.querySelectorAll('input[name="bc-issue"]').forEach((chk) => {
        chk.addEventListener("change", () => {
          if (chk.checked) selectedIssue.add(chk.value);
          else selectedIssue.delete(chk.value);
        });
      });
      recoverHost.querySelectorAll('input[name="bc-recover"]').forEach((chk) => {
        chk.addEventListener("change", () => {
          if (chk.checked) selectedRecover.add(chk.value);
          else selectedRecover.delete(chk.value);
        });
      });
    };

    const unitChecklist = unitsSorted.map((u) => `
      <label class="chk-pill">
        <input type="checkbox" name="bc-unit" value="${esc(u.id)}" ${selectedUnits.has(u.id) ? "checked" : ""} />
        <span>${esc(u.code)} - ${esc(u.name)}</span>
      </label>
    `).join("");

    global.QTApp.openModal({
      title: isEdit ? `Cấu hình Đợt: ${batch.code}` : "Tạo Đợt Cấp phát & Thu hồi mới",
      size: "lg",
      bodyHtml: `
        <div class="form-grid">
          <div class="form-field">
            <label for="bc-code">Mã đợt <span class="req">*</span></label>
            <input id="bc-code" class="input" placeholder="VD: CP-DOT2-2026" value="${esc(batch ? batch.code : "")}" />
          </div>
          <div class="form-field">
            <label for="bc-date">Ngày lập danh sách <span class="req">*</span></label>
            <input id="bc-date" type="date" class="input" value="${esc(batch ? batch.batchDate : new Date().toISOString().slice(0, 10))}" />
          </div>
          <div class="form-field full">
            <label for="bc-name">Tên biểu mẫu / Đợt cấp phát <span class="req">*</span></label>
            <input id="bc-name" class="input" placeholder="VD: Danh sách cấp phát quân trang Đợt 2 năm 2026" value="${esc(batch ? batch.name : "")}" />
          </div>
          <div class="form-field">
            <label for="bc-year">Áp dụng Tiêu chuẩn Năm <span class="req">*</span></label>
            <input id="bc-year" type="number" class="input" value="${defaultYear}" min="2000" max="2100" />
          </div>
          <div class="form-field">
            <label for="bc-rows-page">Số dòng / trang in (Cộng &amp; Mang sang)</label>
            <input id="bc-rows-page" type="number" class="input" value="${batch ? batch.rowsPerPage : 15}" min="0" max="100" />
          </div>

          <div class="form-section-title">Phạm vi Đơn vị &amp; Quân nhân trong đợt (Bỏ trống = tất cả đơn vị)</div>
          <div class="form-field full">
            <div class="chk-grid">${unitChecklist}</div>
          </div>
          <div class="form-field">
            <label><input type="checkbox" id="bc-include-discharged" ${batch && batch.includeDischarged ? "checked" : ""} /> Bao gồm cả quân nhân "Ra quân/Xuất ngũ"</label>
          </div>
          <div class="form-field">
            <label><input type="checkbox" id="bc-autofill" ${!isEdit ? "checked" : ""} /> Tự động điền số lượng định mức từ Bước 2</label>
          </div>

          <div class="form-section-title">MẶT HÀNG CẤP PHÁT (Bên trái) &amp; THU HỒI (Bên phải) — Chỉ hiện mặt hàng thuộc Tiêu chuẩn năm</div>
          <div class="form-field full">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <input type="search" id="bc-item-search" class="input" style="flex:1;min-width:240px;"
                placeholder="🔍 Tìm mặt hàng theo tên hoặc mã (hỗ trợ tiếng Việt không dấu, VD: ao chit gau, mua dong)..." autocomplete="off" />
              <button type="button" class="btn btn-outline btn-sm" id="bc-issue-select-vis">✓ Chọn đang hiện (CP)</button>
              <button type="button" class="btn btn-outline btn-sm" id="bc-issue-clear-vis">✕ Bỏ chọn (CP)</button>
            </div>
            <div id="bc-items-meta" style="margin-top:5px;font-size:12px;"></div>
          </div>
          <div class="form-field full">
            <label style="color:var(--primary);">Cột CẤP PHÁT (bên trái — tối đa ${C.MAX_DISTRIBUTION_ITEM_COLS} cột tổng)</label>
            <div id="bc-issue-list" class="chk-grid" style="max-height:175px;overflow-y:auto;padding:6px;border:1px solid var(--border);border-radius:6px;"></div>
          </div>
          <div class="form-field full">
            <label style="color:var(--warning);">Cột THU HỒI (bên phải)</label>
            <div id="bc-recover-list" class="chk-grid" style="max-height:150px;overflow-y:auto;padding:6px;border:1px solid var(--border);border-radius:6px;"></div>
          </div>
        </div>
      `,
      confirmText: isEdit ? "Cập nhật đợt" : "Tạo danh sách",
      onOpen: () => {
        renderItemChecklists();

        document.getElementById("bc-item-search").addEventListener("input", (e) => {
          itemSearchQuery = e.target.value;
          renderItemChecklists();
        });

        document.getElementById("bc-year").addEventListener("change", () => {
          const { yearMeta } = getFilteredModalItems();
          Array.from(selectedIssue).forEach((id) => {
            if (!yearMeta.allowedItemIds.has(id)) selectedIssue.delete(id);
          });
          Array.from(selectedRecover).forEach((id) => {
            if (!yearMeta.allowedItemIds.has(id)) selectedRecover.delete(id);
          });
          renderItemChecklists();
        });

        document.getElementById("bc-issue-select-vis").addEventListener("click", () => {
          const { matchedItems } = getFilteredModalItems();
          matchedItems.forEach((it) => selectedIssue.add(it.id));
          renderItemChecklists();
        });

        document.getElementById("bc-issue-clear-vis").addEventListener("click", () => {
          const { matchedItems } = getFilteredModalItems();
          matchedItems.forEach((it) => selectedIssue.delete(it.id));
          renderItemChecklists();
        });
      },
      onConfirm: async () => {
        const checked = (name) => Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map((el) => el.value);
        const unitFilterIds = checked("bc-unit");
        const includeDischarged = document.getElementById("bc-include-discharged").checked;
        const shouldAutofill = document.getElementById("bc-autofill").checked;
        const year = parseInt(document.getElementById("bc-year").value, 10) || 2026;
        const yearMeta = getYearEntitlementItemMeta(snap, year);
        const issueItemIds = Array.from(selectedIssue).filter((id) => yearMeta.allowedItemIds.has(id));
        const recoverItemIds = Array.from(selectedRecover).filter((id) => yearMeta.allowedItemIds.has(id));

        let allowedUnits = null;
        if (unitFilterIds.length > 0) {
          allowedUnits = new Set();
          unitFilterIds.forEach((uid) => {
            global.QTDB.getDescendantUnitIds(uid).forEach((d) => allowedUnits.add(d));
          });
        }

        const personnelIds = snap.personnel
          .filter((p) => {
            if (allowedUnits && !allowedUnits.has(p.unitId)) return false;
            if (!includeDischarged && p.status === "Ra quân/Xuất ngũ") return false;
            return true;
          })
          .map((p) => p.id);

        const draft = {
          id: batch ? batch.id : undefined,
          code: document.getElementById("bc-code").value,
          name: document.getElementById("bc-name").value,
          year,
          batchDate: document.getElementById("bc-date").value,
          rowsPerPage: document.getElementById("bc-rows-page").value,
          unitFilterIds,
          personnelIds,
          issueItemIds,
          recoverItemIds,
          includeDischarged,
          entries: batch ? JSON.parse(JSON.stringify(batch.entries || {})) : {}
        };

        if (shouldAutofill) {
          autoFillBatchFromEntitlements(draft, snap);
        }

        try {
          const saved = await global.QTDB.saveDistributionBatch(draft);
          viewState.selectedBatchId = saved.id;
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(isEdit ? "Đã cập nhật cấu hình đợt." : `Đã tạo danh sách ${saved.code}.`);
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  global.QTUIDistribution = {
    render,
    buildSheetModel,
    UNIFORM_COLS,
    SHOE_COLS,
    HAT_COLS
  };
})(window);
