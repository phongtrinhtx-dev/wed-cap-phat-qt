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

    // Group eligible active personnel per (pkg.id, itemId) for lines with fractional quantities
    const buckets = new Map();
    for (const person of pool) {
      const { activeEntries } = getActivePackagesForPerson(person, yr, yearPackages, unitMap);
      for (const { pkg } of activeEntries) {
        for (const line of (pkg.items || [])) {
          if (!line.itemId) continue;
          const rawQty = normalizeQty(line.quantity);
          if (!isFractionalQty(rawQty)) continue;
          const bKey = `${pkg.id}__${line.itemId}`;
          if (!buckets.has(bKey)) {
            buckets.set(bKey, { pkg, line, rawQty, people: [] });
          }
          buckets.get(bKey).people.push(person);
        }
      }
    }

    const allocationMap = new Map();
    for (const { pkg, line, rawQty, people } of buckets.values()) {
      const baseInt = Math.floor(rawQty + 1e-9);
      const frac = Math.max(0, rawQty - baseInt);
      const totalMatched = people.length;
      const extraCount = Math.min(totalMatched, Math.round(totalMatched * frac));
      const pct = Math.round(rawQty * 100);
      const fracPct = Math.round(frac * 100);

      // Deterministic pseudo-random sort across matched personnel ("quân số bất kỳ")
      const ranked = people
        .map((p) => ({
          person: p,
          score: hashUnitFloat(`${yr}|${pkg.id}|${line.itemId}|${p.id}`)
        }))
        .sort((a, b) => (a.score !== b.score ? a.score - b.score : String(a.person.id).localeCompare(String(b.person.id))));

      ranked.forEach((entry, idx) => {
        const selected = idx < extraCount;
        const allocatedQty = baseInt + (selected ? 1 : 0);
        allocationMap.set(`${pkg.id}__${line.itemId}__${entry.person.id}`, {
          allocatedQty,
          baseInt,
          selected,
          rawQty,
          pct,
          fracPct,
          totalMatched,
          selectedCount: extraCount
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
      for (const line of (pkg.items || [])) {
        if (!line.itemId) continue;
        const rawQty = normalizeQty(line.quantity);
        let qty = rawQty;
        let sourceLabel = `${pkg.name} (+${rawQty})`;

        if (isFractionalQty(rawQty)) {
          const baseInt = Math.floor(rawQty + 1e-9);
          const frac = Math.max(0, rawQty - baseInt);
          const pct = Math.round(rawQty * 100);
          if (person.status === "Ra quân/Xuất ngũ" && !context.includeDischarged) {
            qty = baseInt;
          } else if (allocationMap) {
            const alloc = allocationMap.get(`${pkg.id}__${line.itemId}__${person.id}`);
            if (alloc) {
              qty = alloc.allocatedQty;
              sourceLabel = alloc.selected
                ? `${pkg.name} (+${qty} · ${pct}% QS [${alloc.selectedCount}/${alloc.totalMatched}])`
                : `${pkg.name} (+${qty} · ${pct}% QS [chưa phân bổ])`;
            } else {
              qty = baseInt;
            }
          } else {
            const selected = hashUnitFloat(`${yr}|${pkg.id}|${line.itemId}|${person.id}`) < frac;
            qty = baseInt + (selected ? 1 : 0);
            sourceLabel = `${pkg.name} (+${qty} · ${pct}% QS)`;
          }

          if (qty === 0) {
            const itemObj = itemsMap ? itemsMap.get(line.itemId) : null;
            percentageSkipped.push({
              itemId: line.itemId,
              itemName: itemObj ? itemObj.name : line.itemId,
              pkgName: pkg.name,
              pct
            });
          }
        }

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
      if (agg.finalQty <= 0 && !agg.isOverridden) {
        continue;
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
    buildCohortAllocation,
    evaluatePersonnelEntitlement
  };
})(window);
