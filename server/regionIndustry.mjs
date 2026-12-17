import {
  allValidOffersCache,
  cityMatchesRegion,
  companyById,
  companyByNorm,
  companyMasterRows,
  computePayStats,
  employerPositionsSeed,
  expandRegionTerms,
  fmtPayRange,
  getParentInfo,
  getRegionDrilldownCities,
  isSoeOwnership,
  NATIONWIDE_PROVINCE_GROUPS,
  normalizeCompanyName,
  normalizeOwnershipLabel,
  normalizeRegionShortName,
  parsePayBounds,
  seedEmployerByNorm,
  taxonomy,
  webBenchmarks,
} from './db.mjs';
import { resolveEntityLogo } from './logos.mjs';

const HOT_REGIONS = [
  { id: '全国', label: '全国', type: 'all' },
  { id: '上海', label: '上海', type: 'city' },
  { id: '北京', label: '北京', type: 'city' },
  { id: '深圳', label: '深圳', type: 'city' },
  { id: '杭州', label: '杭州', type: 'city' },
  { id: '苏州', label: '苏州', type: 'city' },
  { id: '南京', label: '南京', type: 'city' },
  { id: '武汉', label: '武汉', type: 'city' },
  { id: '成都', label: '成都', type: 'city' },
  { id: '西安', label: '西安', type: 'city' },
  { id: '广州', label: '广州', type: 'city' },
  { id: '合肥', label: '合肥', type: 'city' },
  { id: '重庆', label: '重庆', type: 'city' },
  { id: '长三角', label: '长三角', type: 'cluster' },
  { id: '珠三角', label: '珠三角', type: 'cluster' },
  { id: '京津冀', label: '京津冀', type: 'cluster' },
  { id: '川渝', label: '川渝', type: 'cluster' },
];

const ALL_INDUSTRY = {
  id: 'all',
  label: '全部重点产业',
  primary_major: '全专业大类',
  major_groups: [],
};

const ALL_PROVINCE_BUCKETS = [
  { name: '能源电力与电网', re: /电网|电力|能源|石油|石化|煤炭|核电|光伏|风电|水利|燃气|水电|储能/ },
  { name: '芯片电子与科技互联', re: /芯片|半导体|微电子|软件|互联网|科技|AI|算法|通信|移动|联通|电信|信息|数字|数据|电子/ },
  { name: '汽车装备与智能制造', re: /汽车|新能源|车|机械|重工|装备|制造|机器人|自动化|家电|轨道|中车|船舶|造船|工程机械/ },
  { name: '国防军工与航空航天', re: /航天|航空|兵器|军工|电科|中电|研究所|设计院|研究院|核工业|航发|飞机制造/ },
  { name: '金融银行与投研机构', re: /银行|证券|保险|基金|金融|信托|农信|农商|产融|投资|资产/ },
  { name: '医药医疗与化工材料', re: /医药|药业|生物|医疗|医院|化工|化学|材料|钢铁|有色|铜业|铝业|锂|矿业|水泥/ },
];

const industryById = new Map(taxonomy.industries.map((ind) => [ind.id, ind]));
const industryByLabel = new Map(taxonomy.industries.map((ind) => [ind.label, ind]));

export function resolveIndustry(input) {
  const s = String(input || '').trim();
  if (!s) return taxonomy.industries[0];
  if (s === 'all' || s === '全部' || s === '全部重点产业') return ALL_INDUSTRY;
  if (industryById.has(s)) return industryById.get(s);
  if (industryByLabel.has(s)) return industryByLabel.get(s);
  const lower = s.toLowerCase();
  for (const ind of taxonomy.industries) {
    if ((ind.aliases || []).some((a) => a.toLowerCase() === lower || lower.includes(a.toLowerCase()))) {
      return ind;
    }
  }
  return taxonomy.industries[0];
}

function textMatchesIndustry(text, ind, majorGroup = '', masterIndustry = '') {
  if (ind.id === 'all') return true;
  const combined = `${text || ''} ${masterIndustry || ''}`;
  const lower = combined.toLowerCase();
  if ((ind.exclude_keywords || []).some((kw) => lower.includes(kw.toLowerCase()))) {
    return false;
  }
  if ((ind.match_keywords || []).some((kw) => lower.includes(kw.toLowerCase()))) {
    return true;
  }
  if (masterIndustry && (ind.master_industries || []).some((mi) => masterIndustry.includes(mi))) {
    return true;
  }
  if (majorGroup && (ind.major_groups || []).includes(majorGroup)) {
    // Only use major_group fallback when industry matches primary domain tightly
    if (['finance_bank', 'pharma_medical', 'civil_infra'].includes(ind.id)) {
      return true;
    }
  }
  return false;
}

export function getRegionIndustryCatalog() {
  const industries = taxonomy.industries.map((ind) => {
    const schema = taxonomy.chain_schemas[ind.id] || [];
    let benchCount = 0;
    for (const b of webBenchmarks) {
      if (textMatchesIndustry(`${b.company} ${b.role} ${(b.sub_majors || []).join(' ')} ${b.note || ''}`, ind, b.major_group)) {
        benchCount++;
      }
    }
    return {
      id: ind.id,
      label: ind.label,
      primary_major: ind.primary_major,
      major_groups: ind.major_groups,
      chain_segment_count: schema.length,
      benchmark_count: benchCount,
    };
  });

  return {
    regions: HOT_REGIONS,
    province_groups: NATIONWIDE_PROVINCE_GROUPS,
    industries: [
      {
        id: 'all',
        label: '全部重点产业',
        primary_major: '全专业大类',
        major_groups: [],
        chain_segment_count: ALL_PROVINCE_BUCKETS.length,
        benchmark_count: webBenchmarks.length,
      },
      ...industries,
    ],
    city_to_cluster: taxonomy.city_to_cluster,
    cluster_to_cities: taxonomy.cluster_to_cities,
  };
}

function ensureEmployerEntry(map, companyName, masterObj, seedObj, fallbackOwnership) {
  const norm = normalizeCompanyName(companyName);
  if (!norm || norm.length < 2) return null;
  const canonical = seedObj?.company || masterObj?.short_name || masterObj?.canonical_name || companyName;
  const key = normalizeCompanyName(canonical) || norm;

  if (!map.has(key)) {
    const ownership = normalizeOwnershipLabel(seedObj?.ownership || masterObj?.ownership || fallbackOwnership || '');
    map.set(key, {
      key,
      company: canonical,
      canonical_name: masterObj?.canonical_name || canonical,
      ownership,
      is_soe: isSoeOwnership(seedObj?.ownership || masterObj?.ownership || fallbackOwnership || ''),
      official_site: masterObj?.official_site || '',
      ...getParentInfo(masterObj),
      hq_city: seedObj?.hq_city || masterObj?.hq_city || '',
      has_seed_positions: Boolean(seedObj),
      cities: new Set(),
      roles: new Set(),
      sources: new Set(),
      offer_count: 0,
      benchmark_count: 0,
      ug_vals: [],
      ms_vals: [],
      phd_vals: [],
      voc_vals: [],
      all_vals: [],
    });
  }
  return map.get(key);
}

function addDegreeValue(entry, degree, valLow, valHigh) {
  const vals = [valLow, valHigh].filter((v) => Number.isFinite(v) && v >= 3 && v <= 300);
  if (!vals.length) return;
  entry.all_vals.push(...vals);
  if (degree === '本科') entry.ug_vals.push(...vals);
  else if (degree === '硕士') entry.ms_vals.push(...vals);
  else if (degree === '博士') entry.phd_vals.push(...vals);
  else if (degree === '专科' || degree === '专升本') entry.voc_vals.push(...vals);
}

export function queryRegionIndustrySalary({
  region = '上海',
  industry = 'semiconductor',
  degree = '',
  ownership = '',
  sort = 'evidence',
  limit = 120,
}) {
  const ind = resolveIndustry(industry);
  const regionLabel = String(region || '全国').trim() || '全国';
  const regionTerms = expandRegionTerms(regionLabel);

  const employerMap = new Map();

  // 1. Validated real student Offers
  for (const row of allValidOffersCache) {
    const company = row.company || row.company_key || '';
    if (!company) continue;
    const city = row.city || row.pay_city || '';
    if (regionTerms.length && !cityMatchesRegion(city, regionTerms)) continue;

    const master = row.company_id ? companyById.get(row.company_id) : companyByNorm.get(normalizeCompanyName(company));
    const seed = seedEmployerByNorm.get(normalizeCompanyName(company));
    const matchText = `${company} ${row.role || ''} ${seed?.industry || ''}`;
    if (!textMatchesIndustry(matchText, ind, row.major_group, master?.industry)) continue;

    const entry = ensureEmployerEntry(employerMap, company, master, seed, row.ownership);
    if (!entry) continue;
    entry.offer_count++;
    entry.sources.add('真实Offer实证');
    if (city && city !== '未知') entry.cities.add(city);
    if (row.role) entry.roles.add(row.role);
    const cash = row.cash_annual_wan ?? row.annual_wan;
    if (cash != null) {
      addDegreeValue(entry, row.degree || row.pay_degree || '', Number(cash), Number(cash));
    }
  }

  // 2. Verified public campus recruitment benchmarks
  for (const b of webBenchmarks) {
    if (!b.company) continue;
    const cities = b.cities || [];
    if (regionTerms.length) {
      const matchedCity = cities.some((c) => cityMatchesRegion(c, regionTerms));
      if (!matchedCity) continue;
    }
    const master =
      companyByNorm.get(normalizeCompanyName(b.company)) ||
      (b.aliases || []).map((a) => companyByNorm.get(normalizeCompanyName(a))).find(Boolean) ||
      null;
    const seed =
      seedEmployerByNorm.get(normalizeCompanyName(b.company)) ||
      (b.aliases || []).map((a) => seedEmployerByNorm.get(normalizeCompanyName(a))).find(Boolean) ||
      null;
    const matchText = `${b.company} ${b.role || ''} ${(b.sub_majors || []).join(' ')} ${seed?.industry || ''}`;
    if (!textMatchesIndustry(matchText, ind, b.major_group, master?.industry)) continue;

    const entry = ensureEmployerEntry(employerMap, b.company, master, seed, b.ownership);
    if (!entry) continue;
    entry.benchmark_count++;
    entry.sources.add('公开校招行情');
    for (const c of cities) {
      if (!regionTerms.length || cityMatchesRegion(c, regionTerms)) entry.cities.add(c);
    }
    if (b.role) entry.roles.add(b.role);
    addDegreeValue(entry, b.degree, Number(b.low_wan), Number(b.high_wan));
  }

  // 3. Flagship seeded employer positions
  for (const emp of employerPositionsSeed) {
    const master = companyByNorm.get(normalizeCompanyName(emp.company));
    const posText = (emp.positions || []).map((p) => `${p.category} ${p.role}`).join(' ');
    if (!textMatchesIndustry(`${emp.company} ${emp.industry} ${posText}`, ind, '', master?.industry)) continue;

    const matchedPositions = (emp.positions || []).filter((p) => {
      if (!regionTerms.length) return true;
      return (p.bases || []).some((b) => cityMatchesRegion(b, regionTerms)) || cityMatchesRegion(emp.hq_city, regionTerms);
    });
    if (!matchedPositions.length) continue;

    const entry = ensureEmployerEntry(employerMap, emp.company, master, emp, emp.ownership);
    if (!entry) continue;
    entry.sources.add('重点企业基准');
    for (const p of matchedPositions) {
      for (const b of p.bases || []) {
        if (!regionTerms.length || cityMatchesRegion(b, regionTerms)) entry.cities.add(b);
      }
      if (p.category) entry.roles.add(p.category);
      const u = parsePayBounds(p.ug_pay);
      if (u) addDegreeValue(entry, '本科', u[0], u[1]);
      const m = parsePayBounds(p.ms_pay);
      if (m) addDegreeValue(entry, '硕士', m[0], m[1]);
      const ph = parsePayBounds(p.phd_pay);
      if (ph) addDegreeValue(entry, '博士', ph[0], ph[1]);
    }
  }

  // Format rows
  let rows = Array.from(employerMap.values()).map((e) => {
    const ugStats = computePayStats(e.ug_vals);
    const msStats = computePayStats(e.ms_vals);
    const phdStats = computePayStats(e.phd_vals);
    const vocStats = computePayStats(e.voc_vals);
    const allStats = computePayStats(e.all_vals);

    return {
      company: e.company,
      canonical_name: e.canonical_name,
      ownership: e.ownership,
      is_soe: e.is_soe,
      official_site: e.official_site,
      parent_company: e.parent_company || '',
      parent_official_site: e.parent_official_site || '',
      ...resolveEntityLogo({
        name: e.company,
        officialSite: e.official_site,
        parentCompany: e.parent_company || '',
        parentOfficialSite: e.parent_official_site || '',
      }),
      hq_city: e.hq_city,
      has_seed_positions: e.has_seed_positions,
      cities: Array.from(e.cities).slice(0, 6),
      roles: Array.from(e.roles).slice(0, 4),
      sources: Array.from(e.sources),
      offer_count: e.offer_count,
      benchmark_count: e.benchmark_count,
      ug_range: ugStats.count ? fmtPayRange(ugStats.min, ugStats.max) : '',
      ug_median: ugStats.median,
      ms_range: msStats.count ? fmtPayRange(msStats.min, msStats.max) : '',
      ms_median: msStats.median,
      phd_range: phdStats.count ? fmtPayRange(phdStats.min, phdStats.max) : '',
      phd_median: phdStats.median,
      voc_range: vocStats.count ? fmtPayRange(vocStats.min, vocStats.max) : '',
      voc_median: vocStats.median,
      overall_median: allStats.median,
      overall_min: allStats.min,
      overall_max: allStats.max,
    };
  });

  // Compute summary BEFORE degree/ownership sub-filters so summary tabs show full picture
  const soeCount = rows.filter((r) => r.is_soe).length;
  const privateCount = rows.length - soeCount;
  const degreeSummary = {
    本科: computePayStats(rows.filter((r) => r.ug_median != null).map((r) => r.ug_median)),
    硕士: computePayStats(rows.filter((r) => r.ms_median != null).map((r) => r.ms_median)),
    博士: computePayStats(rows.filter((r) => r.phd_median != null).map((r) => r.phd_median)),
    专科: computePayStats(rows.filter((r) => r.voc_median != null).map((r) => r.voc_median)),
  };

  // Apply interactive filters
  if (ownership === 'soe') rows = rows.filter((r) => r.is_soe);
  else if (ownership === 'private') rows = rows.filter((r) => !r.is_soe);

  if (degree === '本科') rows = rows.filter((r) => Boolean(r.ug_range));
  else if (degree === '硕士') rows = rows.filter((r) => Boolean(r.ms_range));
  else if (degree === '博士') rows = rows.filter((r) => Boolean(r.phd_range));
  else if (degree === '专科') rows = rows.filter((r) => Boolean(r.voc_range));

  // Sort rows
  rows.sort((a, b) => {
    if (sort === 'ms_pay') return (b.ms_median || 0) - (a.ms_median || 0) || b.offer_count - a.offer_count;
    if (sort === 'ug_pay') return (b.ug_median || 0) - (a.ug_median || 0) || b.offer_count - a.offer_count;
    if (sort === 'offers') return b.offer_count - a.offer_count || (b.overall_median || 0) - (a.overall_median || 0);
    // default 'evidence': dual-sourced & high real offer count + flagship first
    const scoreA =
      a.offer_count * 12 +
      a.benchmark_count * 4 +
      (a.has_seed_positions ? 15 : 0) +
      (a.sources.length >= 2 ? 10 : 0) +
      (a.ms_median ? 5 : 0);
    const scoreB =
      b.offer_count * 12 +
      b.benchmark_count * 4 +
      (b.has_seed_positions ? 15 : 0) +
      (b.sources.length >= 2 ? 10 : 0) +
      (b.ms_median ? 5 : 0);
    return scoreB - scoreA || (b.overall_median || 0) - (a.overall_median || 0);
  });

  const parentCluster = taxonomy.city_to_cluster[regionLabel] || null;
  const drilldownCities = getRegionDrilldownCities(regionLabel);

  return {
    region: regionLabel,
    industry: { id: ind.id, label: ind.label, primary_major: ind.primary_major },
    parent_cluster: parentCluster,
    drilldown_cities: drilldownCities,
    counts: {
      total: rows.length,
      soe: soeCount,
      private: privateCount,
      with_real_offers: rows.filter((r) => r.offer_count > 0).length,
    },
    degree_summary: degreeSummary,
    rows: rows.slice(0, limit),
  };
}

export function queryRegionIndustryChain({ region = '长三角', industry = 'semiconductor' }) {
  const ind = resolveIndustry(industry);
  const regionLabel = String(region || '全国').trim() || '全国';
  const regionTerms = expandRegionTerms(regionLabel);

  // Pull nationwide + regional salary data for rich live pay/offer linkage in chain map
  const salaryData = queryRegionIndustrySalary({ region: regionLabel, industry: ind.id, limit: 500 });
  const nationalSalaryData = regionLabel === '全国'
    ? salaryData
    : queryRegionIndustrySalary({ region: '全国', industry: ind.id, limit: 600 });
  const salaryByNorm = new Map();
  for (const r of nationalSalaryData.rows) {
    salaryByNorm.set(normalizeCompanyName(r.company), r);
    salaryByNorm.set(normalizeCompanyName(r.canonical_name), r);
  }
  for (const r of salaryData.rows) {
    salaryByNorm.set(normalizeCompanyName(r.company), r);
    salaryByNorm.set(normalizeCompanyName(r.canonical_name), r);
  }

  function enrichCompany(name) {
    const norm = normalizeCompanyName(name);
    const sal = salaryByNorm.get(norm);
    const master = companyByNorm.get(norm);
    const seed = seedEmployerByNorm.get(norm);

    let payBadge = '';
    if (sal?.ms_range) payBadge = `硕 ${sal.ms_range}`;
    else if (sal?.ug_range) payBadge = `本 ${sal.ug_range}`;
    else if (sal?.phd_range) payBadge = `博 ${sal.phd_range}`;
    else if (seed) {
      const msVals = [];
      for (const p of seed.positions || []) {
        const m = parsePayBounds(p.ms_pay);
        if (m) msVals.push(...m);
      }
      if (msVals.length) payBadge = `硕 ${fmtPayRange(Math.min(...msVals), Math.max(...msVals))}`;
    }

    const compName = sal?.company || seed?.company || name;
    const compOfficialSite = sal?.official_site || master?.official_site || '';
    const compParentCompany = sal?.parent_company || getParentInfo(master).parent_company;
    const compParentSite = sal?.parent_official_site || getParentInfo(master).parent_official_site;
    return {
      name: compName,
      ownership: sal?.ownership || normalizeOwnershipLabel(seed?.ownership || master?.ownership || ''),
      is_soe: sal ? sal.is_soe : isSoeOwnership(seed?.ownership || master?.ownership || ''),
      pay_badge: payBadge,
      offer_count: sal?.offer_count || 0,
      has_seed_positions: Boolean(seed),
      official_site: compOfficialSite,
      parent_company: compParentCompany,
      parent_official_site: compParentSite,
      ...resolveEntityLogo({
        name: compName,
        officialSite: compOfficialSite,
        parentCompany: compParentCompany,
        parentOfficialSite: compParentSite,
      }),
    };
  }

  // Check pre-seeded curated chain map first
  const preSeededKey = `${regionLabel}|${ind.id}`;
  const preSeeded = taxonomy.pre_seeded_chains[preSeededKey];

  const categories = [];
  if (preSeeded) {
    for (const cat of preSeeded.categories || []) {
      const seen = new Set();
      const companies = [];
      for (const c of cat.companies || []) {
        const cn = normalizeCompanyName(c);
        if (!cn || seen.has(cn)) continue;
        seen.add(cn);
        companies.push(enrichCompany(c));
      }
      categories.push({
        name: cat.name,
        count: companies.length,
        companies,
      });
    }
  } else {
    // Dynamically build chain from CHAIN_SCHEMAS (or provincial all-industry overview) + company_master matches
    const isAllIndustry = ind.id === 'all';
    const schema = isAllIndustry ? [] : taxonomy.chain_schemas[ind.id] || [];
    const buckets = isAllIndustry
      ? ALL_PROVINCE_BUCKETS.map((b) => ({
          name: b.name,
          re: b.re,
          keywords: [],
          seen: new Set(),
          companies: [],
        }))
      : schema.map((s) => ({
          name: s.name,
          re: null,
          keywords: s.keywords || [],
          seen: new Set(),
          companies: [],
        }));
    const otherBucket = {
      name: isAllIndustry ? '本地重点央国企与代表单位' : '其他代表企业与配套单位',
      re: null,
      keywords: [],
      seen: new Set(),
      companies: [],
    };

    // Collect candidate pool: salaryData rows first, then company_master directory matches in region
    const candidates = [];
    const globalSeen = new Set();

    for (const r of salaryData.rows) {
      const n = normalizeCompanyName(r.company);
      if (n && !globalSeen.has(n)) {
        globalSeen.add(n);
        candidates.push({
          name: r.company,
          text: `${r.company} ${r.canonical_name} ${r.roles.join(' ')} ${r.ownership}`,
          priority: 100 + r.offer_count * 5 + (r.has_seed_positions ? 20 : 0),
        });
      }
    }

    // Add directory hints matching region (prefer exact hq_city match; safely include provincial subsidiaries by name) & industry
    const cleanRegion = normalizeRegionShortName(regionLabel);
    for (const row of companyMasterRows) {
      if (candidates.length >= 240) break;
      const display = row.short_name || row.canonical_name;
      const n = normalizeCompanyName(display);
      if (!n || globalSeen.has(n)) continue;
      if (regionTerms.length) {
        const hasHq = Boolean(row.hq_city && row.hq_city.trim());
        const hqMatch = hasHq && cityMatchesRegion(row.hq_city, regionTerms);
        const nameHaystack = `${row.canonical_name || ''} ${row.short_name || ''}`;
        const isHainanCollision = cleanRegion === '海南' && /海南州|海南藏族/.test(nameHaystack);
        const nameMatch =
          !hqMatch &&
          !isHainanCollision &&
          (hasHq
            ? Boolean(cleanRegion && cleanRegion.length >= 2 && nameHaystack.includes(cleanRegion))
            : cityMatchesRegion(nameHaystack, regionTerms));
        if (!hqMatch && !nameMatch) continue;
      }
      if (!textMatchesIndustry(`${row.canonical_name} ${row.short_name || ''}`, ind, '', row.industry)) continue;
      globalSeen.add(n);
      candidates.push({
        name: display,
        text: `${row.canonical_name} ${row.short_name || ''} ${row.industry || ''} ${row.ownership || ''}`,
        priority: row.official_site ? 20 : 10,
      });
    }

    // Classify candidates into chain segments
    for (const cand of candidates) {
      const lower = cand.text.toLowerCase();
      let placed = false;
      for (const b of buckets) {
        const hit = b.re
          ? b.re.test(cand.text)
          : b.keywords.some((kw) => lower.includes(kw.toLowerCase()));
        if (hit) {
          const cn = normalizeCompanyName(cand.name);
          if (!b.seen.has(cn) && b.companies.length < 24) {
            b.seen.add(cn);
            b.companies.push(enrichCompany(cand.name));
          }
          placed = true;
          break;
        }
      }
      if (!placed && otherBucket.companies.length < 20) {
        const cn = normalizeCompanyName(cand.name);
        if (!otherBucket.seen.has(cn)) {
          otherBucket.seen.add(cn);
          otherBucket.companies.push(enrichCompany(cand.name));
        }
      }
    }

    // Sort buckets by company count in all-industry provincial view so each province's true pillar sectors lead!
    const orderedBuckets = isAllIndustry
      ? [...buckets].sort((a, b) => b.companies.length - a.companies.length)
      : buckets;

    for (const b of orderedBuckets) {
      if (b.companies.length > 0) {
        categories.push({ name: b.name, count: b.companies.length, companies: b.companies });
      }
    }
    if (otherBucket.companies.length > 0) {
      categories.push({ name: otherBucket.name, count: otherBucket.companies.length, companies: otherBucket.companies });
    }
  }

  const totalCompanies = categories.reduce((acc, c) => acc + c.count, 0);
  const pricedCompanies = categories.reduce(
    (acc, c) => acc + c.companies.filter((x) => Boolean(x.pay_badge)).length,
    0
  );

  return {
    region: regionLabel,
    industry: { id: ind.id, label: ind.label },
    source: preSeeded ? preSeeded.source : '本地实证与名录动态聚合',
    note:
      preSeeded?.note ||
      `基于本地 Offer 实证、公开校招行情与 4,001 家企业主表，按「${ind.label}」细分产业链动态归类生成。点击任意企业可查看完整岗薪档案。`,
    parent_cluster: taxonomy.city_to_cluster[regionLabel] || null,
    drilldown_cities: getRegionDrilldownCities(regionLabel),
    total_companies: totalCompanies,
    priced_companies: pricedCompanies,
    categories,
  };
}
