import {
  aliasesByCompanyId,
  allValidOffersCache,
  benchmarkCountByNormName,
  cityMatchesRegion,
  companyById,
  companyByNorm,
  companyMasterRows,
  computePayStats,
  employerEnrichment,
  employerPositionsSeed,
  expandRegionTerms,
  extractParentBrandNames,
  fmtPayRange,
  getEnrichmentForCompany,
  getParentInfo,
  isSoeOwnership,
  normalizeCompanyName,
  normalizeOwnershipLabel,
  normalizeRegionShortName,
  offerCountByCompanyId,
  offerCountByNormName,
  parsePayBounds,
  safeJsonParse,
  seedEmployerByNorm,
  webBenchmarks,
} from './db.mjs';
import { getOpenJobsForEmployer } from './jobs.mjs';
import { resolveEntityLogo } from './logos.mjs';

const compactPayRangeByNorm = new Map();
{
  const boundsByNorm = new Map();
  const pushBounds = (nm, lo, hi) => {
    const n = normalizeCompanyName(nm);
    if (!n || !Number.isFinite(lo) || !Number.isFinite(hi)) return;
    const prev = boundsByNorm.get(n);
    if (!prev) boundsByNorm.set(n, [lo, hi]);
    else {
      if (lo < prev[0]) prev[0] = lo;
      if (hi > prev[1]) prev[1] = hi;
    }
  };
  for (const b of webBenchmarks) {
    if (b.low_wan != null && b.high_wan != null) {
      pushBounds(b.company, Number(b.low_wan), Number(b.high_wan));
      for (const a of b.aliases || []) pushBounds(a, Number(b.low_wan), Number(b.high_wan));
    }
  }
  for (const [n, [lo, hi]] of boundsByNorm.entries()) {
    compactPayRangeByNorm.set(n, fmtPayRange(lo, hi));
  }
}

function getCompactPayRangeForName(name, canonicalName = '') {
  const n1 = normalizeCompanyName(name);
  if (n1 && compactPayRangeByNorm.has(n1)) return compactPayRangeByNorm.get(n1);
  const n2 = normalizeCompanyName(canonicalName);
  if (n2 && compactPayRangeByNorm.has(n2)) return compactPayRangeByNorm.get(n2);
  return '';
}

function seedPaySummary(emp) {
  const ug = [];
  const ms = [];
  const phd = [];
  const bases = new Set();
  for (const pos of emp.positions || []) {
    for (const b of pos.bases || []) bases.add(b);
    const u = parsePayBounds(pos.ug_pay);
    if (u) ug.push(...u);
    const m = parsePayBounds(pos.ms_pay);
    if (m) ms.push(...m);
    const p = parsePayBounds(pos.phd_pay);
    if (p) phd.push(...p);
  }
  return {
    ug_range: ug.length ? fmtPayRange(Math.min(...ug), Math.max(...ug)) : '',
    ms_range: ms.length ? fmtPayRange(Math.min(...ms), Math.max(...ms)) : '',
    phd_range: phd.length ? fmtPayRange(Math.min(...phd), Math.max(...phd)) : '',
    bases: Array.from(bases).slice(0, 8),
    track_count: (emp.positions || []).length,
  };
}

export function getEmployersCatalog() {
  const industryCounts = new Map();
  const ownershipCounts = new Map();

  const flagship = employerPositionsSeed.map((emp) => {
    const norm = normalizeCompanyName(emp.company);
    const master = companyByNorm.get(norm) || null;
    const summary = seedPaySummary(emp);
    const isSubEntity = /od|外包|海思/i.test(emp.company);
    const offerCount = isSubEntity
      ? offerCountByNormName.get(norm) || 0
      : (master ? offerCountByCompanyId.get(master.id) || 0 : 0) ||
        offerCountByNormName.get(norm) ||
        0;
    const benchmarkCount = benchmarkCountByNormName.get(norm) || 0;

    industryCounts.set(emp.industry, (industryCounts.get(emp.industry) || 0) + 1);
    ownershipCounts.set(emp.ownership, (ownershipCounts.get(emp.ownership) || 0) + 1);

    const parentInfo = getParentInfo(master);
    const logoInfo = resolveEntityLogo({
      name: emp.company,
      officialSite: master?.official_site || '',
      parentCompany: parentInfo.parent_company,
      parentOfficialSite: parentInfo.parent_official_site,
    });

    return {
      company: emp.company,
      aliases: emp.aliases || [],
      ownership: emp.ownership,
      industry: emp.industry,
      hq_city: emp.hq_city,
      campus_note: emp.campus_note,
      official_site: master?.official_site || '',
      ...logoInfo,
      master_id: master?.id || null,
      offer_count: offerCount,
      benchmark_count: benchmarkCount,
      ...summary,
    };
  });

  // Directory facets from all 4,001 company_master rows
  const dirOwnership = new Map();
  const dirIndustry = new Map();
  const dirSource = new Map();
  const dirCity = new Map();
  let withSite = 0;

  for (const row of companyMasterRows) {
    if (row.official_site && row.official_site.trim()) withSite++;
    const ow = row.ownership || '待补充';
    dirOwnership.set(ow, (dirOwnership.get(ow) || 0) + 1);
    if (row.industry) {
      dirIndustry.set(row.industry, (dirIndustry.get(row.industry) || 0) + 1);
    }
    if (row.source) {
      dirSource.set(row.source, (dirSource.get(row.source) || 0) + 1);
    }
    if (row.hq_city) {
      const cleanCity = row.hq_city.replace(/[省市]|自治区|维吾尔|壮族|回族/g, '');
      if (cleanCity) dirCity.set(cleanCity, (dirCity.get(cleanCity) || 0) + 1);
    }
  }

  const toSorted = (m, limit = 30) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([value, count]) => ({ value, count }));

  return {
    total_master: companyMasterRows.length,
    total_with_site: withSite,
    total_flagship: flagship.length,
    total_position_tracks: flagship.reduce((a, b) => a + b.track_count, 0),
    flagship_industries: toSorted(industryCounts, 30),
    flagship_ownerships: toSorted(ownershipCounts, 20),
    flagship,
    directory_facets: {
      ownerships: toSorted(dirOwnership, 15),
      industries: toSorted(dirIndustry, 20),
      sources: toSorted(dirSource, 15),
      cities: toSorted(dirCity, 24),
    },
  };
}

export function suggestEmployers(query, limit = 12) {
  const q = String(query || '').trim();
  const qLower = q.toLowerCase();
  const qNorm = normalizeCompanyName(q);
  if (!q) {
    // Return top flagship employers by offer_count + track_count
    return employerPositionsSeed
      .slice(0, limit)
      .map((emp) => {
        const norm = normalizeCompanyName(emp.company);
        const master = companyByNorm.get(norm);
        const parentInfo = getParentInfo(master);
        const logoInfo = resolveEntityLogo({
          name: emp.company,
          officialSite: master?.official_site || '',
          parentCompany: parentInfo.parent_company,
          parentOfficialSite: parentInfo.parent_official_site,
        });
        return {
          name: emp.company,
          canonical_name: master?.canonical_name || emp.company,
          ownership: emp.ownership,
          industry: emp.industry,
          hq_city: emp.hq_city,
          official_site: master?.official_site || '',
          ...parentInfo,
          ...logoInfo,
          has_seed_positions: true,
          track_count: (emp.positions || []).length,
          offer_count:
            (master ? offerCountByCompanyId.get(master.id) || 0 : 0) ||
            offerCountByNormName.get(norm) ||
            0,
          benchmark_count: benchmarkCountByNormName.get(norm) || 0,
        };
      });
  }

  const scored = new Map();

  function upsert(key, item, score) {
    const prev = scored.get(key);
    if (!prev || score > prev.score) {
      scored.set(key, { ...item, score });
    }
  }

  // 1. Flagship seeded employers (highest priority for position detail richness)
  for (const emp of employerPositionsSeed) {
    const names = [emp.company, ...(emp.aliases || [])];
    let best = 0;
    for (const n of names) {
      const nl = n.toLowerCase();
      const nn = normalizeCompanyName(n);
      if (nl === qLower || (qNorm && nn === qNorm)) best = Math.max(best, 120);
      else if (nl.startsWith(qLower) || (qNorm && nn.startsWith(qNorm))) best = Math.max(best, 95);
      else if (nl.includes(qLower) || (qNorm && nn.includes(qNorm))) best = Math.max(best, 75);
    }
    if (best > 0) {
      const norm = normalizeCompanyName(emp.company);
      const master = companyByNorm.get(norm);
      const isSubEntity = /od|外包|海思/i.test(emp.company);
      const parentInfo = getParentInfo(master);
      const logoInfo = resolveEntityLogo({
        name: emp.company,
        officialSite: master?.official_site || '',
        parentCompany: parentInfo.parent_company,
        parentOfficialSite: parentInfo.parent_official_site,
      });
      upsert(norm, {
        name: emp.company,
        canonical_name: master?.canonical_name || emp.company,
        ownership: emp.ownership,
        industry: emp.industry,
        hq_city: emp.hq_city,
        official_site: master?.official_site || '',
        ...parentInfo,
        ...logoInfo,
        has_seed_positions: true,
        track_count: (emp.positions || []).length,
        offer_count: isSubEntity
          ? offerCountByNormName.get(norm) || 0
          : (master ? offerCountByCompanyId.get(master.id) || 0 : 0) ||
            offerCountByNormName.get(norm) ||
            0,
        benchmark_count: benchmarkCountByNormName.get(norm) || 0,
      }, best + 20);
    }
  }

  // 2. All 4,001 company_master + aliases
  for (const row of companyMasterRows) {
    const aliases = aliasesByCompanyId.get(row.id) || [];
    const names = [row.canonical_name, row.short_name, ...aliases].filter(Boolean);
    let best = 0;
    for (const n of names) {
      const nl = n.toLowerCase();
      if (nl === qLower) best = Math.max(best, 100);
      else if (nl.startsWith(qLower)) best = Math.max(best, 80);
      else if (nl.includes(qLower)) best = Math.max(best, 55);
    }
    if (best > 0) {
      const displayName = row.short_name || row.canonical_name;
      const norm = normalizeCompanyName(displayName);
      const seed = seedEmployerByNorm.get(norm) || seedEmployerByNorm.get(normalizeCompanyName(row.canonical_name));
      const offerCount = offerCountByCompanyId.get(row.id) || offerCountByNormName.get(norm) || 0;
      const benchCount = benchmarkCountByNormName.get(norm) || 0;
      const parentInfo = getParentInfo(row);
      const itemName = seed ? seed.company : displayName;
      const logoInfo = resolveEntityLogo({
        name: itemName,
        officialSite: row.official_site || '',
        parentCompany: parentInfo.parent_company,
        parentOfficialSite: parentInfo.parent_official_site,
      });
      upsert(seed ? normalizeCompanyName(seed.company) : `id:${row.id}`, {
        name: itemName,
        canonical_name: row.canonical_name,
        master_id: row.id,
        ownership: seed?.ownership || row.ownership || '',
        industry: seed?.industry || row.industry || '',
        hq_city: seed?.hq_city || row.hq_city || '',
        official_site: row.official_site || '',
        parent_company: parentInfo.parent_company,
        parent_official_site: parentInfo.parent_official_site,
        ...logoInfo,
        has_seed_positions: Boolean(seed),
        track_count: seed ? (seed.positions || []).length : 0,
        offer_count: offerCount,
        benchmark_count: benchCount,
      }, best + (seed ? 25 : 0) + Math.min(offerCount, 15) + Math.min(benchCount * 2, 10));
    }
  }

  // 3. Benchmark companies not yet in top hits
  if (scored.size < limit) {
    const seenBench = new Set();
    for (const b of webBenchmarks) {
      const c = b.company;
      if (!c || seenBench.has(c)) continue;
      if (c.toLowerCase().includes(qLower)) {
        seenBench.add(c);
        const norm = normalizeCompanyName(c);
        if (!scored.has(norm)) {
          upsert(norm, {
            name: c,
            canonical_name: c,
            ownership: b.ownership || '',
            industry: b.major_group || '',
            hq_city: (b.cities && b.cities[0]) || '',
            official_site: '',
            ...resolveEntityLogo({ name: c }),
            has_seed_positions: false,
            track_count: 0,
            offer_count: offerCountByNormName.get(norm) || 0,
            benchmark_count: benchmarkCountByNormName.get(norm) || 0,
          }, c.toLowerCase().startsWith(qLower) ? 72 : 48);
        }
      }
    }
  }

  return Array.from(scored.values())
    .sort((a, b) => b.score - a.score || b.offer_count - a.offer_count)
    .slice(0, limit)
    .map(({ score: _score, ...rest }) => {
      const enr = getEnrichmentForCompany(rest.name);
      return {
        ...rest,
        official_site: rest.official_site || enr?.official_site || '',
        industry: enr?.industry || rest.industry || '',
        hq_city: rest.hq_city || enr?.hq_city || '',
        pay_range: getCompactPayRangeForName(rest.name, rest.canonical_name),
      };
    });
}

export function getEmployerDetail({ name, id }) {
  let master = null;
  let seed = null;

  if (id) {
    master = companyById.get(Number(id)) || null;
  }

  const rawQuery = String(name || master?.short_name || master?.canonical_name || '').trim();
  if (!rawQuery && !master) return null;

  const qNorm = normalizeCompanyName(rawQuery);
  seed = seedEmployerByNorm.get(qNorm) || null;
  if (!master && qNorm) {
    master = companyByNorm.get(qNorm) || null;
  }
  if (!master && seed) {
    master = companyByNorm.get(normalizeCompanyName(seed.company)) || null;
    if (!master) {
      for (const a of seed.aliases || []) {
        const hit = companyByNorm.get(normalizeCompanyName(a));
        if (hit) {
          master = hit;
          break;
        }
      }
    }
  }
  if (!seed && master) {
    seed =
      seedEmployerByNorm.get(normalizeCompanyName(master.short_name)) ||
      seedEmployerByNorm.get(normalizeCompanyName(master.canonical_name)) ||
      null;
  }

  // Fallback fuzzy match in company_master
  if (!master && !seed && rawQuery.length >= 2) {
    const qLower = rawQuery.toLowerCase();
    master =
      companyMasterRows.find(
        (r) =>
          (r.short_name && r.short_name.toLowerCase() === qLower) ||
          r.canonical_name.toLowerCase() === qLower
      ) ||
      companyMasterRows.find(
        (r) =>
          (r.short_name && r.short_name.toLowerCase().includes(qLower)) ||
          r.canonical_name.toLowerCase().includes(qLower)
      ) ||
      null;
  }

  const displayName = seed?.company || master?.short_name || master?.canonical_name || rawQuery;
  const matchNorms = new Set();
  const matchStrings = new Set();

  function addTerm(t) {
    if (!t) return;
    const s = String(t).trim();
    if (s.length >= 2) {
      matchStrings.add(s.toLowerCase());
      const n = normalizeCompanyName(s);
      if (n.length >= 2) matchNorms.add(n);
    }
  }

  addTerm(displayName);
  addTerm(rawQuery);
  if (seed) {
    addTerm(seed.company);
    for (const a of seed.aliases || []) addTerm(a);
  }
  if (master) {
    addTerm(master.canonical_name);
    addTerm(master.short_name);
    for (const a of aliasesByCompanyId.get(master.id) || []) addTerm(a);
  }

  // Protect distinct sub-entities (e.g. 华为 vs 华为OD / 华为海思)
  const isOdQuery = /od|外包|德科/i.test(displayName);
  const isHiSiliconQuery = /海思/.test(displayName);

  function matchesTarget(candidateName, candidateCompanyId) {
    if (!candidateName && !candidateCompanyId) return false;
    const cStr = String(candidateName || '').trim();
    if (!isOdQuery && /od|外包/i.test(cStr)) return false;
    if (!isHiSiliconQuery && displayName === '华为' && /海思/.test(cStr)) return false;
    if (master && candidateCompanyId && Number(candidateCompanyId) === Number(master.id)) {
      return true;
    }
    const cn = normalizeCompanyName(cStr);
    if (!cn) return false;
    if (matchNorms.has(cn)) return true;
    // Allow prefix/substring match only for unambiguous >=3-char terms
    for (const m of matchNorms) {
      if (m.length >= 3 && cn.length >= 3 && (cn === m || (cn.startsWith(m) && cn.length <= m.length + 4))) {
        return true;
      }
    }
    return false;
  }

  // Layer 1: Seeded positions + Base matrix
  const seedPositions = (seed?.positions || []).map((p, idx) => ({
    id: `seed_${idx}`,
    category: p.category || '核心岗位',
    role: p.role || '',
    bases: p.bases || [],
    ug_pay: p.ug_pay || '',
    ms_pay: p.ms_pay || '',
    phd_pay: p.phd_pay || '',
    threshold: p.threshold || '',
    note: p.note || '',
  }));

  const byBaseMap = new Map();
  for (const pos of seedPositions) {
    for (const base of pos.bases) {
      if (!byBaseMap.has(base)) {
        byBaseMap.set(base, { base, tracks: [], ug_vals: [], ms_vals: [], phd_vals: [] });
      }
      const entry = byBaseMap.get(base);
      entry.tracks.push({ category: pos.category, role: pos.role, ug_pay: pos.ug_pay, ms_pay: pos.ms_pay, phd_pay: pos.phd_pay });
      const u = parsePayBounds(pos.ug_pay);
      if (u) entry.ug_vals.push(...u);
      const m = parsePayBounds(pos.ms_pay);
      if (m) entry.ms_vals.push(...m);
      const ph = parsePayBounds(pos.phd_pay);
      if (ph) entry.phd_vals.push(...ph);
    }
  }

  // Layer 2: Real local Offer cases
  const matchedOffers = allValidOffersCache
    .filter((row) => matchesTarget(row.company || row.company_key, row.company_id))
    .map((row) => {
      const cash = row.cash_annual_wan ?? row.annual_wan ?? null;
      return {
        chunk_id: row.chunk_id,
        school: row.school || '',
        school_tier: row.school_tier || '',
        major_group: row.major_group || '',
        degree: row.degree || row.pay_degree || '',
        city: row.city || row.pay_city || '',
        company: row.company || row.company_key || displayName,
        role: row.role || '',
        cash_annual_wan: cash,
        stated_total_wan: row.stated_total_wan,
        monthly_wan: row.monthly_wan,
        months: row.months,
        bonus_wan: row.bonus_wan,
        allowance_wan: row.allowance_wan,
        one_off_wan: row.one_off_wan,
        stock_total_wan: row.stock_total_wan,
        pay_text: row.pay_text || '',
        caliber: row.caliber || '',
        flags: safeJsonParse(row.flags, []),
        review_status: row.review_status || 'auto',
        year: row.year || row.document_date || '',
        content: row.content || '',
      };
    })
    .sort((a, b) => (b.cash_annual_wan || 0) - (a.cash_annual_wan || 0));

  // Merge real offers into byBaseMap
  for (const ofr of matchedOffers) {
    if (!ofr.city || ofr.city === '未知') continue;
    const base = ofr.city;
    if (!byBaseMap.has(base)) {
      byBaseMap.set(base, { base, tracks: [], ug_vals: [], ms_vals: [], phd_vals: [], offer_count: 0 });
    }
    const entry = byBaseMap.get(base);
    entry.offer_count = (entry.offer_count || 0) + 1;
    if (ofr.cash_annual_wan) {
      if (ofr.degree === '本科') entry.ug_vals.push(ofr.cash_annual_wan);
      else if (ofr.degree === '硕士') entry.ms_vals.push(ofr.cash_annual_wan);
      else if (ofr.degree === '博士') entry.phd_vals.push(ofr.cash_annual_wan);
    }
  }

  const byBase = Array.from(byBaseMap.values())
    .map((entry) => ({
      base: entry.base,
      track_count: entry.tracks.length,
      offer_count: entry.offer_count || 0,
      ug_range: entry.ug_vals.length ? fmtPayRange(Math.min(...entry.ug_vals), Math.max(...entry.ug_vals)) : '',
      ms_range: entry.ms_vals.length ? fmtPayRange(Math.min(...entry.ms_vals), Math.max(...entry.ms_vals)) : '',
      phd_range: entry.phd_vals.length ? fmtPayRange(Math.min(...entry.phd_vals), Math.max(...entry.phd_vals)) : '',
      categories: Array.from(new Set(entry.tracks.map((t) => t.category))),
    }))
    .sort((a, b) => b.track_count + b.offer_count - (a.track_count + a.offer_count));

  // Offer stats by degree
  const offerStatsByDegree = {};
  for (const deg of ['本科', '硕士', '博士', '专科']) {
    const vals = matchedOffers
      .filter((o) => o.degree === deg && o.cash_annual_wan != null)
      .map((o) => o.cash_annual_wan);
    if (vals.length) {
      offerStatsByDegree[deg] = computePayStats(vals);
    }
  }
  const overallOfferStats = computePayStats(
    matchedOffers.filter((o) => o.cash_annual_wan != null).map((o) => o.cash_annual_wan)
  );

  // Layer 3: Verified public campus benchmarks (with parent-brand inheritance for bank/SOE branches)
  let inheritedFrom = '';
  let matchedBenchmarks = webBenchmarks
    .filter((b) => matchesTarget(b.company, null) || (b.aliases || []).some((a) => matchesTarget(a, null)))
    .map((b) => ({
      id: b.id,
      company: b.company,
      major_group: b.major_group,
      sub_majors: b.sub_majors || [],
      role: b.role,
      degree: b.degree,
      cities: b.cities || [],
      school_tiers: b.school_tiers || [],
      low_wan: b.low_wan,
      high_wan: b.high_wan,
      pay_range: fmtPayRange(b.low_wan, b.high_wan),
      year: b.year,
      source_label: b.source_label || '公开校招行情',
      note: b.note || '',
      source_url: b.source_url || '',
    }));

  if (matchedBenchmarks.length === 0 && matchedOffers.length === 0 && seedPositions.length === 0) {
    const parentBrands = extractParentBrandNames(displayName);
    for (const pb of parentBrands) {
      const pNorm = normalizeCompanyName(pb);
      if (!pNorm || matchNorms.has(pNorm)) continue;
      // 1. Check flagship seed employer first (e.g. 华为终端BG -> 华为, 中国移动湖北 -> 中国移动)
      const parentSeed = seedEmployerByNorm.get(pNorm);
      if (parentSeed && (parentSeed.positions || []).length > 0) {
        inheritedFrom = parentSeed.company;
        for (let idx = 0; idx < parentSeed.positions.length; idx++) {
          const p = parentSeed.positions[idx];
          seedPositions.push({
            id: `parent_seed_${idx}`,
            category: p.category || '核心岗位',
            role: p.role || '',
            bases: p.bases || [],
            ug_pay: p.ug_pay || '',
            ms_pay: p.ms_pay || '',
            phd_pay: p.phd_pay || '',
            threshold: p.threshold || '',
            note: p.note || '',
          });
        }
      }
      // 2. Also inherit parent public benchmarks if available
      const parentHits = webBenchmarks.filter(
        (b) =>
          normalizeCompanyName(b.company) === pNorm ||
          (b.aliases || []).some((a) => normalizeCompanyName(a) === pNorm)
      );
      if (parentHits.length > 0) {
        if (!inheritedFrom) inheritedFrom = parentHits[0].company;
        matchedBenchmarks = parentHits.map((b) => ({
          id: b.id,
          company: b.company,
          major_group: b.major_group,
          sub_majors: b.sub_majors || [],
          role: b.role,
          degree: b.degree,
          cities: b.cities || [],
          school_tiers: b.school_tiers || [],
          low_wan: b.low_wan,
          high_wan: b.high_wan,
          pay_range: fmtPayRange(b.low_wan, b.high_wan),
          year: b.year,
          source_label: `总行/集团参考（${b.company}）`,
          note: b.note || '',
          source_url: b.source_url || '',
        }));
      }
      if (inheritedFrom) break;
    }
  }

  // Layer 3.5: Structured official/public enrichment profile (pay_structure, benefits, verified campus_url)
  const enrichment = getEnrichmentForCompany(displayName, [
    ...(seed?.aliases || []),
    ...(master ? [master.canonical_name, master.short_name, ...(aliasesByCompanyId.get(master.id) || [])] : []),
    ...(inheritedFrom ? [inheritedFrom] : []),
  ]);

  // Layer 3.8: Transparent Peer-Reference Fallback when an employer still has zero direct pay samples
  let peerReference = null;
  if (seedPositions.length === 0 && matchedOffers.length === 0 && matchedBenchmarks.length === 0) {
    const hq = seed?.hq_city || master?.hq_city || enrichment?.hq_city || '';
    const ownRaw = seed?.ownership || master?.ownership || enrichment?.ownership || '';
    const targetIsSoe = isSoeOwnership(ownRaw);
    const regionTerms = hq ? expandRegionTerms(hq) : [];
    const peerUg = [];
    const peerMs = [];
    const collect = (useRegion) => {
      peerUg.length = 0;
      peerMs.length = 0;
      for (const r of allValidOffersCache) {
        const cash = r.cash_annual_wan ?? r.annual_wan;
        if (cash == null) continue;
        if (ownRaw && isSoeOwnership(r.ownership || '') !== targetIsSoe) continue;
        if (useRegion && regionTerms.length && !cityMatchesRegion(r.city || r.pay_city || '', regionTerms)) continue;
        const deg = r.degree || r.pay_degree || '';
        if (deg === '本科') peerUg.push(Number(cash));
        else if (deg === '硕士') peerMs.push(Number(cash));
      }
      for (const b of webBenchmarks) {
        if (ownRaw && isSoeOwnership(b.ownership || '') !== targetIsSoe) continue;
        if (useRegion && regionTerms.length && !(b.cities || []).some((c) => cityMatchesRegion(c, regionTerms))) continue;
        const mid = (Number(b.low_wan) + Number(b.high_wan)) / 2;
        if (!Number.isFinite(mid)) continue;
        if (b.degree === '本科') peerUg.push(mid);
        else if (b.degree === '硕士') peerMs.push(mid);
      }
    };
    if (regionTerms.length) collect(true);
    const usedRegion = regionTerms.length > 0 && peerUg.length + peerMs.length >= 6;
    if (!usedRegion) collect(false);
    const ugStats = computePayStats(peerUg);
    const msStats = computePayStats(peerMs);
    if (ugStats.count >= 3 || msStats.count >= 3) {
      const ownLabel = ownRaw ? (targetIsSoe ? '国央企' : '市场化民企/外企') : '全性质企业';
      const cleanHq = normalizeRegionShortName(hq) || hq;
      peerReference = {
        scope_label: usedRegion ? `${cleanHq}地区 · 同类${ownLabel}校招参考` : `全国 · 同类${ownLabel}校招参考`,
        ug_stats: ugStats.count >= 3 ? ugStats : null,
        ms_stats: msStats.count >= 3 ? msStats : null,
      };
    }
  }

  // Layer 4: Parent group & sibling subsidiaries from company_master
  const parentGroup = master?.parent_id ? companyById.get(master.parent_id) || null : null;
  const groupRootId = parentGroup?.id || master?.id || null;
  const groupUnits = groupRootId
    ? companyMasterRows
        .filter((r) => r.parent_id === groupRootId && r.id !== master?.id)
        .slice(0, 24)
        .map((r) => ({
          id: r.id,
          name: r.short_name || r.canonical_name,
          canonical_name: r.canonical_name,
          hq_city: r.hq_city || '',
          industry: r.industry || '',
          official_site: r.official_site || '',
          offer_count: offerCountByCompanyId.get(r.id) || 0,
        }))
    : [];

  // Layer 5: Live 2027 campus recruitment postings
  const openJobs2027 = getOpenJobsForEmployer(displayName, matchNorms, master?.id || null);

  const cleanMasterSite =
    master?.official_site && master.official_site.trim() && master.official_site.trim() !== '/'
      ? master.official_site.trim()
      : '';
  const effectiveOfficialSite = cleanMasterSite || enrichment?.official_site || '';
  const profileParentInfo = getParentInfo(master);
  const profileLogoInfo = resolveEntityLogo({
    name: displayName,
    officialSite: effectiveOfficialSite,
    parentCompany: profileParentInfo.parent_company,
    parentOfficialSite: profileParentInfo.parent_official_site,
  });

  return {
    profile: {
      name: displayName,
      canonical_name: master?.canonical_name || displayName,
      short_name: master?.short_name || displayName,
      master_id: master?.id || null,
      ownership: seed?.ownership || master?.ownership || enrichment?.ownership || matchedBenchmarks[0]?.ownership || '',
      ownership_bucket: normalizeOwnershipLabel(seed?.ownership || master?.ownership || enrichment?.ownership),
      industry: seed?.industry || master?.industry || enrichment?.industry || matchedBenchmarks[0]?.major_group || '',
      hq_city: seed?.hq_city || master?.hq_city || enrichment?.hq_city || matchedBenchmarks[0]?.cities?.[0] || '',
      official_site: effectiveOfficialSite,
      ...profileParentInfo,
      ...profileLogoInfo,
      source: master?.source || (seed ? '重点校招基准库' : enrichment?.source_label || '公开行情库'),
      campus_note: seed?.campus_note || enrichment?.campus_note || '',
      pay_structure: enrichment?.pay_structure || '',
      benefits: enrichment?.benefits || [],
      enrichment_source: enrichment?.source_label || '',
      enrichment_year: enrichment?.verified_year || '',
      inherited_from: inheritedFrom,
      siblings: seed?.siblings || [],
      aliases: Array.from(
        new Set([...(seed?.aliases || []), ...(enrichment?.aliases || []), ...(master ? aliasesByCompanyId.get(master.id) || [] : [])])
      ).slice(0, 12),
      parent_group: parentGroup
        ? { id: parentGroup.id, name: parentGroup.short_name || parentGroup.canonical_name }
        : null,
    },
    summary: {
      seed_track_count: seedPositions.length,
      real_offer_count: matchedOffers.length,
      benchmark_count: matchedBenchmarks.length,
      base_count: byBase.length,
      open_jobs_2027_count: openJobs2027.length,
      overall_offer_stats: overallOfferStats,
      offer_stats_by_degree: offerStatsByDegree,
    },
    seed_positions: seedPositions,
    by_base: byBase,
    benchmarks: matchedBenchmarks,
    peer_reference: peerReference,
    real_offers: matchedOffers.slice(0, 60),
    group_units: groupUnits,
    open_jobs_2027: openJobs2027,
  };
}

export function queryCompanyDirectory({
  q = '',
  ownership = '',
  industry = '',
  source = '',
  city = '',
  hasSite = false,
  page = 1,
  pageSize = 24,
}) {
  const qLower = String(q || '').trim().toLowerCase();
  const owFilter = String(ownership || '').trim();
  const indFilter = String(industry || '').trim();
  const srcFilter = String(source || '').trim();
  const cityFilter = String(city || '').trim();

  const filtered = [];
  for (const row of companyMasterRows) {
    if (owFilter && row.ownership !== owFilter) continue;
    if (indFilter && (!row.industry || !row.industry.includes(indFilter))) continue;
    if (srcFilter && row.source !== srcFilter) continue;
    if (cityFilter && (!row.hq_city || !row.hq_city.includes(cityFilter))) continue;
    if (hasSite && (!row.official_site || !row.official_site.trim())) continue;
    if (qLower) {
      const aliases = aliasesByCompanyId.get(row.id) || [];
      const hit =
        row.canonical_name.toLowerCase().includes(qLower) ||
        (row.short_name && row.short_name.toLowerCase().includes(qLower)) ||
        (row.industry && row.industry.toLowerCase().includes(qLower)) ||
        (row.hq_city && row.hq_city.toLowerCase().includes(qLower)) ||
        aliases.some((a) => a.toLowerCase().includes(qLower));
      if (!hit) continue;
    }

    const displayName = row.short_name || row.canonical_name;
    const norm = normalizeCompanyName(displayName);
    const seed = seedEmployerByNorm.get(norm) || seedEmployerByNorm.get(normalizeCompanyName(row.canonical_name));
    const offerCount = offerCountByCompanyId.get(row.id) || offerCountByNormName.get(norm) || 0;
    const benchmarkCount = benchmarkCountByNormName.get(norm) || 0;

    const parentInfo = getParentInfo(row);
    const itemName = seed ? seed.company : displayName;
    const logoInfo = resolveEntityLogo({
      name: itemName,
      officialSite: row.official_site || '',
      parentCompany: parentInfo.parent_company,
      parentOfficialSite: parentInfo.parent_official_site,
    });
    filtered.push({
      id: row.id,
      name: itemName,
      canonical_name: row.canonical_name,
      short_name: row.short_name || '',
      ownership: row.ownership || '',
      industry: row.industry || '',
      hq_city: row.hq_city || '',
      official_site: row.official_site || '',
      parent_company: parentInfo.parent_company,
      parent_official_site: parentInfo.parent_official_site,
      ...logoInfo,
      source: row.source || '',
      has_seed_positions: Boolean(seed),
      track_count: seed ? (seed.positions || []).length : 0,
      offer_count: offerCount,
      benchmark_count: benchmarkCount,
    });
  }

  // Sort: flagship with positions & real offers first, then with official_site, then by id
  filtered.sort((a, b) => {
    const scoreA = (a.has_seed_positions ? 1000 : 0) + a.offer_count * 10 + a.benchmark_count * 5 + (a.official_site ? 2 : 0);
    const scoreB = (b.has_seed_positions ? 1000 : 0) + b.offer_count * 10 + b.benchmark_count * 5 + (b.official_site ? 2 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.id - b.id;
  });

  const p = Math.max(1, Number(page) || 1);
  const ps = Math.min(60, Math.max(6, Number(pageSize) || 24));
  const total = filtered.length;
  const start = (p - 1) * ps;

  return {
    total,
    page: p,
    page_size: ps,
    total_pages: Math.max(1, Math.ceil(total / ps)),
    items: filtered.slice(start, start + ps),
  };
}

// Pre-computed browseable cards & facets for all 833 verified enriched employers
const enrichedBrowseCache = (() => {
  const indCounts = new Map();
  const ownCounts = new Map();
  let pricedTotal = 0;

  const items = employerEnrichment.map((item) => {
    const norm = normalizeCompanyName(item.company);
    const master = companyByNorm.get(norm) || null;
    const parentInfo = getParentInfo(master);
    const officialSite = item.official_site || master?.official_site || '';
    const logoInfo = resolveEntityLogo({
      name: item.company,
      officialSite,
      parentCompany: parentInfo.parent_company,
      parentOfficialSite: parentInfo.parent_official_site,
    });
    const lows = (item.benchmarks || []).map((b) => Number(b.low_wan)).filter((x) => Number.isFinite(x));
    const highs = (item.benchmarks || []).map((b) => Number(b.high_wan)).filter((x) => Number.isFinite(x));
    const minWan = lows.length ? Math.min(...lows) : null;
    const maxWan = highs.length ? Math.max(...highs) : null;
    const payRange = minWan != null && maxWan != null ? fmtPayRange(minWan, maxWan) : '';
    const midWan = minWan != null && maxWan != null ? (minWan + maxWan) / 2 : 0;
    if (payRange) pricedTotal++;

    const citySet = new Set();
    if (item.hq_city) citySet.add(item.hq_city);
    for (const b of item.benchmarks || []) {
      for (const c of b.cities || []) {
        if (c && c !== '全国') citySet.add(c);
      }
    }
    const degrees = Array.from(new Set((item.benchmarks || []).map((b) => b.degree).filter(Boolean)));
    const industry = item.industry || '其他';
    const ownership = item.ownership || '其他';
    indCounts.set(industry, (indCounts.get(industry) || 0) + 1);
    ownCounts.set(ownership, (ownCounts.get(ownership) || 0) + 1);

    const searchBlob = [
      item.company,
      ...(item.aliases || []),
      industry,
      ownership,
      item.hq_city,
      ...Array.from(citySet),
      item.pay_structure,
      item.campus_note,
      ...(item.benefits || []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return {
      company: item.company,
      aliases: item.aliases || [],
      ownership,
      industry,
      hq_city: item.hq_city || '',
      cities: Array.from(citySet).slice(0, 6),
      official_site: officialSite,
      ...logoInfo,
      master_id: master?.id || null,
      pay_structure: item.pay_structure || '',
      benefits: (item.benefits || []).slice(0, 3),
      campus_note: item.campus_note || '',
      source_label: item.source_label || '公开校招行情',
      verified_year: item.verified_year || '2026',
      pay_range: payRange,
      min_wan: minWan,
      max_wan: maxWan,
      mid_wan: midWan,
      benchmark_count: (item.benchmarks || []).length,
      degrees,
      _search: searchBlob,
    };
  });

  const toSorted = (m) =>
    Array.from(m.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count);

  return {
    total: items.length,
    priced_total: pricedTotal,
    items,
    facets: {
      industries: toSorted(indCounts),
      ownerships: toSorted(ownCounts),
    },
  };
})();

export function queryEnrichedEmployers({
  q = '',
  industry = '',
  ownership = '',
  city = '',
  onlyPriced = false,
  sort = 'default',
  page = 1,
  pageSize = 24,
}) {
  const qTerms = String(q || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const indFilter = String(industry || '').trim();
  const ownFilter = String(ownership || '').trim();
  const cityTerms = city ? expandRegionTerms(city) : [];

  const filtered = [];
  for (const item of enrichedBrowseCache.items) {
    if (indFilter && item.industry !== indFilter) continue;
    if (ownFilter && item.ownership !== ownFilter) continue;
    if (onlyPriced && !item.pay_range) continue;
    if (cityTerms.length > 0) {
      const locStr = `${item.hq_city} ${item.cities.join(' ')}`;
      if (!cityMatchesRegion(locStr, cityTerms)) continue;
    }
    if (qTerms.length > 0 && !qTerms.every((t) => item._search.includes(t))) continue;
    filtered.push(item);
  }

  if (sort === 'pay_desc') {
    filtered.sort((a, b) => b.mid_wan - a.mid_wan || b.benchmark_count - a.benchmark_count);
  } else if (sort === 'pay_asc') {
    filtered.sort((a, b) => (a.mid_wan || 999) - (b.mid_wan || 999));
  } else {
    filtered.sort(
      (a, b) =>
        (b.pay_range ? 1 : 0) - (a.pay_range ? 1 : 0) ||
        (b.logo_url || b.logo_domain ? 1 : 0) - (a.logo_url || a.logo_domain ? 1 : 0) ||
        Math.min(b.benchmark_count, 2) - Math.min(a.benchmark_count, 2) ||
        b.mid_wan - a.mid_wan
    );
  }

  const p = Math.max(1, Number(page) || 1);
  const ps = Math.min(60, Math.max(6, Number(pageSize) || 24));
  const total = filtered.length;
  const start = (p - 1) * ps;

  return {
    total,
    total_all: enrichedBrowseCache.total,
    priced_total: enrichedBrowseCache.priced_total,
    page: p,
    page_size: ps,
    total_pages: Math.max(1, Math.ceil(total / ps)),
    facets: enrichedBrowseCache.facets,
    items: filtered.slice(start, start + ps).map(({ _search: _s, ...rest }) => rest),
  };
}
