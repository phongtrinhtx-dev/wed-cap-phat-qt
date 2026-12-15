(function (global) {
  "use strict";

  function buildSeedData() {
    const now = "2026-11-27T08:00:00.000Z";

    const units = [
      { id: "u_e101", code: "E101", name: "Trung đoàn 101", sortOrder: 1, parentId: null, climateZone: "Khu vực phía Bắc", note: "Đơn vị chủ quản cấp Trung đoàn", createdAt: now, updatedAt: now },
      { id: "u_tm", code: "BAN-TM", name: "Ban Tham mưu", sortOrder: 2, parentId: "u_e101", climateZone: "Khu vực phía Bắc", note: "Khối cơ quan Trung đoàn", createdAt: now, updatedAt: now },
      { id: "u_hc", code: "BAN-HC", name: "Ban Hậu cần - Kỹ thuật", sortOrder: 3, parentId: "u_e101", climateZone: "Khu vực phía Bắc", note: "Phụ trách quân nhu, quân trang", createdAt: now, updatedAt: now },
      { id: "u_d1", code: "D1", name: "Tiểu đoàn 1", sortOrder: 10, parentId: "u_e101", climateZone: "Vùng rét 1", note: "Đóng quân khu vực núi cao (Vùng rét 1)", createdAt: now, updatedAt: now },
      { id: "u_c1", code: "C1-D1", name: "Đại đội 1 - Tiểu đoàn 1", sortOrder: 11, parentId: "u_d1", climateZone: "Vùng rét 1", note: "Đại đội bộ binh 1", createdAt: now, updatedAt: now },
      { id: "u_c2", code: "C2-D1", name: "Đại đội 2 - Tiểu đoàn 1", sortOrder: 12, parentId: "u_d1", climateZone: "Vùng rét 1", note: "Đại đội bộ binh 2", createdAt: now, updatedAt: now },
      { id: "u_d2", code: "D2", name: "Tiểu đoàn 2", sortOrder: 20, parentId: "u_e101", climateZone: "Khu vực phía Bắc", note: "Tiểu đoàn bộ binh 2", createdAt: now, updatedAt: now },
      { id: "u_c5", code: "C5-D2", name: "Đại đội 5 - Tiểu đoàn 2", sortOrder: 21, parentId: "u_d2", climateZone: "Khu vực phía Bắc", note: "Đại đội hỏa lực", createdAt: now, updatedAt: now }
    ];

    const personnel = [
      {
        id: "qn_01", serviceNumber: "QN-001", fullName: "Nguyễn Văn Hùng", rank: "3//",
        unitId: "u_e101", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2004, enlistBatch: "Đợt 1", firstCommissionYear: 2009, status: "Tại ngũ",
        uniformSize: "5a", shoeSize: "41", hatSize: "57",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 3", beltSize: "L" },
        note: "Trung đoàn trưởng", createdAt: now, updatedAt: now
      },
      {
        id: "qn_02", serviceNumber: "QN-002", fullName: "Trần Minh Tuấn", rank: "1//",
        unitId: "u_tm", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2011, enlistBatch: "Đợt 1", firstCommissionYear: 2016, status: "Tại ngũ",
        uniformSize: "4c", shoeSize: "40", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "", createdAt: now, updatedAt: now
      },
      {
        id: "qn_03", serviceNumber: "QN-003", fullName: "Lê Thị Lan Anh", rank: "2//CN",
        unitId: "u_hc", category: "QNCN", gender: "Nữ",
        enlistYear: 2010, enlistBatch: "Đợt 2", firstCommissionYear: 2012, status: "Tại ngũ",
        uniformSize: "Đo may", shoeSize: "37", hatSize: "55",
        tailorSpecs: { height: 161, weight: 53, chest: 86, waist: 68, hip: 91, shoulder: 38, sleeve: 56, pantsLength: 95, note: "May đo quân phục nữ K08" },
        customSizes: { raincoatSize: "Số 1", beltSize: "S" },
        note: "Nhân viên Quân nhu", createdAt: now, updatedAt: now
      },
      {
        id: "qn_04", serviceNumber: "QN-004", fullName: "Phạm Quốc Bảo", rank: "4/",
        unitId: "u_hc", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2015, enlistBatch: "Đợt 1", firstCommissionYear: 2020, status: "Tại ngũ",
        uniformSize: "5b", shoeSize: "42", hatSize: "57",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 3", beltSize: "L" },
        note: "Trợ lý Quân nhu", createdAt: now, updatedAt: now
      },
      {
        id: "qn_05", serviceNumber: "QN-005", fullName: "Hoàng Thị Mai", rank: "CNVQP",
        unitId: "u_hc", category: "CNVQP", gender: "Nữ",
        enlistYear: 2018, enlistBatch: "Đợt 1", firstCommissionYear: null, status: "Tại ngũ",
        uniformSize: "3b", shoeSize: "36", hatSize: "54",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 1", beltSize: "S" },
        note: "Thủ kho quân trang", createdAt: now, updatedAt: now
      },
      {
        id: "qn_06", serviceNumber: "QN-006", fullName: "Vũ Đức Thắng", rank: "1//",
        unitId: "u_d1", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2012, enlistBatch: "Đợt 1", firstCommissionYear: 2017, status: "Tại ngũ",
        uniformSize: "4b", shoeSize: "41", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "Tiểu đoàn trưởng D1", createdAt: now, updatedAt: now
      },
      {
        id: "qn_07", serviceNumber: "QN-007", fullName: "Đặng Văn Nam", rank: "3/",
        unitId: "u_c1", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2018, enlistBatch: "Đợt 1", firstCommissionYear: 2022, status: "Tại ngũ",
        uniformSize: "4a", shoeSize: "40", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "Đại đội trưởng C1", createdAt: now, updatedAt: now
      },
      {
        id: "qn_08", serviceNumber: "QN-008", fullName: "Nguyễn Hữu Tài", rank: "2/",
        unitId: "u_c1", category: "Học viên", gender: "Nam",
        enlistYear: 2021, enlistBatch: "Đợt 1", firstCommissionYear: 2025, status: "Chuyển đến",
        uniformSize: "4b", shoeSize: "41", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "Thực tập/mới chuyển về tháng 09/2026", createdAt: now, updatedAt: now
      },
      {
        id: "qn_09", serviceNumber: "QN-009", fullName: "Bùi Quang Huy", rank: "H3",
        unitId: "u_c1", category: "HSQ-BS", gender: "Nam",
        enlistYear: 2025, enlistBatch: "Đợt 1", firstCommissionYear: null, status: "Tại ngũ",
        uniformSize: "4", shoeSize: "40", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "Tiểu đội trưởng", createdAt: now, updatedAt: now
      },
      {
        id: "qn_10", serviceNumber: "QN-010", fullName: "Trịnh Văn Khải", rank: "B1",
        unitId: "u_c1", category: "HSQ-BS", gender: "Nam",
        enlistYear: 2026, enlistBatch: "Đợt 1", firstCommissionYear: null, status: "Tại ngũ",
        uniformSize: "5", shoeSize: "42", hatSize: "57",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 3", beltSize: "L" },
        note: "Chiến sĩ mới", createdAt: now, updatedAt: now
      },
      {
        id: "qn_11", serviceNumber: "QN-011", fullName: "Đỗ Văn Long", rank: "H2",
        unitId: "u_c2", category: "HSQ-BS", gender: "Nam",
        enlistYear: 2024, enlistBatch: "Đợt 2", firstCommissionYear: null, status: "Ra quân/Xuất ngũ",
        uniformSize: "4", shoeSize: "41", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "Hoàn thành nghĩa vụ quân sự", createdAt: now, updatedAt: now
      },
      {
        id: "qn_12", serviceNumber: "QN-012", fullName: "Ngô Thành Đạt", rank: "3/CN",
        unitId: "u_c2", category: "QNCN", gender: "Nam",
        enlistYear: 2014, enlistBatch: "Đợt 2", firstCommissionYear: 2016, status: "Tại ngũ",
        uniformSize: "Đo may", shoeSize: "43", hatSize: "58",
        tailorSpecs: { height: 178, weight: 82, chest: 102, waist: 90, hip: 100, shoulder: 47, sleeve: 63, pantsLength: 104, note: "Vóc người cao to, may đo riêng" },
        customSizes: { raincoatSize: "Số 4", beltSize: "XL" },
        note: "Kỹ thuật viên", createdAt: now, updatedAt: now
      },
      {
        id: "qn_13", serviceNumber: "QN-013", fullName: "Phan Văn Sơn", rank: "2/",
        unitId: "u_d2", category: "Sĩ quan chỉ huy", gender: "Nam",
        enlistYear: 2019, enlistBatch: "Đợt 1", firstCommissionYear: 2023, status: "Tại ngũ",
        uniformSize: "4b", shoeSize: "40", hatSize: "56",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 2", beltSize: "M" },
        note: "", createdAt: now, updatedAt: now
      },
      {
        id: "qn_14", serviceNumber: "QN-014", fullName: "Lý Văn Cường", rank: "H1",
        unitId: "u_c5", category: "HSQ-BS", gender: "Nam",
        enlistYear: 2025, enlistBatch: "Đợt 2", firstCommissionYear: null, status: "Tại ngũ",
        uniformSize: "6", shoeSize: "41", hatSize: "57",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 3", beltSize: "L" },
        note: "", createdAt: now, updatedAt: now
      },
      {
        id: "qn_15", serviceNumber: "QN-015", fullName: "Cao Thị Thu Hà", rank: "1/CN",
        unitId: "u_tm", category: "QNCN", gender: "Nữ",
        enlistYear: 2020, enlistBatch: "Đợt 1", firstCommissionYear: 2022, status: "Tại ngũ",
        uniformSize: "3a", shoeSize: "37", hatSize: "55",
        tailorSpecs: {}, customSizes: { raincoatSize: "Số 1", beltSize: "S" },
        note: "Nhân viên văn thư - bảo mật", createdAt: now, updatedAt: now
      }
    ];

    const rawItems = [
      { id: "it_lp_dong", code: "LP-D-K08", name: "Lễ phục đông SQ K08", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Đo may", prices: [["2024-01-01", "Năm 2024", 1680000], ["2025-01-01", "Năm 2025", 1750000], ["2026-01-01", "Năm 2026", 1850000]] },
      { id: "it_lp_he", code: "LP-H-K08", name: "Lễ phục hè SQ K08", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Đo may", prices: [["2024-01-01", "Năm 2024", 1320000], ["2026-01-01", "Năm 2026", 1450000]] },
      { id: "it_qp_dong_gbd", code: "QP-D-GBD08", name: "QP đông SQ GBĐ K08", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Đo may", prices: [["2025-01-01", "Năm 2025", 890000], ["2026-01-01", "Năm 2026", 940000]] },
      { id: "it_qp_he_gbd", code: "QP-H-GBD08", name: "QP hè SQ GBĐ K08", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 520000], ["2026-01-01", "Năm 2026", 560000]] },
      { id: "it_qp_dc_k07", code: "QP-DC-K07", name: "Quân phục dã chiến K07", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2024-01-01", "Năm 2024", 495000], ["2025-07-01", "Đợt 2/2025", 525000], ["2026-01-01", "Năm 2026", 545000]] },
      { id: "it_qp_dc_k14", code: "QP-DC-K14", name: "Quân phục dã chiến K14", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 560000], ["2026-01-01", "Năm 2026", 590000]] },
      { id: "it_qp_cs_k03", code: "QP-CS-K03M11", name: "Quân phục CS K03 M11", unitOfMeasure: "Bộ", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2024-01-01", "Năm 2024", 410000], ["2026-01-01", "Năm 2026", 445000]] },
      { id: "it_sm_dt", code: "SM-DTSQ-K08", name: "Áo sơ mi DTSQ K08", unitOfMeasure: "Chiếc", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 215000], ["2026-01-01", "Năm 2026", 230000]] },
      { id: "it_sm_nt", code: "SM-NTSQ-K13", name: "Áo sơ mi NTSQ K13", unitOfMeasure: "Chiếc", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 195000], ["2026-01-01", "Năm 2026", 210000]] },
      { id: "it_aa_3lop", code: "AA-3L-K13", name: "Áo ấm 3 lớp K13", unitOfMeasure: "Chiếc", sizeGroup: "Quân phục", classification: "Hàng loạt", prices: [["2024-10-01", "Mùa đông 2024", 580000], ["2026-01-01", "Năm 2026", 630000]] },
      { id: "it_mu_kepi", code: "MU-KEPI", name: "Mũ kêpi", unitOfMeasure: "Cái", sizeGroup: "Mũ", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 185000], ["2026-01-01", "Năm 2026", 195000]] },
      { id: "it_mu_mem", code: "MU-MEM", name: "Mũ mềm dã chiến", unitOfMeasure: "Cái", sizeGroup: "Mũ", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 52000], ["2026-01-01", "Năm 2026", 58000]] },
      { id: "it_gd_tuong", code: "GD-TUONG", name: "Giày da cấp tướng", unitOfMeasure: "Đôi", sizeGroup: "Giày dép", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 890000], ["2026-01-01", "Năm 2026", 950000]] },
      { id: "it_gd_ta", code: "GD-TA", name: "Giày da cấp tá", unitOfMeasure: "Đôi", sizeGroup: "Giày dép", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 640000], ["2026-01-01", "Năm 2026", 685000]] },
      { id: "it_gd_uy", code: "GD-UY", name: "Giày da cấp úy", unitOfMeasure: "Đôi", sizeGroup: "Giày dép", classification: "Hàng loạt", prices: [["2024-01-01", "Năm 2024", 490000], ["2025-01-01", "Năm 2025", 520000], ["2026-01-01", "Năm 2026", 550000]] },
      { id: "it_gv_caoco", code: "GV-CC", name: "Giày vải cao cổ", unitOfMeasure: "Đôi", sizeGroup: "Giày dép", classification: "Hàng loạt", prices: [["2025-01-01", "Năm 2025", 155000], ["2026-01-01", "Năm 2026", 168000]] },
      { id: "it_dep_nhua", code: "DEP-NHUA", name: "Dép nhựa", unitOfMeasure: "Đôi", sizeGroup: "Giày dép", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 32000], ["2026-01-01", "Năm 2026", 35000]] },
      { id: "it_bit_tat", code: "BIT-TAT", name: "Bít tất", unitOfMeasure: "Đôi", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 18000], ["2026-01-01", "Năm 2026", 20000]] },
      { id: "it_khan_mat", code: "KHAN-MAT", name: "Khăn mặt", unitOfMeasure: "Chiếc", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 22000], ["2026-01-01", "Năm 2026", 25000]] },
      { id: "it_man_tuyn", code: "MAN-TUYN", name: "Màn tuyn", unitOfMeasure: "Chiếc", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 145000], ["2026-01-01", "Năm 2026", 155000]] },
      { id: "it_chieu_coi", code: "CHIEU-COI", name: "Chiếu cói", unitOfMeasure: "Tấm", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 110000], ["2026-01-01", "Năm 2026", 120000]] },
      { id: "it_vo_chan", code: "VO-CHAN", name: "Vỏ chăn", unitOfMeasure: "Chiếc", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 180000], ["2026-01-01", "Năm 2026", 195000]] },
      { id: "it_ruot_chan", code: "RUOT-CHAN", name: "Ruột chăn", unitOfMeasure: "Chiếc", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 240000], ["2026-01-01", "Năm 2026", 260000]] },
      { id: "it_quan_hieu", code: "QUAN-HIEU", name: "Quân hiệu", unitOfMeasure: "Chiếc", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 35000], ["2026-01-01", "Năm 2026", 38000]] },
      { id: "it_phu_hieu", code: "PHU-HIEU", name: "Phù hiệu", unitOfMeasure: "Cặp", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 28000], ["2026-01-01", "Năm 2026", 30000]] },
      { id: "it_cap_hieu", code: "CAP-HIEU", name: "Cấp hiệu", unitOfMeasure: "Cặp", sizeGroup: "Không cỡ số", classification: "Dùng chung", prices: [["2025-01-01", "Năm 2025", 42000], ["2026-01-01", "Năm 2026", 45000]] }
    ];

    const items = [];
    const itemPrices = [];

    rawItems.forEach((raw) => {
      items.push({
        id: raw.id,
        code: raw.code,
        name: raw.name,
        unitOfMeasure: raw.unitOfMeasure,
        sizeGroup: raw.sizeGroup,
        classification: raw.classification,
        note: "",
        createdAt: now,
        updatedAt: now
      });

      raw.prices.forEach((p, idx) => {
        itemPrices.push({
          id: `pr_${raw.id}_${idx + 1}`,
          itemId: raw.id,
          effectiveDate: p[0],
          batchLabel: p[1],
          unitPrice: p[2],
          note: "Đơn giá kế hoạch chuẩn",
          createdAt: now
        });
      });
    });

    const p2 = buildPhase2SeedData();
    const p3 = buildPhase3SeedData({
      units,
      personnel,
      items,
      entitlementPackages: p2.entitlementPackages,
      entitlementOverrides: p2.entitlementOverrides
    });
    const p4 = buildPhase4SeedData({ units, personnel, items });
    const partialCache = {
      units,
      personnel,
      items,
      itemPrices,
      entitlementPackages: p2.entitlementPackages,
      entitlementOverrides: p2.entitlementOverrides,
      entitlementHistory: p2.entitlementHistory,
      distributionBatches: p3.distributionBatches,
      budgetPlans: p4.budgetPlans
    };
    const p5 = buildPhase5SeedData(partialCache);
    return {
      units,
      personnel,
      items,
      itemPrices,
      entitlementPackages: p2.entitlementPackages,
      entitlementOverrides: p2.entitlementOverrides,
      entitlementHistory: p2.entitlementHistory,
      distributionBatches: p3.distributionBatches,
      budgetPlans: p4.budgetPlans,
      snapshots: p5.snapshots
    };
  }

  function buildPhase2SeedData() {
    const now = "2026-11-27T08:00:00.000Z";

    const entitlementPackages = [
      {
        id: "pkg_sq_ta_2026",
        year: 2026,
        code: "TC-SQ-TA-2026",
        name: "Tiêu chuẩn Sĩ quan Cấp Tá năm 2026",
        packageType: "BASE",
        priority: 20,
        isActive: true,
        conditions: {
          rankGroups: ["Cấp Tá"],
          categories: ["Sĩ quan chỉ huy"],
          genders: [],
          climateZones: [],
          timeRule: "ALL"
        },
        items: [
          { itemId: "it_qp_dong_gbd", quantity: 1, note: "Thường dùng đông" },
          { itemId: "it_qp_he_gbd", quantity: 2, note: "Thường dùng hè" },
          { itemId: "it_sm_dt", quantity: 2, note: "Áo sơ mi dài tay" },
          { itemId: "it_sm_nt", quantity: 2, note: "Áo sơ mi ngắn tay" },
          { itemId: "it_gd_ta", quantity: 1, note: "Giày da cấp tá" },
          { itemId: "it_mu_kepi", quantity: 1, note: "Mũ kêpi" },
          { itemId: "it_bit_tat", quantity: 4, note: "" },
          { itemId: "it_khan_mat", quantity: 2, note: "" },
          { itemId: "it_cap_hieu", quantity: 1, note: "" }
        ],
        note: "Áp dụng cho sĩ quan cấp Tá đang công tác",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_sq_uy_nam_2026",
        year: 2026,
        code: "TC-SQ-UY-NAM-2026",
        name: "Tiêu chuẩn SQ Cấp Úy nam năm 2026",
        packageType: "BASE",
        priority: 20,
        isActive: true,
        conditions: {
          rankGroups: ["Cấp Úy"],
          categories: ["Sĩ quan chỉ huy", "Học viên"],
          genders: ["Nam"],
          climateZones: [],
          timeRule: "ALL"
        },
        items: [
          { itemId: "it_qp_dong_gbd", quantity: 1, note: "" },
          { itemId: "it_qp_he_gbd", quantity: 2, note: "" },
          { itemId: "it_qp_dc_k14", quantity: 1, note: "Dã chiến huấn luyện" },
          { itemId: "it_sm_dt", quantity: 2, note: "" },
          { itemId: "it_gd_uy", quantity: 1, note: "Giày da cấp úy" },
          { itemId: "it_mu_kepi", quantity: 1, note: "" },
          { itemId: "it_mu_mem", quantity: 1, note: "" },
          { itemId: "it_bit_tat", quantity: 4, note: "" },
          { itemId: "it_khan_mat", quantity: 2, note: "" }
        ],
        note: "Áp dụng cho Sĩ quan cấp Úy / Học viên nam",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_qncn_phccd_2026",
        year: 2026,
        code: "TC-QNCN-PHCCD-2026",
        name: "Tiêu chuẩn QNCN PH/CCĐ lần đầu năm 2026",
        packageType: "BASE",
        priority: 40,
        isActive: true,
        conditions: {
          rankGroups: ["QNCN"],
          categories: ["QNCN"],
          genders: [],
          climateZones: [],
          timeRule: "FIRST_COMMISSION"
        },
        items: [
          { itemId: "it_lp_dong", quantity: 1, note: "Cấp lần đầu" },
          { itemId: "it_lp_he", quantity: 1, note: "Cấp lần đầu" },
          { itemId: "it_qp_dong_gbd", quantity: 1, note: "" },
          { itemId: "it_qp_he_gbd", quantity: 2, note: "" },
          { itemId: "it_sm_dt", quantity: 2, note: "" },
          { itemId: "it_gd_uy", quantity: 1, note: "" },
          { itemId: "it_mu_kepi", quantity: 1, note: "" },
          { itemId: "it_quan_hieu", quantity: 1, note: "" },
          { itemId: "it_phu_hieu", quantity: 1, note: "" },
          { itemId: "it_cap_hieu", quantity: 1, note: "" }
        ],
        note: "Ưu tiên cao nhất cho QNCN phong hàm/chuyển chế độ lần đầu trong năm",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_qncn_tx_2026",
        year: 2026,
        code: "TC-QNCN-TX-2026",
        name: "Tiêu chuẩn QNCN thường xuyên năm 2026",
        packageType: "BASE",
        priority: 15,
        isActive: true,
        conditions: {
          rankGroups: ["QNCN"],
          categories: ["QNCN"],
          genders: [],
          climateZones: [],
          timeRule: "ALL"
        },
        items: [
          { itemId: "it_qp_dong_gbd", quantity: 1, note: "" },
          { itemId: "it_qp_he_gbd", quantity: 2, note: "" },
          { itemId: "it_sm_nt", quantity: 2, note: "" },
          { itemId: "it_gd_uy", quantity: 1, note: "" },
          { itemId: "it_bit_tat", quantity: 4, note: "" },
          { itemId: "it_khan_mat", quantity: 2, note: "" }
        ],
        note: "Áp dụng cho QNCN các năm công tác bình thường",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_cnvqp_2026",
        year: 2026,
        code: "TC-CNVQP-2026",
        name: "Tiêu chuẩn CNVQP năm 2026",
        packageType: "BASE",
        priority: 15,
        isActive: true,
        conditions: {
          rankGroups: ["CNVQP"],
          categories: ["CNVQP"],
          genders: [],
          climateZones: [],
          timeRule: "ALL"
        },
        items: [
          { itemId: "it_qp_he_gbd", quantity: 2, note: "" },
          { itemId: "it_sm_nt", quantity: 2, note: "" },
          { itemId: "it_gd_uy", quantity: 1, note: "" },
          { itemId: "it_bit_tat", quantity: 2, note: "" },
          { itemId: "it_khan_mat", quantity: 2, note: "" }
        ],
        note: "Áp dụng cho Công nhân & Viên chức Quốc phòng",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_hsq_moi_2026",
        year: 2026,
        code: "TC-HSQ-MOI-2026",
        name: "Tiêu chuẩn HSQ-BS nhập ngũ năm 2026 (Chiến sĩ mới)",
        packageType: "BASE",
        priority: 35,
        isActive: true,
        conditions: {
          rankGroups: ["HSQ-BS"],
          categories: ["HSQ-BS"],
          genders: [],
          climateZones: [],
          timeRule: "NEW_ENLIST",
          enlistBatch: "ALL"
        },
        items: [
          { itemId: "it_qp_cs_k03", quantity: 2, note: "Quân phục K03 M11" },
          { itemId: "it_qp_dc_k07", quantity: 1, note: "Quân phục dã chiến K07" },
          { itemId: "it_mu_mem", quantity: 2, note: "" },
          { itemId: "it_gv_caoco", quantity: 2, note: "" },
          { itemId: "it_dep_nhua", quantity: 2, note: "" },
          { itemId: "it_bit_tat", quantity: 4, note: "" },
          { itemId: "it_khan_mat", quantity: 4, note: "" },
          { itemId: "it_man_tuyn", quantity: 1, note: "" },
          { itemId: "it_chieu_coi", quantity: 2, note: "" },
          { itemId: "it_vo_chan", quantity: 1, note: "" },
          { itemId: "it_ruot_chan", quantity: 1, note: "" },
          { itemId: "it_quan_hieu", quantity: 1, note: "" },
          { itemId: "it_phu_hieu", quantity: 1, note: "" },
          { itemId: "it_cap_hieu", quantity: 1, note: "" }
        ],
        note: "Cấp đầy đủ quân trang niên hạn đầu cho chiến sĩ mới nhập ngũ 2026",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_hsq_nam2_2026",
        year: 2026,
        code: "TC-HSQ-NAM2-2026",
        name: "Tiêu chuẩn HSQ-BS năm thứ 2 (Nhập ngũ 2025)",
        packageType: "BASE",
        priority: 25,
        isActive: true,
        conditions: {
          rankGroups: ["HSQ-BS"],
          categories: ["HSQ-BS"],
          genders: [],
          climateZones: [],
          timeRule: "SECOND_YEAR",
          enlistBatch: "ALL"
        },
        items: [
          { itemId: "it_qp_cs_k03", quantity: 1, note: "" },
          { itemId: "it_qp_dc_k07", quantity: 1, note: "" },
          { itemId: "it_mu_mem", quantity: 1, note: "" },
          { itemId: "it_gv_caoco", quantity: 1, note: "" },
          { itemId: "it_dep_nhua", quantity: 1, note: "" },
          { itemId: "it_bit_tat", quantity: 4, note: "" },
          { itemId: "it_khan_mat", quantity: 2, note: "" }
        ],
        note: "Tiêu chuẩn thường xuyên năm thứ 2 cho HSQ-BS",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "pkg_bs_ret1_2026",
        year: 2026,
        code: "BS-RET1-2026",
        name: "Gói bổ sung Vùng rét 1 năm 2026",
        packageType: "SUPPLEMENT",
        priority: 50,
        isActive: true,
        conditions: {
          rankGroups: [],
          categories: [],
          genders: [],
          climateZones: ["Vùng rét 1"],
          timeRule: "ALL"
        },
        items: [
          { itemId: "it_aa_3lop", quantity: 1, note: "Bổ sung chống rét" },
          { itemId: "it_bit_tat", quantity: 2, note: "Bổ sung vùng rét" }
        ],
        note: "Cộng thêm cho quân nhân đóng quân tại Vùng rét 1 (VD: Tiểu đoàn 1)",
        createdAt: now,
        updatedAt: now
      }
    ];

    entitlementPackages.forEach((pkg) => {
      pkg.items = (pkg.items || []).map((line) => Object.assign({ entitlementRatio: 100 }, line));
    });

    const entitlementOverrides = [
      {
        id: "ovr_qn08_2026",
        year: 2026,
        personnelId: "qn_08",
        adjustments: [
          {
            itemId: "it_qp_he_gbd",
            baseQty: 2,
            finalQty: 0,
            reason: "Điều động từ nơi khác về (đã nhận 02 bộ QP hè tại Học viện trước khi chuyển đến)"
          },
          {
            itemId: "it_aa_3lop",
            baseQty: 1,
            finalQty: 2,
            reason: "Cấp bổ sung 01 áo ấm dự phòng công tác tuyến đầu"
          }
        ],
        updatedAt: now
      }
    ];

    const entitlementHistory = [
      {
        id: "ehist_seed_1",
        year: 2026,
        personnelId: "qn_08",
        timestamp: "2026-09-15T09:30:00.000Z",
        actionType: "Giảm trừ định mức",
        itemId: "it_qp_he_gbd",
        oldQty: 2,
        newQty: 0,
        reason: "Điều động từ nơi khác về (đã nhận 02 bộ QP hè tại Học viện trước khi chuyển đến)",
        actor: "Trợ lý Quân nhu"
      },
      {
        id: "ehist_seed_2",
        year: 2026,
        personnelId: "qn_08",
        timestamp: "2026-09-15T09:32:00.000Z",
        actionType: "Cấp bổ sung / Tăng định mức",
        itemId: "it_aa_3lop",
        oldQty: 1,
        newQty: 2,
        reason: "Cấp bổ sung 01 áo ấm dự phòng công tác tuyến đầu",
        actor: "Trợ lý Quân nhu"
      }
    ];

    return { entitlementPackages, entitlementOverrides, entitlementHistory };
  }

  function buildPhase3SeedData(cache) {
    const now = "2026-11-27T08:00:00.000Z";
    const units = cache.units || [];
    const personnel = cache.personnel || [];
    const items = cache.items || [];
    const packages = cache.entitlementPackages || [];
    const overrides = cache.entitlementOverrides || [];

    const unitMap = new Map(units.map((u) => [u.id, u]));
    const itemsMap = new Map(items.map((i) => [i.id, i]));

    const issueItemIds = [
      "it_qp_dong_gbd",
      "it_qp_he_gbd",
      "it_qp_dc_k14",
      "it_qp_cs_k03",
      "it_qp_dc_k07",
      "it_aa_3lop",
      "it_gd_uy",
      "it_gv_caoco",
      "it_mu_kepi",
      "it_mu_mem",
      "it_bit_tat",
      "it_khan_mat"
    ].filter((id) => itemsMap.has(id));

    const recoverItemIds = [
      "it_qp_dc_k07",
      "it_vo_chan",
      "it_man_tuyn"
    ].filter((id) => itemsMap.has(id));

    const activePersonnel = personnel.filter((p) => p.status !== "Ra quân/Xuất ngũ");
    const entries1 = {};
    const seedAllocMap = global.QTRuleEngine
      ? global.QTRuleEngine.buildCohortAllocation(activePersonnel, 2026, { packages, unitMap })
      : null;

    activePersonnel.forEach((p) => {
      const issue = {};
      const recover = {};
      if (global.QTRuleEngine) {
        const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, 2026, {
          packages,
          overrides,
          itemsMap,
          unitMap,
          allocationMap: seedAllocMap,
          getPriceFn: null
        });
        ev.lines.forEach((l) => {
          if (issueItemIds.includes(l.itemId) && l.finalQty > 0) {
            issue[l.itemId] = l.finalQty;
          }
        });
      }
      // Mẫu thu hồi đổi cũ cho một số quân nhân năm thứ 2
      if (p.id === "qn_09" && recoverItemIds.includes("it_qp_dc_k07")) {
        recover["it_qp_dc_k07"] = 1;
      }
      let note = "";
      if (p.id === "qn_08") note = "Mới chuyển đến, đã trừ phần nhận trước";
      if (p.id === "qn_14") note = "Đi công tác, cấp sau";
      entries1[p.id] = { issue, recover, note };
    });

    const dischargedOrTransfer = personnel.filter((p) => p.status === "Ra quân/Xuất ngũ" || p.id === "qn_09");
    const entries2 = {};
    dischargedOrTransfer.forEach((p) => {
      entries2[p.id] = {
        issue: p.status === "Ra quân/Xuất ngũ" ? { it_qp_he_gbd: 1 } : {},
        recover: p.status === "Ra quân/Xuất ngũ"
          ? { it_qp_dc_k07: 1, it_vo_chan: 1, it_man_tuyn: 1 }
          : { it_qp_dc_k07: 1 },
        note: p.status === "Ra quân/Xuất ngũ" ? "Thu hồi quân trang niên hạn khi xuất ngũ" : "Đổi bộ cũ"
      };
    });

    const distributionBatches = [
      {
        id: "batch_cp_dot1_2026",
        code: "CP-DOT1-2026",
        name: "Danh sách Cấp phát & Thu hồi Quân trang Đợt 1 năm 2026",
        year: 2026,
        batchDate: "2026-04-15",
        unitFilterIds: [],
        autoSync: true,
        syncPersonnelList: true,
        includeDischarged: false,
        personnelIds: activePersonnel.map((p) => p.id),
        issueItemIds,
        recoverItemIds,
        rowsPerPage: 8,
        entries: entries1,
        status: "Đang lập",
        note: "Kế hoạch cấp phát thường xuyên đợt 1 toàn Trung đoàn (ngắt trang mẫu 8 dòng/trang để kiểm tra Cộng/Mang sang)",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "batch_th_raquan_2026",
        code: "TH-RAQUAN-2026",
        name: "Danh sách Thu hồi quân trang xuất ngũ & đổi cũ năm 2026",
        year: 2026,
        batchDate: "2026-11-20",
        unitFilterIds: [],
        autoSync: false,
        syncPersonnelList: false,
        includeDischarged: true,
        personnelIds: dischargedOrTransfer.map((p) => p.id),
        issueItemIds: ["it_qp_he_gbd"].filter((id) => itemsMap.has(id)),
        recoverItemIds,
        rowsPerPage: 15,
        entries: entries2,
        status: "Đang lập",
        note: "Thu hồi trang bị dùng chung & niên hạn chưa hết",
        createdAt: now,
        updatedAt: now
      }
    ];

    return { distributionBatches };
  }

  function buildPhase4SeedData() {
    const now = "2026-11-27T08:00:00.000Z";
    const budgetPlans = [
      {
        id: "budget_2026_ALL",
        year: 2026,
        unitScopeId: "ALL",
        appendix1Adj: {
          ph_ccd_first: 1
        },
        appendix1Notes: {
          ph_ccd_first: "Dự kiến 01 đồng chí chuyển chế độ QNCN trong quý III/2026",
          zone_ret_1: "Quân số Tiểu đoàn 1 đóng quân khu vực núi cao"
        },
        specialRows: [
          {
            id: "sp_dbdv_2026",
            group: "Huấn luyện / DBĐV / Dã ngoại",
            name: "Huấn luyện quân nhân dự bị động viên (DBĐV)",
            quantity: 35,
            uom: "Người/đợt",
            note: "Đợt huấn luyện 15 ngày quý III/2026 (dùng chung quân trang huấn luyện)"
          },
          {
            id: "sp_dangoai_2026",
            group: "Huấn luyện / DBĐV / Dã ngoại",
            name: "Diễn tập dã ngoại, hành quân mang vác",
            quantity: 120,
            uom: "Lượt người",
            note: "Bổ sung quân trang dã ngoại, tăng bạt, dây lưng"
          },
          {
            id: "sp_bep_sq_2026",
            group: "Bếp ăn",
            name: "Bếp ăn tập trung - Bếp Sĩ quan, QNCN",
            quantity: 1,
            uom: "Bếp (10 người ăn)",
            note: "Khối cơ quan Trung đoàn & Tiểu đoàn"
          },
          {
            id: "sp_bep_cs_2026",
            group: "Bếp ăn",
            name: "Bếp ăn tập trung - Bếp HSQ-BS",
            quantity: 2,
            uom: "Bếp (D1 & D2)",
            note: "Bảo đảm trang bị nhà ăn, nồi quân dụng, tạp dề nấu ăn"
          },
          {
            id: "sp_bep_nv_2026",
            group: "Bếp ăn",
            name: "Nhân viên phục vụ bếp ăn / Nuôi quân",
            quantity: 4,
            uom: "Người",
            note: "Trang bị quần áo bảo hộ bếp, mũ bếp, ủng cao su"
          }
        ],
        appendix3Overrides: {
          it_qp_he_gbd: { stockQty: 2, cashQty: 0 },
          it_bit_tat: { stockQty: 6, cashQty: 12 },
          it_khan_mat: { stockQty: 4, cashQty: 8 },
          it_gd_uy: { stockQty: 1, cashQty: 2 },
          it_mu_mem: { stockQty: 2, cashQty: 0 }
        },
        createdAt: now,
        updatedAt: now
      }
    ];
    return { budgetPlans };
  }

  function buildPhase5SeedData(cache) {
    const clone = (o) => JSON.parse(JSON.stringify(o));
    const units = cache.units || [];
    const personnel = cache.personnel || [];
    const items = cache.items || [];
    const itemPrices = cache.itemPrices || [];
    const entitlementPackages = cache.entitlementPackages || [];
    const entitlementOverrides = cache.entitlementOverrides || [];
    const budgetPlans = cache.budgetPlans || [];

    // Tạo 01 Snapshot mẫu đã chốt đầu năm 2026 với đơn giá tham chiếu năm 2025 để demo đối chiếu biến động giá & quân số
    const prices2025 = itemPrices.filter((p) => String(p.effectiveDate) < "2026-01-01");
    const plan2026 = budgetPlans.find((b) => Number(b.year) === 2026) || {
      id: "budget_2026_ALL",
      year: 2026,
      unitScopeId: "ALL",
      appendix1Adj: {},
      appendix1Notes: {},
      specialRows: [],
      appendix3Overrides: {}
    };

    const frozenData = {
      units: clone(units),
      personnel: clone(personnel.filter((p) => p.id !== "qn_08")), // Trước khi qn_08 chuyển đến tháng 09/2026
      items: clone(items),
      itemPrices: clone(prices2025.length > 0 ? prices2025 : itemPrices),
      entitlementPackages: clone(entitlementPackages),
      entitlementOverrides: [],
      distributionBatch: null,
      budgetPlan: clone(plan2026)
    };

    const snapshots = [
      {
        id: "snap_seed_q1_2026",
        code: "CHOT-Q1-2026",
        name: "Chốt dự toán Quý I/2026 (Mốc đơn giá đầu năm)",
        periodType: "Quý",
        year: 2026,
        quarter: "Quý I",
        unitScopeId: "ALL",
        batchId: null,
        actor: "Thiếu tá Trần Minh Tuấn - Ban HCKT",
        note: "Snapshot đối chiếu trước biến động điều động Q3 và đợt điều chỉnh đơn giá 2026.",
        frozenData,
        computed: null,
        createdAt: "2026-03-31T16:30:00.000Z"
      }
    ];
    return { snapshots };
  }

  global.QTSeed = { buildSeedData, buildPhase2SeedData, buildPhase3SeedData, buildPhase4SeedData, buildPhase5SeedData };
})(window);
