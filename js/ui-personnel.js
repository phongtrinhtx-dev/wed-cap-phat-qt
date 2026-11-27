(function (global) {
  "use strict";

  const C = global.QTConstants;

  const filterState = {
    search: "",
    unitId: "ALL",
    includeSubUnits: true,
    category: "ALL",
    status: "ALL",
    gender: "ALL"
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function statusBadgeClass(status) {
    if (status === "Tại ngũ") return "badge-green";
    if (status === "Chuyển đến") return "badge-blue";
    return "badge-red";
  }

  function render() {
    const container = document.getElementById("tab-personnel");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const unitsSorted = global.QTDB.getUnitsSorted();
    const unitMap = new Map(unitsSorted.map((u) => [u.id, u]));
    const customFields = snap.meta.customSizeFields || [];

    let allowedUnits = null;
    if (filterState.unitId !== "ALL") {
      allowedUnits = filterState.includeSubUnits
        ? global.QTDB.getDescendantUnitIds(filterState.unitId)
        : new Set([filterState.unitId]);
    }

    const q = filterState.search.trim().toLowerCase();
    const filtered = snap.personnel
      .filter((p) => {
        if (allowedUnits && !allowedUnits.has(p.unitId)) return false;
        if (filterState.category !== "ALL" && p.category !== filterState.category) return false;
        if (filterState.status !== "ALL" && p.status !== filterState.status) return false;
        if (filterState.gender !== "ALL" && p.gender !== filterState.gender) return false;
        if (q) {
          const u = unitMap.get(p.unitId);
          const hay = [
            p.serviceNumber, p.fullName, p.rank, p.category,
            p.uniformSize, p.shoeSize, p.hatSize,
            u ? u.code : "", u ? u.name : ""
          ].join(" ").toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ua = unitMap.get(a.unitId);
        const ub = unitMap.get(b.unitId);
        const sa = ua ? (Number(ua.sortOrder) || 0) : 9999;
        const sb = ub ? (Number(ub.sortOrder) || 0) : 9999;
        if (sa !== sb) return sa - sb;
        return String(a.fullName).localeCompare(String(b.fullName), "vi");
      });

    const unitOpts = unitsSorted
      .map((u) => `<option value="${esc(u.id)}" ${filterState.unitId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`)
      .join("");

    const catOpts = C.PERSONNEL_CATEGORIES
      .map((c) => `<option value="${esc(c)}" ${filterState.category === c ? "selected" : ""}>${esc(c)}</option>`)
      .join("");

    const statusOpts = C.PERSONNEL_STATUSES
      .map((s) => `<option value="${esc(s)}" ${filterState.status === s ? "selected" : ""}>${esc(s)}</option>`)
      .join("");

    const rowsHtml = filtered.map((p) => {
      const unit = unitMap.get(p.unitId);
      const isTailor = p.uniformSize === "Đo may";
      const customStr = customFields
        .map((f) => {
          const v = p.customSizes && p.customSizes[f.id];
          return v ? `${f.label}: ${v}` : null;
        })
        .filter(Boolean)
        .join(" · ");

      return `
        <tr>
          <td>
            <div style="font-weight:600;">${esc(p.fullName)}</div>
            <div class="hint-text">${p.serviceNumber ? `<span class="font-mono">${esc(p.serviceNumber)}</span> · ` : ""}${esc(p.gender)}</div>
          </td>
          <td><span class="badge badge-neutral">${esc(p.rank)}</span></td>
          <td>
            <div>${unit ? esc(unit.name) : "—"}</div>
            <div class="hint-text font-mono">${unit ? esc(unit.code) : ""}</div>
          </td>
          <td>${esc(p.category)}</td>
          <td>
            <div>${p.enlistYear} (${esc(p.enlistBatch)})</div>
            <div class="hint-text">PH/CCĐ: ${p.firstCommissionYear ? p.firstCommissionYear : "—"}</div>
          </td>
          <td>
            <div>
              QP: <strong class="${isTailor ? "badge badge-amber" : ""}">${esc(p.uniformSize || "—")}</strong>
              · Giày: <strong>${esc(p.shoeSize || "—")}</strong>
              · Mũ: <strong>${esc(p.hatSize || "—")}</strong>
            </div>
            ${customStr ? `<div class="hint-text">${esc(customStr)}</div>` : ""}
          </td>
          <td><span class="badge ${statusBadgeClass(p.status)}">${esc(p.status)}</span></td>
          <td class="td-actions">
            <button class="btn btn-outline btn-sm" data-action="view-qn" data-id="${esc(p.id)}">Chi tiết</button>
            <button class="btn btn-outline btn-sm" data-action="edit-qn" data-id="${esc(p.id)}">Sửa</button>
            <button class="btn btn-soft-danger btn-sm" data-action="del-qn" data-id="${esc(p.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join("");

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="qn-search" placeholder="Tìm họ tên, cấp bậc, số hiệu, cỡ số..." value="${esc(filterState.search)}" />
            <select class="select" id="qn-filter-unit">
              <option value="ALL">Tất cả đơn vị</option>
              ${unitOpts}
            </select>
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;">
              <input type="checkbox" id="qn-filter-subunits" ${filterState.includeSubUnits ? "checked" : ""} />
              Gồm đơn vị con
            </label>
            <select class="select" id="qn-filter-category">
              <option value="ALL">Tất cả đối tượng</option>
              ${catOpts}
            </select>
            <select class="select" id="qn-filter-status">
              <option value="ALL">Tất cả trạng thái</option>
              ${statusOpts}
            </select>
            <select class="select" id="qn-filter-gender">
              <option value="ALL">Giới tính: Tất cả</option>
              <option value="Nam" ${filterState.gender === "Nam" ? "selected" : ""}>Nam</option>
              <option value="Nữ" ${filterState.gender === "Nữ" ? "selected" : ""}>Nữ</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" id="btn-config-sizes" title="Thêm/bớt trường cỡ số mở rộng">⚙️ Tùy chỉnh cỡ số</button>
            <button class="btn btn-primary" id="btn-add-qn">+ Thêm Quân nhân</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Danh sách Quân nhân (${filtered.length}/${snap.personnel.length})</h2>
          <span class="hint-text">Sắp xếp theo thứ tự ưu tiên đơn vị</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Họ và tên</th>
                <th>Cấp bậc</th>
                <th>Đơn vị</th>
                <th>Đối tượng</th>
                <th>Nhập ngũ / PH,CCĐ</th>
                <th>Cỡ số Quân trang</th>
                <th>Trạng thái</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" class="empty-state">Không tìm thấy quân nhân phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const searchInput = document.getElementById("qn-search");
    searchInput.addEventListener("input", (e) => {
      filterState.search = e.target.value;
      render();
      const el = document.getElementById("qn-search");
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    document.getElementById("qn-filter-unit").addEventListener("change", (e) => {
      filterState.unitId = e.target.value;
      render();
    });
    document.getElementById("qn-filter-subunits").addEventListener("change", (e) => {
      filterState.includeSubUnits = e.target.checked;
      render();
    });
    document.getElementById("qn-filter-category").addEventListener("change", (e) => {
      filterState.category = e.target.value;
      render();
    });
    document.getElementById("qn-filter-status").addEventListener("change", (e) => {
      filterState.status = e.target.value;
      render();
    });
    document.getElementById("qn-filter-gender").addEventListener("change", (e) => {
      filterState.gender = e.target.value;
      render();
    });

    document.getElementById("btn-add-qn").addEventListener("click", () => openPersonnelModal(null));
    document.getElementById("btn-config-sizes").addEventListener("click", () => openCustomSizeFieldsModal());

    container.querySelectorAll('[data-action="view-qn"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = snap.personnel.find((x) => x.id === btn.dataset.id);
        if (p) openPersonnelDetailModal(p);
      });
    });

    container.querySelectorAll('[data-action="edit-qn"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = snap.personnel.find((x) => x.id === btn.dataset.id);
        if (p) openPersonnelModal(p);
      });
    });

    container.querySelectorAll('[data-action="del-qn"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const p = snap.personnel.find((x) => x.id === btn.dataset.id);
        if (!p) return;
        const ok = await global.QTApp.confirmDialog(
          "Xóa hồ sơ quân nhân?",
          `Bạn chắc chắn muốn xóa quân nhân "${p.rank} ${p.fullName}"?`,
          true
        );
        if (!ok) return;
        await global.QTDB.deletePersonnel(p.id);
        global.QTApp.refreshAll();
        global.QTApp.toast(`Đã xóa hồ sơ ${p.fullName}.`);
      });
    });
  }

  function openPersonnelDetailModal(p) {
    const snap = global.QTDB.getSnapshot();
    const unit = global.QTDB.getUnitById(p.unitId);
    const customFields = snap.meta.customSizeFields || [];
    const ts = p.tailorSpecs || {};

    const tailorHtml = (p.uniformSize === "Đo may" || Object.values(ts).some(Boolean))
      ? `
        <div class="tailor-panel" style="margin-top:10px;">
          <strong>Thông số Đo may chi tiết</strong>
          <div class="tailor-grid" style="font-size:13px;">
            <div>Chiều cao: <strong>${ts.height || "—"}</strong> cm</div>
            <div>Cân nặng: <strong>${ts.weight || "—"}</strong> kg</div>
            <div>Vòng ngực: <strong>${ts.chest || "—"}</strong> cm</div>
            <div>Vòng bụng: <strong>${ts.waist || "—"}</strong> cm</div>
            <div>Vòng mông: <strong>${ts.hip || "—"}</strong> cm</div>
            <div>Rộng vai: <strong>${ts.shoulder || "—"}</strong> cm</div>
            <div>Dài tay: <strong>${ts.sleeve || "—"}</strong> cm</div>
            <div>Dài quần: <strong>${ts.pantsLength || "—"}</strong> cm</div>
          </div>
          ${ts.note ? `<div class="hint-text" style="margin-top:6px;">Ghi chú may: ${esc(ts.note)}</div>` : ""}
        </div>
      `
      : "";

    const customRows = customFields.map((f) => `
      <div><span class="text-muted">${esc(f.label)}:</span> <strong>${esc((p.customSizes && p.customSizes[f.id]) || "—")}</strong></div>
    `).join("");

    global.QTApp.openModal({
      title: `Hồ sơ Quân nhân: ${p.rank} ${p.fullName}`,
      size: "md",
      hideCancel: true,
      confirmText: "Đóng",
      bodyHtml: `
        <div class="form-grid" style="gap:10px;">
          <div><span class="text-muted">Số hiệu / Mã QN:</span> <strong class="font-mono">${esc(p.serviceNumber || "—")}</strong></div>
          <div><span class="text-muted">Trạng thái:</span> <span class="badge ${statusBadgeClass(p.status)}">${esc(p.status)}</span></div>
          <div><span class="text-muted">Đơn vị:</span> <strong>${unit ? esc(`${unit.code} - ${unit.name}`) : "—"}</strong></div>
          <div><span class="text-muted">Đối tượng:</span> <strong>${esc(p.category)}</strong></div>
          <div><span class="text-muted">Giới tính:</span> <strong>${esc(p.gender)}</strong></div>
          <div><span class="text-muted">Nhập ngũ:</span> <strong>${p.enlistYear} (${esc(p.enlistBatch)})</strong></div>
          <div><span class="text-muted">Năm PH/CCĐ lần đầu:</span> <strong>${p.firstCommissionYear || "—"}</strong></div>
          <div><span class="text-muted">Ghi chú:</span> <span>${esc(p.note || "—")}</span></div>

          <div class="form-section-title">Thông số Cỡ số quân trang</div>
          <div><span class="text-muted">Cỡ Quân phục:</span> <strong>${esc(p.uniformSize || "—")}</strong></div>
          <div><span class="text-muted">Cỡ Giày / Dép:</span> <strong>${esc(p.shoeSize || "—")}</strong></div>
          <div><span class="text-muted">Cỡ Mũ:</span> <strong>${esc(p.hatSize || "—")}</strong></div>
          ${customRows}
        </div>
        ${tailorHtml}
      `,
      onConfirm: () => global.QTApp.closeModal()
    });
  }

  function openPersonnelModal(person) {
    const isEdit = Boolean(person);
    const snap = global.QTDB.getSnapshot();
    const unitsSorted = global.QTDB.getUnitsSorted();
    if (unitsSorted.length === 0) {
      global.QTApp.toast("Vui lòng tạo ít nhất 1 Đơn vị trước khi thêm Quân nhân.", "warn");
      return;
    }
    const customFields = snap.meta.customSizeFields || [];
    const ts = (person && person.tailorSpecs) || {};

    const rankOpts = C.RANKS.map((r) => `<option value="${esc(r.value)}" ${person && person.rank === r.value ? "selected" : ""}>${esc(r.label)}</option>`).join("");
    const unitOpts = unitsSorted.map((u) => `<option value="${esc(u.id)}" ${person && person.unitId === u.id ? "selected" : ""}>${esc(u.code)} - ${esc(u.name)}</option>`).join("");
    const catOpts = C.PERSONNEL_CATEGORIES.map((c) => `<option value="${esc(c)}" ${person && person.category === c ? "selected" : ""}>${esc(c)}</option>`).join("");
    const statusOpts = C.PERSONNEL_STATUSES.map((s) => `<option value="${esc(s)}" ${person && person.status === s ? "selected" : ""}>${esc(s)}</option>`).join("");
    const uniformOpts = C.UNIFORM_SIZES.map((sz) => `<option value="${esc(sz)}" ${(person ? person.uniformSize : "4b") === sz ? "selected" : ""}>${esc(sz)}</option>`).join("");
    const shoeOpts = C.SHOE_SIZES.map((sz) => `<option value="${esc(sz)}" ${(person ? person.shoeSize : "40") === sz ? "selected" : ""}>${esc(sz)}</option>`).join("");
    const hatOpts = C.HAT_SIZES.map((sz) => `<option value="${esc(sz)}" ${(person ? person.hatSize : "56") === sz ? "selected" : ""}>${esc(sz)}</option>`).join("");

    const customFieldsHtml = customFields.map((f) => {
      const currentVal = person && person.customSizes ? (person.customSizes[f.id] || "") : "";
      if (f.options && f.options.length > 0) {
        const opts = [`<option value="">— Chọn —</option>`, ...f.options.map((o) => `<option value="${esc(o)}" ${currentVal === o ? "selected" : ""}>${esc(o)}</option>`)].join("");
        return `
          <div class="form-field">
            <label for="qf-custom-${esc(f.id)}">${esc(f.label)}</label>
            <select id="qf-custom-${esc(f.id)}" class="select" data-custom-size-id="${esc(f.id)}">${opts}</select>
          </div>
        `;
      }
      return `
        <div class="form-field">
          <label for="qf-custom-${esc(f.id)}">${esc(f.label)}</label>
          <input id="qf-custom-${esc(f.id)}" class="input" data-custom-size-id="${esc(f.id)}" value="${esc(currentVal)}" />
        </div>
      `;
    }).join("");

    const showTailorInitially = person && (person.uniformSize === "Đo may" || Object.values(ts).some(Boolean));

    const bodyHtml = `
      <form id="personnel-form" class="form-grid">
        <div class="form-field">
          <label for="qf-name">Họ và tên <span class="req">*</span></label>
          <input id="qf-name" class="input" required placeholder="VD: Nguyễn Văn A" value="${esc(person ? person.fullName : "")}" />
        </div>
        <div class="form-field">
          <label for="qf-svc">Số hiệu / Mã QN</label>
          <input id="qf-svc" class="input" placeholder="VD: QN-016" value="${esc(person ? (person.serviceNumber || "") : "")}" />
        </div>
        <div class="form-field">
          <label for="qf-rank">Cấp bậc / Quân hàm <span class="req">*</span></label>
          <select id="qf-rank" class="select">${rankOpts}</select>
        </div>
        <div class="form-field">
          <label for="qf-unit">Đơn vị <span class="req">*</span></label>
          <select id="qf-unit" class="select">${unitOpts}</select>
        </div>
        <div class="form-field">
          <label for="qf-cat">Đối tượng <span class="req">*</span></label>
          <select id="qf-cat" class="select">${catOpts}</select>
        </div>
        <div class="form-field">
          <label for="qf-gender">Giới tính <span class="req">*</span></label>
          <select id="qf-gender" class="select">
            <option value="Nam" ${!person || person.gender === "Nam" ? "selected" : ""}>Nam</option>
            <option value="Nữ" ${person && person.gender === "Nữ" ? "selected" : ""}>Nữ</option>
          </select>
        </div>
        <div class="form-field">
          <label for="qf-enlist-year">Năm nhập ngũ <span class="req">*</span></label>
          <input id="qf-enlist-year" type="number" class="input" required min="1950" max="2100" value="${person ? person.enlistYear : 2025}" />
        </div>
        <div class="form-field">
          <label for="qf-enlist-batch">Đợt nhập ngũ</label>
          <select id="qf-enlist-batch" class="select">
            <option value="Đợt 1" ${!person || person.enlistBatch === "Đợt 1" ? "selected" : ""}>Đợt 1</option>
            <option value="Đợt 2" ${person && person.enlistBatch === "Đợt 2" ? "selected" : ""}>Đợt 2</option>
          </select>
        </div>
        <div class="form-field">
          <label for="qf-ph-year">Năm PH / CCĐ lần đầu</label>
          <input id="qf-ph-year" type="number" class="input" min="1950" max="2100" placeholder="Bỏ trống nếu HSQ-BS" value="${person && person.firstCommissionYear ? person.firstCommissionYear : ""}" />
        </div>
        <div class="form-field">
          <label for="qf-status">Trạng thái <span class="req">*</span></label>
          <select id="qf-status" class="select">${statusOpts}</select>
        </div>
        <div class="form-field full">
          <label for="qf-climate">Vùng khí hậu công tác (đặc thù tiêu chuẩn)</label>
          <select id="qf-climate" class="select">
            <option value="">— Tự động theo đơn vị trực thuộc —</option>
            ${C.CLIMATE_ZONES.map((cz) => `<option value="${esc(cz)}" ${person && person.climateZone === cz ? "selected" : ""}>${esc(cz)}</option>`).join("")}
          </select>
        </div>

        <div class="form-section-title">Cỡ số Quân trang cơ bản &amp; mở rộng</div>
        <div class="form-field">
          <label for="qf-uniform">Cỡ Quân phục</label>
          <select id="qf-uniform" class="select">${uniformOpts}</select>
        </div>
        <div class="form-field">
          <label for="qf-shoe">Cỡ Giày / Dép (35–44)</label>
          <select id="qf-shoe" class="select">${shoeOpts}</select>
        </div>
        <div class="form-field">
          <label for="qf-hat">Cỡ Mũ (54–59)</label>
          <select id="qf-hat" class="select">${hatOpts}</select>
        </div>
        ${customFieldsHtml}

        <div class="tailor-panel" id="qf-tailor-panel" style="${showTailorInitially ? "" : "display:none;"}">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Thông số Đo may (cm / kg)</strong>
            <span class="hint-text">Dùng cho quân nhân có cỡ quân phục "Đo may"</span>
          </div>
          <div class="tailor-grid">
            <div class="form-field"><label>Cao (cm)</label><input id="ts-height" type="number" class="input" value="${ts.height || ""}" /></div>
            <div class="form-field"><label>Nặng (kg)</label><input id="ts-weight" type="number" class="input" value="${ts.weight || ""}" /></div>
            <div class="form-field"><label>Ngực (cm)</label><input id="ts-chest" type="number" class="input" value="${ts.chest || ""}" /></div>
            <div class="form-field"><label>Bụng (cm)</label><input id="ts-waist" type="number" class="input" value="${ts.waist || ""}" /></div>
            <div class="form-field"><label>Mông (cm)</label><input id="ts-hip" type="number" class="input" value="${ts.hip || ""}" /></div>
            <div class="form-field"><label>Vai (cm)</label><input id="ts-shoulder" type="number" class="input" value="${ts.shoulder || ""}" /></div>
            <div class="form-field"><label>Dài tay (cm)</label><input id="ts-sleeve" type="number" class="input" value="${ts.sleeve || ""}" /></div>
            <div class="form-field"><label>Dài quần (cm)</label><input id="ts-pants" type="number" class="input" value="${ts.pantsLength || ""}" /></div>
          </div>
          <div class="form-field" style="margin-top:8px;">
            <label>Ghi chú đo may</label>
            <input id="ts-note" class="input" placeholder="VD: May rộng vai, lai quần..." value="${esc(ts.note || "")}" />
          </div>
        </div>

        <div class="form-field full">
          <label for="qf-note">Ghi chú hồ sơ</label>
          <input id="qf-note" class="input" placeholder="Chức vụ, ghi chú chuyển đến/xuất ngũ..." value="${esc(person ? (person.note || "") : "")}" />
        </div>
      </form>
    `;

    global.QTApp.openModal({
      title: isEdit ? `Cập nhật Quân nhân: ${person.fullName}` : "Thêm Quân nhân mới",
      size: "lg",
      bodyHtml,
      confirmText: isEdit ? "Lưu thay đổi" : "Thêm quân nhân",
      onOpen: () => {
        const uniSelect = document.getElementById("qf-uniform");
        const tailorPanel = document.getElementById("qf-tailor-panel");
        uniSelect.addEventListener("change", () => {
          tailorPanel.style.display = uniSelect.value === "Đo may" ? "block" : "none";
        });
      },
      onConfirm: async () => {
        const uniformSize = document.getElementById("qf-uniform").value;
        const tailorSpecs = uniformSize === "Đo may"
          ? {
              height: Number(document.getElementById("ts-height").value) || null,
              weight: Number(document.getElementById("ts-weight").value) || null,
              chest: Number(document.getElementById("ts-chest").value) || null,
              waist: Number(document.getElementById("ts-waist").value) || null,
              hip: Number(document.getElementById("ts-hip").value) || null,
              shoulder: Number(document.getElementById("ts-shoulder").value) || null,
              sleeve: Number(document.getElementById("ts-sleeve").value) || null,
              pantsLength: Number(document.getElementById("ts-pants").value) || null,
              note: document.getElementById("ts-note").value.trim()
            }
          : {};

        const customSizes = {};
        document.querySelectorAll("[data-custom-size-id]").forEach((el) => {
          if (el.value) customSizes[el.dataset.customSizeId] = el.value;
        });

        try {
          await global.QTDB.savePersonnel({
            id: person ? person.id : undefined,
            serviceNumber: document.getElementById("qf-svc").value,
            fullName: document.getElementById("qf-name").value,
            rank: document.getElementById("qf-rank").value,
            unitId: document.getElementById("qf-unit").value,
            category: document.getElementById("qf-cat").value,
            gender: document.getElementById("qf-gender").value,
            enlistYear: document.getElementById("qf-enlist-year").value,
            enlistBatch: document.getElementById("qf-enlist-batch").value,
            firstCommissionYear: document.getElementById("qf-ph-year").value,
            status: document.getElementById("qf-status").value,
            climateZone: document.getElementById("qf-climate").value,
            uniformSize,
            shoeSize: document.getElementById("qf-shoe").value,
            hatSize: document.getElementById("qf-hat").value,
            tailorSpecs,
            customSizes,
            note: document.getElementById("qf-note").value
          });
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(isEdit ? "Đã cập nhật hồ sơ quân nhân." : "Đã thêm quân nhân mới.");
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  function openCustomSizeFieldsModal() {
    const snap = global.QTDB.getSnapshot();
    const fields = JSON.parse(JSON.stringify(snap.meta.customSizeFields || []));

    function renderRows() {
      const listEl = document.getElementById("csf-list");
      listEl.innerHTML = fields.map((f, idx) => `
        <div style="display:grid;grid-template-columns:1fr 1.4fr auto;gap:8px;align-items:center;margin-bottom:8px;">
          <input class="input" data-idx="${idx}" data-key="label" placeholder="Tên trường (VD: Cỡ Găng tay)" value="${esc(f.label)}" />
          <input class="input" data-idx="${idx}" data-key="options" placeholder="Các cỡ cách nhau dấu phẩy (hoặc để trống nhập tự do)" value="${esc((f.options || []).join(", "))}" />
          <button type="button" class="btn btn-soft-danger btn-sm" data-del-idx="${idx}">Xóa</button>
        </div>
      `).join("") || '<p class="text-muted">Chưa có trường cỡ số mở rộng nào.</p>';

      listEl.querySelectorAll("input").forEach((inp) => {
        inp.addEventListener("input", () => {
          const i = Number(inp.dataset.idx);
          if (inp.dataset.key === "label") {
            fields[i].label = inp.value;
          } else {
            fields[i].options = inp.value.split(",").map((s) => s.trim()).filter(Boolean);
          }
        });
      });

      listEl.querySelectorAll("[data-del-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          fields.splice(Number(btn.dataset.delIdx), 1);
          renderRows();
        });
      });
    }

    global.QTApp.openModal({
      title: "Tùy chỉnh / Mở rộng Trường Cỡ số Quân trang",
      size: "md",
      bodyHtml: `
        <p class="text-muted" style="margin-bottom:12px;">
          Ngoài 3 cỡ số cơ bản (Quân phục, Giày/Dép, Mũ), bạn có thể thêm các trường cỡ số bổ sung (ví dụ: Cỡ Áo mưa, Cỡ Dây lưng, Cỡ Găng tay...). Các trường này sẽ hiển thị ngay trong hồ sơ quân nhân và file Excel xuất ra.
        </p>
        <div id="csf-list"></div>
        <button type="button" class="btn btn-outline btn-sm" id="csf-add" style="margin-top:6px;">+ Thêm trường cỡ số</button>
      `,
      confirmText: "Lưu cấu hình",
      onOpen: () => {
        renderRows();
        document.getElementById("csf-add").addEventListener("click", () => {
          fields.push({ id: global.QTDB.uid("sz"), label: "", options: [] });
          renderRows();
        });
      },
      onConfirm: async () => {
        await global.QTDB.saveCustomSizeFields(fields);
        global.QTApp.closeModal();
        global.QTApp.refreshAll();
        global.QTApp.toast("Đã lưu cấu hình trường cỡ số mở rộng.");
      }
    });
  }

  global.QTUIPersonnel = { render };
})(window);
