(function (global) {
  "use strict";

  function esc(str) {
    return global.QTApp.escapeHtml(str);
  }

  function render() {
    const container = document.getElementById("tab-overview");
    if (!container) return;

    const snap = global.QTDB.getSnapshot();
    const info = global.QTDB.getStorageInfo();

    const activePersonnel = snap.personnel.filter((p) => p.status !== "Ra quân/Xuất ngũ").length;
    const tailorCount = snap.personnel.filter((p) => p.uniformSize === "Đo may").length;

    const byCategory = {};
    snap.personnel.forEach((p) => {
      byCategory[p.category] = (byCategory[p.category] || 0) + 1;
    });

    const catRows = Object.entries(byCategory)
      .map(([cat, count]) => `
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px dashed var(--border);">
          <span>${esc(cat)}</span>
          <strong>${count} quân nhân</strong>
        </div>
      `)
      .join("") || '<p class="text-muted">Chưa có dữ liệu quân nhân.</p>';

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Đơn vị quản lý</div>
          <div class="stat-value">${snap.units.length}</div>
          <div class="stat-meta">Có thứ tự ưu tiên &amp; phân cấp</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Tổng số Quân nhân</div>
          <div class="stat-value">${snap.personnel.length}</div>
          <div class="stat-meta">${activePersonnel} đang tại ngũ/chuyển đến · ${tailorCount} đo may</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Danh mục Mặt hàng</div>
          <div class="stat-value">${snap.items.length}</div>
          <div class="stat-meta">${snap.itemPrices.length} bản ghi lịch sử đơn giá</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Gói Tiêu chuẩn năm</div>
          <div class="stat-value">${(snap.entitlementPackages || []).length}</div>
          <div class="stat-meta">${(snap.entitlementOverrides || []).length} ngoại lệ · ${(snap.entitlementHistory || []).length} lịch sử</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Đợt Cấp phát &amp; Thu hồi</div>
          <div class="stat-value">${(snap.distributionBatches || []).length}</div>
          <div class="stat-meta">Danh sách cấp phát · Tổng hợp cỡ số</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Lưu trữ bền vững</div>
          <div class="stat-value" style="font-size:18px;margin-top:8px;">${info.mode === "indexeddb" ? "IndexedDB" : "LocalStorage"}</div>
          <div class="stat-meta">Cập nhật: ${info.lastUpdated ? new Date(info.lastUpdated).toLocaleString("vi-VN") : "—"}</div>
        </div>
      </div>

      <div class="overview-grid">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Cấu trúc Cơ sở dữ liệu (Giai đoạn 1–5)</h2>
            <span class="badge badge-green">Schema v${info.schemaVersion}</span>
          </div>
          <div class="card-body">
            <div class="schema-list">
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>1. Bảng Đơn vị (<code>units</code>)</strong>
                  <span class="badge badge-neutral">${snap.units.length} bản ghi</span>
                </div>
                <div class="schema-fields">
                  <code>id</code> (PK), <code>code</code> (Mã đơn vị, Unique), <code>name</code> (Tên đơn vị), <code>sortOrder</code> (Thứ tự ưu tiên), <code>parentId</code> (FK tự tham chiếu đơn vị cấp trên), <code>note</code>.
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>2. Bảng Quân nhân (<code>personnel</code>)</strong>
                  <span class="badge badge-neutral">${snap.personnel.length} bản ghi</span>
                </div>
                <div class="schema-fields">
                  <strong>Định danh:</strong> <code>id</code>, <code>serviceNumber</code>, <code>fullName</code>, <code>rank</code>, <code>unitId</code> (FK → units), <code>category</code> (Đối tượng), <code>gender</code>, <code>enlistYear</code>, <code>enlistBatch</code>, <code>firstCommissionYear</code> (PH/CCĐ), <code>status</code>.<br/>
                  <strong>Cỡ số mở rộng:</strong> <code>uniformSize</code> (3a–5c, 3–7, Đo may), <code>tailorSpecs</code> (thông số đo may), <code>shoeSize</code> (35–44), <code>hatSize</code> (54–59), <code>customSizes</code> (JSON linh hoạt).
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>3. Danh mục Mặt hàng &amp; Lịch sử Giá (<code>items</code> + <code>itemPrices</code>)</strong>
                  <span class="badge badge-neutral">${snap.items.length} MH · ${snap.itemPrices.length} giá</span>
                </div>
                <div class="schema-fields">
                  <strong>items:</strong> <code>id</code> (PK), <code>code</code> (Unique), <code>name</code>, <code>unitOfMeasure</code> (ĐVT), <code>sizeGroup</code>, <code>classification</code> (Đo may / Hàng loạt / Dùng chung).<br/>
                  <strong>itemPrices (1-N):</strong> <code>id</code>, <code>itemId</code> (FK → items), <code>effectiveDate</code> (Ngày áp dụng), <code>batchLabel</code> (Đợt giá), <code>unitPrice</code> (đồng), giữ nguyên toàn bộ lịch sử giá cũ.
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>4. Tiêu chuẩn Quân trang trong năm (<code>entitlementPackages</code>, <code>entitlementOverrides</code>, <code>entitlementHistory</code>)</strong>
                  <span class="badge badge-neutral">${(snap.entitlementPackages || []).length} gói</span>
                </div>
                <div class="schema-fields">
                  <strong>Gói tiêu chuẩn:</strong> Rule Engine khớp theo <code>rankGroups</code>, <code>categories</code>, <code>genders</code>, <code>climateZones</code>, <code>timeRule</code> (Nhập ngũ/PH-CCĐ/Thâm niên) kèm định mức/năm và tỷ lệ % quân số hưởng (<code>entitlementRatio</code>).<br/>
                  <strong>Ngoại lệ &amp; Lịch sử:</strong> Lưu điều chỉnh tay theo từng quân nhân và nhật ký biến động bất biến.
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>5. Đợt Cấp phát &amp; Thu hồi (<code>distributionBatches</code>)</strong>
                  <span class="badge badge-neutral">${(snap.distributionBatches || []).length} đợt</span>
                </div>
                <div class="schema-fields">
                  Lưu danh sách cột <code>issueItemIds</code> / <code>recoverItemIds</code> (tối đa 30 cột), bảng kê số lượng thực cấp/thu hồi từng quân nhân (<code>entries</code>), phân nhóm đơn vị, ngắt trang <code>Cộng</code>/<code>Mang sang</code> và Bảng tổng hợp cỡ số.
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>6. Dự toán &amp; Nhu cầu Quân trang (<code>budgetPlans</code>)</strong>
                  <span class="badge badge-neutral">${(snap.budgetPlans || []).length} kỳ dự toán</span>
                </div>
                <div class="schema-fields">
                  Lưu điều chỉnh Phụ lục I (<code>appendix1Adj</code>, chỉ tiêu đặc thù/bếp ăn <code>specialRows</code>) và số liệu đối trừ Phụ lục III (<code>appendix3Overrides</code>: QS thông báo, Tồn kho, Nhận tiền mặt/TTV) theo năm và đơn vị.
                </div>
              </div>
              <div class="schema-item">
                <div class="schema-item-head">
                  <strong>7. Lưu trữ Lịch sử &amp; Snapshot Quyết toán (<code>snapshots</code>)</strong>
                  <span class="badge badge-neutral">${(snap.snapshots || []).length} snapshot</span>
                </div>
                <div class="schema-fields">
                  Đóng băng toàn bộ dữ liệu quân nhân, cỡ số, tiêu chuẩn và đơn giá tại thời điểm chốt kỳ (Đợt/Quý/Năm); hỗ trợ đối chiếu chênh lệch với hiện tại và xuất lại báo cáo Excel (<code>.xlsx</code>) / Word (<code>.docx</code>).
                </div>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Sao lưu &amp; Trao đổi dữ liệu</h2>
            </div>
            <div class="card-body">
              <p class="text-muted" style="margin-bottom:14px;">
                Dữ liệu tự động lưu bền vững trong trình duyệt (IndexedDB). Bạn có thể xuất/nhập toàn bộ dữ liệu bất cứ lúc nào để sao lưu hoặc chuyển máy (hỗ trợ chạy offline hoàn toàn).
              </p>
              <div style="display:flex;flex-direction:column;gap:10px;">
                <button class="btn btn-primary" id="ov-export-excel">📊 Xuất Excel nhiều sheet (.xlsx)</button>
                <button class="btn btn-outline" id="ov-export-json">💾 Xuất bản sao lưu JSON đầy đủ</button>
                <button class="btn btn-outline" id="ov-import-trigger">📥 Nhập dữ liệu từ JSON / Excel (.xlsx) / CSV</button>
                <hr style="border:none;border-top:1px solid var(--border);margin:4px 0;" />
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button class="btn btn-outline btn-sm" id="ov-reset-seed">🔄 Khôi phục dữ liệu mẫu thực tế</button>
                  <button class="btn btn-soft-danger btn-sm" id="ov-clear-all">🗑️ Xóa trắng CSDL</button>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Thống kê theo Đối tượng</h2>
            </div>
            <div class="card-body">
              ${catRows}
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById("ov-export-excel").onclick = () => global.QTApp.handleExportExcel();
    document.getElementById("ov-export-json").onclick = () => global.QTApp.handleExportJson();
    document.getElementById("ov-import-trigger").onclick = () => global.QTApp.triggerImportFile();
    document.getElementById("ov-reset-seed").onclick = async () => {
      if (await global.QTApp.confirmDialog("Khôi phục dữ liệu mẫu?", "Thao tác này sẽ thay thế dữ liệu hiện tại bằng bộ dữ liệu mẫu tiếng Việt sát thực tế.")) {
        await global.QTDB.resetToSeedData();
        global.QTApp.refreshAll();
        global.QTApp.toast("Đã khôi phục dữ liệu mẫu.");
      }
    };
    document.getElementById("ov-clear-all").onclick = async () => {
      if (await global.QTApp.confirmDialog("Xóa trắng toàn bộ dữ liệu?", "Toàn bộ Đơn vị, Quân nhân, Mặt hàng và Lịch sử giá sẽ bị xóa. Bạn nên xuất JSON sao lưu trước.", true)) {
        await global.QTDB.clearAllData();
        global.QTApp.refreshAll();
        global.QTApp.toast("Đã xóa toàn bộ dữ liệu.", "warn");
      }
    };
  }

  global.QTUIOverview = { render };
})(window);
