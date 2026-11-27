(function (global) {
  "use strict";

  const RANKS = [
    { value: "B2", label: "B2 - Binh nhì", group: "HSQ-BS" },
    { value: "B1", label: "B1 - Binh nhất", group: "HSQ-BS" },
    { value: "H1", label: "H1 - Hạ sĩ", group: "HSQ-BS" },
    { value: "H2", label: "H2 - Trung sĩ", group: "HSQ-BS" },
    { value: "H3", label: "H3 - Thượng sĩ", group: "HSQ-BS" },
    { value: "HSQ-BS", label: "HSQ-BS (Chung)", group: "HSQ-BS" },
    { value: "1/", label: "1/ - Thiếu úy", group: "Cấp Úy" },
    { value: "2/", label: "2/ - Trung úy", group: "Cấp Úy" },
    { value: "3/", label: "3/ - Thượng úy", group: "Cấp Úy" },
    { value: "4/", label: "4/ - Đại úy", group: "Cấp Úy" },
    { value: "1/CN", label: "1/CN - Thiếu úy QNCN", group: "QNCN" },
    { value: "2/CN", label: "2/CN - Trung úy QNCN", group: "QNCN" },
    { value: "3/CN", label: "3/CN - Thượng úy QNCN", group: "QNCN" },
    { value: "4/CN", label: "4/CN - Đại úy QNCN", group: "QNCN" },
    { value: "1//", label: "1// - Thiếu tá", group: "Cấp Tá" },
    { value: "2//", label: "2// - Trung tá", group: "Cấp Tá" },
    { value: "3//", label: "3// - Thượng tá", group: "Cấp Tá" },
    { value: "4//", label: "4// - Đại tá", group: "Cấp Tá" },
    { value: "1//CN", label: "1//CN - Thiếu tá QNCN", group: "QNCN" },
    { value: "2//CN", label: "2//CN - Trung tá QNCN", group: "QNCN" },
    { value: "3//CN", label: "3//CN - Thượng tá QNCN", group: "QNCN" },
    { value: "1*", label: "1* - Thiếu tướng", group: "Cấp Tướng" },
    { value: "2*", label: "2* - Trung tướng", group: "Cấp Tướng" },
    { value: "3*", label: "3* - Thượng tướng", group: "Cấp Tướng" },
    { value: "4*", label: "4* - Đại tướng", group: "Cấp Tướng" },
    { value: "CNVQP", label: "CNVQP - Công nhân & Viên chức QP", group: "CNVQP" },
    { value: "VCQP", label: "VCQP - Viên chức quốc phòng", group: "CNVQP" },
    { value: "CNQP", label: "CNQP - Công nhân quốc phòng", group: "CNVQP" }
  ];

  function getRankGroup(rankValue) {
    const found = RANKS.find((r) => r.value === rankValue);
    if (found) return found.group;
    const v = String(rankValue || "");
    if (v.includes("*")) return "Cấp Tướng";
    if (v.includes("CN")) return "QNCN";
    if (v.includes("//")) return "Cấp Tá";
    if (v.includes("/")) return "Cấp Úy";
    if (v.includes("CNVQP") || v.includes("VCQP") || v.includes("CNQP")) return "CNVQP";
    return "HSQ-BS";
  }

  const QTConstants = {
    SCHEMA_VERSION: 5,
    DB_NAME: "TheoDoiQuanTrangDB",
    DB_VERSION: 5,

    MAX_DISTRIBUTION_ITEM_COLS: 30,
    BATCH_STATUSES: ["Đang lập", "Đã chốt sổ"],
    SNAPSHOT_PERIOD_TYPES: ["Đợt cấp phát", "Quý", "Năm"],
    SNAPSHOT_QUARTERS: ["Cả năm", "Quý I", "Quý II", "Quý III", "Quý IV"],

    RANKS,
    getRankGroup,

    RANK_GROUPS: [
      "Cấp Tướng",
      "Cấp Tá",
      "Cấp Úy",
      "QNCN",
      "HSQ-BS",
      "CNVQP"
    ],

    PERSONNEL_CATEGORIES: [
      "Sĩ quan chỉ huy",
      "QNCN",
      "HSQ-BS",
      "CNVQP",
      "Học viên"
    ],

    GENDERS: ["Nam", "Nữ"],

    ENLIST_BATCHES: ["Đợt 1", "Đợt 2"],

    PERSONNEL_STATUSES: [
      "Tại ngũ",
      "Chuyển đến",
      "Ra quân/Xuất ngũ"
    ],

    CLIMATE_ZONES: [
      "Vùng rét 1",
      "Vùng rét 2",
      "Khu rét đậm",
      "Khu vực phía Bắc",
      "Khu vực miền Trung",
      "Khu vực phía Nam"
    ],

    TIME_RULES: [
      { value: "ALL", label: "Thường xuyên hàng năm (Mọi năm)" },
      { value: "NEW_ENLIST", label: "Nhập ngũ trong năm (Chiến sĩ mới)" },
      { value: "SECOND_YEAR", label: "Nhập ngũ năm thứ 2" },
      { value: "FIRST_COMMISSION", label: "Phong hàm / Chuyển chế độ (PH,CCĐ) lần đầu trong năm" },
      { value: "SERVICE_RANGE", label: "Theo khoảng thâm niên nhập ngũ (năm)" }
    ],

    PACKAGE_TYPES: [
      { value: "BASE", label: "Gói tiêu chuẩn chính (chọn 1 gói ưu tiên cao nhất)" },
      { value: "SUPPLEMENT", label: "Gói bổ sung / đặc thù (cộng thêm vào tiêu chuẩn)" }
    ],

    ADJUSTMENT_REASONS: [
      "Cấp bổ sung",
      "Điều động từ nơi khác về (giảm trừ phần đã nhận)",
      "Điều động từ nơi khác về (bổ sung phần còn thiếu)",
      "Chuyển chế độ / Thăng quân hàm trong năm",
      "Hư hỏng / Mất trong thực hiện nhiệm vụ",
      "Điều chỉnh khác"
    ],

    UNIFORM_SIZES: [
      "3a", "3b", "3c",
      "4a", "4b", "4c",
      "5a", "5b", "5c",
      "3", "4", "5", "6", "7",
      "Đo may"
    ],

    BUDGET_UNIFORM_SIZES: [
      "3", "4", "5",
      "3a", "3b", "3c",
      "4a", "4b", "4c",
      "5a", "5b", "5c",
      "6", "7",
      "Đo may"
    ],

    SHOE_SIZES: ["35", "36", "37", "38", "39", "40", "41", "42", "43", "44"],

    HAT_SIZES: ["54", "55", "56", "57", "58", "59"],

    ITEM_UOMS: ["Bộ", "Cái", "Đôi", "Chiếc", "Tấm", "Suất", "Cặp"],

    SIZE_GROUPS: [
      "Quân phục",
      "Giày dép",
      "Mũ",
      "Không cỡ số"
    ],

    ITEM_CLASSIFICATIONS: [
      "Đo may",
      "Hàng loạt",
      "Dùng chung"
    ],

    DEFAULT_CUSTOM_SIZE_FIELDS: [
      { id: "raincoatSize", label: "Cỡ Áo mưa", options: ["Số 1", "Số 2", "Số 3", "Số 4"] },
      { id: "beltSize", label: "Cỡ Dây lưng", options: ["S", "M", "L", "XL"] }
    ]
  };

  global.QTConstants = QTConstants;
})(window);
