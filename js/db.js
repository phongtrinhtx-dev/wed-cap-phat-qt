(function (global) {
  "use strict";

  const C = global.QTConstants;

  function uid(prefix) {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return (prefix ? prefix + "_" : "") + global.crypto.randomUUID().slice(0, 12);
    }
    return (prefix ? prefix + "_" : "") + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  const STORES = [
    "units",
    "personnel",
    "items",
    "itemPrices",
    "entitlementPackages",
    "entitlementOverrides",
    "entitlementHistory",
    "distributionBatches",
    "budgetPlans",
    "snapshots",
    "meta"
  ];
  const LS_KEY = "TheoDoiQuanTrangDB_v1_fallback";

  const state = {
    mode: "indexeddb", // "indexeddb" | "localstorage"
    db: null,
    cache: {
      units: [],
      personnel: [],
      items: [],
      itemPrices: [],
      entitlementPackages: [],
      entitlementOverrides: [],
      entitlementHistory: [],
      distributionBatches: [],
      budgetPlans: [],
      snapshots: [],
      meta: {
        schemaVersion: C.SCHEMA_VERSION,
        moneyUnit: "vnd", // "vnd" | "thousand"
        activeEntitlementYear: 2026,
        customSizeFields: JSON.parse(JSON.stringify(C.DEFAULT_CUSTOM_SIZE_FIELDS)),
        seedInitialized: false,
        phase2SeedInitialized: false,
        phase3SeedInitialized: false,
        phase4SeedInitialized: false,
        phase5SeedInitialized: false,
        lastUpdated: nowIso()
      }
    }
  };

  function openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB không được hỗ trợ"));
        return;
      }
      const req = global.indexedDB.open(C.DB_NAME, C.DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains("units")) {
          const s = db.createObjectStore("units", { keyPath: "id" });
          s.createIndex("code", "code", { unique: true });
          s.createIndex("sortOrder", "sortOrder", { unique: false });
          s.createIndex("parentId", "parentId", { unique: false });
        }
        if (!db.objectStoreNames.contains("personnel")) {
          const s = db.createObjectStore("personnel", { keyPath: "id" });
          s.createIndex("unitId", "unitId", { unique: false });
          s.createIndex("category", "category", { unique: false });
          s.createIndex("status", "status", { unique: false });
          s.createIndex("fullName", "fullName", { unique: false });
        }
        if (!db.objectStoreNames.contains("items")) {
          const s = db.createObjectStore("items", { keyPath: "id" });
          s.createIndex("code", "code", { unique: true });
          s.createIndex("sizeGroup", "sizeGroup", { unique: false });
          s.createIndex("classification", "classification", { unique: false });
        }
        if (!db.objectStoreNames.contains("itemPrices")) {
          const s = db.createObjectStore("itemPrices", { keyPath: "id" });
          s.createIndex("itemId", "itemId", { unique: false });
          s.createIndex("effectiveDate", "effectiveDate", { unique: false });
        }
        if (!db.objectStoreNames.contains("entitlementPackages")) {
          const s = db.createObjectStore("entitlementPackages", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
          s.createIndex("code", "code", { unique: false });
        }
        if (!db.objectStoreNames.contains("entitlementOverrides")) {
          const s = db.createObjectStore("entitlementOverrides", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
          s.createIndex("personnelId", "personnelId", { unique: false });
        }
        if (!db.objectStoreNames.contains("entitlementHistory")) {
          const s = db.createObjectStore("entitlementHistory", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
          s.createIndex("personnelId", "personnelId", { unique: false });
        }
        if (!db.objectStoreNames.contains("distributionBatches")) {
          const s = db.createObjectStore("distributionBatches", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
          s.createIndex("code", "code", { unique: false });
        }
        if (!db.objectStoreNames.contains("budgetPlans")) {
          const s = db.createObjectStore("budgetPlans", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
        }
        if (!db.objectStoreNames.contains("snapshots")) {
          const s = db.createObjectStore("snapshots", { keyPath: "id" });
          s.createIndex("year", "year", { unique: false });
          s.createIndex("periodType", "periodType", { unique: false });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta", { keyPath: "key" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB"));
    });
  }

  function idbGetAll(storeName) {
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  function persistLocalStorage() {
    try {
      global.localStorage.setItem(LS_KEY, JSON.stringify(state.cache));
    } catch (e) {
      console.warn("LocalStorage mirror failed:", e);
    }
  }

  function idbReplaceStore(storeName, records) {
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      store.clear();
      records.forEach((rec) => store.put(rec));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function idbPut(storeName, record) {
    if (state.mode !== "indexeddb" || !state.db) {
      persistLocalStorage();
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => {
        persistLocalStorage();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  function idbDelete(storeName, key) {
    if (state.mode !== "indexeddb" || !state.db) {
      persistLocalStorage();
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const tx = state.db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => {
        persistLocalStorage();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async function saveMetaKey(key, value) {
    state.cache.meta[key] = value;
    state.cache.meta.lastUpdated = nowIso();
    await idbPut("meta", { key: "config", value: state.cache.meta });
  }

  async function syncAllToStorage() {
    state.cache.meta.lastUpdated = nowIso();
    if (state.mode === "indexeddb" && state.db) {
      await Promise.all([
        idbReplaceStore("units", state.cache.units),
        idbReplaceStore("personnel", state.cache.personnel),
        idbReplaceStore("items", state.cache.items),
        idbReplaceStore("itemPrices", state.cache.itemPrices),
        idbReplaceStore("entitlementPackages", state.cache.entitlementPackages),
        idbReplaceStore("entitlementOverrides", state.cache.entitlementOverrides),
        idbReplaceStore("entitlementHistory", state.cache.entitlementHistory),
        idbReplaceStore("distributionBatches", state.cache.distributionBatches),
        idbReplaceStore("budgetPlans", state.cache.budgetPlans),
        idbReplaceStore("snapshots", state.cache.snapshots),
        idbReplaceStore("meta", [{ key: "config", value: state.cache.meta }])
      ]);
    }
    persistLocalStorage();
  }

  async function init() {
    try {
      state.db = await openIndexedDB();
      state.mode = "indexeddb";
      const [units, personnel, items, itemPrices, packages, overrides, history, batches, budgetPlans, snapshots, metaRows] = await Promise.all([
        idbGetAll("units"),
        idbGetAll("personnel"),
        idbGetAll("items"),
        idbGetAll("itemPrices"),
        idbGetAll("entitlementPackages"),
        idbGetAll("entitlementOverrides"),
        idbGetAll("entitlementHistory"),
        idbGetAll("distributionBatches"),
        idbGetAll("budgetPlans"),
        idbGetAll("snapshots"),
        idbGetAll("meta")
      ]);
      state.cache.units = units;
      state.cache.personnel = personnel;
      state.cache.items = items;
      state.cache.itemPrices = itemPrices;
      state.cache.entitlementPackages = packages;
      state.cache.entitlementOverrides = overrides;
      state.cache.entitlementHistory = history;
      state.cache.distributionBatches = batches;
      state.cache.budgetPlans = budgetPlans || [];
      state.cache.snapshots = snapshots || [];
      const cfg = metaRows.find((r) => r.key === "config");
      if (cfg && cfg.value) {
        state.cache.meta = Object.assign({}, state.cache.meta, cfg.value);
      }
    } catch (err) {
      console.warn("Fallback to localStorage:", err);
      state.mode = "localstorage";
      const raw = global.localStorage.getItem(LS_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          state.cache.units = parsed.units || [];
          state.cache.personnel = parsed.personnel || [];
          state.cache.items = parsed.items || [];
          state.cache.itemPrices = parsed.itemPrices || [];
          state.cache.entitlementPackages = parsed.entitlementPackages || [];
          state.cache.entitlementOverrides = parsed.entitlementOverrides || [];
          state.cache.entitlementHistory = parsed.entitlementHistory || [];
          state.cache.distributionBatches = parsed.distributionBatches || [];
          state.cache.budgetPlans = parsed.budgetPlans || [];
          state.cache.snapshots = parsed.snapshots || [];
          if (parsed.meta) {
            state.cache.meta = Object.assign({}, state.cache.meta, parsed.meta);
          }
        } catch (parseErr) {
          console.error("Failed parsing localStorage DB:", parseErr);
        }
      }
    }

    if (!state.cache.meta.seedInitialized && state.cache.units.length === 0 && state.cache.items.length === 0) {
      await resetToSeedData();
    } else {
      let dirty = false;
      if (!state.cache.meta.phase2SeedInitialized && state.cache.entitlementPackages.length === 0 && global.QTSeed.buildPhase2SeedData) {
        const p2 = global.QTSeed.buildPhase2SeedData();
        state.cache.entitlementPackages = p2.entitlementPackages;
        state.cache.entitlementOverrides = p2.entitlementOverrides;
        state.cache.entitlementHistory = p2.entitlementHistory;
        state.cache.units.forEach((u) => {
          if (!u.climateZone) {
            u.climateZone = u.id === "u_d1" ? "Vùng rét 1" : (u.parentId ? "" : "Khu vực phía Bắc");
          }
        });
        state.cache.meta.phase2SeedInitialized = true;
        dirty = true;
      }
      if (!state.cache.meta.phase3SeedInitialized && state.cache.distributionBatches.length === 0 && global.QTSeed.buildPhase3SeedData) {
        const p3 = global.QTSeed.buildPhase3SeedData(state.cache);
        state.cache.distributionBatches = p3.distributionBatches;
        state.cache.meta.phase3SeedInitialized = true;
        dirty = true;
      }
      if (!state.cache.meta.phase4SeedInitialized && state.cache.budgetPlans.length === 0 && global.QTSeed.buildPhase4SeedData) {
        const p4 = global.QTSeed.buildPhase4SeedData(state.cache);
        state.cache.budgetPlans = p4.budgetPlans;
        state.cache.meta.phase4SeedInitialized = true;
        dirty = true;
      }
      if (!state.cache.meta.phase5SeedInitialized && state.cache.snapshots.length === 0 && global.QTSeed.buildPhase5SeedData) {
        const p5 = global.QTSeed.buildPhase5SeedData(state.cache);
        state.cache.snapshots = p5.snapshots;
        state.cache.meta.phase5SeedInitialized = true;
        dirty = true;
      }
      // Backward compatibility migration: ensure every package item has explicit entitlementRatio (1..100)
      if (Array.isArray(state.cache.entitlementPackages)) {
        state.cache.entitlementPackages.forEach((pkg) => {
          if (!Array.isArray(pkg.items)) return;
          let pkgChanged = false;
          const nextItems = pkg.items.map((rawLine) => {
            const norm = normalizePkgItemLine(rawLine);
            if (!norm) return rawLine;
            if (
              rawLine.entitlementRatio === undefined ||
              rawLine.entitlementRatio === null ||
              rawLine.entitlementRatio === "" ||
              Number(rawLine.quantity) !== norm.quantity ||
              Number(rawLine.entitlementRatio) !== norm.entitlementRatio
            ) {
              pkgChanged = true;
            }
            return norm;
          });
          if (pkgChanged) {
            pkg.items = nextItems;
            dirty = true;
          }
        });
      }
      if (dirty) {
        state.cache.meta.schemaVersion = C.SCHEMA_VERSION;
        await syncAllToStorage();
      } else {
        persistLocalStorage();
      }
    }
    return getSnapshot();
  }

  async function resetToSeedData() {
    const seed = global.QTSeed.buildSeedData();
    state.cache.units = seed.units;
    state.cache.personnel = seed.personnel;
    state.cache.items = seed.items;
    state.cache.itemPrices = seed.itemPrices;
    state.cache.entitlementPackages = seed.entitlementPackages || [];
    state.cache.entitlementOverrides = seed.entitlementOverrides || [];
    state.cache.entitlementHistory = seed.entitlementHistory || [];
    state.cache.distributionBatches = seed.distributionBatches || [];
    state.cache.budgetPlans = seed.budgetPlans || [];
    state.cache.snapshots = seed.snapshots || [];
    state.cache.meta.customSizeFields = JSON.parse(JSON.stringify(C.DEFAULT_CUSTOM_SIZE_FIELDS));
    state.cache.meta.seedInitialized = true;
    state.cache.meta.phase2SeedInitialized = true;
    state.cache.meta.phase3SeedInitialized = true;
    state.cache.meta.phase4SeedInitialized = true;
    state.cache.meta.phase5SeedInitialized = true;
    state.cache.meta.schemaVersion = C.SCHEMA_VERSION;
    await syncAllToStorage();
  }

  async function clearAllData() {
    state.cache.units = [];
    state.cache.personnel = [];
    state.cache.items = [];
    state.cache.itemPrices = [];
    state.cache.entitlementPackages = [];
    state.cache.entitlementOverrides = [];
    state.cache.entitlementHistory = [];
    state.cache.distributionBatches = [];
    state.cache.budgetPlans = [];
    state.cache.snapshots = [];
    state.cache.meta.seedInitialized = true;
    state.cache.meta.phase2SeedInitialized = true;
    state.cache.meta.phase3SeedInitialized = true;
    state.cache.meta.phase4SeedInitialized = true;
    state.cache.meta.phase5SeedInitialized = true;
    await syncAllToStorage();
  }

  // --- Queries & Helpers ---
  function getSnapshot() {
    return state.cache;
  }

  function getStorageInfo() {
    return {
      mode: state.mode,
      dbName: C.DB_NAME,
      schemaVersion: state.cache.meta.schemaVersion || C.SCHEMA_VERSION,
      lastUpdated: state.cache.meta.lastUpdated
    };
  }

  function getUnitsSorted() {
    return [...state.cache.units].sort((a, b) => {
      const sa = Number(a.sortOrder) || 0;
      const sb = Number(b.sortOrder) || 0;
      if (sa !== sb) return sa - sb;
      return String(a.name).localeCompare(String(b.name), "vi");
    });
  }

  function getDescendantUnitIds(unitId) {
    const result = new Set([unitId]);
    let added = true;
    while (added) {
      added = false;
      for (const u of state.cache.units) {
        if (u.parentId && result.has(u.parentId) && !result.has(u.id)) {
          result.add(u.id);
          added = true;
        }
      }
    }
    return result;
  }

  function getUnitById(id) {
    return state.cache.units.find((u) => u.id === id) || null;
  }

  function getItemPrices(itemId) {
    return state.cache.itemPrices
      .filter((p) => p.itemId === itemId)
      .sort((a, b) => {
        const cmp = String(b.effectiveDate).localeCompare(String(a.effectiveDate));
        if (cmp !== 0) return cmp;
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      });
  }

  function getCurrentItemPrice(itemId, asOfDate) {
    const list = getItemPrices(itemId);
    if (list.length === 0) return null;
    if (!asOfDate) return list[0];
    const valid = list.filter((p) => String(p.effectiveDate) <= String(asOfDate));
    return valid.length > 0 ? valid[0] : list[list.length - 1];
  }

  // --- CRUD: Units ---
  async function saveUnit(payload) {
    const code = String(payload.code || "").trim().toUpperCase();
    const name = String(payload.name || "").trim();
    const sortOrder = parseInt(payload.sortOrder, 10);
    const parentId = payload.parentId ? String(payload.parentId) : null;
    const climateZone = String(payload.climateZone || "").trim();
    const note = String(payload.note || "").trim();

    if (!code) throw new Error("Mã đơn vị không được để trống.");
    if (!name) throw new Error("Tên đơn vị không được để trống.");
    if (Number.isNaN(sortOrder)) throw new Error("Thứ tự sắp xếp phải là số nguyên.");

    const dup = state.cache.units.find(
      (u) => u.code.toUpperCase() === code && u.id !== payload.id
    );
    if (dup) throw new Error(`Mã đơn vị "${code}" đã tồn tại (${dup.name}).`);

    if (payload.id && parentId) {
      if (parentId === payload.id) {
        throw new Error("Đơn vị không thể tự chọn chính mình làm đơn vị cấp trên.");
      }
      const descendants = getDescendantUnitIds(payload.id);
      if (descendants.has(parentId)) {
        throw new Error("Không thể chọn đơn vị cấp dưới làm đơn vị cấp trên (tránh vòng lặp).");
      }
    }

    const now = nowIso();
    let record;
    if (payload.id) {
      const idx = state.cache.units.findIndex((u) => u.id === payload.id);
      if (idx === -1) throw new Error("Không tìm thấy đơn vị cần cập nhật.");
      record = Object.assign({}, state.cache.units[idx], {
        code,
        name,
        sortOrder,
        parentId,
        climateZone,
        note,
        updatedAt: now
      });
      state.cache.units[idx] = record;
    } else {
      record = {
        id: uid("unit"),
        code,
        name,
        sortOrder,
        parentId,
        climateZone,
        note,
        createdAt: now,
        updatedAt: now
      };
      state.cache.units.push(record);
    }

    await idbPut("units", record);
    await syncOpenDistributionBatches();
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  async function deleteUnit(id) {
    const hasChildren = state.cache.units.some((u) => u.parentId === id);
    if (hasChildren) {
      throw new Error("Không thể xóa đơn vị đang có đơn vị trực thuộc. Hãy chuyển hoặc xóa đơn vị con trước.");
    }
    const personCount = state.cache.personnel.filter((p) => p.unitId === id).length;
    if (personCount > 0) {
      throw new Error(`Không thể xóa đơn vị vì đang có ${personCount} quân nhân trực thuộc.`);
    }
    state.cache.units = state.cache.units.filter((u) => u.id !== id);
    await idbDelete("units", id);
    await saveMetaKey("lastUpdated", nowIso());
  }

  // --- CRUD: Personnel ---
  async function savePersonnel(payload) {
    const fullName = String(payload.fullName || "").trim();
    const rank = String(payload.rank || "").trim();
    const unitId = String(payload.unitId || "").trim();
    const category = String(payload.category || "").trim();
    const gender = payload.gender === "Nữ" ? "Nữ" : "Nam";
    const enlistYear = parseInt(payload.enlistYear, 10);
    const enlistBatch = payload.enlistBatch === "Đợt 2" ? "Đợt 2" : "Đợt 1";
    const firstCommissionYear = payload.firstCommissionYear !== "" && payload.firstCommissionYear != null
      ? parseInt(payload.firstCommissionYear, 10)
      : null;
    const status = String(payload.status || "Tại ngũ").trim();

    if (!fullName) throw new Error("Họ và tên quân nhân không được để trống.");
    if (!rank) throw new Error("Cấp bậc / Quân hàm không được để trống.");
    if (!unitId || !getUnitById(unitId)) throw new Error("Vui lòng chọn Đơn vị hợp lệ.");
    if (!category) throw new Error("Vui lòng chọn Đối tượng.");
    if (Number.isNaN(enlistYear) || enlistYear < 1950 || enlistYear > 2100) {
      throw new Error("Năm nhập ngũ không hợp lệ.");
    }
    if (firstCommissionYear !== null && (Number.isNaN(firstCommissionYear) || firstCommissionYear < enlistYear || firstCommissionYear > 2100)) {
      throw new Error("Năm phong hàm / chuyển chế độ phải lớn hơn hoặc bằng năm nhập ngũ.");
    }

    const now = nowIso();
    const baseRecord = {
      serviceNumber: String(payload.serviceNumber || "").trim(),
      fullName,
      rank,
      unitId,
      category,
      gender,
      enlistYear,
      enlistBatch,
      firstCommissionYear,
      status,
      climateZone: String(payload.climateZone || "").trim(),
      uniformSize: String(payload.uniformSize || "4b").trim(),
      shoeSize: String(payload.shoeSize || "40").trim(),
      hatSize: String(payload.hatSize || "56").trim(),
      tailorSpecs: payload.tailorSpecs || {},
      customSizes: payload.customSizes || {},
      note: String(payload.note || "").trim(),
      updatedAt: now
    };

    let record;
    const isNew = !payload.id;
    if (payload.id) {
      const idx = state.cache.personnel.findIndex((p) => p.id === payload.id);
      if (idx === -1) throw new Error("Không tìm thấy hồ sơ quân nhân.");
      record = Object.assign({}, state.cache.personnel[idx], baseRecord);
      state.cache.personnel[idx] = record;
    } else {
      record = Object.assign({ id: uid("qn"), createdAt: now }, baseRecord);
      state.cache.personnel.push(record);
    }

    await idbPut("personnel", record);
    await syncOpenDistributionBatches({ addedPersonId: isNew ? record.id : null, updatedPersonId: record.id });
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  async function deletePersonnel(id) {
    state.cache.personnel = state.cache.personnel.filter((p) => p.id !== id);
    await idbDelete("personnel", id);
    await syncOpenDistributionBatches({ deletedPersonId: id });
    await saveMetaKey("lastUpdated", nowIso());
  }

  // --- Custom Size Fields Management ---
  async function saveCustomSizeFields(fields) {
    const cleaned = fields
      .map((f) => ({
        id: String(f.id || uid("sz")).trim(),
        label: String(f.label || "").trim(),
        options: Array.isArray(f.options)
          ? f.options.map((o) => String(o).trim()).filter(Boolean)
          : String(f.options || "").split(",").map((o) => o.trim()).filter(Boolean)
      }))
      .filter((f) => f.label);
    await saveMetaKey("customSizeFields", cleaned);
    return cleaned;
  }

  // --- CRUD: Items & Pricing History ---
  async function saveItem(payload) {
    const code = String(payload.code || "").trim().toUpperCase();
    const name = String(payload.name || "").trim();
    const unitOfMeasure = String(payload.unitOfMeasure || "").trim();
    const sizeGroup = String(payload.sizeGroup || "Không cỡ số").trim();
    const classification = String(payload.classification || "Hàng loạt").trim();
    const note = String(payload.note || "").trim();

    if (!code) throw new Error("Mã mặt hàng không được để trống.");
    if (!name) throw new Error("Tên mặt hàng không được để trống.");
    if (!unitOfMeasure) throw new Error("Đơn vị tính không được để trống.");

    const dup = state.cache.items.find(
      (i) => i.code.toUpperCase() === code && i.id !== payload.id
    );
    if (dup) throw new Error(`Mã mặt hàng "${code}" đã tồn tại (${dup.name}).`);

    const now = nowIso();
    let record;
    if (payload.id) {
      const idx = state.cache.items.findIndex((i) => i.id === payload.id);
      if (idx === -1) throw new Error("Không tìm thấy mặt hàng.");
      record = Object.assign({}, state.cache.items[idx], {
        code,
        name,
        unitOfMeasure,
        sizeGroup,
        classification,
        note,
        updatedAt: now
      });
      state.cache.items[idx] = record;
    } else {
      record = {
        id: uid("item"),
        code,
        name,
        unitOfMeasure,
        sizeGroup,
        classification,
        note,
        createdAt: now,
        updatedAt: now
      };
      state.cache.items.push(record);
    }

    await idbPut("items", record);

    // Optional initial price when creating a new item
    if (payload.initialPrice != null && payload.initialPrice !== "" && Number(payload.initialPrice) >= 0) {
      await addItemPrice({
        itemId: record.id,
        effectiveDate: payload.initialEffectiveDate || new Date().toISOString().slice(0, 10),
        batchLabel: payload.initialBatchLabel || "Giá khởi tạo",
        unitPrice: Number(payload.initialPrice),
        note: payload.initialPriceNote || ""
      });
    } else {
      await saveMetaKey("lastUpdated", now);
    }

    return record;
  }

  async function deleteItem(id) {
    state.cache.items = state.cache.items.filter((i) => i.id !== id);
    const pricesToDelete = state.cache.itemPrices.filter((p) => p.itemId === id);
    state.cache.itemPrices = state.cache.itemPrices.filter((p) => p.itemId !== id);
    await idbDelete("items", id);
    for (const p of pricesToDelete) {
      await idbDelete("itemPrices", p.id);
    }
    await saveMetaKey("lastUpdated", nowIso());
  }

  async function addItemPrice(payload) {
    const itemId = String(payload.itemId || "");
    const effectiveDate = String(payload.effectiveDate || "").trim();
    const unitPrice = Number(payload.unitPrice);
    const batchLabel = String(payload.batchLabel || "").trim();
    const note = String(payload.note || "").trim();

    if (!itemId || !state.cache.items.some((i) => i.id === itemId)) {
      throw new Error("Mặt hàng không hợp lệ.");
    }
    if (!effectiveDate) {
      throw new Error("Vui lòng chọn thời điểm (ngày) áp dụng giá.");
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      throw new Error("Đơn giá kế hoạch phải là số >= 0.");
    }

    const record = {
      id: uid("price"),
      itemId,
      effectiveDate,
      batchLabel,
      unitPrice: Math.round(unitPrice),
      note,
      createdAt: nowIso()
    };

    state.cache.itemPrices.push(record);
    await idbPut("itemPrices", record);
    await saveMetaKey("lastUpdated", nowIso());
    return record;
  }

  async function deleteItemPrice(priceId) {
    state.cache.itemPrices = state.cache.itemPrices.filter((p) => p.id !== priceId);
    await idbDelete("itemPrices", priceId);
    await saveMetaKey("lastUpdated", nowIso());
  }

  function normalizePkgItemLine(raw) {
    if (!raw || !raw.itemId) return null;
    if (global.QTRuleEngine && global.QTRuleEngine.normalizePackageLine) {
      return global.QTRuleEngine.normalizePackageLine(raw);
    }
    const hasRatio = raw.entitlementRatio !== undefined && raw.entitlementRatio !== null && raw.entitlementRatio !== "";
    let quantity = Number(raw.quantity) || 0;
    let entitlementRatio = 100;
    if (hasRatio) {
      const r = Number(raw.entitlementRatio);
      entitlementRatio = Number.isFinite(r) ? Math.min(100, Math.max(1, Math.round(r * 100) / 100)) : 100;
    } else if (quantity > 0 && quantity < 1) {
      entitlementRatio = Math.min(100, Math.max(1, Math.round(quantity * 100)));
      quantity = 1;
    }
    return {
      itemId: String(raw.itemId),
      quantity,
      entitlementRatio,
      note: String(raw.note || "").trim()
    };
  }

  function normalizePackageRecord(pkg) {
    if (!pkg || typeof pkg !== "object") return pkg;
    const items = Array.isArray(pkg.items)
      ? pkg.items.map(normalizePkgItemLine).filter((x) => x && x.quantity > 0)
      : [];
    const allocationGroups = Array.isArray(pkg.allocationGroups)
      ? (global.QTRuleEngine && global.QTRuleEngine.normalizeAllocationGroups
        ? global.QTRuleEngine.normalizeAllocationGroups(pkg.allocationGroups, items)
        : pkg.allocationGroups)
      : undefined;
    return allocationGroups !== undefined
      ? Object.assign({}, pkg, { items, allocationGroups })
      : Object.assign({}, pkg, { items });
  }

  // --- CRUD: Entitlement Packages, Overrides & History ---
  async function saveEntitlementPackage(payload) {
    const year = parseInt(payload.year, 10);
    const code = String(payload.code || "").trim().toUpperCase();
    const name = String(payload.name || "").trim();
    const packageType = payload.packageType === "SUPPLEMENT" ? "SUPPLEMENT" : "BASE";
    const priority = parseInt(payload.priority, 10);
    const isActive = payload.isActive !== false;

    if (Number.isNaN(year) || year < 2000 || year > 2100) throw new Error("Năm tiêu chuẩn không hợp lệ.");
    if (!code) throw new Error("Mã gói tiêu chuẩn không được để trống.");
    if (!name) throw new Error("Tên gói tiêu chuẩn không được để trống.");

    const dup = state.cache.entitlementPackages.find(
      (p) => p.code.toUpperCase() === code && Number(p.year) === year && p.id !== payload.id
    );
    if (dup) throw new Error(`Mã gói "${code}" đã tồn tại trong năm ${year}.`);

    const items = Array.isArray(payload.items)
      ? payload.items
        .map(normalizePkgItemLine)
        .filter((x) => x && x.itemId && x.quantity > 0)
      : [];

    if (items.length === 0) {
      throw new Error("Gói tiêu chuẩn phải có ít nhất 1 mặt hàng với số lượng > 0.");
    }

    const existingPkg = payload.id
      ? state.cache.entitlementPackages.find((p) => p.id === payload.id)
      : null;
    if (payload.id && !existingPkg) throw new Error("Không tìm thấy gói tiêu chuẩn.");

    const rawGroups = payload.allocationGroups !== undefined
      ? payload.allocationGroups
      : (existingPkg && Array.isArray(existingPkg.allocationGroups) ? existingPkg.allocationGroups : []);
    const allocationGroups = global.QTRuleEngine && global.QTRuleEngine.normalizeAllocationGroups
      ? global.QTRuleEngine.normalizeAllocationGroups(rawGroups, items)
      : (Array.isArray(rawGroups) ? rawGroups : []);

    const now = nowIso();
    const baseData = {
      year,
      code,
      name,
      packageType,
      priority: Number.isNaN(priority) ? 10 : priority,
      isActive,
      conditions: payload.conditions || {},
      items,
      allocationGroups,
      note: String(payload.note || "").trim(),
      updatedAt: now
    };

    let record;
    if (payload.id) {
      const idx = state.cache.entitlementPackages.findIndex((p) => p.id === payload.id);
      record = Object.assign({}, state.cache.entitlementPackages[idx], baseData);
      state.cache.entitlementPackages[idx] = record;
    } else {
      record = Object.assign({ id: uid("pkg"), createdAt: now }, baseData);
      state.cache.entitlementPackages.push(record);
    }

    await idbPut("entitlementPackages", record);
    await syncOpenDistributionBatches({ year: record.year });
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  async function deleteEntitlementPackage(id) {
    const target = state.cache.entitlementPackages.find((p) => p.id === id);
    state.cache.entitlementPackages = state.cache.entitlementPackages.filter((p) => p.id !== id);
    await idbDelete("entitlementPackages", id);
    await syncOpenDistributionBatches({ year: target ? target.year : null });
    await saveMetaKey("lastUpdated", nowIso());
  }

  async function cloneEntitlementPackage(packageId, targetYear, newCode, newName) {
    const src = state.cache.entitlementPackages.find((p) => p.id === packageId);
    if (!src) throw new Error("Không tìm thấy gói tiêu chuẩn nguồn.");
    const yr = parseInt(targetYear, 10);
    if (Number.isNaN(yr)) throw new Error("Năm đích không hợp lệ.");

    const oldYearStr = String(src.year);
    const yrStr = String(yr);
    const derivedCode = newCode
      ? String(newCode).trim().toUpperCase()
      : (src.code.includes(oldYearStr) ? src.code.replace(oldYearStr, yrStr) : `${src.code}-${yrStr}`);
    const derivedName = newName
      ? String(newName).trim()
      : (src.name.includes(oldYearStr) ? src.name.replace(oldYearStr, yrStr) : `${src.name} (Năm ${yrStr})`);

    return saveEntitlementPackage({
      year: yr,
      code: derivedCode,
      name: derivedName,
      packageType: src.packageType,
      priority: src.priority,
      isActive: src.isActive,
      conditions: JSON.parse(JSON.stringify(src.conditions || {})),
      items: JSON.parse(JSON.stringify(src.items || [])),
      allocationGroups: JSON.parse(JSON.stringify(src.allocationGroups || [])),
      note: src.note ? `${src.note} (Nhân bản từ ${src.code})` : `Nhân bản từ gói ${src.code} năm ${src.year}`
    });
  }

  async function cloneYearPackages(fromYear, toYear) {
    const srcList = state.cache.entitlementPackages.filter((p) => Number(p.year) === Number(fromYear));
    if (srcList.length === 0) throw new Error(`Không có gói tiêu chuẩn nào trong năm ${fromYear}.`);
    let created = 0;
    let skipped = 0;
    for (const src of srcList) {
      try {
        await cloneEntitlementPackage(src.id, toYear);
        created++;
      } catch (_) {
        skipped++;
      }
    }
    return { created, skipped };
  }

  async function savePersonnelOverride(year, personnelId, adjustments, reasonSummary, actor, extraOpts) {
    const yr = Number(year);
    const now = nowIso();
    const opts = extraOpts || {};
    const existingIdx = state.cache.entitlementOverrides.findIndex(
      (o) => o.personnelId === personnelId && Number(o.year) === yr
    );
    const existing = existingIdx >= 0 ? state.cache.entitlementOverrides[existingIdx] : null;

    // Compare changes for audit history
    const prevMap = new Map();
    if (existing && Array.isArray(existing.adjustments)) {
      existing.adjustments.forEach((a) => prevMap.set(a.itemId, a));
    }

    const roundQ = (v) => Math.round((Number(v) || 0) * 10000) / 10000;
    const cleanedAdj = (adjustments || [])
      .filter((a) => a && a.itemId)
      .map((a) => ({
        itemId: String(a.itemId),
        baseQty: roundQ(a.baseQty),
        finalQty: Math.max(0, roundQ(a.finalQty)),
        reason: String(a.reason || reasonSummary || "Điều chỉnh thủ công").trim()
      }));

    // Preserve existing groupSelections unless explicitly overridden
    const cleanedGroupSelections = opts.groupSelections !== undefined
      ? (Array.isArray(opts.groupSelections) ? opts.groupSelections : [])
      : (existing && Array.isArray(existing.groupSelections) ? existing.groupSelections : []);

    // Build history records for changed lines
    const historyEntries = [];
    for (const adj of cleanedAdj) {
      const prev = prevMap.get(adj.itemId);
      const oldQty = prev ? roundQ(prev.finalQty) : adj.baseQty;
      if (Math.abs(oldQty - adj.finalQty) > 1e-6 || (!prev && Math.abs(adj.finalQty - adj.baseQty) > 1e-6)) {
        const actionType = adj.finalQty > oldQty
          ? "Cấp bổ sung / Tăng định mức"
          : (adj.finalQty < oldQty ? "Giảm trừ định mức" : "Điều chỉnh ngoại lệ");
        historyEntries.push({
          id: uid("ehist"),
          year: yr,
          personnelId,
          timestamp: now,
          actionType,
          itemId: adj.itemId,
          oldQty,
          newQty: adj.finalQty,
          reason: adj.reason,
          actor: actor || "Cán bộ Quân nhu"
        });
      }
    }

    if (cleanedAdj.length === 0 && cleanedGroupSelections.length === 0) {
      if (existing) {
        state.cache.entitlementOverrides.splice(existingIdx, 1);
        await idbDelete("entitlementOverrides", existing.id);
      }
    } else {
      const record = {
        id: existing ? existing.id : uid("ovr"),
        year: yr,
        personnelId,
        adjustments: cleanedAdj,
        groupSelections: cleanedGroupSelections,
        updatedAt: now
      };
      if (existingIdx >= 0) {
        state.cache.entitlementOverrides[existingIdx] = record;
      } else {
        state.cache.entitlementOverrides.push(record);
      }
      await idbPut("entitlementOverrides", record);
    }

    for (const h of historyEntries) {
      state.cache.entitlementHistory.push(h);
      await idbPut("entitlementHistory", h);
    }

    await syncOpenDistributionBatches({ year: yr, updatedPersonId: personnelId });
    await saveMetaKey("lastUpdated", now);
    return historyEntries.length;
  }

  async function setPersonnelGroupOption(year, personnelId, pkgId, groupId, selectedOptionId, reason, actor) {
    const yr = Number(year);
    const now = nowIso();
    const pkg = state.cache.entitlementPackages.find((p) => p.id === pkgId);
    const group = pkg && Array.isArray(pkg.allocationGroups)
      ? pkg.allocationGroups.find((g) => g.groupId === groupId)
      : null;
    if (!pkg || !group) throw new Error("Không tìm thấy nhóm cấp phát ràng buộc.");

    const person = state.cache.personnel.find((p) => p.id === personnelId);
    if (!person) throw new Error("Không tìm thấy quân nhân.");

    const unitMap = new Map(state.cache.units.map((u) => [u.id, u]));
    const itemsMap = new Map(state.cache.items.map((i) => [i.id, i]));

    // Evaluate BEFORE change for audit trail
    const allocMap = global.QTRuleEngine.buildCohortAllocation(state.cache.personnel, yr, {
      packages: state.cache.entitlementPackages || [],
      unitMap
    });
    const beforeEv = global.QTRuleEngine.evaluatePersonnelEntitlement(person, yr, {
      packages: state.cache.entitlementPackages || [],
      overrides: state.cache.entitlementOverrides || [],
      itemsMap,
      unitMap,
      allocationMap: allocMap,
      getPriceFn: null
    });
    const beforeGrp = (beforeEv.groupAllocations || []).find(
      (g) => g.pkgId === pkgId && g.groupId === groupId
    );
    const beforeOptName = beforeGrp ? beforeGrp.selectedOptionName : "Tự động";
    const beforeQtyByItem = new Map(beforeEv.lines.map((l) => [l.itemId, l.finalQty]));

    const existingIdx = state.cache.entitlementOverrides.findIndex(
      (o) => o.personnelId === personnelId && Number(o.year) === yr
    );
    const existing = existingIdx >= 0 ? state.cache.entitlementOverrides[existingIdx] : null;
    let nextSelections = existing && Array.isArray(existing.groupSelections)
      ? existing.groupSelections.filter((s) => !(s.groupId === groupId && (!s.pkgId || s.pkgId === pkgId)))
      : [];

    const isAutoRevert = selectedOptionId === "__AUTO__";
    const normalizedOptId = (!selectedOptionId || selectedOptionId === "NONE") ? null : String(selectedOptionId);
    if (!isAutoRevert) {
      nextSelections.push({
        pkgId,
        groupId,
        selectedOptionId: normalizedOptId,
        reason: String(reason || "Đổi tổ hợp cấp phát").trim(),
        updatedAt: now
      });
    }

    // Clear manual per-item adjustments on items belonging to this group so the bundle applies cleanly
    const groupItemIds = new Set();
    (group.options || []).forEach((o) => {
      (o.itemIds || []).forEach((iid) => groupItemIds.add(iid));
    });
    const nextAdjustments = existing && Array.isArray(existing.adjustments)
      ? existing.adjustments.filter((a) => !groupItemIds.has(a.itemId))
      : [];

    if (nextAdjustments.length === 0 && nextSelections.length === 0) {
      if (existing) {
        state.cache.entitlementOverrides.splice(existingIdx, 1);
        await idbDelete("entitlementOverrides", existing.id);
      }
    } else {
      const record = {
        id: existing ? existing.id : uid("ovr"),
        year: yr,
        personnelId,
        adjustments: nextAdjustments,
        groupSelections: nextSelections,
        updatedAt: now
      };
      if (existingIdx >= 0) {
        state.cache.entitlementOverrides[existingIdx] = record;
      } else {
        state.cache.entitlementOverrides.push(record);
      }
      await idbPut("entitlementOverrides", record);
    }

    // Evaluate AFTER change for exact item transitions & audit history
    const afterEv = global.QTRuleEngine.evaluatePersonnelEntitlement(person, yr, {
      packages: state.cache.entitlementPackages || [],
      overrides: state.cache.entitlementOverrides || [],
      itemsMap,
      unitMap,
      allocationMap: allocMap,
      getPriceFn: null
    });
    const afterGrp = (afterEv.groupAllocations || []).find(
      (g) => g.pkgId === pkgId && g.groupId === groupId
    );
    const afterOptName = afterGrp ? afterGrp.selectedOptionName : "Không nhận nhóm";
    const afterQtyByItem = new Map(afterEv.lines.map((l) => [l.itemId, l.finalQty]));

    const reasonText = String(reason || `Đổi tổ hợp [${group.groupName}]: ${beforeOptName} → ${afterOptName}`).trim();
    for (const iid of groupItemIds) {
      const oldQty = beforeQtyByItem.get(iid) || 0;
      const newQty = afterQtyByItem.get(iid) || 0;
      if (Math.abs(oldQty - newQty) > 1e-6) {
        const hist = {
          id: uid("ehist"),
          year: yr,
          personnelId,
          timestamp: now,
          actionType: "Đổi tổ hợp cấp phát",
          groupId,
          selectedOptionId: afterGrp ? afterGrp.selectedOptionId : null,
          itemId: iid,
          oldQty,
          newQty,
          reason: reasonText,
          actor: actor || "Cán bộ Quân nhu"
        };
        state.cache.entitlementHistory.push(hist);
        await idbPut("entitlementHistory", hist);
      }
    }

    // Clear manualIssue lock on items belonging to this group in open batches of same year
    // so syncOpenDistributionBatches updates both added and removed bundled items
    state.cache.distributionBatches.forEach((b) => {
      if (b.status === "Đã chốt sổ" || Number(b.year) !== yr) return;
      const entry = b.entries && b.entries[personnelId];
      if (entry && entry.manualIssue) {
        groupItemIds.forEach((iid) => {
          delete entry.manualIssue[iid];
        });
      }
    });

    await syncOpenDistributionBatches({ year: yr, updatedPersonId: personnelId });
    await saveMetaKey("lastUpdated", now);
    return afterGrp || null;
  }

  async function resetPersonnelOverride(year, personnelId, reason) {
    const yr = Number(year);
    const existing = state.cache.entitlementOverrides.find(
      (o) => o.personnelId === personnelId && Number(o.year) === yr
    );
    if (!existing) return;

    const now = nowIso();
    for (const adj of (existing.adjustments || [])) {
      const hist = {
        id: uid("ehist"),
        year: yr,
        personnelId,
        timestamp: now,
        actionType: "Khôi phục theo quy tắc gốc",
        itemId: adj.itemId,
        oldQty: Number(adj.finalQty) || 0,
        newQty: Number(adj.baseQty) || 0,
        reason: reason || "Hủy ngoại lệ, áp dụng lại quy tắc tự động",
        actor: "Cán bộ Quân nhu"
      };
      state.cache.entitlementHistory.push(hist);
      await idbPut("entitlementHistory", hist);
    }

    if (Array.isArray(existing.groupSelections) && existing.groupSelections.length > 0) {
      for (const gs of existing.groupSelections) {
        const hist = {
          id: uid("ehist"),
          year: yr,
          personnelId,
          timestamp: now,
          actionType: "Khôi phục tổ hợp tự động",
          groupId: gs.groupId,
          selectedOptionId: gs.selectedOptionId || null,
          itemId: "",
          oldQty: 0,
          newQty: 0,
          reason: reason || `Khôi phục nhóm ${gs.groupId} về phân bổ tự động`,
          actor: "Cán bộ Quân nhu"
        };
        state.cache.entitlementHistory.push(hist);
        await idbPut("entitlementHistory", hist);
      }
    }

    state.cache.entitlementOverrides = state.cache.entitlementOverrides.filter((o) => o.id !== existing.id);
    await idbDelete("entitlementOverrides", existing.id);
    await syncOpenDistributionBatches({ year: yr, updatedPersonId: personnelId });
    await saveMetaKey("lastUpdated", now);
  }

  // --- CRUD: Distribution Batches (Phase 3) ---
  async function saveDistributionBatch(payload) {
    const code = String(payload.code || "").trim().toUpperCase();
    const name = String(payload.name || "").trim();
    const year = parseInt(payload.year, 10) || 2026;
    const batchDate = String(payload.batchDate || new Date().toISOString().slice(0, 10)).trim();
    const issueItemIds = Array.isArray(payload.issueItemIds) ? payload.issueItemIds.filter(Boolean) : [];
    const recoverItemIds = Array.isArray(payload.recoverItemIds) ? payload.recoverItemIds.filter(Boolean) : [];

    if (!code) throw new Error("Mã đợt cấp phát/thu hồi không được để trống.");
    if (!name) throw new Error("Tên đợt cấp phát/thu hồi không được để trống.");
    if (issueItemIds.length + recoverItemIds.length === 0) {
      throw new Error("Vui lòng chọn ít nhất 1 mặt hàng Cấp phát hoặc Thu hồi.");
    }
    if (issueItemIds.length + recoverItemIds.length > C.MAX_DISTRIBUTION_ITEM_COLS) {
      throw new Error(`Tổng số cột mặt hàng tối đa là ${C.MAX_DISTRIBUTION_ITEM_COLS} cột.`);
    }

    const dup = state.cache.distributionBatches.find(
      (b) => b.code.toUpperCase() === code && b.id !== payload.id
    );
    if (dup) throw new Error(`Mã đợt "${code}" đã tồn tại (${dup.name}).`);

    const now = nowIso();
    const baseData = {
      code,
      name,
      year,
      batchDate,
      unitFilterIds: Array.isArray(payload.unitFilterIds) ? payload.unitFilterIds : [],
      personnelIds: Array.isArray(payload.personnelIds) ? payload.personnelIds : [],
      issueItemIds,
      recoverItemIds,
      includeDischarged: Boolean(payload.includeDischarged),
      rowsPerPage: parseInt(payload.rowsPerPage, 10) || 15,
      entries: payload.entries || {},
      status: String(payload.status || "Đang lập"),
      note: String(payload.note || "").trim(),
      updatedAt: now
    };

    let record;
    if (payload.id) {
      const idx = state.cache.distributionBatches.findIndex((b) => b.id === payload.id);
      if (idx === -1) throw new Error("Không tìm thấy đợt cấp phát/thu hồi.");
      record = Object.assign({}, state.cache.distributionBatches[idx], baseData);
      state.cache.distributionBatches[idx] = record;
    } else {
      record = Object.assign({ id: uid("batch"), createdAt: now }, baseData);
      state.cache.distributionBatches.push(record);
    }

    await idbPut("distributionBatches", record);
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  async function deleteDistributionBatch(id) {
    state.cache.distributionBatches = state.cache.distributionBatches.filter((b) => b.id !== id);
    await idbDelete("distributionBatches", id);
    await saveMetaKey("lastUpdated", nowIso());
  }

  // --- CRUD: Budget Plans (Phase 4) ---
  function getBudgetPlan(year, unitScopeId) {
    const yr = parseInt(year, 10) || 2026;
    const scope = unitScopeId || "ALL";
    return state.cache.budgetPlans.find(
      (b) => Number(b.year) === yr && (b.unitScopeId || "ALL") === scope
    ) || null;
  }

  async function saveBudgetPlan(payload) {
    const year = parseInt(payload.year, 10) || 2026;
    const unitScopeId = payload.unitScopeId || "ALL";
    const id = payload.id || `budget_${year}_${unitScopeId}`;
    const now = nowIso();

    const idx = state.cache.budgetPlans.findIndex((b) => b.id === id);
    const prev = idx >= 0 ? state.cache.budgetPlans[idx] : null;
    const record = {
      id,
      year,
      unitScopeId,
      appendix1Adj: payload.appendix1Adj !== undefined ? payload.appendix1Adj : (prev ? prev.appendix1Adj : {}),
      appendix1Notes: payload.appendix1Notes !== undefined ? payload.appendix1Notes : (prev ? prev.appendix1Notes : {}),
      specialRows: payload.specialRows !== undefined ? payload.specialRows : (prev ? prev.specialRows : []),
      appendix3Overrides: payload.appendix3Overrides !== undefined ? payload.appendix3Overrides : (prev ? prev.appendix3Overrides : {}),
      createdAt: prev ? prev.createdAt : now,
      updatedAt: now
    };

    if (idx >= 0) {
      state.cache.budgetPlans[idx] = record;
    } else {
      state.cache.budgetPlans.push(record);
    }

    await idbPut("budgetPlans", record);
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  // --- Dynamic Sync Engine (Phase 5) ---
  async function syncOpenDistributionBatches(opts) {
    const options = opts || {};
    const unitMap = new Map(state.cache.units.map((u) => [u.id, u]));
    const itemsMap = new Map(state.cache.items.map((i) => [i.id, i]));
    const personnelMap = new Map(state.cache.personnel.map((p) => [p.id, p]));
    let syncedCount = 0;

    for (let i = 0; i < state.cache.distributionBatches.length; i++) {
      const batch = state.cache.distributionBatches[i];
      if (batch.status === "Đã chốt sổ") continue;
      if (batch.autoSync === false) continue;
      if (options.year && Number(batch.year) !== Number(options.year)) continue;

      let changed = false;
      const entries = Object.assign({}, batch.entries || {});
      let pids = Array.isArray(batch.personnelIds) ? [...batch.personnelIds] : [];

      // Remove deleted personnel
      if (options.deletedPersonId) {
        const before = pids.length;
        pids = pids.filter((id) => id !== options.deletedPersonId);
        if (pids.length !== before) changed = true;
        if (entries[options.deletedPersonId]) {
          delete entries[options.deletedPersonId];
          changed = true;
        }
      } else {
        const cleaned = pids.filter((id) => personnelMap.has(id));
        if (cleaned.length !== pids.length) {
          pids = cleaned;
          changed = true;
        }
      }

      // Check unit scope eligibility
      let allowedUnits = null;
      if (Array.isArray(batch.unitFilterIds) && batch.unitFilterIds.length > 0) {
        allowedUnits = new Set();
        batch.unitFilterIds.forEach((uid) => {
          getDescendantUnitIds(uid).forEach((d) => allowedUnits.add(d));
        });
      }

      // Add newly created or updated eligible person (for batches without explicit discharged-only lock)
      if (batch.syncPersonnelList !== false) {
        state.cache.personnel.forEach((p) => {
          const inUnit = !allowedUnits || allowedUnits.has(p.unitId);
          const eligibleStatus = batch.includeDischarged ? true : p.status !== "Ra quân/Xuất ngũ";
          const alreadyIn = pids.includes(p.id);
          if (inUnit && eligibleStatus && !alreadyIn && (options.addedPersonId === p.id || options.updatedPersonId === p.id || options.forceAll)) {
            pids.push(p.id);
            changed = true;
          } else if (alreadyIn && (!inUnit || !eligibleStatus) && options.updatedPersonId === p.id) {
            pids = pids.filter((id) => id !== p.id);
            changed = true;
          }
        });
      }

      // Sync entitlement quantities for non-manual issue cells
      if (global.QTRuleEngine && Array.isArray(batch.issueItemIds)) {
        const issueIds = batch.issueItemIds;
        const batchPersonnel = pids.map((id) => personnelMap.get(id)).filter(Boolean);
        const allocationMap = global.QTRuleEngine.buildCohortAllocation(batchPersonnel, batch.year, {
          packages: state.cache.entitlementPackages || [],
          unitMap,
          includeDischarged: Boolean(batch.includeDischarged)
        });
        pids.forEach((pid) => {
          if (allocationMap.size === 0 && (!allocationMap._groupAllocations || allocationMap._groupAllocations.size === 0) && options.updatedPersonId && options.updatedPersonId !== pid && !options.year && !options.forceAll) {
            return;
          }
          const p = personnelMap.get(pid);
          if (!p) return;
          const ev = global.QTRuleEngine.evaluatePersonnelEntitlement(p, batch.year, {
            packages: state.cache.entitlementPackages || [],
            overrides: state.cache.entitlementOverrides || [],
            itemsMap,
            unitMap,
            allocationMap,
            includeDischarged: Boolean(batch.includeDischarged),
            getPriceFn: null
          });
          const prevEntry = entries[pid] || { issue: {}, recover: {}, note: "", manualIssue: {} };
          const manualIssue = prevEntry.manualIssue || {};
          const nextIssue = Object.assign({}, prevEntry.issue || {});

          const evQtyMap = {};
          ev.lines.forEach((l) => {
            if (l.finalQty > 0) evQtyMap[l.itemId] = l.finalQty;
          });

          issueIds.forEach((iid) => {
            if (manualIssue[iid]) return; // Giữ nguyên ô người dùng đã sửa tay
            const targetVal = evQtyMap[iid] || 0;
            if ((Number(nextIssue[iid]) || 0) !== targetVal) {
              if (targetVal > 0) nextIssue[iid] = targetVal;
              else delete nextIssue[iid];
              changed = true;
            }
          });

          const nextGroupAlloc = (ev.groupAllocations || []).map((g) => ({
            pkgId: g.pkgId,
            groupId: g.groupId,
            groupName: g.groupName,
            selectedOptionId: g.selectedOptionId,
            selectedOptionName: g.selectedOptionName,
            isManual: Boolean(g.isManual)
          }));
          if (JSON.stringify(prevEntry.groupAllocations || []) !== JSON.stringify(nextGroupAlloc)) {
            changed = true;
          }

          entries[pid] = Object.assign({}, prevEntry, {
            issue: nextIssue,
            groupAllocations: nextGroupAlloc
          });
        });
      }

      if (changed || options.forceAll) {
        batch.personnelIds = pids;
        batch.entries = entries;
        batch.updatedAt = nowIso();
        await idbPut("distributionBatches", batch);
        syncedCount++;
      }
    }
    return syncedCount;
  }

  // --- CRUD: Snapshots (Phase 5) ---
  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  async function createSnapshot(payload) {
    const code = String(payload.code || "").trim().toUpperCase();
    const name = String(payload.name || "").trim();
    const periodType = String(payload.periodType || "Năm").trim();
    const year = parseInt(payload.year, 10) || 2026;
    const quarter = String(payload.quarter || "Cả năm").trim();
    const unitScopeId = payload.unitScopeId || "ALL";
    const batchId = payload.batchId || null;
    const lockBatch = payload.lockBatch !== false;
    const actor = String(payload.actor || "Trợ lý Quân nhu").trim();
    const note = String(payload.note || "").trim();

    if (!code) throw new Error("Mã kỳ chốt / Snapshot không được để trống.");
    if (!name) throw new Error("Tên kỳ chốt / Snapshot không được để trống.");
    const dup = state.cache.snapshots.find((s) => s.code.toUpperCase() === code);
    if (dup) throw new Error(`Mã Snapshot "${code}" đã tồn tại (${dup.name}).`);

    const now = nowIso();
    const batchObj = batchId ? state.cache.distributionBatches.find((b) => b.id === batchId) : null;
    if (batchObj && lockBatch && batchObj.status !== "Đã chốt sổ") {
      batchObj.status = "Đã chốt sổ";
      batchObj.updatedAt = now;
      await idbPut("distributionBatches", batchObj);
    }

    const planObj = getBudgetPlan(year, unitScopeId) || {
      id: `budget_${year}_${unitScopeId}`,
      year,
      unitScopeId,
      appendix1Adj: {},
      appendix1Notes: {},
      specialRows: [],
      appendix3Overrides: {}
    };

    const frozenData = {
      units: cloneDeep(state.cache.units),
      personnel: cloneDeep(state.cache.personnel),
      items: cloneDeep(state.cache.items),
      itemPrices: cloneDeep(state.cache.itemPrices),
      entitlementPackages: cloneDeep(state.cache.entitlementPackages),
      entitlementOverrides: cloneDeep(state.cache.entitlementOverrides),
      distributionBatch: batchObj ? cloneDeep(batchObj) : null,
      budgetPlan: cloneDeep(planObj)
    };

    const computed = {
      appendix1: global.QTUIBudget
        ? global.QTUIBudget.computeAppendix1Model(frozenData, year, unitScopeId, true, frozenData.budgetPlan)
        : null,
      appendix3: global.QTUIBudget
        ? global.QTUIBudget.computeAppendix3Model(
          frozenData,
          year,
          unitScopeId,
          true,
          { rowMode: "grouped", classification: "ALL", targetGroup: "ALL", gender: "ALL", sizeView: "all", includeDischarged: false, search: "" },
          frozenData.budgetPlan
        )
        : null
    };

    // Strip heavy matched arrays inside computed.appendix1 if needed? Keeping small references is fine for <1000 personnel, or clean matched to IDs
    if (computed.appendix1) {
      const stripMatched = (rows) => (rows || []).map((r) => Object.assign({}, r, { matched: (r.matched || []).map((p) => p.id) }));
      computed.appendix1.section1.rows = stripMatched(computed.appendix1.section1.rows);
      computed.appendix1.detailRows = stripMatched(computed.appendix1.detailRows);
      computed.appendix1.increase.rows = stripMatched(computed.appendix1.increase.rows);
      computed.appendix1.decrease.rows = stripMatched(computed.appendix1.decrease.rows);
    }
    if (computed.appendix3) {
      computed.appendix3.rows = computed.appendix3.rows.map((r) =>
        Object.assign({}, r, { personSet: Array.from(r.personSet || []) })
      );
    }

    const record = {
      id: uid("snap"),
      code,
      name,
      periodType,
      year,
      quarter,
      unitScopeId,
      batchId,
      actor,
      note,
      frozenData,
      computed,
      createdAt: now
    };

    state.cache.snapshots.push(record);
    await idbPut("snapshots", record);
    await saveMetaKey("lastUpdated", now);
    return record;
  }

  async function deleteSnapshot(id) {
    state.cache.snapshots = state.cache.snapshots.filter((s) => s.id !== id);
    await idbDelete("snapshots", id);
    await saveMetaKey("lastUpdated", nowIso());
  }

  // --- Export / Import JSON ---
  function exportJsonPayload() {
    return {
      app: "TheoDoiQuanTrang",
      schemaVersion: C.SCHEMA_VERSION,
      exportedAt: nowIso(),
      meta: {
        moneyUnit: state.cache.meta.moneyUnit,
        activeEntitlementYear: state.cache.meta.activeEntitlementYear,
        customSizeFields: state.cache.meta.customSizeFields
      },
      units: state.cache.units,
      personnel: state.cache.personnel,
      items: state.cache.items,
      itemPrices: state.cache.itemPrices,
      entitlementPackages: state.cache.entitlementPackages,
      entitlementOverrides: state.cache.entitlementOverrides,
      entitlementHistory: state.cache.entitlementHistory,
      distributionBatches: state.cache.distributionBatches,
      budgetPlans: state.cache.budgetPlans,
      snapshots: state.cache.snapshots
    };
  }

  async function importJsonPayload(data, mode) {
    if (!data || typeof data !== "object") {
      throw new Error("Tệp JSON không đúng định dạng.");
    }
    if (!Array.isArray(data.units) || !Array.isArray(data.personnel) || !Array.isArray(data.items)) {
      throw new Error("JSON thiếu các bảng bắt buộc (units, personnel, items).");
    }

    const itemPrices = Array.isArray(data.itemPrices) ? data.itemPrices : [];
    const entitlementPackages = Array.isArray(data.entitlementPackages)
      ? data.entitlementPackages.map(normalizePackageRecord)
      : [];
    const entitlementOverrides = Array.isArray(data.entitlementOverrides) ? data.entitlementOverrides : [];
    const entitlementHistory = Array.isArray(data.entitlementHistory) ? data.entitlementHistory : [];
    const distributionBatches = Array.isArray(data.distributionBatches) ? data.distributionBatches : [];
    const budgetPlans = Array.isArray(data.budgetPlans) ? data.budgetPlans : [];
    const snapshots = Array.isArray(data.snapshots)
      ? data.snapshots.map((s) => {
        if (s && s.frozenData && Array.isArray(s.frozenData.entitlementPackages)) {
          return Object.assign({}, s, {
            frozenData: Object.assign({}, s.frozenData, {
              entitlementPackages: s.frozenData.entitlementPackages.map(normalizePackageRecord)
            })
          });
        }
        return s;
      })
      : [];

    if (mode === "replace") {
      state.cache.units = data.units;
      state.cache.personnel = data.personnel;
      state.cache.items = data.items;
      state.cache.itemPrices = itemPrices;
      state.cache.entitlementPackages = entitlementPackages;
      state.cache.entitlementOverrides = entitlementOverrides;
      state.cache.entitlementHistory = entitlementHistory;
      state.cache.distributionBatches = distributionBatches;
      state.cache.budgetPlans = budgetPlans;
      state.cache.snapshots = snapshots;
      if (data.meta && Array.isArray(data.meta.customSizeFields)) {
        state.cache.meta.customSizeFields = data.meta.customSizeFields;
      }
      state.cache.meta.seedInitialized = true;
      state.cache.meta.phase2SeedInitialized = true;
      state.cache.meta.phase3SeedInitialized = true;
      state.cache.meta.phase4SeedInitialized = true;
      state.cache.meta.phase5SeedInitialized = true;
      await syncAllToStorage();
      return {
        units: state.cache.units.length,
        personnel: state.cache.personnel.length,
        items: state.cache.items.length,
        itemPrices: state.cache.itemPrices.length,
        entitlementPackages: state.cache.entitlementPackages.length,
        distributionBatches: state.cache.distributionBatches.length,
        budgetPlans: state.cache.budgetPlans.length,
        snapshots: state.cache.snapshots.length
      };
    }

    // Merge mode by id or unique code
    const mergeByIdOrCode = (targetArr, incomingArr, codeField) => {
      let added = 0;
      let updated = 0;
      for (const rec of incomingArr) {
        let idx = targetArr.findIndex((x) => x.id === rec.id);
        if (idx === -1 && codeField && rec[codeField]) {
          idx = targetArr.findIndex(
            (x) => String(x[codeField]).toUpperCase() === String(rec[codeField]).toUpperCase()
          );
        }
        if (idx >= 0) {
          targetArr[idx] = Object.assign({}, targetArr[idx], rec);
          updated++;
        } else {
          targetArr.push(rec);
          added++;
        }
      }
      return { added, updated };
    };

    const rUnits = mergeByIdOrCode(state.cache.units, data.units, "code");
    const rPers = mergeByIdOrCode(state.cache.personnel, data.personnel, null);
    const rItems = mergeByIdOrCode(state.cache.items, data.items, "code");
    const rPrices = mergeByIdOrCode(state.cache.itemPrices, itemPrices, null);
    const rPkgs = mergeByIdOrCode(state.cache.entitlementPackages, entitlementPackages, null);
    const rOvrs = mergeByIdOrCode(state.cache.entitlementOverrides, entitlementOverrides, null);
    const rHist = mergeByIdOrCode(state.cache.entitlementHistory, entitlementHistory, null);
    const rBatches = mergeByIdOrCode(state.cache.distributionBatches, distributionBatches, "code");
    const rBudgets = mergeByIdOrCode(state.cache.budgetPlans, budgetPlans, null);
    const rSnaps = mergeByIdOrCode(state.cache.snapshots, snapshots, "code");

    if (data.meta && Array.isArray(data.meta.customSizeFields)) {
      const existingIds = new Set(state.cache.meta.customSizeFields.map((f) => f.id));
      for (const f of data.meta.customSizeFields) {
        if (!existingIds.has(f.id)) {
          state.cache.meta.customSizeFields.push(f);
        }
      }
    }

    await syncAllToStorage();
    return {
      merged: true,
      units: rUnits,
      personnel: rPers,
      items: rItems,
      itemPrices: rPrices,
      entitlementPackages: rPkgs,
      entitlementOverrides: rOvrs,
      entitlementHistory: rHist,
      distributionBatches: rBatches,
      budgetPlans: rBudgets,
      snapshots: rSnaps
    };
  }

  global.QTDB = {
    uid,
    init,
    resetToSeedData,
    clearAllData,
    getSnapshot,
    getStorageInfo,
    getUnitsSorted,
    getUnitById,
    getDescendantUnitIds,
    getItemPrices,
    getCurrentItemPrice,
    saveUnit,
    deleteUnit,
    savePersonnel,
    deletePersonnel,
    saveCustomSizeFields,
    saveItem,
    deleteItem,
    addItemPrice,
    deleteItemPrice,
    saveEntitlementPackage,
    deleteEntitlementPackage,
    cloneEntitlementPackage,
    cloneYearPackages,
    savePersonnelOverride,
    setPersonnelGroupOption,
    resetPersonnelOverride,
    saveDistributionBatch,
    deleteDistributionBatch,
    syncOpenDistributionBatches,
    getBudgetPlan,
    saveBudgetPlan,
    createSnapshot,
    deleteSnapshot,
    saveMetaKey,
    syncAllToStorage,
    exportJsonPayload,
    importJsonPayload
  };
})(window);
