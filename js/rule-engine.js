(function (global) {
  "use strict";

  const C = global.QTConstants;

  function resolvePersonnelClimateZone(person, unitMap) {
    if (person && person.climateZone) return person.climateZone;
    let cur = person ? unitMap.get(person.unitId) : null;
    const visited = new Set();
    while (cur && !visited.has(cur.id)) {
      visited.add(cur.id);
      if (cur.climateZone) return cur.climateZone;
      cur = cur.parentId ? unitMap.get(cur.parentId) : null;
    }
    return "Khu vực phía Bắc";
  }

  function matchesPackage(pkg, person, targetYear, unitMap) {
    if (!pkg || pkg.isActive === false) return { matched: false, reasons: [] };
    if (Number(pkg.year) !== Number(targetYear)) return { matched: false, reasons: [] };

    const cond = pkg.conditions || {};
    const reasons = [];

    // 1. Rank group
    const rankGroup = C.getRankGroup(person.rank);
    if (Array.isArray(cond.rankGroups) && cond.rankGroups.length > 0) {
      if (!cond.rankGroups.includes(rankGroup)) return { matched: false, reasons: [] };
      reasons.push(`Nhóm hàm: ${rankGroup}`);
    }

    // 2. Category
    if (Array.isArray(cond.categories) && cond.categories.length > 0) {
      if (!cond.categories.includes(person.category)) return { matched: false, reasons: [] };
      reasons.push(`Đối tượng: ${person.category}`);
    }

    // 3. Gender
    if (Array.isArray(cond.genders) && cond.genders.length > 0) {
      if (!cond.genders.includes(person.gender)) return { matched: false, reasons: [] };
      reasons.push(`Giới tính: ${person.gender}`);
    }

    // 4. Climate Zone
    const climateZone = resolvePersonnelClimateZone(person, unitMap);
    if (Array.isArray(cond.climateZones) && cond.climateZones.length > 0) {
      if (!cond.climateZones.includes(climateZone)) return { matched: false, reasons: [] };
      reasons.push(`Vùng khí hậu: ${climateZone}`);
    }

    // 5. Time milestones
    const timeRule = cond.timeRule || "ALL";
    const enlistYear = Number(person.enlistYear) || targetYear;
    const serviceYears = Number(targetYear) - enlistYear + 1; // năm thứ 1 khi enlistYear === targetYear

    if (timeRule === "NEW_ENLIST") {
      if (enlistYear !== Number(targetYear)) return { matched: false, reasons: [] };
      if (cond.enlistBatch && cond.enlistBatch !== "ALL" && person.enlistBatch !== cond.enlistBatch) {
        return { matched: false, reasons: [] };
      }
      reasons.push(`Nhập ngũ ${targetYear} (${person.enlistBatch})`);
    } else if (timeRule === "SECOND_YEAR") {
      if (Number(targetYear) - enlistYear !== 1) return { matched: false, reasons: [] };
      if (cond.enlistBatch && cond.enlistBatch !== "ALL" && person.enlistBatch !== cond.enlistBatch) {
        return { matched: false, reasons: [] };
      }
      reasons.push(`Năm thứ 2 (nhập ngũ ${enlistYear})`);
    } else if (timeRule === "FIRST_COMMISSION") {
      if (!person.firstCommissionYear || Number(person.firstCommissionYear) !== Number(targetYear)) {
        return { matched: false, reasons: [] };
      }
      reasons.push(`PH/CCĐ lần đầu năm ${targetYear}`);
    } else if (timeRule === "SERVICE_RANGE") {
      const minY = cond.minServiceYears != null && cond.minServiceYears !== "" ? Number(cond.minServiceYears) : 1;
      const maxY = cond.maxServiceYears != null && cond.maxServiceYears !== "" ? Number(cond.maxServiceYears) : 99;
      if (serviceYears < minY || serviceYears > maxY) return { matched: false, reasons: [] };
      reasons.push(`Thâm niên năm thứ ${serviceYears}`);
    } else {
      reasons.push("Tiêu chuẩn thường xuyên");
    }

    return { matched: true, reasons };
  }

  function evaluatePersonnelEntitlement(person, targetYear, context) {
    const { packages, overrides, itemsMap, unitMap, getPriceFn } = context;

    // Excluded if discharged before targetYear? Keep selectable, show status badge
    const yearPackages = packages.filter((p) => Number(p.year) === Number(targetYear) && p.isActive !== false);
    const matchedBase = [];
    const matchedSupplements = [];

    for (const pkg of yearPackages) {
      const res = matchesPackage(pkg, person, targetYear, unitMap);
      if (!res.matched) continue;
      const entry = { pkg, reasons: res.reasons };
      if ((pkg.packageType || "BASE") === "SUPPLEMENT") {
        matchedSupplements.push(entry);
      } else {
        matchedBase.push(entry);
      }
    }

    // Sort highest priority first
    const byPriority = (a, b) => (Number(b.pkg.priority) || 0) - (Number(a.pkg.priority) || 0);
    matchedBase.sort(byPriority);
    matchedSupplements.sort(byPriority);

    const selectedBase = matchedBase.length > 0 ? [matchedBase[0]] : [];
    const activeEntries = [...selectedBase, ...matchedSupplements];

    // Aggregate base rule quantities by itemId
    const itemEntriesMap = new Map();
    for (const { pkg } of activeEntries) {
      for (const line of (pkg.items || [])) {
        if (!line.itemId) continue;
        const qty = Number(line.quantity) || 0;
        if (!itemEntriesMap.has(line.itemId)) {
          itemEntriesMap.set(line.itemId, {
            itemId: line.itemId,
            baseQty: 0,
            sources: [],
            deltaQty: 0,
            finalQty: 0,
            isOverridden: false,
            overrideReason: ""
          });
        }
        const agg = itemEntriesMap.get(line.itemId);
        agg.baseQty += qty;
        agg.sources.push(`${pkg.name} (+${qty})`);
      }
    }

    // Apply manual per-personnel overrides
    const overrideRec = overrides.find(
      (o) => o.personnelId === person.id && Number(o.year) === Number(targetYear)
    );

    if (overrideRec && Array.isArray(overrideRec.adjustments)) {
      for (const adj of overrideRec.adjustments) {
        if (!adj.itemId) continue;
        if (!itemEntriesMap.has(adj.itemId)) {
          itemEntriesMap.set(adj.itemId, {
            itemId: adj.itemId,
            baseQty: 0,
            sources: ["Bổ sung ngoài gói"],
            deltaQty: 0,
            finalQty: 0,
            isOverridden: false,
            overrideReason: ""
          });
        }
        const agg = itemEntriesMap.get(adj.itemId);
        const targetQty = Math.max(0, Number(adj.finalQty) || 0);
        agg.deltaQty = targetQty - agg.baseQty;
        agg.finalQty = targetQty;
        agg.isOverridden = true;
        agg.overrideReason = adj.reason || "Điều chỉnh thủ công";
      }
    }

    const asOfDate = `${targetYear}-12-31`;
    const lines = [];
    let totalQty = 0;
    let totalEstimatedCost = 0;
    let hasOverrides = false;

    for (const agg of itemEntriesMap.values()) {
      if (!agg.isOverridden) {
        agg.finalQty = agg.baseQty;
      } else {
        hasOverrides = true;
      }
      const item = itemsMap.get(agg.itemId) || null;
      const priceObj = getPriceFn ? getPriceFn(agg.itemId, asOfDate) : null;
      const unitPrice = priceObj ? Number(priceObj.unitPrice) || 0 : 0;
      const lineTotal = agg.finalQty * unitPrice;

      totalQty += agg.finalQty;
      totalEstimatedCost += lineTotal;

      lines.push({
        itemId: agg.itemId,
        item,
        baseQty: agg.baseQty,
        deltaQty: agg.deltaQty,
        finalQty: agg.finalQty,
        isOverridden: agg.isOverridden,
        overrideReason: agg.overrideReason,
        sources: agg.sources,
        unitPrice,
        lineTotal
      });
    }

    lines.sort((a, b) => {
      const ca = a.item ? a.item.code : "";
      const cb = b.item ? b.item.code : "";
      return ca.localeCompare(cb, "vi");
    });

    return {
      person,
      targetYear: Number(targetYear),
      rankGroup: C.getRankGroup(person.rank),
      climateZone: resolvePersonnelClimateZone(person, unitMap),
      matchedPackages: activeEntries,
      allMatchedBaseCount: matchedBase.length,
      lines,
      totalQty,
      totalEstimatedCost,
      hasOverrides,
      overrideRecord: overrideRec || null
    };
  }

  global.QTRuleEngine = {
    resolvePersonnelClimateZone,
    matchesPackage,
    evaluatePersonnelEntitlement
  };
})(window);
