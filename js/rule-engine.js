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

  function normalizeVi(str) {
    return String(str == null ? "" : str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  function normalizeGroupRatio(val) {
    if (val === undefined || val === null || val === "") return 0;
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.min(100, Math.max(0, Math.round(n * 100) / 100));
  }

  function normalizeAllocationGroups(rawGroups, pkgItems) {
    if (!Array.isArray(rawGroups)) return [];
    const validItemIds = Array.isArray(pkgItems)
      ? new Set(pkgItems.map((x) => String(x && x.itemId ? x.itemId : "")).filter(Boolean))
      : null;

    const seenGroups = new Set();
    return rawGroups
      .filter((g) => g && typeof g === "object")
      .map((g, gIdx) => {
        let groupId = String(g.groupId || `GRP-${String(gIdx + 1).padStart(2, "0")}`).trim();
        while (seenGroups.has(groupId)) {
          groupId = `${groupId}_${gIdx + 1}`;
        }
        seenGroups.add(groupId);

        const seenOptions = new Set();
        const rawOptions = Array.isArray(g.options) ? g.options : [];
        const options = rawOptions
          .filter((o) => o && typeof o === "object")
          .map((o, oIdx) => {
            const suffix = String.fromCharCode(65 + (oIdx % 26));
            let optionId = String(o.optionId || `OPT-${suffix}`).trim();
            while (seenOptions.has(optionId)) {
              optionId = `${optionId}_${oIdx + 1}`;
            }
            seenOptions.add(optionId);

            const rawItemIds = Array.isArray(o.itemIds) ? o.itemIds : [];
            const itemSet = new Set();
            rawItemIds.forEach((id) => {
              const sid = String(id || "").trim();
              if (!sid) return;
              if (validItemIds && !validItemIds.has(sid)) return;
              itemSet.add(sid);
            });

            return {
              optionId,
              optionName: String(o.optionName || `Tổ hợp ${suffix}`).trim(),
              ratio: normalizeGroupRatio(o.ratio),
              itemIds: Array.from(itemSet)
            };
          });

        return {
          groupId,
          groupName: String(g.groupName || `Nhóm ràng buộc ${gIdx + 1}`).trim(),
          ruleType: "MUTUALLY_EXCLUSIVE",
          options
        };
      });
  }

  function getPackageGroupItemIndex(pkg) {
    const map = new Map();
    if (!pkg || !Array.isArray(pkg.allocationGroups)) return map;
    for (const grp of pkg.allocationGroups) {
      if (!grp || !Array.isArray(grp.options)) continue;
      for (const opt of grp.options) {
        if (!opt || !Array.isArray(opt.itemIds)) continue;
        for (const iid of opt.itemIds) {
          const sid = String(iid || "");
          if (sid && !map.has(sid)) {
            map.set(sid, { group: grp, option: opt });
          }
        }
      }
    }
    return map;
  }

  function validateAllocationGroups(pkg, itemsMap) {
    const errors = [];
    const warnings = [];
    const groupSummaries = [];
    const rawGroups = Array.isArray(pkg && pkg.allocationGroups) ? pkg.allocationGroups : [];
    const pkgItems = Array.isArray(pkg && pkg.items) ? pkg.items : [];
    const pkgItemMap = new Map();
    pkgItems.forEach((raw) => {
      const norm = normalizePackageLine(raw);
      if (norm) pkgItemMap.set(norm.itemId, norm);
    });

    const getItemLabel = (itemId) => {
      const it = itemsMap && itemsMap.get ? itemsMap.get(itemId) : null;
      return it ? `${it.name} (${it.code})` : itemId;
    };

    const crossGroupItemMap = new Map();

    rawGroups.forEach((grp, gIdx) => {
      const groupId = grp.groupId || `GRP-${gIdx + 1}`;
      const groupName = String(grp.groupName || `Nhóm ${gIdx + 1}`).trim();
      const options = Array.isArray(grp.options) ? grp.options : [];
      const itemToOpts = new Map();
      let sumRatio = 0;

      if (!groupName) {
        errors.push({
          type: "EMPTY_GROUP_NAME",
          groupId,
          message: `Nhóm thứ ${gIdx + 1} chưa có tên nhóm.`
        });
      }

      if (options.length < 2) {
        warnings.push({
          type: "FEW_OPTIONS",
          groupId,
          groupName,
          message: `Nhóm "${groupName}" hiện chỉ có ${options.length} tổ hợp. Nên có từ 2 tổ hợp trở lên để thể hiện loại trừ lẫn nhau.`
        });
      }

      options.forEach((opt, oIdx) => {
        const optName = String(opt.optionName || `Tổ hợp ${oIdx + 1}`).trim();
        const ratio = normalizeGroupRatio(opt.ratio);
        sumRatio = Math.round((sumRatio + ratio) * 100) / 100;
        const itemIds = Array.isArray(opt.itemIds) ? opt.itemIds : [];

        if (itemIds.length === 0) {
          warnings.push({
            type: "EMPTY_OPTION",
            groupId,
            groupName,
            optionId: opt.optionId,
            optionName: optName,
            message: `Tổ hợp "${optName}" trong nhóm "${groupName}" chưa chọn mặt hàng nào.`
          });
        }

        itemIds.forEach((iid) => {
          if (!itemToOpts.has(iid)) itemToOpts.set(iid, []);
          itemToOpts.get(iid).push(optName);

          const pkgLine = pkgItemMap.get(iid);
          if (pkgLine && pkgLine.entitlementRatio >= 100) {
            warnings.push({
              type: "ITEM_RATIO_100",
              groupId,
              groupName,
              itemId: iid,
              message: `Mặt hàng "${getItemLabel(iid)}" trong nhóm "${groupName}" đang có tỷ lệ 100% QS (không phải < 100%).`
            });
          }

          if (!crossGroupItemMap.has(iid)) crossGroupItemMap.set(iid, new Set());
          crossGroupItemMap.get(iid).add(groupName);
        });
      });

      const dupItems = [];
      for (const [iid, optNames] of itemToOpts.entries()) {
        if (optNames.length > 1) {
          dupItems.push({ itemId: iid, itemName: getItemLabel(iid), optionNames: optNames });
          errors.push({
            type: "DUPLICATE_ITEM_IN_GROUP",
            groupId,
            groupName,
            itemId: iid,
            itemName: getItemLabel(iid),
            optionNames: optNames,
            message: `Xung đột loại trừ trong "${groupName}": Mặt hàng "${getItemLabel(iid)}" bị gán trùng ở các tổ hợp (${optNames.join(", ")}).`
          });
        }
      }

      let ratioStatus = "EXACT_100";
      if (sumRatio < 100 - 1e-6) {
        ratioStatus = "UNDER_100";
        const rem = Math.round((100 - sumRatio) * 100) / 100;
        warnings.push({
          type: "RATIO_UNDER_100",
          groupId,
          groupName,
          sumRatio,
          message: `Nhóm "${groupName}" có tổng tỷ lệ ${sumRatio}% (< 100%): Sẽ cấp cho ${sumRatio}% quân số; ${rem}% quân số còn lại không nhận tổ hợp nào trong nhóm.`
        });
      } else if (sumRatio > 100 + 1e-6) {
        ratioStatus = "OVER_100";
        warnings.push({
          type: "RATIO_OVER_100",
          groupId,
          groupName,
          sumRatio,
          message: `Nhóm "${groupName}" có tổng tỷ lệ ${sumRatio}% (> 100%): Vượt tỷ lệ quân số cho phép. Nếu vẫn lưu, hệ thống sẽ chuẩn hóa trần theo 100% quân số khi phân bổ tự động.`
        });
      }

      groupSummaries.push({
        groupId,
        groupName,
        sumRatio,
        ratioStatus,
        dupItems
      });
    });

    for (const [iid, grpSet] of crossGroupItemMap.entries()) {
      if (grpSet.size > 1) {
        errors.push({
          type: "DUPLICATE_ITEM_ACROSS_GROUPS",
          itemId: iid,
          itemName: getItemLabel(iid),
          groups: Array.from(grpSet),
          message: `Mặt hàng "${getItemLabel(iid)}" đang nằm ở nhiều nhóm khác nhau (${Array.from(grpSet).join(", ")}). Mỗi mặt hàng chỉ nên thuộc 1 nhóm ràng buộc.`
        });
      }
    }

    return {
      valid: errors.length === 0,
      hasErrors: errors.length > 0,
      hasWarnings: warnings.length > 0,
      errors,
      warnings,
      groupSummaries
    };
  }

  function allocateGroupOptionsForCohort(matchedPeople, pkg, group, targetYear) {
    const N = Array.isArray(matchedPeople) ? matchedPeople.length : 0;
    const options = Array.isArray(group && group.options) ? group.options : [];
    const personOptionMap = new Map();
    const countsByOptionId = {};
    options.forEach((o) => { countsByOptionId[o.optionId] = 0; });

    if (N === 0 || options.length === 0) {
      return { personOptionMap, countsByOptionId, totalMatched: N };
    }

    const rawRatios = options.map((o) => normalizeGroupRatio(o.ratio));
    const sumRatio = rawRatios.reduce((s, r) => s + r, 0);

    if (sumRatio <= 0) {
      matchedPeople.forEach((p) => personOptionMap.set(p.id, null));
      return { personOptionMap, countsByOptionId, totalMatched: N };
    }

    // Cap at 100% if user intentionally saved >100%
    const effectiveRatios = sumRatio > 100
      ? rawRatios.map((r) => (r * 100) / sumRatio)
      : rawRatios;
    const effectiveSum = sumRatio >= 100 ? 100 : sumRatio;
    const targetTotal = Math.min(N, Math.max(0, Math.round((N * effectiveSum) / 100)));

    // Hamilton / Largest-Remainder apportionment for exact integer cohort counts
    const quotas = effectiveRatios.map((r, idx) => {
      const exact = (N * r) / 100;
      const base = Math.floor(exact + 1e-9);
      return { idx, base, rem: exact - base };
    });

    let assignedSum = quotas.reduce((s, q) => s + q.base, 0);
    if (assignedSum < targetTotal) {
      const byRemDesc = quotas.slice().sort((a, b) => (b.rem !== a.rem ? b.rem - a.rem : a.idx - b.idx));
      let ptr = 0;
      while (assignedSum < targetTotal && byRemDesc.length > 0) {
        byRemDesc[ptr % byRemDesc.length].base++;
        assignedSum++;
        ptr++;
      }
    } else if (assignedSum > targetTotal) {
      const byRemAsc = quotas.slice().sort((a, b) => (a.rem !== b.rem ? a.rem - b.rem : b.idx - a.idx));
      for (const q of byRemAsc) {
        while (assignedSum > targetTotal && q.base > 0) {
          q.base--;
          assignedSum--;
        }
      }
    }

    // Deterministic pseudo-random ranking across matched cohort
    const ranked = matchedPeople
      .map((p) => ({
        person: p,
        score: hashUnitFloat(`${targetYear}|${pkg.id}|GRP|${group.groupId}|${p.id}`)
      }))
      .sort((a, b) => (a.score !== b.score ? a.score - b.score : String(a.person.id).localeCompare(String(b.person.id))));

    let cursor = 0;
    quotas.forEach((q) => {
      const opt = options[q.idx];
      countsByOptionId[opt.optionId] = q.base;
      for (let k = 0; k < q.base && cursor < ranked.length; k++) {
        personOptionMap.set(ranked[cursor].person.id, opt.optionId);
        cursor++;
      }
    });
    while (cursor < ranked.length) {
      personOptionMap.set(ranked[cursor].person.id, null);
      cursor++;
    }

    return { personOptionMap, countsByOptionId, totalMatched: N };
  }

  function buildCohortAllocation(personnelList, targetYear, context) {
    const { packages, unitMap, includeDischarged } = context || {};
    const yr = Number(targetYear);
    const yearPackages = (packages || []).filter((p) => Number(p.year) === yr && p.isActive !== false);
    const pool = (personnelList || []).filter((p) => includeDischarged || p.status !== "Ra quân/Xuất ngũ");

    // 1. Collect cohort per active package for allocationGroups AND per-item standalone buckets
    const pkgPeopleMap = new Map();
    const pkgGroupItemSets = new Map();
    yearPackages.forEach((pkg) => {
      pkgGroupItemSets.set(pkg.id, new Set(getPackageGroupItemIndex(pkg).keys()));
    });

    const buckets = new Map();
    for (const person of pool) {
      const { activeEntries } = getActivePackagesForPerson(person, yr, yearPackages, unitMap);
      for (const { pkg } of activeEntries) {
        if (!pkgPeopleMap.has(pkg.id)) pkgPeopleMap.set(pkg.id, { pkg, people: [] });
        pkgPeopleMap.get(pkg.id).people.push(person);

        const groupedItems = pkgGroupItemSets.get(pkg.id) || new Set();
        for (const rawLine of (pkg.items || [])) {
          const norm = normalizePackageLine(rawLine);
          if (!norm || norm.quantity <= 0) continue;
          if (groupedItems.has(norm.itemId)) continue; // Handled by mutually-exclusive group allocation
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
    const groupAllocations = new Map();

    // 2. Allocate mutually-exclusive option groups
    for (const { pkg, people } of pkgPeopleMap.values()) {
      const groups = Array.isArray(pkg.allocationGroups) ? pkg.allocationGroups : [];
      for (const group of groups) {
        const res = allocateGroupOptionsForCohort(people, pkg, group, yr);
        for (const p of people) {
          const optId = res.personOptionMap.has(p.id) ? res.personOptionMap.get(p.id) : null;
          groupAllocations.set(`${pkg.id}__${group.groupId}__${p.id}`, {
            autoOptionId: optId,
            totalMatched: res.totalMatched,
            countsByOptionId: res.countsByOptionId
          });
        }
      }
    }

    // 3. Allocate standalone <100% / fractional items (unchanged legacy behavior)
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

    allocationMap._groupAllocations = groupAllocations;
    return allocationMap;
  }

  function resolvePersonGroupSelections(person, pkg, yr, allocationMap, overrideRec, includeDischarged) {
    const groups = Array.isArray(pkg && pkg.allocationGroups) ? pkg.allocationGroups : [];
    const results = [];
    const manualSelections = (overrideRec && Array.isArray(overrideRec.groupSelections))
      ? overrideRec.groupSelections
      : [];
    const groupAllocMap = allocationMap && allocationMap._groupAllocations ? allocationMap._groupAllocations : null;

    for (const grp of groups) {
      const options = Array.isArray(grp.options) ? grp.options : [];
      const gKey = `${pkg.id}__${grp.groupId}__${person.id}`;
      let autoOptionId = null;
      if (groupAllocMap && groupAllocMap.has(gKey)) {
        autoOptionId = groupAllocMap.get(gKey).autoOptionId;
      } else if (person.status !== "Ra quân/Xuất ngũ" || includeDischarged) {
        // Fallback deterministic selection when called without cohort allocationMap
        const sumRatio = options.reduce((s, o) => s + normalizeGroupRatio(o.ratio), 0);
        if (sumRatio > 0) {
          const score = hashUnitFloat(`${yr}|${pkg.id}|GRP|${grp.groupId}|${person.id}`) * 100;
          const scale = sumRatio > 100 ? (100 / sumRatio) : 1;
          let acc = 0;
          for (const opt of options) {
            acc += normalizeGroupRatio(opt.ratio) * scale;
            if (score < acc) {
              autoOptionId = opt.optionId;
              break;
            }
          }
        }
      }

      const manual = manualSelections.find(
        (s) => s && s.groupId === grp.groupId && (!s.pkgId || s.pkgId === pkg.id)
      );
      const isManual = Boolean(manual);
      let selectedOptionId = autoOptionId;
      if (isManual) {
        const rawSel = manual.selectedOptionId;
        if (!rawSel || rawSel === "NONE") {
          selectedOptionId = null;
        } else if (options.some((o) => o.optionId === rawSel)) {
          selectedOptionId = rawSel;
        } else {
          selectedOptionId = null;
        }
      }

      if (person.status === "Ra quân/Xuất ngũ" && !includeDischarged && !isManual) {
        selectedOptionId = null;
      }

      const selectedOption = selectedOptionId ? options.find((o) => o.optionId === selectedOptionId) || null : null;
      results.push({
        pkgId: pkg.id,
        pkgCode: pkg.code,
        pkgName: pkg.name,
        groupId: grp.groupId,
        groupName: grp.groupName,
        ruleType: grp.ruleType || "MUTUALLY_EXCLUSIVE",
        autoOptionId,
        selectedOptionId: selectedOption ? selectedOption.optionId : null,
        selectedOptionName: selectedOption ? selectedOption.optionName : "Không nhận nhóm",
        isManual,
        reason: manual ? (manual.reason || "") : "",
        options: options.map((o) => ({
          optionId: o.optionId,
          optionName: o.optionName,
          ratio: normalizeGroupRatio(o.ratio),
          itemIds: Array.isArray(o.itemIds) ? [...o.itemIds] : []
        }))
      });
    }
    return results;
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

    const overrideRec = overrides.find(
      (o) => o.personnelId === person.id && Number(o.year) === yr
    );

    // Aggregate base rule quantities by itemId
    const itemEntriesMap = new Map();
    const percentageSkipped = [];
    const groupAllocations = [];

    for (const { pkg } of activeEntries) {
      const pkgGroupItemIndex = getPackageGroupItemIndex(pkg);
      const resolvedGroups = resolvePersonGroupSelections(
        person,
        pkg,
        yr,
        allocationMap,
        overrideRec,
        Boolean(context.includeDischarged)
      );
      const resolvedGroupById = new Map();
      resolvedGroups.forEach((rg) => {
        groupAllocations.push(rg);
        resolvedGroupById.set(rg.groupId, rg);
      });

      for (const rawLine of (pkg.items || [])) {
        const norm = normalizePackageLine(rawLine);
        if (!norm || norm.quantity <= 0) continue;
        const rawQty = norm.quantity;
        let ratio = norm.entitlementRatio;
        let qty = rawQty;
        let sourceLabel = ratio < 100
          ? `${pkg.name} (+${rawQty} · ${ratio}% QS)`
          : `${pkg.name} (+${rawQty})`;
        let groupMeta = null;

        const grpMembership = pkgGroupItemIndex.get(norm.itemId);
        if (grpMembership) {
          const { group, option: ownerOption } = grpMembership;
          const rg = resolvedGroupById.get(group.groupId);
          const chosenOptId = rg ? rg.selectedOptionId : null;
          const isChosen = Boolean(chosenOptId && chosenOptId === ownerOption.optionId);
          ratio = normalizeGroupRatio(ownerOption.ratio) || ratio;
          groupMeta = {
            pkgId: pkg.id,
            groupId: group.groupId,
            groupName: group.groupName,
            optionId: ownerOption.optionId,
            optionName: ownerOption.optionName,
            selectedOptionId: chosenOptId,
            selectedOptionName: rg ? rg.selectedOptionName : "Không nhận nhóm"
          };

          if (person.status === "Ra quân/Xuất ngũ" && !context.includeDischarged && !(rg && rg.isManual)) {
            qty = 0;
          } else if (isChosen) {
            if (isFractionalQty(rawQty)) {
              const baseInt = Math.floor(rawQty + 1e-9);
              const frac = Math.max(0, rawQty - baseInt);
              const subScore = hashUnitFloat(`${yr}|${pkg.id}|${norm.itemId}|${person.id}|frac`);
              qty = baseInt + (subScore < frac ? 1 : 0);
            } else {
              qty = rawQty;
            }
            sourceLabel = `${pkg.name} (+${qty} · ${group.groupName}: ${ownerOption.optionName}${rg && rg.isManual ? " [Chọn tay]" : ""})`;
          } else {
            qty = 0;
            sourceLabel = `${pkg.name} (0 · Loại trừ theo ${group.groupName}: nhận ${rg ? rg.selectedOptionName : "Không nhận"})`;
          }

          if (qty === 0) {
            const itemObj = itemsMap ? itemsMap.get(norm.itemId) : null;
            percentageSkipped.push({
              itemId: norm.itemId,
              itemName: itemObj ? itemObj.name : norm.itemId,
              pkgName: pkg.name,
              pct: ratio,
              normQty: rawQty,
              groupId: group.groupId,
              groupName: group.groupName,
              optionName: ownerOption.optionName,
              selectedOptionName: rg ? rg.selectedOptionName : "Không nhận nhóm"
            });
          }
        } else if (ratio < 100 || isFractionalQty(rawQty)) {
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
            groupMeta: null,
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
        if (groupMeta && !agg.groupMeta) agg.groupMeta = groupMeta;
      }
    }

    // Apply manual per-personnel overrides
    if (overrideRec && Array.isArray(overrideRec.adjustments)) {
      for (const adj of overrideRec.adjustments) {
        if (!adj.itemId) continue;
        if (!itemEntriesMap.has(adj.itemId)) {
          itemEntriesMap.set(adj.itemId, {
            itemId: adj.itemId,
            baseQty: 0,
            ratios: [100],
            sources: ["Bổ sung ngoài gói"],
            groupMeta: null,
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
    let hasOverrides = Boolean(
      overrideRec && (
        (Array.isArray(overrideRec.adjustments) && overrideRec.adjustments.length > 0) ||
        (Array.isArray(overrideRec.groupSelections) && overrideRec.groupSelections.length > 0)
      )
    );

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
        groupId: agg.groupMeta ? agg.groupMeta.groupId : null,
        groupName: agg.groupMeta ? agg.groupMeta.groupName : null,
        optionId: agg.groupMeta ? agg.groupMeta.optionId : null,
        optionName: agg.groupMeta ? agg.groupMeta.optionName : null,
        selectedOptionId: agg.groupMeta ? agg.groupMeta.selectedOptionId : null,
        selectedOptionName: agg.groupMeta ? agg.groupMeta.selectedOptionName : null,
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
      groupAllocations,
      totalQty,
      totalEstimatedCost,
      hasOverrides,
      overrideRecord: overrideRec || null
    };
  }

  global.QTRuleEngine = {
    normalizeVi,
    resolvePersonnelClimateZone,
    matchesPackage,
    normalizeRatio,
    normalizeGroupRatio,
    normalizePackageLine,
    normalizeAllocationGroups,
    getPackageGroupItemIndex,
    validateAllocationGroups,
    allocateGroupOptionsForCohort,
    buildCohortAllocation,
    evaluatePersonnelEntitlement
  };
})(window);
