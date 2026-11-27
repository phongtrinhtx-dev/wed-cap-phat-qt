(function (global) {
  "use strict";

  const filterState = {
    search: "",
    parentId: "ALL"
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function buildHierarchyList(units) {
    const byParent = new Map();
    const ids = new Set(units.map((u) => u.id));
    units.forEach((u) => {
      const pid = (u.parentId && ids.has(u.parentId)) ? u.parentId : "__ROOT__";
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid).push(u);
    });

    const sortArr = (arr) => arr.sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || a.name.localeCompare(b.name, "vi"));
    const ordered = [];

    function visit(pid, depth) {
      const list = sortArr(byParent.get(pid) || []);
      for (const u of list) {
        ordered.push({ unit: u, depth });
        visit(u.id, depth + 1);
      }
    }
    visit("__ROOT__", 0);
    return ordered;
  }

  function render() {
    const container = document.getElementById("tab-units");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const unitsSorted = global.QTDB.getUnitsSorted();
    const unitMap = new Map(unitsSorted.map((u) => [u.id, u]));
    const personnelCountMap = new Map();
    snap.personnel.forEach((p) => {
      personnelCountMap.set(p.unitId, (personnelCountMap.get(p.unitId) || 0) + 1);
    });

    const isFiltered = filterState.search.trim() !== "" || filterState.parentId !== "ALL";
    let displayRows = isFiltered
      ? unitsSorted.map((u) => ({ unit: u, depth: 0 }))
      : buildHierarchyList(unitsSorted);

    if (filterState.parentId === "ROOT") {
      displayRows = displayRows.filter((r) => !r.unit.parentId);
    } else if (filterState.parentId !== "ALL") {
      displayRows = displayRows.filter((r) => r.unit.parentId === filterState.parentId);
    }

    const q = filterState.search.trim().toLowerCase();
    if (q) {
      displayRows = displayRows.filter(({ unit }) =>
        unit.code.toLowerCase().includes(q) ||
        unit.name.toLowerCase().includes(q) ||
        (unit.note || "").toLowerCase().includes(q)
      );
    }

    const parentOptions = unitsSorted
      .map((u) => `<option value="${esc(u.id)}" ${filterState.parentId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`)
      .join("");

    const rowsHtml = displayRows.map(({ unit, depth }) => {
      const parent = unit.parentId ? unitMap.get(unit.parentId) : null;
      const pCount = personnelCountMap.get(unit.id) || 0;
      const indent = depth > 0 ? `<span class="tree-branch" style="padding-left:${depth * 18}px">└─</span>` : "";

      return `
        <tr>
          <td class="font-mono"><strong>${esc(unit.code)}</strong></td>
          <td>
            <div class="unit-tree-cell">
              ${indent}
              <span>${esc(unit.name)}</span>
            </div>
          </td>
          <td><span class="badge badge-neutral">${Number(unit.sortOrder) || 0}</span></td>
          <td>${parent ? `<span class="badge badge-blue">${esc(parent.code)} · ${esc(parent.name)}</span>` : '<span class="text-muted">Đơn vị gốc</span>'}</td>
          <td>${unit.climateZone ? `<span class="badge badge-neutral">${esc(unit.climateZone)}</span>` : '<span class="text-muted">Theo cấp trên</span>'}</td>
          <td><strong>${pCount}</strong> <span class="text-muted">quân nhân</span></td>
          <td class="text-muted">${esc(unit.note || "—")}</td>
          <td class="td-actions">
            <button class="btn btn-outline btn-sm" data-action="edit-unit" data-id="${esc(unit.id)}">Sửa</button>
            <button class="btn btn-soft-danger btn-sm" data-action="del-unit" data-id="${esc(unit.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join("");

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="unit-search" placeholder="Tìm theo mã hoặc tên đơn vị..." value="${esc(filterState.search)}" />
            <select class="select" id="unit-parent-filter">
              <option value="ALL" ${filterState.parentId === "ALL" ? "selected" : ""}>Tất cả đơn vị cấp trên</option>
              <option value="ROOT" ${filterState.parentId === "ROOT" ? "selected" : ""}>Chỉ đơn vị gốc (không có cấp trên)</option>
              ${parentOptions}
            </select>
          </div>
          <button class="btn btn-primary" id="btn-add-unit">+ Thêm Đơn vị</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Danh sách Đơn vị (${displayRows.length}/${unitsSorted.length})</h2>
          <span class="hint-text">Thứ tự sắp xếp dùng để xếp thứ tự ưu tiên khi xuất danh sách cấp phát</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã đơn vị</th>
                <th>Tên đơn vị</th>
                <th>Thứ tự</th>
                <th>Đơn vị cấp trên</th>
                <th>Vùng khí hậu</th>
                <th>Quân số trực thuộc</th>
                <th>Ghi chú</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" class="empty-state">Không tìm thấy đơn vị phù hợp.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const searchInput = document.getElementById("unit-search");
    searchInput.addEventListener("input", (e) => {
      filterState.search = e.target.value;
      render();
      const el = document.getElementById("unit-search");
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    document.getElementById("unit-parent-filter").addEventListener("change", (e) => {
      filterState.parentId = e.target.value;
      render();
    });

    document.getElementById("btn-add-unit").addEventListener("click", () => openUnitModal(null));

    container.querySelectorAll('[data-action="edit-unit"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const u = global.QTDB.getUnitById(btn.dataset.id);
        if (u) openUnitModal(u);
      });
    });

    container.querySelectorAll('[data-action="del-unit"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const u = global.QTDB.getUnitById(btn.dataset.id);
        if (!u) return;
        const ok = await global.QTApp.confirmDialog(
          "Xóa đơn vị?",
          `Bạn chắc chắn muốn xóa đơn vị "${u.code} - ${u.name}"?`,
          true
        );
        if (!ok) return;
        try {
          await global.QTDB.deleteUnit(u.id);
          global.QTApp.refreshAll();
          global.QTApp.toast(`Đã xóa đơn vị ${u.code}.`);
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      });
    });
  }

  function openUnitModal(unit) {
    const isEdit = Boolean(unit);
    const unitsSorted = global.QTDB.getUnitsSorted();
    const excludeIds = isEdit ? global.QTDB.getDescendantUnitIds(unit.id) : new Set();

    const parentOptions = unitsSorted
      .filter((u) => !excludeIds.has(u.id))
      .map((u) => `<option value="${esc(u.id)}" ${unit && unit.parentId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`)
      .join("");

    const nextSort = unitsSorted.length > 0
      ? Math.max(...unitsSorted.map((u) => Number(u.sortOrder) || 0)) + 1
      : 1;

    const climateOpts = global.QTConstants.CLIMATE_ZONES
      .map((cz) => `<option value="${esc(cz)}" ${unit && unit.climateZone === cz ? "selected" : ""}>${esc(cz)}</option>`)
      .join("");

    const bodyHtml = `
      <form id="unit-form" class="form-grid">
        <div class="form-field">
          <label for="uf-code">Mã đơn vị <span class="req">*</span></label>
          <input id="uf-code" class="input" required placeholder="VD: C1-D1, BAN-HC" value="${esc(unit ? unit.code : "")}" />
        </div>
        <div class="form-field">
          <label for="uf-sort">Thứ tự sắp xếp <span class="req">*</span></label>
          <input id="uf-sort" type="number" class="input" required step="1" value="${unit ? Number(unit.sortOrder) : nextSort}" />
        </div>
        <div class="form-field full">
          <label for="uf-name">Tên đơn vị <span class="req">*</span></label>
          <input id="uf-name" class="input" required placeholder="VD: Đại đội 1 - Tiểu đoàn 1" value="${esc(unit ? unit.name : "")}" />
        </div>
        <div class="form-field full">
          <label for="uf-parent">Đơn vị cấp trên</label>
          <select id="uf-parent" class="select">
            <option value="">— Không có (Đơn vị cấp cao nhất) —</option>
            ${parentOptions}
          </select>
        </div>
        <div class="form-field full">
          <label for="uf-climate">Vùng khí hậu (áp dụng mặc định cho quân nhân)</label>
          <select id="uf-climate" class="select">
            <option value="">— Kế thừa từ đơn vị cấp trên —</option>
            ${climateOpts}
          </select>
        </div>
        <div class="form-field full">
          <label for="uf-note">Ghi chú</label>
          <textarea id="uf-note" class="textarea" rows="2" placeholder="Ghi chú thêm về đơn vị...">${esc(unit ? unit.note : "")}</textarea>
        </div>
      </form>
    `;

    global.QTApp.openModal({
      title: isEdit ? `Cập nhật Đơn vị: ${unit.code}` : "Thêm Đơn vị mới",
      size: "sm",
      bodyHtml,
      confirmText: isEdit ? "Lưu thay đổi" : "Thêm đơn vị",
      onConfirm: async () => {
        try {
          await global.QTDB.saveUnit({
            id: unit ? unit.id : undefined,
            code: document.getElementById("uf-code").value,
            name: document.getElementById("uf-name").value,
            sortOrder: document.getElementById("uf-sort").value,
            parentId: document.getElementById("uf-parent").value || null,
            climateZone: document.getElementById("uf-climate").value,
            note: document.getElementById("uf-note").value
          });
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(isEdit ? "Đã cập nhật đơn vị." : "Đã thêm đơn vị mới.");
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  global.QTUIUnits = { render };
})(window);
