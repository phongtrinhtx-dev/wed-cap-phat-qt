(function (global) {
  "use strict";

  const TAB_META = {
    overview: {
      title: "Tổng quan & Cấu trúc CSDL",
      subtitle: "Quản lý lưu trữ bền vững, sao lưu và đồng bộ danh mục gốc"
    },
    units: {
      title: "Quản lý Đơn vị",
      subtitle: "Cơ cấu tổ chức, đơn vị cấp trên và thứ tự ưu tiên xuất danh sách"
    },
    personnel: {
      title: "Quản lý Quân nhân & Cỡ số",
      subtitle: "Thông tin định danh, biến động trạng thái và cỡ số quân trang cá nhân"
    },
    items: {
      title: "Danh mục Mặt hàng & Lịch sử Giá",
      subtitle: "Quản lý mặt hàng quân trang và theo dõi đơn giá kế hoạch theo thời điểm"
    },
    entitlements: {
      title: "Tiêu chuẩn Quân trang trong năm",
      subtitle: "Bộ quy tắc tự động ánh xạ định mức, nhân bản gói năm mới và hiệu chỉnh ngoại lệ"
    },
    distribution: {
      title: "Danh sách Cấp phát & Thu hồi Quân trang",
      subtitle: "Biểu mẫu cấp phát/thu hồi theo thứ tự đơn vị, tính Cộng/Mang sang và Tổng hợp cỡ số xuất kho"
    },
    budget: {
      title: "Tổng hợp Dự toán & Nhu cầu Quân trang",
      subtitle: "Phụ lục I (Yếu tố quân số, bếp ăn) và Phụ lục III (Nhu cầu quân trang thường xuyên & cỡ số)"
    },
    snapshots: {
      title: "Lưu trữ thường xuyên & Chốt kỳ Snapshot",
      subtitle: "Đóng băng dữ liệu theo Đợt/Quý/Năm để tra cứu quyết toán, đối chiếu biến động và xuất báo cáo chuẩn Excel/Word"
    }
  };

  let activeTab = "overview";
  let currentModalConfirm = null;

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function toast(message, type) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const el = document.createElement("div");
    el.className = "toast" + (type ? ` ${type}` : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  function openModal(opts) {
    const backdrop = document.getElementById("modal-backdrop");
    const dialog = document.getElementById("modal-dialog");
    const titleEl = document.getElementById("modal-title");
    const bodyEl = document.getElementById("modal-body");
    const footerEl = document.getElementById("modal-footer");

    dialog.className = "modal-dialog" + (opts.size ? ` modal-${opts.size}` : "");
    titleEl.textContent = opts.title || "";
    bodyEl.innerHTML = opts.bodyHtml || "";

    footerEl.innerHTML = "";
    if (!opts.hideCancel) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-outline";
      cancelBtn.textContent = opts.cancelText || "Hủy";
      cancelBtn.onclick = closeModal;
      footerEl.appendChild(cancelBtn);
    }

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = "btn " + (opts.danger ? "btn-danger" : "btn-primary");
    confirmBtn.textContent = opts.confirmText || "Xác nhận";
    currentModalConfirm = opts.onConfirm || closeModal;
    confirmBtn.onclick = () => currentModalConfirm();
    footerEl.appendChild(confirmBtn);

    backdrop.hidden = false;
    if (typeof opts.onOpen === "function") opts.onOpen();
  }

  function closeModal() {
    const backdrop = document.getElementById("modal-backdrop");
    backdrop.hidden = true;
    currentModalConfirm = null;
  }

  function confirmDialog(title, message, danger) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (val) => {
        if (settled) return;
        settled = true;
        closeModal();
        resolve(val);
      };

      const backdrop = document.getElementById("modal-backdrop");
      const dialog = document.getElementById("modal-dialog");
      const titleEl = document.getElementById("modal-title");
      const bodyEl = document.getElementById("modal-body");
      const footerEl = document.getElementById("modal-footer");

      dialog.className = "modal-dialog modal-sm";
      titleEl.textContent = title;
      bodyEl.innerHTML = `<p style="line-height:1.6;">${escapeHtml(message)}</p>`;

      footerEl.innerHTML = "";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn-outline";
      cancelBtn.textContent = "Hủy bỏ";
      cancelBtn.onclick = () => finish(false);

      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "btn " + (danger ? "btn-danger" : "btn-primary");
      okBtn.textContent = danger ? "Xác nhận xóa" : "Đồng ý";
      okBtn.onclick = () => finish(true);

      footerEl.appendChild(cancelBtn);
      footerEl.appendChild(okBtn);
      backdrop.hidden = false;
    });
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    const meta = TAB_META[tabName] || TAB_META.overview;
    document.getElementById("page-title").textContent = meta.title;
    document.getElementById("page-subtitle").textContent = meta.subtitle;
    document.getElementById("sidebar").classList.remove("open");
    renderActiveTab();
  }

  function renderActiveTab() {
    if (activeTab === "overview") global.QTUIOverview.render();
    else if (activeTab === "units") global.QTUIUnits.render();
    else if (activeTab === "personnel") global.QTUIPersonnel.render();
    else if (activeTab === "items") global.QTUIItems.render();
    else if (activeTab === "entitlements") global.QTUIEntitlements.render();
    else if (activeTab === "distribution") global.QTUIDistribution.render();
    else if (activeTab === "budget") global.QTUIBudget.render();
    else if (activeTab === "snapshots") global.QTUISnapshots.render();
  }

  function refreshAll() {
    const snap = global.QTDB.getSnapshot();
    const info = global.QTDB.getStorageInfo();

    document.getElementById("nav-count-units").textContent = snap.units.length;
    document.getElementById("nav-count-personnel").textContent = snap.personnel.length;
    document.getElementById("nav-count-items").textContent = snap.items.length;
    const pkgBadge = document.getElementById("nav-count-packages");
    if (pkgBadge) pkgBadge.textContent = (snap.entitlementPackages || []).length;
    const batchBadge = document.getElementById("nav-count-batches");
    if (batchBadge) batchBadge.textContent = (snap.distributionBatches || []).length;
    const budgetBadge = document.getElementById("nav-count-budget");
    if (budgetBadge) budgetBadge.textContent = snap.meta.activeEntitlementYear || 2026;
    const snapBadge = document.getElementById("nav-count-snapshots");
    if (snapBadge) snapBadge.textContent = (snap.snapshots || []).length;

    const indicator = document.getElementById("storage-indicator");
    const statusText = document.getElementById("storage-status-text");
    if (info.mode === "indexeddb") {
      indicator.classList.remove("warn");
      statusText.textContent = "IndexedDB · Lưu bền vững";
    } else {
      indicator.classList.add("warn");
      statusText.textContent = "LocalStorage (dự phòng)";
    }

    renderActiveTab();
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

  function dateStamp() {
    return new Date().toISOString().slice(0, 10);
  }

  function handleExportJson() {
    const data = global.QTDB.exportJsonPayload();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
    downloadBlob(blob, `quan-trang-backup-${dateStamp()}.json`);
    toast("Đã xuất file sao lưu JSON.");
  }

  function handleExportExcel() {
    const blob = global.QTExcel.exportAllToExcel();
    downloadBlob(blob, `quan-trang-danh-muc-${dateStamp()}.xlsx`);
    toast("Đã xuất file Excel (.xlsx) gồm 4 sheet: DonVi, QuanNhan, MatHang, LichSuGia.");
  }

  function triggerImportFile() {
    const input = document.getElementById("global-import-file");
    input.value = "";
    input.click();
  }

  async function handleFileSelected(file) {
    if (!file) return;
    const ext = file.name.split(".").pop().toLowerCase();

    try {
      if (ext === "json") {
        const text = await file.text();
        const data = JSON.parse(text);
        openModal({
          title: `Nhập dữ liệu từ JSON: ${file.name}`,
          size: "sm",
          bodyHtml: `
            <p style="margin-bottom:12px;">
              Tệp chứa: <strong>${(data.units || []).length}</strong> đơn vị,
              <strong>${(data.personnel || []).length}</strong> quân nhân,
              <strong>${(data.items || []).length}</strong> mặt hàng,
              <strong>${(data.itemPrices || []).length}</strong> mốc giá.
            </p>
            <div class="form-field">
              <label>Chế độ nhập</label>
              <select id="json-import-mode" class="select">
                <option value="merge">Gộp &amp; cập nhật vào dữ liệu hiện có (An toàn)</option>
                <option value="replace">Ghi đè toàn bộ cơ sở dữ liệu hiện tại</option>
              </select>
            </div>
          `,
          confirmText: "Tiến hành nhập",
          onConfirm: async () => {
            const mode = document.getElementById("json-import-mode").value;
            await global.QTDB.importJsonPayload(data, mode);
            closeModal();
            refreshAll();
            toast("Đã nhập dữ liệu JSON thành công.");
          }
        });
      } else if (ext === "xlsx") {
        const ab = await file.arrayBuffer();
        const sheets = await global.QTExcel.parseXlsxFile(ab);
        const summary = await global.QTExcel.importWorkbookSheets(sheets);
        refreshAll();
        toast(`Đã nhập Excel: ${summary.units} đơn vị, ${summary.personnel} quân nhân, ${summary.items} mặt hàng, ${summary.prices} mốc giá.`);
        if (summary.errors.length > 0) {
          console.warn("Import warnings:", summary.errors);
        }
      } else if (ext === "csv") {
        const text = await file.text();
        const rows = global.QTExcel.parseCsvText(text);
        const headers = (rows[0] || []).join(" ").toLowerCase();
        const sheets = {};
        if (headers.includes("họ và tên") || headers.includes("fullname")) sheets.QuanNhan = rows;
        else if (headers.includes("mã mặt hàng")) sheets.MatHang = rows;
        else sheets.DonVi = rows;
        const summary = await global.QTExcel.importWorkbookSheets(sheets);
        refreshAll();
        toast(`Đã nhập CSV: ${summary.units} đơn vị, ${summary.personnel} quân nhân, ${summary.items} mặt hàng.`);
      } else {
        toast("Định dạng chưa hỗ trợ. Hãy chọn file .json, .xlsx hoặc .csv.", "error");
      }
    } catch (err) {
      console.error(err);
      toast(`Lỗi nhập file: ${err.message}`, "error");
    }
  }

  async function init() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.getElementById("mobile-menu-btn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
    });

    document.getElementById("modal-close").addEventListener("click", closeModal);
    document.getElementById("modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "modal-backdrop") closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("modal-backdrop").hidden) {
        closeModal();
      }
    });

    document.getElementById("btn-top-export-json").addEventListener("click", handleExportJson);
    document.getElementById("btn-top-export-excel").addEventListener("click", handleExportExcel);
    document.getElementById("btn-top-import").addEventListener("click", triggerImportFile);
    document.getElementById("global-import-file").addEventListener("change", (e) => {
      handleFileSelected(e.target.files[0]);
    });

    await global.QTDB.init();
    refreshAll();
  }

  global.QTApp = {
    escapeHtml,
    toast,
    openModal,
    closeModal,
    confirmDialog,
    refreshAll,
    handleExportJson,
    handleExportExcel,
    triggerImportFile
  };

  document.addEventListener("DOMContentLoaded", init);
})(window);
