(function (global) {
  "use strict";

  const NAV_ITEMS = [
    {
      id: "overview",
      icon: "📊",
      label: "Tổng quan & CSDL",
      badgeId: null,
      defaultBadge: "",
      title: "Tổng quan & Cấu trúc CSDL",
      subtitle: "Quản lý lưu trữ bền vững, sao lưu và đồng bộ danh mục gốc"
    },
    {
      id: "units",
      icon: "🏛️",
      label: "Đơn vị",
      badgeId: "nav-count-units",
      defaultBadge: "0",
      title: "Quản lý Đơn vị",
      subtitle: "Cơ cấu tổ chức, đơn vị cấp trên và thứ tự ưu tiên xuất danh sách"
    },
    {
      id: "personnel",
      icon: "🎖️",
      label: "Quân nhân",
      badgeId: "nav-count-personnel",
      defaultBadge: "0",
      title: "Quản lý Quân nhân & Cỡ số",
      subtitle: "Thông tin định danh, biến động trạng thái và cỡ số quân trang cá nhân"
    },
    {
      id: "items",
      icon: "🧥",
      label: "Mặt hàng & Giá",
      badgeId: "nav-count-items",
      defaultBadge: "0",
      title: "Danh mục Mặt hàng & Lịch sử Giá",
      subtitle: "Quản lý mặt hàng quân trang và theo dõi đơn giá kế hoạch theo thời điểm"
    },
    {
      id: "entitlements",
      icon: "📋",
      label: "Tiêu chuẩn năm",
      badgeId: "nav-count-packages",
      defaultBadge: "0",
      title: "Tiêu chuẩn Quân trang trong năm",
      subtitle: "Bộ quy tắc tự động ánh xạ định mức, nhân bản gói năm mới và hiệu chỉnh ngoại lệ"
    },
    {
      id: "distribution",
      icon: "📦",
      label: "Cấp phát & Thu hồi",
      badgeId: "nav-count-batches",
      defaultBadge: "0",
      title: "Danh sách Cấp phát & Thu hồi Quân trang",
      subtitle: "Biểu mẫu cấp phát/thu hồi theo thứ tự đơn vị, tính Cộng/Mang sang và Tổng hợp cỡ số xuất kho"
    },
    {
      id: "budget",
      icon: "📈",
      label: "Dự toán & Nhu cầu",
      badgeId: "nav-count-budget",
      defaultBadge: "2026",
      title: "Tổng hợp Dự toán & Nhu cầu Quân trang",
      subtitle: "Phụ lục I (Yếu tố quân số, bếp ăn) và Phụ lục III (Nhu cầu quân trang thường xuyên & cỡ số)"
    },
    {
      id: "snapshots",
      icon: "🔒",
      label: "Lưu trữ & Snapshot",
      badgeId: "nav-count-snapshots",
      defaultBadge: "0",
      title: "Lưu trữ thường xuyên & Chốt kỳ Snapshot",
      subtitle: "Đóng băng dữ liệu theo Đợt/Quý/Năm để tra cứu quyết toán, đối chiếu biến động và xuất báo cáo chuẩn Excel/Word"
    }
  ];

  function getTabMeta(tabId) {
    return NAV_ITEMS.find((item) => item.id === tabId) || NAV_ITEMS[0];
  }

  function getInitialTabFromUrl() {
    try {
      const params = new URLSearchParams(global.location.search || "");
      const tabParam = params.get("tab");
      if (tabParam && NAV_ITEMS.some((item) => item.id === tabParam)) {
        return tabParam;
      }
      const hash = String(global.location.hash || "").replace(/^#/, "");
      if (hash.startsWith("tab=")) {
        const hashTab = hash.slice(4);
        if (NAV_ITEMS.some((item) => item.id === hashTab)) {
          return hashTab;
        }
      }
    } catch (_) {
      // Fallback to overview if URL parsing fails
    }
    return "overview";
  }

  function renderShell() {
    const shellHost = document.getElementById("app-shell");
    const modalHost = document.getElementById("modal-root");

    if (shellHost) {
      const navButtonsHtml = NAV_ITEMS.map((item, idx) => `
        <button class="nav-item${idx === 0 ? " active" : ""}" data-tab="${item.id}">
          <span class="nav-icon">${item.icon}</span>
          <span>${item.label}</span>
          ${item.badgeId ? `<span class="nav-badge" id="${item.badgeId}">${item.defaultBadge}</span>` : ""}
        </button>
      `).join("");

      const tabPanelsHtml = NAV_ITEMS.map((item, idx) => `
        <section class="tab-panel${idx === 0 ? " active" : ""}" id="tab-${item.id}"></section>
      `).join("");

      const initialMeta = NAV_ITEMS[0];

      shellHost.innerHTML = `
        <aside class="sidebar" id="sidebar">
          <div class="sidebar-brand">
            <div class="brand-emblem" aria-hidden="true">★</div>
            <div>
              <div class="brand-title">Quản Lý Quân Trang</div>
              <div class="brand-subtitle">Giai đoạn 1–5 · Toàn trình &amp; Lưu trữ</div>
            </div>
          </div>

          <nav class="sidebar-nav" aria-label="Điều hướng chính">
            ${navButtonsHtml}
          </nav>

          <div class="sidebar-footer">
            <div class="storage-indicator" id="storage-indicator">
              <span class="dot"></span>
              <span id="storage-status-text">Đang khởi tạo CSDL...</span>
            </div>
            <div class="sidebar-version">Cơ sở dữ liệu nội bộ · v5.0</div>
          </div>
        </aside>

        <div class="main-area">
          <header class="topbar">
            <div class="topbar-left">
              <button class="btn-icon mobile-menu-btn" id="mobile-menu-btn" title="Mở menu">☰</button>
              <div>
                <h1 class="page-title" id="page-title">${initialMeta.title}</h1>
                <p class="page-subtitle" id="page-subtitle">${initialMeta.subtitle}</p>
              </div>
            </div>
            <div class="topbar-actions">
              <button class="btn btn-outline" id="btn-top-import" title="Nhập dữ liệu từ JSON hoặc Excel/CSV">
                📥 Nhập dữ liệu
              </button>
              <button class="btn btn-outline" id="btn-top-export-json" title="Xuất toàn bộ cơ sở dữ liệu ra JSON">
                💾 Xuất JSON
              </button>
              <button class="btn btn-primary" id="btn-top-export-excel" title="Xuất nhiều sheet ra file Excel (.xlsx)">
                📊 Xuất Excel (.xlsx)
              </button>
            </div>
          </header>

          <main class="content-body">
            ${tabPanelsHtml}
          </main>
        </div>
      `;
    }

    if (modalHost) {
      modalHost.innerHTML = `
        <div class="modal-backdrop" id="modal-backdrop" hidden>
          <div class="modal-dialog" id="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <div class="modal-header">
              <h2 class="modal-title" id="modal-title">Tiêu đề</h2>
              <button class="btn-icon modal-close" id="modal-close" aria-label="Đóng">✕</button>
            </div>
            <div class="modal-body" id="modal-body"></div>
            <div class="modal-footer" id="modal-footer"></div>
          </div>
        </div>
      `;
    }
  }

  global.QTUIShell = {
    NAV_ITEMS,
    getTabMeta,
    getInitialTabFromUrl,
    renderShell
  };
})(window);
