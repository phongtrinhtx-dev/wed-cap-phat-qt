(function (global) {
  "use strict";

  const C = global.QTConstants;

  const viewState = {
    subTab: "apply", // "apply" | "packages" | "history"
    targetYear: 2026,
    showAllPackageYears: false,
    applyFilter: {
      search: "",
      unitId: "ALL",
      includeSubUnits: true,
      category: "ALL",
      status: "ACTIVE_ONLY", // "ACTIVE_ONLY" | "ALL" | "OVERRIDDEN" | "UNMATCHED"
    },
    historySearch: ""
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function normalizeVi(str) {
    return String(str == null ? "" : str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  /**
   * Reusable searchable item picker (supports Vietnamese unaccented search, group filter,
   * keyboard navigation, and 1-click quick add).
   */
  function mountSearchableItemPicker(cfg) {
    const host = document.getElementById(cfg.hostId);
    if (!host) return null;

    const snap = global.QTDB.getSnapshot();
    const sortedItems = snap.items.slice().sort((a, b) => a.code.localeCompare(b.code, "vi"));
    const sizeGroups = C.SIZE_GROUPS || ["Quân phục", "Giày dép", "Mũ", "Không cỡ số"];

    const state = {
      query: "",
      sizeGroup: "ALL",
      selectedId: sortedItems.length > 0 ? sortedItems[0].id : ""
    };

    const controlsStyle = cfg.showRatio ? 'style="grid-template-columns:1.45fr 0.8fr 86px 92px auto;"' : "";
    host.innerHTML = `
      <div class="item-picker">
        <div class="item-picker-controls" ${controlsStyle}>
          <input type="search" id="${cfg.prefix}-search" class="input"
            placeholder="🔍 Tìm tên hoặc mã MH (VD: ao am, giay da, K08)..." autocomplete="off" />
          <select id="${cfg.prefix}-grp" class="select" title="Lọc theo nhóm cỡ số">
            <option value="ALL">Tất cả nhóm</option>
            ${sizeGroups.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("")}
          </select>
          <input id="${cfg.prefix}-qty" type="number" min="0.01" step="any" value="1" class="input"
            title="Định mức số lượng / người / năm" style="text-align:right;" />
          ${cfg.showRatio ? `
          <div style="display:flex;align-items:center;gap:4px;">
            <input id="${cfg.prefix}-ratio" type="number" min="1" max="100" step="any" value="100" class="input"
              title="Tỷ lệ % quân số được hưởng (1-100%, hỗ trợ thập phân)" style="width:68px;text-align:right;" />
            <span class="hint-text" style="font-weight:600;">%</span>
          </div>` : ""}
          <button type="button" class="btn btn-primary btn-sm" id="${cfg.prefix}-add-btn">${esc(cfg.addLabel || "+ Thêm vào gói")}</button>
        </div>
        <div class="item-picker-meta">
          <span id="${cfg.prefix}-status"></span>
          <span class="hint-text">Bấm <strong>+ Thêm</strong> trên dòng hoặc nhấn <kbd>Enter</kbd> để thêm nhanh</span>
        </div>
        <div class="item-picker-list" id="${cfg.prefix}-list" role="listbox"></div>
      </div>
    `;

    const searchEl = document.getElementById(`${cfg.prefix}-search`);
    const grpEl = document.getElementById(`${cfg.prefix}-grp`);
    const qtyEl = document.getElementById(`${cfg.prefix}-qty`);
    const ratioEl = cfg.showRatio ? document.getElementById(`${cfg.prefix}-ratio`) : null;
    const addBtn = document.getElementById(`${cfg.prefix}-add-btn`);
    const statusEl = document.getElementById(`${cfg.prefix}-status`);
    const listEl = document.getElementById(`${cfg.prefix}-list`);

    const getFiltered = () => {
      const qNorm = normalizeVi(state.query);
      const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
      return sortedItems.filter((it) => {
        if (state.sizeGroup !== "ALL" && it.sizeGroup !== state.sizeGroup) return false;
        if (tokens.length === 0) return true;
        const hay = normalizeVi(`${it.code} ${it.name} ${it.unitOfMeasure} ${it.sizeGroup} ${it.classification} ${it.note || ""}`);
        return tokens.every((tk) => hay.includes(tk));
      });
    };

    const readQty = () => {
      const raw = Number(qtyEl.value);
      return (Number.isFinite(raw) && raw > 0)
        ? Math.max(0.01, Math.round(raw * 10000) / 10000)
        : 1;
    };

    const readRatio = () => {
      if (!ratioEl) return 100;
      const raw = Number(ratioEl.value);
      return Number.isFinite(raw) ? Math.min(100, Math.max(1, Math.round(raw * 100) / 100)) : 100;
    };

    const triggerAdd = (itemId) => {
      const targetId = itemId || state.selectedId;
      if (!targetId) return;
      cfg.onAdd(targetId, readQty(), readRatio());
      renderList();
    };

    const renderList = () => {
      const filtered = getFiltered();
      if (!filtered.some((i) => i.id === state.selectedId)) {
        state.selectedId = filtered.length > 0 ? filtered[0].id : "";
      }

      const existingMap = typeof cfg.getExistingQtyMap === "function" ? cfg.getExistingQtyMap() : new Map();
      const targetYear = typeof cfg.getYear === "function" ? cfg.getYear() : viewState.targetYear;
      const selItem = filtered.find((i) => i.id === state.selectedId);

      statusEl.innerHTML = `Tìm thấy <strong>${filtered.length}</strong>/${sortedItems.length} mặt hàng` +
        (selItem ? ` · Đang chọn: <strong>${esc(selItem.name)}</strong>` : "");

      if (filtered.length === 0) {
        listEl.innerHTML = `<div class="empty-state" style="padding:16px;">Không tìm thấy mặt hàng khớp "${esc(state.query)}".</div>`;
        addBtn.disabled = true;
        return;
      }

      addBtn.disabled = false;
      listEl.innerHTML = filtered.map((it) => {
        const isSel = it.id === state.selectedId;
        const pr = global.QTDB.getCurrentItemPrice(it.id, `${targetYear}-12-31`);
        const priceStr = pr ? formatMoney(pr.unitPrice) : "Chưa có giá";
        const inPkgEntry = existingMap.get(it.id);
        const inPkgBadge = inPkgEntry
          ? (typeof inPkgEntry === "object"
            ? `<span class="badge badge-green" style="margin-left:4px;">Đã có ×${inPkgEntry.quantity} · ${inPkgEntry.entitlementRatio}%</span>`
            : `<span class="badge badge-green" style="margin-left:4px;">Đã có ×${inPkgEntry}</span>`)
          : "";
        return `
          <div class="item-picker-row${isSel ? " selected" : ""}" data-pick-id="${esc(it.id)}" role="option" aria-selected="${isSel}">
            <div class="item-picker-info">
              <div class="item-picker-name">
                ${esc(it.name)}
                <span class="font-mono hint-text">(${esc(it.code)})</span>
                ${inPkgBadge}
              </div>
              <div class="item-picker-sub">${esc(it.unitOfMeasure)} · ${esc(it.sizeGroup)} · ${esc(it.classification)} · Giá: ${esc(priceStr)}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-quick-add="${esc(it.id)}">+ Thêm</button>
          </div>
        `;
      }).join("");

      listEl.querySelectorAll("[data-pick-id]").forEach((rowEl) => {
        rowEl.addEventListener("click", (e) => {
          if (e.target.closest("[data-quick-add]")) return;
          state.selectedId = rowEl.dataset.pickId;
          renderList();
        });
        rowEl.addEventListener("dblclick", () => {
          state.selectedId = rowEl.dataset.pickId;
          triggerAdd(rowEl.dataset.pickId);
        });
      });

      listEl.querySelectorAll("[data-quick-add]").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          state.selectedId = btn.dataset.quickAdd;
          triggerAdd(btn.dataset.quickAdd);
        });
      });
    };

    searchEl.addEventListener("input", (e) => {
      state.query = e.target.value;
      renderList();
    });
    searchEl.addEventListener("keydown", (e) => {
      const filtered = getFiltered();
      if (filtered.length === 0) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const curIdx = filtered.findIndex((i) => i.id === state.selectedId);
        const nextIdx = e.key === "ArrowDown"
          ? Math.min(filtered.length - 1, curIdx + 1)
          : Math.max(0, curIdx - 1);
        state.selectedId = filtered[nextIdx].id;
        renderList();
        const activeRow = listEl.querySelector(`[data-pick-id="${state.selectedId}"]`);
        if (activeRow) activeRow.scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        e.preventDefault();
        triggerAdd(state.selectedId);
      }
    });

    grpEl.addEventListener("change", (e) => {
      state.sizeGroup = e.target.value;
      renderList();
    });

    addBtn.addEventListener("click", () => triggerAdd(state.selectedId));

    renderList();
    return { refresh: renderList, focusSearch: () => searchEl.focus() };
  }

  function formatMoney(vndAmount) {
    const snap = global.QTDB.getSnapshot();
    const unit = snap.meta.moneyUnit || "vnd";
    const num = Number(vndAmount) || 0;
    if (unit === "thousand") {
      return `${(num / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} nghìn đ`;
    }
    return `${num.toLocaleString("vi-VN")} đ`;
  }

  function getAvailableYears(snap) {
    const yrs = new Set([2025, 2026, 2027, Number(viewState.targetYear)]);
    snap.entitlementPackages.forEach((p) => yrs.add(Number(p.year)));
    snap.entitlementOverrides.forEach((o) => yrs.add(Number(o.year)));
    return Array.from(yrs).filter((y) => !Number.isNaN(y)).sort((a, b) => a - b);
  }

  function describeConditions(cond) {
    if (!cond) return "Mọi quân nhân";
    const parts = [];
    if (cond.rankGroups && cond.rankGroups.length > 0) parts.push(`Hàm: ${cond.rankGroups.join(", ")}`);
    if (cond.categories && cond.categories.length > 0) parts.push(`ĐT: ${cond.categories.join(", ")}`);
    if (cond.genders && cond.genders.length > 0) parts.push(`Giới: ${cond.genders.join(", ")}`);
    if (cond.climateZones && cond.climateZones.length > 0) parts.push(`Khí hậu: ${cond.climateZones.join(", ")}`);

    const tr = cond.timeRule || "ALL";
    if (tr === "NEW_ENLIST") {
      parts.push(`Nhập ngũ trong năm${cond.enlistBatch && cond.enlistBatch !== "ALL" ? " (" + cond.enlistBatch + ")" : ""}`);
    } else if (tr === "SECOND_YEAR") {
      parts.push("Năm thứ 2");
    } else if (tr === "FIRST_COMMISSION") {
      parts.push("PH/CCĐ lần đầu");
    } else if (tr === "SERVICE_RANGE") {
      parts.push(`Thâm niên năm ${cond.minServiceYears || 1}–${cond.maxServiceYears || 99}`);
    } else {
      parts.push("Thường xuyên");
    }
    return parts.join(" · ");
  }

  function render() {
    const container = document.getElementById("tab-entitlements");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const years = getAvailableYears(snap);
    const yearOpts = years
      .map((y) => `<option value="${y}" ${Number(viewState.targetYear) === y ? "selected" : ""}>Năm ${y}</option>`)
      .join("");

    const pkgCountYear = snap.entitlementPackages.filter((p) => Number(p.year) === Number(viewState.targetYear)).length;
    const histCountYear = snap.entitlementHistory.filter((h) => Number(h.year) === Number(viewState.targetYear)).length;

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <div class="subtab-nav">
            <button type="button" class="subtab-btn ${viewState.subTab === "apply" ? "active" : ""}" data-subtab="apply">
              🎖️ Áp dụng theo Quân nhân
            </button>
            <button type="button" class="subtab-btn ${viewState.subTab === "packages" ? "active" : ""}" data-subtab="packages">
              ⚙️ Gói tiêu chuẩn năm (${pkgCountYear})
            </button>
            <button type="button" class="subtab-btn ${viewState.subTab === "history" ? "active" : ""}" data-subtab="history">
              📜 Lịch sử hiệu chỉnh (${histCountYear})
            </button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label for="ent-year-select" style="font-weight:600;color:var(--text-secondary);">Năm xét tiêu chuẩn:</label>
            <select id="ent-year-select" class="select">${yearOpts}</select>
          </div>
        </div>
      </div>
      <div id="ent-subcontent"></div>
    `;

    container.querySelectorAll("[data-subtab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        viewState.subTab = btn.dataset.subtab;
        render();
      });
    });

    document.getElementById("ent-year-select").addEventListener("change", async (e) => {
      viewState.targetYear = Number(e.target.value);
      await global.QTDB.saveMetaKey("activeEntitlementYear", viewState.targetYear);
      render();
    });

    const subHost = document.getElementById("ent-subcontent");
    if (viewState.subTab === "apply") renderApplyView(subHost, snap);
    else if (viewState.subTab === "packages") renderPackagesView(subHost, snap);
    else renderHistoryView(subHost, snap);
  }

  // --- SUB-VIEW 1: AUTO-APPLY & MANUAL OVERRIDES ---
  function renderApplyView(host, snap) {
    const unitsSorted = global.QTDB.getUnitsSorted();
    const unitMap = new Map(unitsSorted.map((u) => [u.id, u]));
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    const evalContext = {
      packages: snap.entitlementPackages,
      overrides: snap.entitlementOverrides,
      itemsMap,
      unitMap,
      allocationMap: global.QTRuleEngine.buildCohortAllocation(snap.personnel, viewState.targetYear, {
        packages: snap.entitlementPackages,
        unitMap
      }),
      getPriceFn: global.QTDB.getCurrentItemPrice
    };

    const allEvaluations = snap.personnel.map((p) =>
      global.QTRuleEngine.evaluatePersonnelEntitlement(p, viewState.targetYear, evalContext)
    );

    // Filter
    let allowedUnits = null;
    if (viewState.applyFilter.unitId !== "ALL") {
      allowedUnits = viewState.applyFilter.includeSubUnits
        ? global.QTDB.getDescendantUnitIds(viewState.applyFilter.unitId)
        : new Set([viewState.applyFilter.unitId]);
    }
    const q = viewState.applyFilter.search.trim().toLowerCase();

    const filtered = allEvaluations
      .filter((ev) => {
        const p = ev.person;
        if (allowedUnits && !allowedUnits.has(p.unitId)) return false;
        if (viewState.applyFilter.category !== "ALL" && p.category !== viewState.applyFilter.category) return false;
        if (viewState.applyFilter.status === "ACTIVE_ONLY" && p.status === "Ra quân/Xuất ngũ") return false;
        if (viewState.applyFilter.status === "OVERRIDDEN" && !ev.hasOverrides) return false;
        if (viewState.applyFilter.status === "UNMATCHED" && ev.matchedPackages.length > 0) return false;
        if (q) {
          const u = unitMap.get(p.unitId);
          const hay = `${p.fullName} ${p.rank} ${p.serviceNumber || ""} ${u ? u.code + " " + u.name : ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ua = unitMap.get(a.person.unitId);
        const ub = unitMap.get(b.person.unitId);
        const sa = ua ? (Number(ua.sortOrder) || 0) : 9999;
        const sb = ub ? (Number(ub.sortOrder) || 0) : 9999;
        if (sa !== sb) return sa - sb;
        return a.person.fullName.localeCompare(b.person.fullName, "vi");
      });

    const activeCount = filtered.length;
    const matchedCount = filtered.filter((e) => e.matchedPackages.length > 0).length;
    const overrideCount = filtered.filter((e) => e.hasOverrides).length;
    const totalBudget = filtered.reduce((sum, e) => sum + e.totalEstimatedCost, 0);

    const unitOpts = unitsSorted
      .map((u) => `<option value="${esc(u.id)}" ${viewState.applyFilter.unitId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`)
      .join("");
    const catOpts = C.PERSONNEL_CATEGORIES
      .map((c) => `<option value="${esc(c)}" ${viewState.applyFilter.category === c ? "selected" : ""}>${esc(c)}</option>`)
      .join("");

    const rowsHtml = filtered.map((ev) => {
      const p = ev.person;
      const unit = unitMap.get(p.unitId);
      const pkgBadges = ev.matchedPackages.map(({ pkg }) => {
        const cls = pkg.packageType === "SUPPLEMENT" ? "badge-amber" : "badge-blue";
        return `<span class="badge ${cls}" style="margin:1px 2px;">${esc(pkg.name)}</span>`;
      }).join("") || '<span class="badge badge-red">Chưa khớp gói nào</span>';

      const grpBadges = (ev.groupAllocations || []).map((g) => {
        const tone = g.selectedOptionId ? (g.isManual ? "badge-amber" : "badge-green") : "badge-neutral";
        const suffix = g.isManual ? " (Chọn tay)" : "";
        return `<span class="badge ${tone}" style="margin:2px 2px 0 0;" title="${esc(g.groupName)}">🔗 ${esc(g.selectedOptionName)}${suffix}</span>`;
      }).join("");

      const milestoneNote = [
        `NN: ${p.enlistYear} (${p.enlistBatch})`,
        p.firstCommissionYear ? `PH/CCĐ: ${p.firstCommissionYear}` : null
      ].filter(Boolean).join(" · ");

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${esc(p.rank)} · ${esc(p.fullName)}</div>
            <div class="hint-text">${esc(p.category)} · ${esc(p.gender)} · ${esc(ev.rankGroup)}</div>
          </td>
          <td>
            <div>${unit ? esc(unit.name) : "—"}</div>
            <div class="hint-text">${esc(ev.climateZone)}</div>
          </td>
          <td>
            <div>${esc(milestoneNote)}</div>
            <div class="hint-text">${esc(p.status)}</div>
          </td>
          <td>${pkgBadges}${grpBadges ? `<div style="margin-top:3px;">${grpBadges}</div>` : ""}</td>
          <td class="text-right">
            <strong>${ev.lines.length}</strong> MH · <strong>${ev.totalQty}</strong> ĐV
          </td>
          <td class="text-right"><strong>${formatMoney(ev.totalEstimatedCost)}</strong></td>
          <td>
            ${ev.hasOverrides
          ? '<span class="badge badge-amber">Đã hiệu chỉnh tay</span>'
          : '<span class="badge badge-green">Tự động</span>'}
            ${(ev.lines.some((l) => (l.entitlementRatio || 100) < 100) || (ev.percentageSkipped && ev.percentageSkipped.length > 0))
          ? '<div class="hint-text" style="color:var(--warning);font-weight:500;margin-top:2px;">Có mặt hàng tỷ lệ &lt;100% QS</div>'
          : ""}
          </td>
          <td class="td-actions">
            <button class="btn btn-primary btn-sm" data-action="edit-entitlement" data-id="${esc(p.id)}">Chi tiết &amp; Hiệu chỉnh</button>
          </td>
        </tr>
      `;
    }).join("");

    host.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Quân số đang xét (${viewState.targetYear})</div>
          <div class="stat-value">${activeCount}</div>
          <div class="stat-meta">${matchedCount} đã khớp gói tiêu chuẩn</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Khớp quy tắc tự động</div>
          <div class="stat-value">${matchedCount}/${activeCount}</div>
          <div class="stat-meta">${activeCount - matchedCount} chưa có gói phù hợp</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Hiệu chỉnh ngoại lệ</div>
          <div class="stat-value">${overrideCount}</div>
          <div class="stat-meta">Cấp bổ sung / điều động chuyển đến</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Dự toán kinh phí năm ${viewState.targetYear}</div>
          <div class="stat-value" style="font-size:21px;">${formatMoney(totalBudget)}</div>
          <div class="stat-meta">Tính theo đơn giá kế hoạch gần nhất</div>
        </div>
      </div>

      <div class="toolbar">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="ent-apply-search" placeholder="Tìm quân nhân, cấp bậc, đơn vị..." value="${esc(viewState.applyFilter.search)}" />
            <select class="select" id="ent-apply-unit">
              <option value="ALL">Tất cả đơn vị</option>
              ${unitOpts}
            </select>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;">
              <input type="checkbox" id="ent-apply-subunits" ${viewState.applyFilter.includeSubUnits ? "checked" : ""} />
              Gồm đơn vị con
            </label>
            <select class="select" id="ent-apply-cat">
              <option value="ALL">Tất cả đối tượng</option>
              ${catOpts}
            </select>
            <select class="select" id="ent-apply-status">
              <option value="ACTIVE_ONLY" ${viewState.applyFilter.status === "ACTIVE_ONLY" ? "selected" : ""}>Đang tại ngũ / Chuyển đến</option>
              <option value="ALL" ${viewState.applyFilter.status === "ALL" ? "selected" : ""}>Tất cả (gồm xuất ngũ)</option>
              <option value="OVERRIDDEN" ${viewState.applyFilter.status === "OVERRIDDEN" ? "selected" : ""}>Chỉ người có hiệu chỉnh tay</option>
              <option value="UNMATCHED" ${viewState.applyFilter.status === "UNMATCHED" ? "selected" : ""}>Chưa khớp gói tiêu chuẩn</option>
            </select>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Bảng ánh xạ Tiêu chuẩn Quân trang Năm ${viewState.targetYear} (${filtered.length})</h2>
          <span class="hint-text">Tự động khớp từ hồ sơ quân nhân &amp; cho phép hiệu chỉnh ngoại lệ từng người</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Quân nhân</th>
                <th>Đơn vị / Vùng khí hậu</th>
                <th>Mốc thời gian</th>
                <th>Gói tiêu chuẩn áp dụng</th>
                <th class="text-right">Định mức</th>
                <th class="text-right">Dự toán</th>
                <th>Chế độ</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" class="empty-state">Không có quân nhân nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const sEl = document.getElementById("ent-apply-search");
    sEl.addEventListener("input", (e) => {
      viewState.applyFilter.search = e.target.value;
      render();
      const inp = document.getElementById("ent-apply-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    document.getElementById("ent-apply-unit").addEventListener("change", (e) => {
      viewState.applyFilter.unitId = e.target.value;
      render();
    });
    document.getElementById("ent-apply-subunits").addEventListener("change", (e) => {
      viewState.applyFilter.includeSubUnits = e.target.checked;
      render();
    });
    document.getElementById("ent-apply-cat").addEventListener("change", (e) => {
      viewState.applyFilter.category = e.target.value;
      render();
    });
    document.getElementById("ent-apply-status").addEventListener("change", (e) => {
      viewState.applyFilter.status = e.target.value;
      render();
    });

    host.querySelectorAll('[data-action="edit-entitlement"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = allEvaluations.find((x) => x.person.id === btn.dataset.id);
        if (ev) openPersonnelEntitlementModal(ev);
      });
    });
  }

  function openPersonnelEntitlementModal(ev) {
    const snap = global.QTDB.getSnapshot();
    const p = ev.person;
    const year = ev.targetYear;
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));

    // Working editable copy of lines
    const workingLines = ev.lines.map((l) => ({
      itemId: l.itemId,
      item: l.item,
      baseQty: l.baseQty,
      finalQty: l.finalQty,
      unitPrice: l.unitPrice,
      sources: l.sources,
      reason: l.overrideReason || ""
    }));

    // Track allocationGroups selections per (pkgId, groupId)
    const initialGroupSelections = (ev.groupAllocations || []).map((g) => ({
      pkgId: g.pkgId,
      pkgName: g.pkgName,
      groupId: g.groupId,
      groupName: g.groupName,
      autoOptionId: g.autoOptionId,
      selectedOptionId: g.selectedOptionId,
      selectedOptionName: g.selectedOptionName,
      isManual: Boolean(g.isManual),
      options: g.options || [],
      initialModeValue: g.isManual ? (g.selectedOptionId || "NONE") : "__AUTO__"
    }));
    const workingGroupSelections = initialGroupSelections.map((g) => Object.assign({}, g, {
      modeValue: g.initialModeValue
    }));

    const matchedHtml = ev.matchedPackages.map(({ pkg, reasons }) => `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:var(--bg-muted);border:1px solid var(--border);border-radius:6px;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
        <div>
          <span class="badge ${pkg.packageType === "SUPPLEMENT" ? "badge-amber" : "badge-blue"}">${pkg.packageType === "SUPPLEMENT" ? "Bổ sung" : "Gói chính"}</span>
          <strong>${esc(pkg.name)}</strong>
        </div>
        <span class="hint-text">${esc(reasons.join(" · "))}</span>
      </div>
    `).join("") || `<div class="badge badge-red">Chưa khớp gói tiêu chuẩn nào trong năm ${year}. Bạn có thể thêm định mức thủ công bên dưới.</div>`;

    const pctSkippedHtml = (ev.percentageSkipped && ev.percentageSkipped.length > 0)
      ? `<div class="hint-text" style="margin-top:6px;padding:6px 10px;background:var(--warning-soft);border-radius:6px;">
          <strong>Định mức tỷ lệ &lt;100% QS / Loại trừ (chưa phân bổ cá nhân này):</strong>
          ${ev.percentageSkipped.map((x) => `${esc(x.itemName)} — ${x.groupName ? `${esc(x.groupName)} (${esc(x.optionName)})` : `Áp dụng theo tỷ lệ ${x.pct}% quân số đơn vị`}`).join("; ")}
        </div>`
      : "";

    const personHistory = snap.entitlementHistory
      .filter((h) => h.personnelId === p.id && Number(h.year) === Number(year))
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));

    function renderLinesTable() {
      const tbody = document.getElementById("pe-lines-tbody");
      const totalEl = document.getElementById("pe-total-cost");
      let sum = 0;

      tbody.innerHTML = workingLines.map((line, idx) => {
        const delta = Math.round((line.finalQty - line.baseQty) * 10000) / 10000;
        const lineTotal = Math.round(line.finalQty * line.unitPrice * 100) / 100;
        sum = Math.round((sum + lineTotal) * 100) / 100;
        const deltaText = Math.abs(delta) <= 1e-6
          ? '<span class="text-muted">0</span>'
          : `<span class="badge ${delta > 0 ? "badge-green" : "badge-red"}">${delta > 0 ? "+" + delta : delta}</span>`;

        return `
          <tr>
            <td>
              <div style="font-weight:600;">${line.item ? esc(line.item.name) : esc(line.itemId)}</div>
              <div class="hint-text font-mono">${line.item ? esc(line.item.code) : ""} (${line.item ? esc(line.item.unitOfMeasure) : ""}) · ${esc(line.sources.join(", "))}</div>
            </td>
            <td class="text-right"><strong>${line.baseQty}</strong></td>
            <td class="text-right" style="width:105px;">
              <input type="number" min="0" step="any" class="input" style="width:82px;text-align:right;" data-pe-qty="${idx}" value="${line.finalQty}" />
            </td>
            <td class="text-right">${deltaText}</td>
            <td class="text-right">${formatMoney(lineTotal)}</td>
            <td>
              <input class="input" style="width:100%;min-width:170px;" data-pe-reason="${idx}" placeholder="Lý do điều chỉnh..." value="${esc(line.reason)}" />
            </td>
          </tr>
        `;
      }).join("") || `<tr><td colspan="6" class="empty-state">Chưa có mặt hàng nào.</td></tr>`;

      if (totalEl) totalEl.textContent = formatMoney(sum);

      tbody.querySelectorAll("[data-pe-qty]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const idx = Number(inp.dataset.peQty);
          const raw = Number(inp.value);
          workingLines[idx].finalQty = (Number.isFinite(raw) && raw >= 0)
            ? Math.round(raw * 10000) / 10000
            : 0;
          renderLinesTable();
          // Restore focus on re-rendered input
          const next = tbody.querySelector(`[data-pe-qty="${idx}"]`);
          if (next) { next.focus(); }
        });
      });

      tbody.querySelectorAll("[data-pe-reason]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const idx = Number(inp.dataset.peReason);
          workingLines[idx].reason = inp.value;
        });
      });
    }

    const reasonPresetOpts = C.ADJUSTMENT_REASONS.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join("");

    const histHtml = personHistory.length > 0
      ? `
        <div style="margin-top:14px;">
          <strong>Lịch sử thay đổi của quân nhân trong năm ${year}</strong>
          <div class="table-wrap" style="margin-top:6px;">
            <table>
              <thead><tr><th>Thời gian</th><th>Hành động</th><th>Mặt hàng</th><th>SL cũ → mới</th><th>Lý do</th></tr></thead>
              <tbody>
                ${personHistory.map((h) => {
        const it = itemsMap.get(h.itemId);
        return `
                    <tr>
                      <td class="hint-text">${new Date(h.timestamp).toLocaleString("vi-VN")}</td>
                      <td><span class="badge badge-neutral">${esc(h.actionType)}</span></td>
                      <td>${it ? esc(it.name) : esc(h.itemId)}</td>
                      <td><strong>${h.oldQty} → ${h.newQty}</strong></td>
                      <td>${esc(h.reason)}</td>
                    </tr>
                  `;
      }).join("")}
              </tbody>
            </table>
          </div>
        </div>
      `
      : "";

    global.QTApp.openModal({
      title: `Tiêu chuẩn năm ${year}: ${p.rank} ${p.fullName}`,
      size: "lg",
      bodyHtml: `
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
            <strong>Quy tắc tự động khớp (${esc(ev.rankGroup)} · ${esc(p.category)} · ${esc(ev.climateZone)})</strong>
            ${ev.hasOverrides ? `<button type="button" class="btn btn-soft-danger btn-sm" id="pe-reset-btn">↩️ Khôi phục theo quy tắc gốc</button>` : ""}
          </div>
          ${matchedHtml}
          ${pctSkippedHtml}
        </div>

        ${workingGroupSelections.length > 0 ? `
        <div class="card" style="margin-bottom:12px;border-color:var(--primary);">
          <div class="card-header" style="background:var(--primary-soft);">
            <span class="card-title">🔗 Nhóm cấp phát đi kèm / Loại trừ (&lt; 100%)</span>
            <span class="hint-text">Đổi tổ hợp sẽ tự động thêm đủ món đi kèm và gỡ các món loại trừ</span>
          </div>
          <div style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;" id="pe-groups-host"></div>
        </div>` : ""}

        <div class="card" style="margin-bottom:12px;">
          <div class="card-header">
            <span class="card-title">Chi tiết Định mức &amp; Điều chỉnh ngoại lệ</span>
            <div>Tổng dự toán: <strong id="pe-total-cost">${formatMoney(ev.totalEstimatedCost)}</strong></div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Mặt hàng</th>
                  <th class="text-right">Gốc (Rule)</th>
                  <th class="text-right">Thực hưởng</th>
                  <th class="text-right">Chênh lệch</th>
                  <th class="text-right">Thành tiền</th>
                  <th>Lý do ngoại lệ</th>
                </tr>
              </thead>
              <tbody id="pe-lines-tbody"></tbody>
            </table>
          </div>
        </div>

        <div class="tailor-panel">
          <strong style="display:block;margin-bottom:8px;">+ Tìm &amp; Thêm mặt hàng bổ sung ngoài gói / cấp phát đột xuất</strong>
          <div style="margin-bottom:8px;">
            <label for="pe-add-reason" style="font-size:12px;color:var(--text-secondary);">Lý do áp dụng khi thêm nhanh:</label>
            <select id="pe-add-reason" class="select" style="width:100%;margin-top:4px;">${reasonPresetOpts}</select>
          </div>
          <div id="pe-item-picker-host"></div>
        </div>

        <div class="form-field" style="margin-top:12px;">
          <label for="pe-summary-reason">Lý do chung cho lần hiệu chỉnh (nếu sửa nhiều dòng)</label>
          <input id="pe-summary-reason" class="input" placeholder="VD: Điều động từ đơn vị khác về / Cấp bổ sung theo quyết định..." />
        </div>
        ${histHtml}
      `,
      confirmText: "Lưu hiệu chỉnh & Ghi lịch sử",
      onOpen: () => {
        const renderGroupsSelector = () => {
          const gHost = document.getElementById("pe-groups-host");
          if (!gHost) return;
          gHost.innerHTML = workingGroupSelections.map((g, gIdx) => {
            const autoOpt = g.options.find((o) => o.optionId === g.autoOptionId);
            const autoLabel = autoOpt ? autoOpt.optionName : "Không nhận nhóm";
            const effOptId = g.modeValue === "__AUTO__" ? g.autoOptionId : (g.modeValue === "NONE" ? null : g.modeValue);
            const effOpt = g.options.find((o) => o.optionId === effOptId) || null;
            const includedNames = effOpt
              ? effOpt.itemIds.map((iid) => {
                const it = itemsMap.get(iid);
                return it ? it.name : iid;
              })
              : [];

            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;background:var(--bg-muted);border:1px solid var(--border);border-radius:6px;">
                <div style="flex:1;min-width:220px;">
                  <div style="font-weight:600;">${esc(g.groupName)} <span class="hint-text">(${esc(g.pkgName)})</span></div>
                  <div class="hint-text" style="margin-top:2px;">
                    ${includedNames.length > 0
                ? `Đi kèm: <strong>${includedNames.map((n) => esc(n)).join(" + ")}</strong>`
                : "<em>Không nhận mặt hàng nào trong nhóm này</em>"}
                  </div>
                </div>
                <select class="select" data-pe-grp="${gIdx}" style="min-width:240px;">
                  <option value="__AUTO__" ${g.modeValue === "__AUTO__" ? "selected" : ""}>🤖 Tự động (${esc(autoLabel)})</option>
                  ${g.options.map((o) => `
                    <option value="${esc(o.optionId)}" ${g.modeValue === o.optionId ? "selected" : ""}>
                      ${esc(o.optionName)} (${o.ratio}% · ${o.itemIds.length} MH)
                    </option>
                  `).join("")}
                  <option value="NONE" ${g.modeValue === "NONE" ? "selected" : ""}>🚫 Không nhận nhóm này</option>
                </select>
              </div>
            `;
          }).join("");

          gHost.querySelectorAll("[data-pe-grp]").forEach((sel) => {
            sel.addEventListener("change", () => {
              const gIdx = Number(sel.dataset.peGrp);
              const g = workingGroupSelections[gIdx];
              g.modeValue = sel.value;

              const effOptId = g.modeValue === "__AUTO__" ? g.autoOptionId : (g.modeValue === "NONE" ? null : g.modeValue);
              const matchedPkgEntry = ev.matchedPackages.find((m) => m.pkg.id === g.pkgId);
              const pkg = matchedPkgEntry ? matchedPkgEntry.pkg : null;
              const pkgLineMap = new Map();
              if (pkg && Array.isArray(pkg.items)) {
                pkg.items.forEach((rawLine) => {
                  const norm = global.QTRuleEngine.normalizePackageLine(rawLine);
                  if (norm) pkgLineMap.set(norm.itemId, norm);
                });
              }

              // Remove items from unselected options, add/set items of newly selected option
              const allGroupItemIds = new Set();
              g.options.forEach((o) => o.itemIds.forEach((iid) => allGroupItemIds.add(iid)));
              const selectedOpt = g.options.find((o) => o.optionId === effOptId) || null;
              const selectedSet = new Set(selectedOpt ? selectedOpt.itemIds : []);

              for (let i = workingLines.length - 1; i >= 0; i--) {
                if (allGroupItemIds.has(workingLines[i].itemId) && !selectedSet.has(workingLines[i].itemId)) {
                  workingLines.splice(i, 1);
                }
              }
              selectedSet.forEach((iid) => {
                const norm = pkgLineMap.get(iid);
                const targetQty = norm ? norm.quantity : 1;
                const existing = workingLines.find((l) => l.itemId === iid);
                const optLabel = `${g.groupName}: ${selectedOpt.optionName}${g.modeValue !== "__AUTO__" ? " [Chọn tay]" : ""}`;
                if (existing) {
                  existing.baseQty = targetQty;
                  existing.finalQty = targetQty;
                  existing.sources = [optLabel];
                  existing.reason = "";
                } else {
                  const item = itemsMap.get(iid);
                  const priceObj = global.QTDB.getCurrentItemPrice(iid, `${year}-12-31`);
                  workingLines.push({
                    itemId: iid,
                    item,
                    baseQty: targetQty,
                    finalQty: targetQty,
                    unitPrice: priceObj ? Number(priceObj.unitPrice) || 0 : 0,
                    sources: [optLabel],
                    reason: ""
                  });
                }
              });

              renderGroupsSelector();
              renderLinesTable();
            });
          });
        };

        renderGroupsSelector();
        renderLinesTable();

        const pePicker = mountSearchableItemPicker({
          hostId: "pe-item-picker-host",
          prefix: "pe-pick",
          addLabel: "+ Thêm",
          getYear: () => year,
          getExistingQtyMap: () => new Map(workingLines.map((l) => [l.itemId, l.finalQty])),
          onAdd: (itemId, qty) => {
            const reason = document.getElementById("pe-add-reason").value;
            const existing = workingLines.find((l) => l.itemId === itemId);
            if (existing) {
              existing.finalQty = Math.round((existing.finalQty + qty) * 10000) / 10000;
              if (!existing.reason) existing.reason = reason;
            } else {
              const item = itemsMap.get(itemId);
              const priceObj = global.QTDB.getCurrentItemPrice(itemId, `${year}-12-31`);
              workingLines.push({
                itemId,
                item,
                baseQty: 0,
                finalQty: qty,
                unitPrice: priceObj ? Number(priceObj.unitPrice) || 0 : 0,
                sources: ["Bổ sung ngoài gói"],
                reason
              });
            }
            renderLinesTable();
          }
        });
        if (pePicker) pePicker.refresh();

        const resetBtn = document.getElementById("pe-reset-btn");
        if (resetBtn) {
          resetBtn.addEventListener("click", async () => {
            await global.QTDB.resetPersonnelOverride(year, p.id, "Khôi phục lại theo quy tắc tự động");
            global.QTApp.closeModal();
            global.QTApp.refreshAll();
            global.QTApp.toast(`Đã khôi phục tiêu chuẩn mặc định cho ${p.fullName}.`);
          });
        }
      },
      onConfirm: async () => {
        const defaultReason = document.getElementById("pe-summary-reason").value.trim() || "Điều chỉnh định mức cá nhân";

        // Apply any changed mutually-exclusive group selections first
        for (const g of workingGroupSelections) {
          if (g.modeValue !== g.initialModeValue) {
            await global.QTDB.setPersonnelGroupOption(
              year,
              p.id,
              g.pkgId,
              g.groupId,
              g.modeValue,
              defaultReason
            );
          }
        }

        const groupOwnedItemIds = new Set();
        workingGroupSelections.forEach((g) => {
          g.options.forEach((o) => o.itemIds.forEach((iid) => groupOwnedItemIds.add(iid)));
        });

        const adjustments = workingLines
          .filter((l) => Math.abs(l.finalQty - l.baseQty) > 1e-6)
          .map((l) => ({
            itemId: l.itemId,
            baseQty: l.baseQty,
            finalQty: l.finalQty,
            reason: l.reason.trim() || defaultReason
          }));

        const changedCount = await global.QTDB.savePersonnelOverride(year, p.id, adjustments, defaultReason);
        global.QTApp.closeModal();
        global.QTApp.refreshAll();
        global.QTApp.toast(
          changedCount > 0 || workingGroupSelections.some((g) => g.modeValue !== g.initialModeValue)
            ? "Đã lưu hiệu chỉnh tiêu chuẩn / tổ hợp cấp phát và ghi lịch sử."
            : "Đã cập nhật trạng thái tiêu chuẩn."
        );
      }
    });
  }

  // --- SUB-VIEW 2: PACKAGE CONFIGURATOR ---
  function renderPackagesView(host, snap) {
    const unitMap = new Map(snap.units.map((u) => [u.id, u]));
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    const packages = snap.entitlementPackages
      .filter((p) => viewState.showAllPackageYears || Number(p.year) === Number(viewState.targetYear))
      .sort((a, b) => Number(b.year) - Number(a.year) || (Number(b.priority) || 0) - (Number(a.priority) || 0));

    const rowsHtml = packages.map((pkg) => {
      const matchedCnt = snap.personnel.filter((per) =>
        per.status !== "Ra quân/Xuất ngũ" &&
        global.QTRuleEngine.matchesPackage(pkg, per, pkg.year, unitMap).matched
      ).length;

      const pkgCost = (pkg.items || []).reduce((s, rawLine) => {
        const norm = global.QTRuleEngine.normalizePackageLine(rawLine);
        if (!norm) return s;
        const pr = global.QTDB.getCurrentItemPrice(norm.itemId, `${pkg.year}-12-31`);
        return s + Math.round(norm.quantity * (norm.entitlementRatio / 100) * (pr ? Number(pr.unitPrice) || 0 : 0) * 100) / 100;
      }, 0);

      const groupIdx = global.QTRuleEngine.getPackageGroupItemIndex(pkg);
      const groupCount = Array.isArray(pkg.allocationGroups) ? pkg.allocationGroups.length : 0;

      const itemBadges = (pkg.items || []).slice(0, 4).map((rawLine) => {
        const norm = global.QTRuleEngine.normalizePackageLine(rawLine);
        if (!norm) return "";
        const it = itemsMap.get(norm.itemId);
        const uom = it ? it.unitOfMeasure : "ĐV";
        const ratioBadge = norm.entitlementRatio < 100
          ? `<span class="badge badge-amber" style="margin-left:3px;">${norm.quantity} ${esc(uom)}/năm · ${norm.entitlementRatio}% QS</span>`
          : `<span class="badge badge-neutral" style="margin-left:3px;">${norm.quantity} ${esc(uom)}/năm · 100% QS</span>`;
        const grpInfo = groupIdx.get(norm.itemId);
        const grpBadge = grpInfo
          ? `<span class="badge badge-blue" style="margin-left:3px;" title="${esc(grpInfo.group.groupName)}">🔗 ${esc(grpInfo.option.optionName)} (${grpInfo.option.ratio}%)</span>`
          : "";
        return `<div style="margin-bottom:2px;"><span>${esc(it ? it.name : norm.itemId)}</span>${ratioBadge}${grpBadge}</div>`;
      }).join("") + ((pkg.items || []).length > 4 ? `<div class="hint-text">+${pkg.items.length - 4} mặt hàng nữa</div>` : "") +
        (groupCount > 0 ? `<div style="margin-top:3px;"><span class="badge badge-green">🔗 ${groupCount} nhóm đi kèm / loại trừ</span></div>` : "");

      return `
        <tr>
          <td><span class="badge badge-neutral">${pkg.year}</span></td>
          <td class="font-mono"><strong>${esc(pkg.code)}</strong></td>
          <td>
            <div style="font-weight:600;">${esc(pkg.name)}</div>
            <div class="hint-text">${esc(describeConditions(pkg.conditions))}</div>
          </td>
          <td>
            <span class="badge ${pkg.packageType === "SUPPLEMENT" ? "badge-amber" : "badge-blue"}">
              ${pkg.packageType === "SUPPLEMENT" ? "Bổ sung" : "Chính"}
            </span>
            <div class="hint-text">Ưu tiên: ${pkg.priority}</div>
          </td>
          <td>
            <div><strong>${(pkg.items || []).length}</strong> mặt hàng</div>
            <div style="font-size:12px;margin-top:3px;">${itemBadges}</div>
          </td>
          <td class="text-right"><strong>${formatMoney(pkgCost)}</strong></td>
          <td><strong>${matchedCnt}</strong> QN</td>
          <td>${pkg.isActive !== false ? '<span class="badge badge-green">Bật</span>' : '<span class="badge badge-red">Tắt</span>'}</td>
          <td class="td-actions">
            <button class="btn btn-outline btn-sm" data-action="clone-pkg" data-id="${esc(pkg.id)}" title="Nhân bản sang năm mới">📋 Nhân bản</button>
            <button class="btn btn-outline btn-sm" data-action="edit-pkg" data-id="${esc(pkg.id)}">Sửa</button>
            <button class="btn btn-soft-danger btn-sm" data-action="del-pkg" data-id="${esc(pkg.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join("");

    host.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Danh sách Gói Tiêu chuẩn Quân trang (${packages.length})</h2>
            <span class="hint-text">Quy tắc tự động khớp dựa theo Nhóm cấp bậc, Đối tượng, Mốc thời gian, Giới tính và Vùng khí hậu</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;cursor:pointer;">
              <input type="checkbox" id="pkg-show-all-years" ${viewState.showAllPackageYears ? "checked" : ""} />
              Hiện mọi năm
            </label>
            <button class="btn btn-outline" id="btn-clone-year">📋 Nhân bản năm ${viewState.targetYear} → ${viewState.targetYear + 1}</button>
            <button class="btn btn-primary" id="btn-add-pkg">+ Tạo Gói Tiêu chuẩn</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Năm</th>
                <th>Mã gói</th>
                <th>Tên gói &amp; Quy tắc khớp</th>
                <th>Loại / Ưu tiên</th>
                <th>Định mức mặt hàng</th>
                <th class="text-right">Giá trị / Người</th>
                <th>Đang khớp</th>
                <th>Trạng thái</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="9" class="empty-state">Chưa có gói tiêu chuẩn nào cho năm ${viewState.targetYear}. Bạn có thể tạo mới hoặc nhân bản từ năm trước.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById("pkg-show-all-years").addEventListener("change", (e) => {
      viewState.showAllPackageYears = e.target.checked;
      render();
    });

    document.getElementById("btn-add-pkg").addEventListener("click", () => openPackageModal(null));

    document.getElementById("btn-clone-year").addEventListener("click", async () => {
      const fromYear = viewState.targetYear;
      const toYear = fromYear + 1;
      const ok = await global.QTApp.confirmDialog(
        `Nhân bản gói tiêu chuẩn sang năm ${toYear}?`,
        `Tất cả gói tiêu chuẩn của năm ${fromYear} sẽ được sao chép sang năm ${toYear} để bạn chỉnh sửa nhanh.`
      );
      if (!ok) return;
      try {
        const res = await global.QTDB.cloneYearPackages(fromYear, toYear);
        viewState.targetYear = toYear;
        global.QTApp.refreshAll();
        global.QTApp.toast(`Đã nhân bản ${res.created} gói sang năm ${toYear}${res.skipped ? ` (bỏ qua ${res.skipped} gói trùng mã)` : ""}.`);
      } catch (err) {
        global.QTApp.toast(err.message, "error");
      }
    });

    host.querySelectorAll('[data-action="edit-pkg"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const pkg = snap.entitlementPackages.find((p) => p.id === btn.dataset.id);
        if (pkg) openPackageModal(pkg);
      });
    });

    host.querySelectorAll('[data-action="clone-pkg"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const pkg = snap.entitlementPackages.find((p) => p.id === btn.dataset.id);
        if (pkg) openClonePackageModal(pkg);
      });
    });

    host.querySelectorAll('[data-action="del-pkg"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const pkg = snap.entitlementPackages.find((p) => p.id === btn.dataset.id);
        if (!pkg) return;
        const ok = await global.QTApp.confirmDialog("Xóa gói tiêu chuẩn?", `Bạn chắc chắn muốn xóa gói "${pkg.code} - ${pkg.name}"?`, true);
        if (!ok) return;
        await global.QTDB.deleteEntitlementPackage(pkg.id);
        global.QTApp.refreshAll();
        global.QTApp.toast(`Đã xóa gói ${pkg.code}.`);
      });
    });
  }

  function openClonePackageModal(pkg) {
    const nextYear = Number(pkg.year) + 1;
    global.QTApp.openModal({
      title: `Nhân bản gói: ${pkg.code}`,
      size: "sm",
      bodyHtml: `
        <div class="form-grid">
          <div class="form-field full">
            <label for="cl-year">Nhân bản sang năm <span class="req">*</span></label>
            <input id="cl-year" type="number" class="input" value="${nextYear}" min="2000" max="2100" />
          </div>
          <div class="form-field full">
            <label for="cl-code">Mã gói mới</label>
            <input id="cl-code" class="input" value="${esc(pkg.code.replace(String(pkg.year), String(nextYear)))}" />
          </div>
          <div class="form-field full">
            <label for="cl-name">Tên gói mới</label>
            <input id="cl-name" class="input" value="${esc(pkg.name.replace(String(pkg.year), String(nextYear)))}" />
          </div>
        </div>
      `,
      confirmText: "Nhân bản gói",
      onConfirm: async () => {
        try {
          const targetYr = Number(document.getElementById("cl-year").value);
          await global.QTDB.cloneEntitlementPackage(
            pkg.id,
            targetYr,
            document.getElementById("cl-code").value,
            document.getElementById("cl-name").value
          );
          viewState.targetYear = targetYr;
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(`Đã nhân bản gói sang năm ${targetYr}.`);
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  function openPackageModal(pkg) {
    const isEdit = Boolean(pkg);
    const snap = global.QTDB.getSnapshot();
    const cond = (pkg && pkg.conditions) || {};
    const workingItems = ((pkg && pkg.items) || [])
      .map((l) => global.QTRuleEngine.normalizePackageLine(l))
      .filter(Boolean);
    const workingGroups = global.QTRuleEngine.normalizeAllocationGroups(
      (pkg && pkg.allocationGroups) || [],
      workingItems
    );
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    let activeModalTab = "info"; // "info" | "groups"
    let ratioConfirmChecked = false;

    const checkboxGroup = (name, values, selectedArr) => {
      const sel = new Set(selectedArr || []);
      return values.map((v) => `
        <label class="chk-pill">
          <input type="checkbox" name="${name}" value="${esc(v)}" ${sel.has(v) ? "checked" : ""} />
          <span>${esc(v)}</span>
        </label>
      `).join("");
    };

    const timeOpts = C.TIME_RULES.map((t) => `<option value="${esc(t.value)}" ${(cond.timeRule || "ALL") === t.value ? "selected" : ""}>${esc(t.label)}</option>`).join("");
    const pkgTypeOpts = C.PACKAGE_TYPES.map((t) => `<option value="${esc(t.value)}" ${(pkg ? pkg.packageType : "BASE") === t.value ? "selected" : ""}>${esc(t.label)}</option>`).join("");

    function calcLineAvgCost(unitPrice, qty, ratio) {
      return Math.round((Number(unitPrice) || 0) * (Number(qty) || 0) * ((Number(ratio) || 100) / 100) * 100) / 100;
    }

    function pruneGroupsToWorkingItems() {
      const validIds = new Set(workingItems.map((x) => x.itemId));
      workingGroups.forEach((g) => {
        (g.options || []).forEach((o) => {
          o.itemIds = (o.itemIds || []).filter((id) => validIds.has(id));
        });
      });
    }

    function updateGroupTabBadge() {
      const badgeEl = document.getElementById("pk-tab-groups-badge");
      if (!badgeEl) return;
      const val = global.QTRuleEngine.validateAllocationGroups(
        { items: workingItems, allocationGroups: workingGroups },
        itemsMap
      );
      if (val.errors.length > 0) {
        badgeEl.className = "badge badge-red";
        badgeEl.textContent = `${workingGroups.length} nhóm · ${val.errors.length} lỗi`;
      } else if (val.warnings.length > 0) {
        badgeEl.className = "badge badge-amber";
        badgeEl.textContent = `${workingGroups.length} nhóm · Lưu ý`;
      } else {
        badgeEl.className = "badge badge-neutral";
        badgeEl.textContent = `${workingGroups.length} nhóm`;
      }
    }

    function renderAllocationGroupsPanel() {
      const host = document.getElementById("pk-groups-panel");
      if (!host) return;
      pruneGroupsToWorkingItems();

      const under100Items = workingItems.filter((l) => global.QTRuleEngine.normalizeRatio(l.entitlementRatio) < 100);
      const val = global.QTRuleEngine.validateAllocationGroups(
        { items: workingItems, allocationGroups: workingGroups },
        itemsMap
      );
      const hasRatioDiffWarning = val.warnings.some((w) => w.type === "RATIO_UNDER_100" || w.type === "RATIO_OVER_100");
      if (!hasRatioDiffWarning) ratioConfirmChecked = false;

      const summaryMap = new Map(val.groupSummaries.map((s) => [s.groupId, s]));

      const alertsHtml = [
        ...val.errors.map((e) => `<div style="padding:8px 10px;border-radius:6px;background:var(--danger-soft);color:var(--danger);font-size:12.5px;margin-bottom:6px;">⛔ ${esc(e.message)}</div>`),
        ...val.warnings.map((w) => `<div style="padding:8px 10px;border-radius:6px;background:var(--warning-soft);color:#92400e;font-size:12.5px;margin-bottom:6px;">⚠️ ${esc(w.message)}</div>`)
      ].join("");

      const ratioConfirmHtml = hasRatioDiffWarning
        ? `
          <div style="padding:10px 12px;border:1px solid #d97706;background:#fffbeb;border-radius:6px;margin-bottom:10px;">
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:#92400e;cursor:pointer;">
              <input type="checkbox" id="pk-ratio-confirm-chk" ${ratioConfirmChecked ? "checked" : ""} />
              Tôi xác nhận chủ đích lưu nhóm với tổng tỷ lệ khác 100% (hệ thống sẽ phân bổ an toàn theo quy tắc đã cảnh báo)
            </label>
          </div>
        `
        : "";

      const groupsHtml = workingGroups.map((grp, gIdx) => {
        const gSum = summaryMap.get(grp.groupId) || { sumRatio: 0, ratioStatus: "UNDER_100", dupItems: [] };
        const sumBadgeCls = gSum.ratioStatus === "EXACT_100"
          ? "badge-green"
          : (gSum.ratioStatus === "OVER_100" ? "badge-red" : "badge-amber");

        // Build map of itemId -> optionNames within THIS group to highlight conflicts
        const itemOptMap = new Map();
        (grp.options || []).forEach((o) => {
          (o.itemIds || []).forEach((iid) => {
            if (!itemOptMap.has(iid)) itemOptMap.set(iid, []);
            itemOptMap.get(iid).push(o.optionName);
          });
        });

        const optionsHtml = (grp.options || []).map((opt, oIdx) => {
          const selectedSet = new Set(opt.itemIds || []);
          const itemChecksHtml = under100Items.length > 0
            ? under100Items.map((line) => {
              const it = itemsMap.get(line.itemId);
              const isChecked = selectedSet.has(line.itemId);
              const assignedOpts = itemOptMap.get(line.itemId) || [];
              const otherOpts = assignedOpts.filter((n) => n !== opt.optionName || !isChecked);
              const hasConflict = isChecked && assignedOpts.length > 1;
              const conflictStyle = hasConflict ? "border-color:var(--danger);background:var(--danger-soft);" : "";
              const otherHint = !isChecked && assignedOpts.length > 0
                ? ` <small class="text-muted">[ở ${esc(assignedOpts.join(", "))}]</small>`
                : (hasConflict ? ` <small style="color:var(--danger);font-weight:700;">[TRÙNG!]</small>` : "");

              return `
                <label class="chk-pill" style="${conflictStyle}">
                  <input type="checkbox" data-grp-chk="${gIdx}" data-opt-idx="${oIdx}" value="${esc(line.itemId)}" ${isChecked ? "checked" : ""} />
                  <span>${esc(it ? it.name : line.itemId)} <small class="text-muted">(${line.quantity} · ${line.entitlementRatio}%)</small>${otherHint}</span>
                </label>
              `;
            }).join("")
            : `<div class="hint-text">Chưa có mặt hàng nào trong gói có tỷ lệ % QS &lt; 100%. Hãy chỉnh tỷ lệ ở tab "Thông tin &amp; Mặt hàng".</div>`;

          return `
            <div style="border:1px solid var(--border);border-radius:6px;padding:10px;background:#fff;margin-top:8px;">
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">
                <span class="badge badge-blue">${esc(opt.optionId)}</span>
                <input class="input" style="flex:1;min-width:170px;" data-opt-name="${gIdx}" data-opt-idx="${oIdx}" value="${esc(opt.optionName)}" placeholder="Tên tổ hợp (VD: Tổ hợp A)" />
                <div style="display:flex;align-items:center;gap:4px;">
                  <label style="font-size:12px;color:var(--text-secondary);">Tỷ lệ:</label>
                  <input type="number" min="0" max="100" step="any" class="input" style="width:76px;text-align:right;" data-opt-ratio="${gIdx}" data-opt-idx="${oIdx}" value="${opt.ratio}" />
                  <span style="font-weight:600;">%</span>
                </div>
                ${(grp.options || []).length > 1 ? `<button type="button" class="btn btn-soft-danger btn-sm" data-opt-del="${gIdx}" data-opt-idx="${oIdx}">Xóa</button>` : ""}
              </div>
              <div style="font-size:12px;color:var(--text-secondary);margin-bottom:5px;">Các mặt hàng đi kèm trong tổ hợp này (tick chọn):</div>
              <div class="chk-grid">${itemChecksHtml}</div>
            </div>
          `;
        }).join("");

        return `
          <div class="card" style="margin-bottom:12px;border:1px solid var(--border-strong);background:var(--bg-muted);">
            <div style="padding:10px 12px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:#eef4ef;">
              <div style="display:flex;align-items:center;gap:8px;flex:1;min-width:240px;">
                <span class="badge badge-neutral font-mono">${esc(grp.groupId)}</span>
                <input class="input" style="flex:1;font-weight:600;" data-grp-name="${gIdx}" value="${esc(grp.groupName)}" placeholder="Tên nhóm ràng buộc..." />
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <span class="badge ${sumBadgeCls}">Tổng tỷ lệ: ${gSum.sumRatio}%</span>
                <span class="badge badge-blue">Loại trừ lẫn nhau</span>
                <button type="button" class="btn btn-outline btn-sm" data-opt-add="${gIdx}">+ Thêm Tổ hợp con</button>
                <button type="button" class="btn btn-soft-danger btn-sm" data-grp-del="${gIdx}">Xóa nhóm</button>
              </div>
            </div>
            <div style="padding:10px 12px;">
              ${optionsHtml}
            </div>
          </div>
        `;
      }).join("");

      host.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <strong>Cấu hình Nhóm cấp phát Đi kèm / Loại trừ lẫn nhau (khi % QS &lt; 100%)</strong>
            <div class="hint-text">Hiện có <strong>${under100Items.length}</strong> mặt hàng có tỷ lệ &lt; 100% trong gói. Các mặt hàng cùng Tổ hợp được cấp đồng thời; các Tổ hợp trong cùng Nhóm loại trừ lẫn nhau.</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="pk-add-group-btn">+ Thêm Nhóm ràng buộc</button>
        </div>
        ${alertsHtml}
        ${ratioConfirmHtml}
        ${groupsHtml || `<div class="empty-state" style="padding:20px;border:1px dashed var(--border-strong);border-radius:8px;">Chưa có nhóm ràng buộc nào. Nếu gói có các mặt hàng &lt; 100% cần cấp đi kèm theo tổ hợp loại trừ nhau (VD: 50% Tổ hợp A / 50% Tổ hợp B), hãy nhấn <strong>"+ Thêm Nhóm ràng buộc"</strong>.</div>`}
      `;

      updateGroupTabBadge();

      const confirmChk = document.getElementById("pk-ratio-confirm-chk");
      if (confirmChk) {
        confirmChk.addEventListener("change", () => {
          ratioConfirmChecked = confirmChk.checked;
        });
      }

      document.getElementById("pk-add-group-btn").addEventListener("click", () => {
        const nextNum = workingGroups.length + 1;
        let gid = `GRP-${String(nextNum).padStart(2, "0")}`;
        while (workingGroups.some((g) => g.groupId === gid)) {
          gid = `GRP-${String(nextNum + Math.floor(Math.random() * 90 + 10))}`;
        }
        workingGroups.push({
          groupId: gid,
          groupName: `Nhóm tổ hợp cấp phát ${nextNum} (50%/50%)`,
          ruleType: "MUTUALLY_EXCLUSIVE",
          options: [
            { optionId: "OPT-A", optionName: "Tổ hợp A", ratio: 50, itemIds: [] },
            { optionId: "OPT-B", optionName: "Tổ hợp B", ratio: 50, itemIds: [] }
          ]
        });
        renderAllocationGroupsPanel();
        renderPackageItems();
      });

      host.querySelectorAll("[data-grp-name]").forEach((inp) => {
        inp.addEventListener("input", () => {
          workingGroups[Number(inp.dataset.grpName)].groupName = inp.value;
          updateGroupTabBadge();
        });
      });

      host.querySelectorAll("[data-grp-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          workingGroups.splice(Number(btn.dataset.grpDel), 1);
          renderAllocationGroupsPanel();
          renderPackageItems();
        });
      });

      host.querySelectorAll("[data-opt-add]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const g = workingGroups[Number(btn.dataset.optAdd)];
          const idx = g.options.length;
          const letter = String.fromCharCode(65 + (idx % 26));
          let oid = `OPT-${letter}`;
          while (g.options.some((o) => o.optionId === oid)) {
            oid = `OPT-${letter}${idx + 1}`;
          }
          g.options.push({
            optionId: oid,
            optionName: `Tổ hợp ${letter}`,
            ratio: 0,
            itemIds: []
          });
          renderAllocationGroupsPanel();
        });
      });

      host.querySelectorAll("[data-opt-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const g = workingGroups[Number(btn.dataset.optDel)];
          g.options.splice(Number(btn.dataset.optIdx), 1);
          renderAllocationGroupsPanel();
          renderPackageItems();
        });
      });

      host.querySelectorAll("[data-opt-name]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const g = workingGroups[Number(inp.dataset.optName)];
          g.options[Number(inp.dataset.optIdx)].optionName = inp.value;
          updateGroupTabBadge();
        });
      });

      host.querySelectorAll("[data-opt-ratio]").forEach((inp) => {
        inp.addEventListener("change", () => {
          const g = workingGroups[Number(inp.dataset.optRatio)];
          g.options[Number(inp.dataset.optIdx)].ratio = global.QTRuleEngine.normalizeGroupRatio(inp.value);
          renderAllocationGroupsPanel();
          renderPackageItems();
        });
      });

      host.querySelectorAll("[data-grp-chk]").forEach((chk) => {
        chk.addEventListener("change", () => {
          const g = workingGroups[Number(chk.dataset.grpChk)];
          const opt = g.options[Number(chk.dataset.optIdx)];
          const iid = chk.value;
          if (chk.checked) {
            if (!opt.itemIds.includes(iid)) opt.itemIds.push(iid);
          } else {
            opt.itemIds = opt.itemIds.filter((id) => id !== iid);
          }
          renderAllocationGroupsPanel();
          renderPackageItems();
        });
      });
    }

    function renderPackageItems() {
      const tbody = document.getElementById("pk-items-tbody");
      const totalEl = document.getElementById("pk-est-total");
      const yearVal = Number(document.getElementById("pk-year").value) || viewState.targetYear;
      const grpIdx = global.QTRuleEngine.getPackageGroupItemIndex({ allocationGroups: workingGroups });
      let total = 0;

      tbody.innerHTML = workingItems.map((line, idx) => {
        const it = itemsMap.get(line.itemId);
        const pr = global.QTDB.getCurrentItemPrice(line.itemId, `${yearVal}-12-31`);
        const unitPrice = pr ? Number(pr.unitPrice) || 0 : 0;
        const qtyNum = Number(line.quantity) || 0;
        const ratioNum = global.QTRuleEngine.normalizeRatio(line.entitlementRatio);
        line.entitlementRatio = ratioNum;
        const grpInfo = grpIdx.get(line.itemId);
        const effectiveRatio = grpInfo ? grpInfo.option.ratio : ratioNum;
        const subTotal = calcLineAvgCost(unitPrice, qtyNum, effectiveRatio);
        total += subTotal;
        const grpTag = grpInfo
          ? `<div><span class="badge badge-blue" style="margin-top:2px;">🔗 ${esc(grpInfo.group.groupId)}: ${esc(grpInfo.option.optionName)} (${grpInfo.option.ratio}%)</span></div>`
          : "";
        return `
          <tr>
            <td>
              <strong>${it ? esc(it.name) : esc(line.itemId)}</strong> <span class="hint-text font-mono">${it ? esc(it.code) : ""}</span>
              ${grpTag}
            </td>
            <td>${it ? esc(it.unitOfMeasure) : ""}</td>
            <td style="width:120px;">
              <input type="number" min="0.01" step="any" class="input" style="width:92px;text-align:right;" data-pk-qty="${idx}" value="${qtyNum}" />
            </td>
            <td style="width:128px;">
              <div style="display:flex;align-items:center;gap:4px;">
                <input type="number" min="1" max="100" step="any" class="input" style="width:76px;text-align:right;" data-pk-ratio="${idx}" value="${ratioNum}" />
                <span class="hint-text" style="font-weight:600;">%</span>
              </div>
            </td>
            <td class="text-right">
              <div data-pk-sub="${idx}" style="font-weight:600;">${formatMoney(subTotal)}</div>
              <div class="hint-text" style="font-size:11px;">${formatMoney(unitPrice)} × ${qtyNum} × ${effectiveRatio}%</div>
            </td>
            <td><input class="input" style="width:100%;" data-pk-note="${idx}" placeholder="Ghi chú..." value="${esc(line.note || "")}" /></td>
            <td class="td-actions"><button type="button" class="btn btn-soft-danger btn-sm" data-pk-del="${idx}">Xóa</button></td>
          </tr>
        `;
      }).join("") || `<tr><td colspan="7" class="empty-state">Chưa có mặt hàng nào trong gói. Hãy thêm ở phía dưới.</td></tr>`;

      if (totalEl) totalEl.textContent = formatMoney(total);
      updateGroupTabBadge();

      const updateTotalsInPlace = () => {
        let running = 0;
        const curGrpIdx = global.QTRuleEngine.getPackageGroupItemIndex({ allocationGroups: workingGroups });
        workingItems.forEach((line, i) => {
          const pr = global.QTDB.getCurrentItemPrice(line.itemId, `${yearVal}-12-31`);
          const unitPrice = pr ? Number(pr.unitPrice) || 0 : 0;
          const q = Number(line.quantity) || 0;
          const r = global.QTRuleEngine.normalizeRatio(line.entitlementRatio);
          const gInfo = curGrpIdx.get(line.itemId);
          const effR = gInfo ? gInfo.option.ratio : r;
          const sub = calcLineAvgCost(unitPrice, q, effR);
          running += sub;
          const subEl = tbody.querySelector(`[data-pk-sub="${i}"]`);
          if (subEl) {
            subEl.textContent = formatMoney(sub);
            const formulaEl = subEl.nextElementSibling;
            if (formulaEl) formulaEl.textContent = `${formatMoney(unitPrice)} × ${q} × ${effR}%`;
          }
        });
        if (totalEl) totalEl.textContent = formatMoney(running);
      };

      tbody.querySelectorAll("[data-pk-qty]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const idx = Number(inp.dataset.pkQty);
          const raw = Number(inp.value);
          if (Number.isFinite(raw) && raw > 0) {
            workingItems[idx].quantity = Math.round(raw * 10000) / 10000;
            updateTotalsInPlace();
          }
        });
        inp.addEventListener("change", () => {
          const idx = Number(inp.dataset.pkQty);
          const raw = Number(inp.value);
          workingItems[idx].quantity = (Number.isFinite(raw) && raw > 0)
            ? Math.max(0.01, Math.round(raw * 10000) / 10000)
            : 1;
          renderPackageItems();
        });
      });
      tbody.querySelectorAll("[data-pk-ratio]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const idx = Number(inp.dataset.pkRatio);
          const raw = Number(inp.value);
          if (Number.isFinite(raw) && raw >= 1 && raw <= 100) {
            workingItems[idx].entitlementRatio = Math.round(raw * 100) / 100;
            updateTotalsInPlace();
          }
        });
        inp.addEventListener("change", () => {
          const idx = Number(inp.dataset.pkRatio);
          workingItems[idx].entitlementRatio = global.QTRuleEngine.normalizeRatio(inp.value);
          renderPackageItems();
          renderAllocationGroupsPanel();
        });
      });
      tbody.querySelectorAll("[data-pk-note]").forEach((inp) => {
        inp.addEventListener("input", () => {
          workingItems[Number(inp.dataset.pkNote)].note = inp.value;
        });
      });
      tbody.querySelectorAll("[data-pk-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          workingItems.splice(Number(btn.dataset.pkDel), 1);
          renderPackageItems();
          renderAllocationGroupsPanel();
        });
      });
    }

    const switchModalTab = (tab) => {
      activeModalTab = tab;
      document.querySelectorAll("[data-pk-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.pkTab === tab);
      });
      const infoPane = document.getElementById("pk-tab-pane-info");
      const groupsPane = document.getElementById("pk-tab-pane-groups");
      if (infoPane) infoPane.hidden = tab !== "info";
      if (groupsPane) groupsPane.hidden = tab !== "groups";
      if (tab === "groups") renderAllocationGroupsPanel();
    };

    global.QTApp.openModal({
      title: isEdit ? `Cập nhật Gói Tiêu chuẩn: ${pkg.code}` : "Tạo Gói Tiêu chuẩn năm mới",
      size: "lg",
      bodyHtml: `
        <div class="subtab-nav" style="margin-bottom:12px;">
          <button type="button" class="subtab-btn active" data-pk-tab="info">📋 Thông tin &amp; Mặt hàng</button>
          <button type="button" class="subtab-btn" data-pk-tab="groups">
            🔗 Nhóm cấp phát đi kèm / Loại trừ (&lt; 100%)
            <span class="badge badge-neutral" id="pk-tab-groups-badge" style="margin-left:4px;">${workingGroups.length} nhóm</span>
          </button>
        </div>

        <div id="pk-tab-pane-info">
          <div class="form-grid">
            <div class="form-field">
              <label for="pk-year">Năm áp dụng <span class="req">*</span></label>
              <input id="pk-year" type="number" class="input" value="${pkg ? pkg.year : viewState.targetYear}" min="2000" max="2100" />
            </div>
            <div class="form-field">
              <label for="pk-code">Mã gói tiêu chuẩn <span class="req">*</span></label>
              <input id="pk-code" class="input" placeholder="VD: TC-SQ-UY-NAM-2026" value="${esc(pkg ? pkg.code : "")}" />
            </div>
            <div class="form-field full">
              <label for="pk-name">Tên gói tiêu chuẩn <span class="req">*</span></label>
              <input id="pk-name" class="input" placeholder="VD: Tiêu chuẩn SQ Cấp Úy nam năm 2026" value="${esc(pkg ? pkg.name : "")}" />
            </div>
            <div class="form-field">
              <label for="pk-type">Loại gói</label>
              <select id="pk-type" class="select">${pkgTypeOpts}</select>
            </div>
            <div class="form-field">
              <label for="pk-priority">Độ ưu tiên khớp (số lớn hơn ưu tiên cao hơn)</label>
              <input id="pk-priority" type="number" class="input" value="${pkg ? pkg.priority : 20}" />
            </div>

            <div class="form-section-title">Điều kiện Quy tắc Khớp (Rule Engine) — Để trống tất cả = áp dụng mọi trường hợp</div>
            <div class="form-field full">
              <label>Nhóm cấp bậc quân hàm</label>
              <div class="chk-grid">${checkboxGroup("pk-rank-grp", C.RANK_GROUPS, cond.rankGroups)}</div>
            </div>
            <div class="form-field full">
              <label>Đối tượng</label>
              <div class="chk-grid">${checkboxGroup("pk-cat", C.PERSONNEL_CATEGORIES, cond.categories)}</div>
            </div>
            <div class="form-field">
              <label>Giới tính</label>
              <div class="chk-grid">${checkboxGroup("pk-gender", C.GENDERS, cond.genders)}</div>
            </div>
            <div class="form-field">
              <label>Mốc thời gian</label>
              <select id="pk-time-rule" class="select">${timeOpts}</select>
            </div>
            <div class="form-field full">
              <label>Vùng khí hậu (đặc thù)</label>
              <div class="chk-grid">${checkboxGroup("pk-climate", C.CLIMATE_ZONES, cond.climateZones)}</div>
            </div>
            <div class="form-field" id="pk-batch-wrap" style="display:none;">
              <label for="pk-batch">Đợt nhập ngũ</label>
              <select id="pk-batch" class="select">
                <option value="ALL" ${(cond.enlistBatch || "ALL") === "ALL" ? "selected" : ""}>Cả Đợt 1 &amp; Đợt 2</option>
                <option value="Đợt 1" ${cond.enlistBatch === "Đợt 1" ? "selected" : ""}>Chỉ Đợt 1</option>
                <option value="Đợt 2" ${cond.enlistBatch === "Đợt 2" ? "selected" : ""}>Chỉ Đợt 2</option>
              </select>
            </div>
            <div class="form-field" id="pk-range-wrap" style="display:none;">
              <label>Khoảng thâm niên (năm thứ từ – đến)</label>
              <div style="display:flex;gap:8px;">
                <input id="pk-min-y" type="number" class="input" placeholder="Từ năm" value="${cond.minServiceYears || 1}" />
                <input id="pk-max-y" type="number" class="input" placeholder="Đến năm" value="${cond.maxServiceYears || 10}" />
              </div>
            </div>

            <div class="form-section-title" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
              <span>Danh sách Mặt hàng &amp; Định mức / năm</span>
              <span>Dự toán / người (Đơn giá × Định mức × Tỷ lệ % / 100): <strong id="pk-est-total">0 đ</strong></span>
            </div>
            <div class="form-field full">
              <div class="table-wrap" style="border:1px solid var(--border);border-radius:6px;">
                <table>
                  <thead><tr><th>Mặt hàng</th><th>ĐVT</th><th>Định mức / người / năm</th><th>Tỷ lệ QS hưởng (%)</th><th class="text-right">Thành tiền</th><th>Ghi chú</th><th></th></tr></thead>
                  <tbody id="pk-items-tbody"></tbody>
                </table>
              </div>
            </div>
            <div class="form-field full">
              <label style="margin-bottom:4px;">Tìm kiếm &amp; Thêm mặt hàng quân trang vào gói</label>
              <div id="pk-item-picker-host"></div>
            </div>
            <div class="form-field">
              <label><input type="checkbox" id="pk-active" ${!pkg || pkg.isActive !== false ? "checked" : ""} /> Kích hoạt gói tiêu chuẩn này</label>
            </div>
            <div class="form-field full">
              <label for="pk-note">Ghi chú gói</label>
              <input id="pk-note" class="input" value="${esc(pkg ? (pkg.note || "") : "")}" />
            </div>
          </div>
        </div>

        <div id="pk-tab-pane-groups" hidden>
          <div id="pk-groups-panel"></div>
        </div>
      `,
      confirmText: isEdit ? "Lưu gói tiêu chuẩn" : "Tạo gói tiêu chuẩn",
      onOpen: () => {
        document.querySelectorAll("[data-pk-tab]").forEach((btn) => {
          btn.addEventListener("click", () => switchModalTab(btn.dataset.pkTab));
        });

        const timeSel = document.getElementById("pk-time-rule");
        const syncTimeUi = () => {
          document.getElementById("pk-batch-wrap").style.display =
            (timeSel.value === "NEW_ENLIST" || timeSel.value === "SECOND_YEAR") ? "flex" : "none";
          document.getElementById("pk-range-wrap").style.display =
            timeSel.value === "SERVICE_RANGE" ? "flex" : "none";
        };
        timeSel.addEventListener("change", syncTimeUi);
        syncTimeUi();

        let pkgPicker = null;
        const refreshAllPkgUi = () => {
          renderPackageItems();
          if (activeModalTab === "groups") renderAllocationGroupsPanel();
          if (pkgPicker) pkgPicker.refresh();
        };

        pkgPicker = mountSearchableItemPicker({
          hostId: "pk-item-picker-host",
          prefix: "pk-pick",
          showRatio: true,
          addLabel: "+ Thêm vào gói",
          getYear: () => Number(document.getElementById("pk-year").value) || viewState.targetYear,
          getExistingQtyMap: () => new Map(workingItems.map((x) => [x.itemId, { quantity: x.quantity, entitlementRatio: x.entitlementRatio || 100 }])),
          onAdd: (itemId, qty, ratio) => {
            const normRatio = global.QTRuleEngine.normalizeRatio(ratio);
            const exist = workingItems.find((x) => x.itemId === itemId);
            if (exist) {
              exist.quantity = Math.round((exist.quantity + qty) * 10000) / 10000;
              exist.entitlementRatio = normRatio;
            } else {
              workingItems.push({ itemId, quantity: qty, entitlementRatio: normRatio, note: "" });
            }
            refreshAllPkgUi();
          }
        });

        renderPackageItems();
        renderAllocationGroupsPanel();
        const itemsTbody = document.getElementById("pk-items-tbody");
        if (itemsTbody) {
          itemsTbody.addEventListener("click", (e) => {
            if (e.target.closest("[data-pk-del]") && pkgPicker) {
              setTimeout(() => pkgPicker.refresh(), 0);
            }
          });
        }
        document.getElementById("pk-year").addEventListener("change", refreshAllPkgUi);
      },
      onConfirm: async () => {
        pruneGroupsToWorkingItems();
        const valRes = global.QTRuleEngine.validateAllocationGroups(
          { items: workingItems, allocationGroups: workingGroups },
          itemsMap
        );
        if (!valRes.valid) {
          switchModalTab("groups");
          global.QTApp.toast(valRes.errors[0].message, "error");
          return;
        }
        const hasRatioDiffWarning = valRes.warnings.some(
          (w) => w.type === "RATIO_UNDER_100" || w.type === "RATIO_OVER_100"
        );
        if (hasRatioDiffWarning && !ratioConfirmChecked) {
          switchModalTab("groups");
          global.QTApp.toast("Tổng tỷ lệ tổ hợp trong nhóm khác 100%. Hãy kiểm tra cảnh báo và tick xác nhận để lưu.", "error");
          return;
        }

        const checked = (name) => Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map((el) => el.value);
        const timeRule = document.getElementById("pk-time-rule").value;
        try {
          await global.QTDB.saveEntitlementPackage({
            id: pkg ? pkg.id : undefined,
            year: document.getElementById("pk-year").value,
            code: document.getElementById("pk-code").value,
            name: document.getElementById("pk-name").value,
            packageType: document.getElementById("pk-type").value,
            priority: document.getElementById("pk-priority").value,
            isActive: document.getElementById("pk-active").checked,
            conditions: {
              rankGroups: checked("pk-rank-grp"),
              categories: checked("pk-cat"),
              genders: checked("pk-gender"),
              climateZones: checked("pk-climate"),
              timeRule,
              enlistBatch: document.getElementById("pk-batch").value,
              minServiceYears: document.getElementById("pk-min-y").value,
              maxServiceYears: document.getElementById("pk-max-y").value
            },
            items: workingItems,
            allocationGroups: workingGroups,
            note: document.getElementById("pk-note").value
          });
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(isEdit ? "Đã cập nhật gói tiêu chuẩn." : "Đã tạo gói tiêu chuẩn mới.");
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  // --- SUB-VIEW 3: OVERRIDE AUDIT HISTORY ---
  function renderHistoryView(host, snap) {
    const pMap = new Map(snap.personnel.map((p) => [p.id, p]));
    const itemsMap = new Map(snap.items.map((i) => [i.id, i]));
    const q = viewState.historySearch.trim().toLowerCase();

    const rows = snap.entitlementHistory
      .filter((h) => Number(h.year) === Number(viewState.targetYear))
      .filter((h) => {
        if (!q) return true;
        const p = pMap.get(h.personnelId);
        const it = itemsMap.get(h.itemId);
        const hay = `${p ? p.fullName : ""} ${it ? it.name + " " + it.code : ""} ${h.reason} ${h.actionType}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));

    const rowsHtml = rows.map((h) => {
      const p = pMap.get(h.personnelId);
      const it = h.itemId ? itemsMap.get(h.itemId) : null;
      const itemText = it
        ? `${esc(it.name)} <span class="hint-text font-mono">(${esc(it.code)})</span>`
        : (h.groupId ? `<span class="badge badge-blue">Nhóm ${esc(h.groupId)}</span>` : esc(h.itemId || "—"));
      const qtyText = h.itemId ? `<strong>${h.oldQty} → ${h.newQty}</strong>` : `<span class="hint-text">${esc(h.selectedOptionId || "Tự động")}</span>`;
      return `
        <tr>
          <td class="hint-text">${new Date(h.timestamp).toLocaleString("vi-VN")}</td>
          <td><strong>${p ? esc(`${p.rank} · ${p.fullName}`) : esc(h.personnelId)}</strong></td>
          <td><span class="badge badge-neutral">${esc(h.actionType)}</span></td>
          <td>${itemText}</td>
          <td>${qtyText}</td>
          <td>${esc(h.reason)}</td>
          <td class="hint-text">${esc(h.actor || "Cán bộ Quân nhu")}</td>
        </tr>
      `;
    }).join("");

    host.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <input type="search" class="input search-input" id="ent-hist-search" placeholder="Tìm theo tên quân nhân, mặt hàng, lý do..." value="${esc(viewState.historySearch)}" />
          <span class="hint-text">Toàn bộ lịch sử điều chỉnh ngoại lệ được lưu bất biến phục vụ tra cứu, quyết toán</span>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Lịch sử Hiệu chỉnh Ngoại lệ Năm ${viewState.targetYear} (${rows.length})</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                <th>Quân nhân</th>
                <th>Loại thao tác</th>
                <th>Mặt hàng</th>
                <th>Định mức (Cũ → Mới)</th>
                <th>Lý do điều chỉnh</th>
                <th>Người thực hiện</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="7" class="empty-state">Chưa có lịch sử hiệu chỉnh ngoại lệ nào trong năm ${viewState.targetYear}.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const sEl = document.getElementById("ent-hist-search");
    sEl.addEventListener("input", (e) => {
      viewState.historySearch = e.target.value;
      render();
      const inp = document.getElementById("ent-hist-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
  }

  global.QTUIEntitlements = { render };
})(window);
