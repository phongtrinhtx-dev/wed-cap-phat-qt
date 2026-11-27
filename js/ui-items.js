(function (global) {
  "use strict";

  const C = global.QTConstants;

  const filterState = {
    search: "",
    sizeGroup: "ALL",
    classification: "ALL",
    uom: "ALL"
  };

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function formatMoney(vndAmount) {
    const snap = global.QTDB.getSnapshot();
    const unit = snap.meta.moneyUnit || "vnd";
    const num = Number(vndAmount) || 0;
    if (unit === "thousand") {
      const k = num / 1000;
      return `${k.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} nghìn đ`;
    }
    return `${num.toLocaleString("vi-VN")} đ`;
  }

  function classificationBadge(cls) {
    if (cls === "Đo may") return "badge-amber";
    if (cls === "Hàng loạt") return "badge-blue";
    return "badge-neutral";
  }

  function render() {
    const container = document.getElementById("tab-items");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const moneyUnit = snap.meta.moneyUnit || "vnd";
    const q = filterState.search.trim().toLowerCase();

    const filtered = snap.items
      .filter((item) => {
        if (filterState.sizeGroup !== "ALL" && item.sizeGroup !== filterState.sizeGroup) return false;
        if (filterState.classification !== "ALL" && item.classification !== filterState.classification) return false;
        if (filterState.uom !== "ALL" && item.unitOfMeasure !== filterState.uom) return false;
        if (q) {
          const hay = `${item.code} ${item.name} ${item.note || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.code.localeCompare(b.code, "vi"));

    const sizeGroupOpts = C.SIZE_GROUPS.map((s) => `<option value="${esc(s)}" ${filterState.sizeGroup === s ? "selected" : ""}>${esc(s)}</option>`).join("");
    const clsOpts = C.ITEM_CLASSIFICATIONS.map((c) => `<option value="${esc(c)}" ${filterState.classification === c ? "selected" : ""}>${esc(c)}</option>`).join("");
    const uoms = Array.from(new Set([...C.ITEM_UOMS, ...snap.items.map((i) => i.unitOfMeasure)]));
    const uomOpts = uoms.map((u) => `<option value="${esc(u)}" ${filterState.uom === u ? "selected" : ""}>${esc(u)}</option>`).join("");

    const rowsHtml = filtered.map((item) => {
      const prices = global.QTDB.getItemPrices(item.id);
      const current = prices[0] || null;
      const prev = prices[1] || null;

      let deltaHtml = "";
      if (current && prev && prev.unitPrice > 0) {
        const diff = current.unitPrice - prev.unitPrice;
        if (diff !== 0) {
          const sign = diff > 0 ? "+" : "";
          deltaHtml = `<div class="hint-text">${sign}${formatMoney(diff)} so với đợt trước</div>`;
        }
      }

      return `
        <tr>
          <td class="font-mono"><strong>${esc(item.code)}</strong></td>
          <td>
            <div style="font-weight:600;">${esc(item.name)}</div>
            ${item.note ? `<div class="hint-text">${esc(item.note)}</div>` : ""}
          </td>
          <td>${esc(item.unitOfMeasure)}</td>
          <td><span class="badge badge-neutral">${esc(item.sizeGroup)}</span></td>
          <td><span class="badge ${classificationBadge(item.classification)}">${esc(item.classification)}</span></td>
          <td class="text-right">
            ${current ? `<strong>${formatMoney(current.unitPrice)}</strong>${deltaHtml}` : '<span class="text-muted">Chưa có giá</span>'}
          </td>
          <td>
            ${current ? `<div>${esc(current.effectiveDate)}</div><div class="hint-text">${esc(current.batchLabel || "")}</div>` : "—"}
          </td>
          <td>
            <button class="btn btn-outline btn-sm" data-action="price-history" data-id="${esc(item.id)}">
              📈 Lịch sử (${prices.length})
            </button>
          </td>
          <td class="td-actions">
            <button class="btn btn-outline btn-sm" data-action="edit-item" data-id="${esc(item.id)}">Sửa</button>
            <button class="btn btn-soft-danger btn-sm" data-action="del-item" data-id="${esc(item.id)}">Xóa</button>
          </td>
        </tr>
      `;
    }).join("");

    container.innerHTML = `
      <div class="toolbar">
        <div class="toolbar-row">
          <div class="filter-group">
            <input type="search" class="input search-input" id="item-search" placeholder="Tìm theo mã hoặc tên mặt hàng..." value="${esc(filterState.search)}" />
            <select class="select" id="item-filter-size">
              <option value="ALL">Tất cả nhóm cỡ số</option>
              ${sizeGroupOpts}
            </select>
            <select class="select" id="item-filter-cls">
              <option value="ALL">Tất cả phân loại</option>
              ${clsOpts}
            </select>
            <select class="select" id="item-filter-uom">
              <option value="ALL">Tất cả ĐVT</option>
              ${uomOpts}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="unit-switch" title="Chuyển đơn vị hiển thị giá">
              <button type="button" data-money="vnd" class="${moneyUnit === "vnd" ? "active" : ""}">đồng</button>
              <button type="button" data-money="thousand" class="${moneyUnit === "thousand" ? "active" : ""}">1.000đ</button>
            </div>
            <button class="btn btn-primary" id="btn-add-item">+ Thêm Mặt hàng</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Danh mục Mặt hàng Quân trang (${filtered.length}/${snap.items.length})</h2>
          <span class="hint-text">Bấm "Lịch sử" để xem hoặc cập nhật giá mới theo thời điểm mà vẫn giữ nguyên giá cũ</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã MH</th>
                <th>Tên mặt hàng</th>
                <th>ĐVT</th>
                <th>Nhóm cỡ số</th>
                <th>Phân loại</th>
                <th class="text-right">Đơn giá hiện hành</th>
                <th>Áp dụng từ</th>
                <th>Lịch sử giá</th>
                <th class="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="9" class="empty-state">Không tìm thấy mặt hàng phù hợp.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const searchInput = document.getElementById("item-search");
    searchInput.addEventListener("input", (e) => {
      filterState.search = e.target.value;
      render();
      const el = document.getElementById("item-search");
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });

    document.getElementById("item-filter-size").addEventListener("change", (e) => {
      filterState.sizeGroup = e.target.value;
      render();
    });
    document.getElementById("item-filter-cls").addEventListener("change", (e) => {
      filterState.classification = e.target.value;
      render();
    });
    document.getElementById("item-filter-uom").addEventListener("change", (e) => {
      filterState.uom = e.target.value;
      render();
    });

    container.querySelectorAll("[data-money]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await global.QTDB.saveMetaKey("moneyUnit", btn.dataset.money);
        render();
      });
    });

    document.getElementById("btn-add-item").addEventListener("click", () => openItemModal(null));

    container.querySelectorAll('[data-action="edit-item"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = snap.items.find((x) => x.id === btn.dataset.id);
        if (it) openItemModal(it);
      });
    });

    container.querySelectorAll('[data-action="price-history"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = snap.items.find((x) => x.id === btn.dataset.id);
        if (it) openPriceHistoryModal(it);
      });
    });

    container.querySelectorAll('[data-action="del-item"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        const it = snap.items.find((x) => x.id === btn.dataset.id);
        if (!it) return;
        const ok = await global.QTApp.confirmDialog(
          "Xóa mặt hàng?",
          `Bạn chắc chắn muốn xóa mặt hàng "${it.code} - ${it.name}" cùng toàn bộ lịch sử giá của nó?`,
          true
        );
        if (!ok) return;
        await global.QTDB.deleteItem(it.id);
        global.QTApp.refreshAll();
        global.QTApp.toast(`Đã xóa mặt hàng ${it.code}.`);
      });
    });
  }

  function openItemModal(item) {
    const isEdit = Boolean(item);
    const uomOpts = C.ITEM_UOMS.map((u) => `<option value="${esc(u)}" ${item && item.unitOfMeasure === u ? "selected" : ""}>${esc(u)}</option>`).join("");
    const sizeOpts = C.SIZE_GROUPS.map((s) => `<option value="${esc(s)}" ${item && item.sizeGroup === s ? "selected" : ""}>${esc(s)}</option>`).join("");
    const clsOpts = C.ITEM_CLASSIFICATIONS.map((c) => `<option value="${esc(c)}" ${item && item.classification === c ? "selected" : ""}>${esc(c)}</option>`).join("");

    const initPriceSection = !isEdit
      ? `
        <div class="form-section-title">Đơn giá kế hoạch ban đầu</div>
        <div class="form-field">
          <label for="if-init-price">Đơn giá (đồng)</label>
          <input id="if-init-price" type="number" class="input" min="0" step="1000" placeholder="VD: 550000" />
        </div>
        <div class="form-field">
          <label for="if-init-date">Thời điểm áp dụng</label>
          <input id="if-init-date" type="date" class="input" value="${new Date().toISOString().slice(0, 10)}" />
        </div>
        <div class="form-field full">
          <label for="if-init-batch">Tên đợt / kỳ áp dụng</label>
          <input id="if-init-batch" class="input" placeholder="VD: Năm 2026 / Đợt 1" value="Năm 2026" />
        </div>
      `
      : `<div class="form-field full"><span class="hint-text">Để cập nhật giá mới mà vẫn giữ lịch sử giá cũ, hãy dùng nút <strong>Lịch sử</strong> ở danh sách mặt hàng.</span></div>`;

    const bodyHtml = `
      <form id="item-form" class="form-grid">
        <div class="form-field">
          <label for="if-code">Mã mặt hàng <span class="req">*</span></label>
          <input id="if-code" class="input" required placeholder="VD: QP-DC-K14" value="${esc(item ? item.code : "")}" />
        </div>
        <div class="form-field">
          <label for="if-uom">Đơn vị tính <span class="req">*</span></label>
          <select id="if-uom" class="select">${uomOpts}</select>
        </div>
        <div class="form-field full">
          <label for="if-name">Tên mặt hàng <span class="req">*</span></label>
          <input id="if-name" class="input" required placeholder="VD: Quân phục dã chiến K14" value="${esc(item ? item.name : "")}" />
        </div>
        <div class="form-field">
          <label for="if-size-group">Nhóm cỡ số áp dụng <span class="req">*</span></label>
          <select id="if-size-group" class="select">${sizeOpts}</select>
        </div>
        <div class="form-field">
          <label for="if-cls">Phân loại <span class="req">*</span></label>
          <select id="if-cls" class="select">${clsOpts}</select>
        </div>
        <div class="form-field full">
          <label for="if-note">Ghi chú</label>
          <input id="if-note" class="input" placeholder="Ghi chú đặc tính, quy cách..." value="${esc(item ? (item.note || "") : "")}" />
        </div>
        ${initPriceSection}
      </form>
    `;

    global.QTApp.openModal({
      title: isEdit ? `Cập nhật Mặt hàng: ${item.code}` : "Thêm Mặt hàng Quân trang mới",
      size: "md",
      bodyHtml,
      confirmText: isEdit ? "Lưu thay đổi" : "Thêm mặt hàng",
      onConfirm: async () => {
        try {
          const payload = {
            id: item ? item.id : undefined,
            code: document.getElementById("if-code").value,
            name: document.getElementById("if-name").value,
            unitOfMeasure: document.getElementById("if-uom").value,
            sizeGroup: document.getElementById("if-size-group").value,
            classification: document.getElementById("if-cls").value,
            note: document.getElementById("if-note").value
          };
          if (!isEdit) {
            const pVal = document.getElementById("if-init-price").value;
            if (pVal !== "") {
              payload.initialPrice = Number(pVal);
              payload.initialEffectiveDate = document.getElementById("if-init-date").value;
              payload.initialBatchLabel = document.getElementById("if-init-batch").value;
            }
          }
          await global.QTDB.saveItem(payload);
          global.QTApp.closeModal();
          global.QTApp.refreshAll();
          global.QTApp.toast(isEdit ? "Đã cập nhật mặt hàng." : "Đã thêm mặt hàng mới.");
        } catch (err) {
          global.QTApp.toast(err.message, "error");
        }
      }
    });
  }

  function openPriceHistoryModal(item) {
    function buildBody() {
      const prices = global.QTDB.getItemPrices(item.id);
      const rows = prices.map((p, idx) => `
        <tr>
          <td>${idx === 0 ? '<span class="badge badge-green">Đang áp dụng</span>' : '<span class="badge badge-neutral">Lịch sử</span>'}</td>
          <td><strong>${esc(p.effectiveDate)}</strong></td>
          <td>${esc(p.batchLabel || "—")}</td>
          <td class="text-right"><strong>${formatMoney(p.unitPrice)}</strong></td>
          <td class="text-muted">${esc(p.note || "—")}</td>
          <td class="td-actions">
            <button type="button" class="btn btn-soft-danger btn-sm" data-del-price="${esc(p.id)}">Xóa</button>
          </td>
        </tr>
      `).join("") || `<tr><td colspan="6" class="empty-state">Chưa có mốc giá nào cho mặt hàng này.</td></tr>`;

      return `
        <div class="card" style="margin-bottom:14px;">
          <div class="card-header">
            <span class="card-title">Thêm mốc đơn giá mới (giữ nguyên giá cũ)</span>
          </div>
          <div class="card-body">
            <div class="form-grid">
              <div class="form-field">
                <label for="ph-date">Thời điểm áp dụng <span class="req">*</span></label>
                <input id="ph-date" type="date" class="input" value="${new Date().toISOString().slice(0, 10)}" />
              </div>
              <div class="form-field">
                <label for="ph-price">Đơn giá kế hoạch (đồng) <span class="req">*</span></label>
                <input id="ph-price" type="number" class="input" min="0" step="1000" placeholder="VD: 620000" />
              </div>
              <div class="form-field">
                <label for="ph-batch">Đợt / Kỳ áp dụng</label>
                <input id="ph-batch" class="input" placeholder="VD: Đợt 2/2026" />
              </div>
              <div class="form-field">
                <label for="ph-note">Ghi chú quyết định giá</label>
                <input id="ph-note" class="input" placeholder="VD: Điều chỉnh giá kế hoạch..." />
              </div>
              <div class="form-field full" style="flex-direction:row;justify-content:flex-end;">
                <button type="button" class="btn btn-primary" id="ph-add-btn">+ Lưu mốc giá mới</button>
              </div>
            </div>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Trạng thái</th>
                <th>Thời điểm áp dụng</th>
                <th>Đợt / Kỳ</th>
                <th class="text-right">Đơn giá</th>
                <th>Ghi chú</th>
                <th class="text-right">Xóa</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    function wireModalEvents() {
      const addBtn = document.getElementById("ph-add-btn");
      if (addBtn) {
        addBtn.addEventListener("click", async () => {
          try {
            await global.QTDB.addItemPrice({
              itemId: item.id,
              effectiveDate: document.getElementById("ph-date").value,
              unitPrice: document.getElementById("ph-price").value,
              batchLabel: document.getElementById("ph-batch").value,
              note: document.getElementById("ph-note").value
            });
            document.getElementById("modal-body").innerHTML = buildBody();
            wireModalEvents();
            global.QTApp.refreshAll();
            global.QTApp.toast("Đã thêm mốc giá mới, lịch sử giá cũ được giữ nguyên.");
          } catch (err) {
            global.QTApp.toast(err.message, "error");
          }
        });
      }

      document.querySelectorAll("[data-del-price]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const priceId = btn.dataset.delPrice;
          const ok = await global.QTApp.confirmDialog("Xóa mốc giá này?", "Bạn có muốn xóa bản ghi giá này khỏi lịch sử không?", true);
          if (ok) {
            await global.QTDB.deleteItemPrice(priceId);
            global.QTApp.refreshAll();
            global.QTApp.toast("Đã xóa mốc giá.");
          }
          openPriceHistoryModal(item);
        });
      });
    }

    global.QTApp.openModal({
      title: `Lịch sử Giá: ${item.code} - ${item.name} (${item.unitOfMeasure})`,
      size: "lg",
      hideCancel: true,
      confirmText: "Đóng",
      bodyHtml: buildBody(),
      onOpen: wireModalEvents,
      onConfirm: () => global.QTApp.closeModal()
    });
  }

  global.QTUIItems = { render };
})(window);
