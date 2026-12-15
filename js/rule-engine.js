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

  function hashUnitFloat(str) {
    // Deterministic FNV-1a hash normalized to [0, 1) for reproducible cohort selection
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 1000000) / 1000000;
  }

  function normalizeQty(val) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 10000) / 10000;
  }

  function normalizeRatio(val) {
    if (val === undefined || val === null || val === "") return 100;
    const n = Number(val);
    if (!Number.isFinite(n)) return 100;
    return Math.min(100, Math.max(1, Math.round(n * 100) / 100));
  }

  function normalizePackageLine(line) {
    if (!line || !line.itemId) return null;
    const hasExplicitRatio =
      line.entitlementRatio !== undefined &&
      line.entitlementRatio !== null &&
      line.entitlementRatio !== "";
    let quantity = normalizeQty(line.quantity);
    let entitlementRatio = 100;
    if (hasExplicitRatio) {
      entitlementRatio = normalizeRatio(line.entitlementRatio);
    } else if (quantity > 0 && quantity < 1) {
      entitlementRatio = Math.min(100, Math.max(1, Math.round(quantity * 100)));
      quantity = 1;
    }
    return {
      itemId: String(line.itemId),
      quantity,
      entitlementRatio,
      note: String(line.note || "").trim()
    };
  }

  function isFractionalQty(qty) {
    return Math.abs(qty - Math.round(qty)) > 1e-6;
  }

  function getActivePackagesForPerson(person, targetYear, yearPackages, unitMap) {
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

    const byPriority = (a, b) => (Number(b.pkg.priority) || 0) - (Number(a.pkg.priority) || 0);
    matchedBase.sort(byPriority);
    matchedSupplements.sort(byPriority);

    const selectedBase = matchedBase.length > 0 ? [matchedBase[0]] : [];
    return {
      matchedBase,
      matchedSupplements,
      activeEntries: [...selectedBase, ...matchedSupplements]
    };
  }

  function buildCohortAllocation(personnelList, targetYear, context) {
    const { packages, unitMap, includeDischarged } = context || {};
    const yr = Number(targetYear);
    const yearPackages = (packages || []).filter((p) => Number(p.year) === yr && p.isActive !== false);
    const pool = (personnelList || []).filter((p) => includeDischarged || p.status !== "Ra quân/Xuất ngũ");

    // Group eligible active personnel per (pkg.id, itemId) for lines with ratio < 100% or fractional quantities
    const buckets = new Map();
    for (const person of pool) {
      const { activeEntries } = getActivePackagesForPerson(person, yr, yearPackages, unitMap);
      for (const { pkg } of activeEntries) {
        for (const rawLine of (pkg.items || [])) {
          const norm = normalizePackageLine(rawLine);
          if (!norm || norm.quantity <= 0) continue;
          if (norm.entitlementRatio >= 100 && !isFractionalQty(norm.quantity)) continue;
          const bKey = `${pkg.id}__${norm.itemId}`;
          if (!buckets.has(bKey)) {
            buckets.set(bKey, { pkg, norm, people: [] });
          }
          buckets.get(bKey).people.push(person);
        }
      }
    }

    const allocationMap = new Map();
    for (const { pkg, norm, people } of buckets.values()) {
      const totalMatched = people.length;
      const qty = norm.quantity;
      const ratio = norm.entitlementRatio;
      const cohortSize = ratio >= 100
        ? totalMatched
        : Math.min(totalMatched, Math.max(1, Math.ceil(Math.round(((totalMatched * ratio) / 100) * 1e9) / 1e9)));
      const targetTotal = Math.ceil(Math.round(((totalMatched * qty * ratio) / 100) * 1e9) / 1e9);
      const baseEach = Math.floor(targetTotal / cohortSize);
      const extraCount = targetTotal - cohortSize * baseEach;
      const selectedCount = targetTotal > 0
        ? Math.min(cohortSize, baseEach > 0 ? cohortSize : extraCount)
        : 0;

      // Deterministic pseudo-random sort across matched personnel ("quân số bất kỳ")
      const ranked = people
        .map((p) => ({
          person: p,
          score: hashUnitFloat(`${yr}|${pkg.id}|${norm.itemId}|${p.id}`)
        }))
        .sort((a, b) => (a.score !== b.score ? a.score - b.score : String(a.person.id).localeCompare(String(b.person.id))));

      ranked.forEach((entry, idx) => {
        let allocatedQty = 0;
        if (idx < cohortSize) {
          allocatedQty = baseEach + (idx < extraCount ? 1 : 0);
        }
        allocationMap.set(`${pkg.id}__${norm.itemId}__${entry.person.id}`, {
          allocatedQty,
          selected: allocatedQty > 0,
          quantity: qty,
          entitlementRatio: ratio,
          totalMatched,
          cohortSize,
          selectedCount,
          targetTotal
        });
      });
    }

    return allocationMap;
  }

  function evaluatePersonnelEntitlement(person, targetYear, context) {
    const { packages, overrides, itemsMap, unitMap, getPriceFn } = context;

    const yr = Number(targetYear);
    const yearPackages = packages.filter((p) => Number(p.year) === yr && p.isActive !== false);
    const { matchedBase, activeEntries } = getActivePackagesForPerson(person, yr, yearPackages, unitMap);

    let allocationMap = context.allocationMap || null;
    if (!allocationMap && Array.isArray(context.personnelPool)) {
      allocationMap = buildCohortAllocation(context.personnelPool, yr, context);
    }

    // Aggregate base rule quantities by itemId
    const itemEntriesMap = new Map();
    const percentageSkipped = [];
    for (const { pkg } of activeEntries) {
      for (const rawLine of (pkg.items || [])) {
        const norm = normalizePackageLine(rawLine);
        if (!norm || norm.quantity <= 0) continue;
        const rawQty = norm.quantity;
        const ratio = norm.entitlementRatio;
        let qty = rawQty;
        let sourceLabel = ratio < 100
          ? `${pkg.name} (+${rawQty} · ${ratio}% QS)`
          : `${pkg.name} (+${rawQty})`;

        if (ratio < 100 || isFractionalQty(rawQty)) {
          if (person.status === "Ra quân/Xuất ngũ" && !context.includeDischarged) {
            qty = ratio < 100 ? 0 : Math.floor(rawQty + 1e-9);
          } else if (allocationMap) {
            const alloc = allocationMap.get(`${pkg.id}__${norm.itemId}__${person.id}`);
            if (alloc) {
              qty = alloc.allocatedQty;
              if (ratio < 100) {
                sourceLabel = alloc.selected
                  ? `${pkg.name} (+${qty} · Tỷ lệ ${ratio}% QS [${alloc.selectedCount}/${alloc.totalMatched} QN])`
                  : `${pkg.name} (0 · Áp dụng theo tỷ lệ ${ratio}% quân số đơn vị)`;
              } else {
                sourceLabel = `${pkg.name} (+${qty} · Định mức ${rawQty}/năm [${alloc.targetTotal} ĐV/${alloc.totalMatched} QN])`;
              }
            } else {
              qty = ratio < 100 ? 0 : Math.floor(rawQty + 1e-9);
            }
          } else if (ratio < 100) {
            const hScore = hashUnitFloat(`${yr}|${pkg.id}|${norm.itemId}|${person.id}`);
            const selected = hScore < (ratio / 100);
            if (!selected) {
              qty = 0;
            } else if (isFractionalQty(rawQty)) {
              const baseInt = Math.floor(rawQty + 1e-9);
              const frac = Math.max(0, rawQty - baseInt);
              const subScore = hashUnitFloat(`${yr}|${pkg.id}|${norm.itemId}|${person.id}|frac`);
              qty = baseInt + (subScore < frac ? 1 : 0);
            } else {
              qty = rawQty;
            }
            sourceLabel = qty > 0
              ? `${pkg.name} (+${qty} · Áp dụng ${ratio}% QS)`
              : `${pkg.name} (0 · Áp dụng theo tỷ lệ ${ratio}% quân số đơn vị)`;
          } else {
            const baseInt = Math.floor(rawQty + 1e-9);
            const frac = Math.max(0, rawQty - baseInt);
            const selected = hashUnitFloat(`${yr}|${pkg.id}|${norm.itemId}|${person.id}`) < frac;
            qty = baseInt + (selected ? 1 : 0);
            sourceLabel = `${pkg.name} (+${qty} · ${Math.round(rawQty * 100)}% QS)`;
          }

          if (qty === 0) {
            const itemObj = itemsMap ? itemsMap.get(norm.itemId) : null;
            percentageSkipped.push({
              itemId: norm.itemId,
              itemName: itemObj ? itemObj.name : norm.itemId,
              pkgName: pkg.name,
              pct: ratio,
              normQty: rawQty
            });
          }
        }

        if (!itemEntriesMap.has(norm.itemId)) {
          itemEntriesMap.set(norm.itemId, {
            itemId: norm.itemId,
            baseQty: 0,
            ratios: [],
            sources: [],
            deltaQty: 0,
            finalQty: 0,
            isOverridden: false,
            overrideReason: ""
          });
        }
        const agg = itemEntriesMap.get(norm.itemId);
        agg.baseQty = normalizeQty(agg.baseQty + qty);
        if (!agg.ratios.includes(ratio)) agg.ratios.push(ratio);
        agg.sources.push(sourceLabel);
      }
    }

    // Apply manual per-personnel overrides
    const overrideRec = overrides.find(
      (o) => o.personnelId === person.id && Number(o.year) === yr
    );

    if (overrideRec && Array.isArray(overrideRec.adjustments)) {
      for (const adj of overrideRec.adjustments) {
        if (!adj.itemId) continue;
        if (!itemEntriesMap.has(adj.itemId)) {
          itemEntriesMap.set(adj.itemId, {
            itemId: adj.itemId,
            baseQty: 0,
            ratios: [100],
            sources: ["Bổ sung ngoài gói"],
            deltaQty: 0,
            finalQty: 0,
            isOverridden: false,
            overrideReason: ""
          });
        }
        const agg = itemEntriesMap.get(adj.itemId);
        const targetQty = Math.max(0, normalizeQty(adj.finalQty));
        agg.deltaQty = Math.round((targetQty - agg.baseQty) * 10000) / 10000;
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
      if (agg.finalQty <= 0 && !agg.isOverridden) {
        continue;
      }
      const item = itemsMap.get(agg.itemId) || null;
      const priceObj = getPriceFn ? getPriceFn(agg.itemId, asOfDate) : null;
      const unitPrice = priceObj ? Number(priceObj.unitPrice) || 0 : 0;
      const lineTotal = Math.round(agg.finalQty * unitPrice * 100) / 100;

      totalQty = Math.round((totalQty + agg.finalQty) * 10000) / 10000;
      totalEstimatedCost = Math.round((totalEstimatedCost + lineTotal) * 100) / 100;

      lines.push({
        itemId: agg.itemId,
        item,
        baseQty: agg.baseQty,
        deltaQty: agg.deltaQty,
        finalQty: agg.finalQty,
        entitlementRatio: agg.ratios && agg.ratios.length ? agg.ratios[0] : 100,
        ratios: agg.ratios && agg.ratios.length ? agg.ratios : [100],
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
      targetYear: yr,
      rankGroup: C.getRankGroup(person.rank),
      climateZone: resolvePersonnelClimateZone(person, unitMap),
      matchedPackages: activeEntries,
      allMatchedBaseCount: matchedBase.length,
      lines,
      percentageSkipped,
      totalQty,
      totalEstimatedCost,
      hasOverrides,
      overrideRecord: overrideRec || null
    };
  }

  global.QTRuleEngine = {
    resolvePersonnelClimateZone,
    matchesPackage,
    normalizeRatio,
    normalizePackageLine,
    buildCohortAllocation,
    evaluatePersonnelEntitlement
  };
})(window);
