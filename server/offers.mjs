import {
  allValidOffersCache,
  cityMatchesRegion,
  companyById,
  companyByNorm,
  computePayStats,
  expandRegionTerms,
  extractParentBrandNames,
  fmtPayRange,
  getEnrichmentForCompany,
  getParentInfo,
  isSoeOwnership,
  normalizeCompanyName,
  normalizeOwnershipLabel,
  parsePayBounds,
  safeJsonParse,
  seedEmployerByNorm,
  webBenchmarks,
} from './db.mjs';
import { resolveEntityLogo } from './logos.mjs';

const MAJOR_GROUPS_ORDER = [
  '计算机',
  '电子通信',
  '机械',
  '控制自动化',
  '材料化工',
  '电气',
  '能源动力与船海',
  '经管金融商科',
  '生化食农环安矿',
  '光学仪器',
  '土木建筑',
  '数理人文社科',
  '航空航天与力学',
  '医药护理',
];

const TIER_ORDER = ['985', '211', '强双非', '双非'];
const DEGREE_ORDER = ['硕士', '本科', '博士', '专科'];

function formatOfferRow(row) {
  const master = row.company_id ? companyById.get(row.company_id) : null;
  const cash = row.cash_annual_wan ?? row.annual_wan ?? null;
  const ownershipRaw = master?.ownership || row.ownership || '';
  const companyName = row.company || row.company_key || '未标注单位';
  const canonicalCompany = master?.short_name || master?.canonical_name || row.company || '';
  const parentInfo = getParentInfo(master);
  const logoInfo = resolveEntityLogo({
    name: companyName,
    matchedEmployer: canonicalCompany,
    officialSite: master?.official_site || '',
    parentCompany: parentInfo.parent_company,
    parentOfficialSite: parentInfo.parent_official_site,
  });
  return {
    chunk_id: row.chunk_id,
    school: row.school || '未标注院校',
    school_tier: row.school_tier || '其他',
    major_group: row.major_group || '其他',
    degree: row.degree || row.pay_degree || '未标注',
    city: row.city || row.pay_city || '未标注',
    company: companyName,
    canonical_company: canonicalCompany,
    official_site: master?.official_site || '',
    ...parentInfo,
    ...logoInfo,
    ownership: normalizeOwnershipLabel(ownershipRaw),
    is_soe: isSoeOwnership(ownershipRaw),
    role: row.role || '',
    cash_annual_wan: cash,
    stated_total_wan: row.stated_total_wan,
    monthly_wan: row.monthly_wan,
    months: row.months,
    bonus_wan: row.bonus_wan,
    bonus_months: row.bonus_months,
    allowance_wan: row.allowance_wan,
    one_off_wan: row.one_off_wan,
    stock_total_wan: row.stock_total_wan,
    stock_years: row.stock_years,
    pay_text: row.pay_text || '',
    caliber: row.caliber || '',
    flags: safeJsonParse(row.flags, []),
    review_status: row.review_status || 'auto',
    year: row.year || row.document_date || '',
    file_name: row.file_name || '',
    snippet: (row.content || '').slice(0, 170),
    content: row.content || '',
  };
}

export function getOfferFacets() {
  const tiers = new Map();
  const majors = new Map();
  const degrees = new Map();
  const cities = new Map();
  const years = new Map();
  let pricedCount = 0;

  for (const r of allValidOffersCache) {
    if ((r.cash_annual_wan ?? r.annual_wan) != null) pricedCount++;
    if (r.school_tier) tiers.set(r.school_tier, (tiers.get(r.school_tier) || 0) + 1);
    if (r.major_group && r.major_group !== '其他') {
      majors.set(r.major_group, (majors.get(r.major_group) || 0) + 1);
    }
    const deg = r.degree || r.pay_degree;
    if (deg) degrees.set(deg, (degrees.get(deg) || 0) + 1);
    const city = r.city || r.pay_city;
    if (city && city !== '未知') cities.set(city, (cities.get(city) || 0) + 1);
    const yr = r.year || r.document_date;
    if (yr && /^(202[2-9])$/.test(String(yr))) {
      years.set(String(yr), (years.get(String(yr)) || 0) + 1);
    }
  }

  return {
    total: allValidOffersCache.length,
    priced_total: pricedCount,
    school_tiers: TIER_ORDER.filter((t) => tiers.has(t)).map((value) => ({ value, count: tiers.get(value) })),
    major_groups: MAJOR_GROUPS_ORDER.filter((m) => majors.has(m)).map((value) => ({ value, count: majors.get(value) })),
    degrees: DEGREE_ORDER.filter((d) => degrees.has(d)).map((value) => ({ value, count: degrees.get(value) })),
    cities: Array.from(cities.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 24)
      .map(([value, count]) => ({ value, count })),
    years: Array.from(years.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([value, count]) => ({ value, count })),
  };
}

export function searchOffers({
  q = '',
  school_tier = '',
  major_group = '',
  degree = '',
  city = '',
  ownership = '',
  year = '',
  min_pay = null,
  max_pay = null,
  priced_only = false,
  sort = 'pay_desc',
  page = 1,
  pageSize = 20,
}) {
  const qLower = String(q || '').trim().toLowerCase();
  const cityTerms = city ? expandRegionTerms(city) : [];
  const minP = min_pay !== null && min_pay !== '' ? Number(min_pay) : null;
  const maxP = max_pay !== null && max_pay !== '' ? Number(max_pay) : null;

  const matched = [];

  for (const r of allValidOffersCache) {
    if (school_tier && r.school_tier !== school_tier) continue;
    if (major_group && r.major_group !== major_group) continue;
    const deg = r.degree || r.pay_degree || '';
    if (degree && deg !== degree) continue;
    const rowCity = r.city || r.pay_city || '';
    if (cityTerms.length && !cityMatchesRegion(rowCity, cityTerms)) continue;
    const rowYear = String(r.year || r.document_date || '');
    if (year && rowYear !== year) continue;

    const cash = r.cash_annual_wan ?? r.annual_wan ?? null;
    if (priced_only && cash == null) continue;
    if (minP !== null && (cash == null || cash < minP)) continue;
    if (maxP !== null && (cash == null || cash > maxP)) continue;

    const master = r.company_id ? companyById.get(r.company_id) : null;
    const owRaw = master?.ownership || r.ownership || '';
    const isSoe = isSoeOwnership(owRaw);
    if (ownership === 'soe' && !isSoe) continue;
    if (ownership === 'private' && isSoe) continue;

    if (qLower) {
      const hay = `${r.school || ''} ${r.company || ''} ${r.company_key || ''} ${r.role || ''} ${r.major_group || ''} ${rowCity} ${r.content || ''}`.toLowerCase();
      const tokens = qLower.split(/\s+/).filter(Boolean);
      if (!tokens.every((t) => hay.includes(t))) continue;
    }

    matched.push(r);
  }

  // Compute live aggregate stats over ALL matched offers
  const pricedVals = [];
  const degreeCounts = new Map();
  const companyCounts = new Map();
  const cityCounts = new Map();
  let soeCount = 0;

  const buckets = [
    { label: '<15万', min: 0, max: 15, count: 0 },
    { label: '15–25万', min: 15, max: 25, count: 0 },
    { label: '25–35万', min: 25, max: 35, count: 0 },
    { label: '35–50万', min: 35, max: 50, count: 0 },
    { label: '50–80万', min: 50, max: 80, count: 0 },
    { label: '80万+', min: 80, max: 9999, count: 0 },
  ];

  for (const r of matched) {
    const cash = r.cash_annual_wan ?? r.annual_wan;
    if (cash != null && cash >= 3 && cash <= 300) {
      pricedVals.push(cash);
      const b = buckets.find((x) => cash >= x.min && cash < x.max);
      if (b) b.count++;
    }
    const deg = r.degree || r.pay_degree || '未标注';
    degreeCounts.set(deg, (degreeCounts.get(deg) || 0) + 1);
    const comp = r.company || r.company_key;
    if (comp) companyCounts.set(comp, (companyCounts.get(comp) || 0) + 1);
    const c = r.city || r.pay_city;
    if (c && c !== '未知') cityCounts.set(c, (cityCounts.get(c) || 0) + 1);
    const master = r.company_id ? companyById.get(r.company_id) : null;
    if (isSoeOwnership(master?.ownership || r.ownership || '')) soeCount++;
  }

  // Sort matched
  matched.sort((a, b) => {
    const payA = a.cash_annual_wan ?? a.annual_wan ?? -1;
    const payB = b.cash_annual_wan ?? b.annual_wan ?? -1;
    const yrA = Number(a.year || a.document_date || 0);
    const yrB = Number(b.year || b.document_date || 0);
    if (sort === 'pay_asc') {
      if (payA < 0 && payB < 0) return b.chunk_id - a.chunk_id;
      if (payA < 0) return 1;
      if (payB < 0) return -1;
      return payA - payB;
    }
    if (sort === 'year_desc') {
      return yrB - yrA || payB - payA;
    }
    // default 'pay_desc'
    return payB - payA || yrB - yrA;
  });

  const p = Math.max(1, Number(page) || 1);
  const ps = Math.min(50, Math.max(6, Number(pageSize) || 20));
  const total = matched.length;
  const start = (p - 1) * ps;

  const topList = (m, limit = 8) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, count]) => ({ name, count }));

  return {
    total,
    page: p,
    page_size: ps,
    total_pages: Math.max(1, Math.ceil(total / ps)),
    stats: {
      pay: computePayStats(pricedVals),
      soe_count: soeCount,
      private_count: total - soeCount,
      histogram: buckets.map(({ label, count }) => ({ label, count })),
      degrees: topList(degreeCounts, 6),
      top_companies: topList(companyCounts, 8),
      top_cities: topList(cityCounts, 8),
    },
    items: matched.slice(start, start + ps).map(formatOfferRow),
  };
}

function extractOfferPerks(content) {
  const text = String(content || '');
  if (!text) return [];
  const perks = [];
  const push = (label) => {
    if (!perks.includes(label)) perks.push(label);
  };
  const ins = text.match(/([六七八九]险[一二两]金|五险[二两]金)/);
  if (ins) push(ins[1].replace('两', '二'));
  else if (/企业年金/.test(text)) push('含企业年金');

  const gjj = text.match(/公积金[^，,。；;\n]{0,8}?(\d{1,2}%)/);
  if (gjj) push(`公积金 ${gjj[1]}`);
  else if (/公积金顶格|顶格交/.test(text)) push('公积金顶格');

  if (/解决(?:北京|上海|深圳|广州|杭州)?户口|北京户口|上海户口|落户/.test(text)) {
    const cityHukou = text.match(/(北京|上海|深圳|广州|杭州)户口/);
    push(cityHukou ? `解决${cityHukou[1]}户口` : '协助落户');
  }
  if (/事业编|正式编制|备案制/.test(text)) {
    push(/事业编/.test(text) ? '事业编制' : /备案制/.test(text) ? '备案制' : '正式编制');
  }
  if (/单人宿舍|人才公寓|免费宿舍|包住|包吃住|提供住宿/.test(text)) {
    push(/人才公寓/.test(text) ? '人才公寓' : /包吃住/.test(text) ? '包吃住' : '提供宿舍/住宿');
  }
  if (/安家费|住房补贴|租房补贴/.test(text)) {
    push(/安家费/.test(text) ? '安家费' : '住房/租房补贴');
  }
  if (/餐补|饭补|员工食堂|职工食堂|免费三餐/.test(text)) {
    push(/免费三餐/.test(text) ? '免费三餐' : '食堂/餐补');
  }
  if (/wlb|朝九晚六|双休|基本不(?:需要)?加班|不加班/i.test(text)) {
    push('WLB / 节律友好');
  }
  return perks.slice(0, 6);
}

function buildEmployerReferenceForOffer(formatted) {
  const candidates = [
    formatted.canonical_company,
    formatted.company,
    ...extractParentBrandNames(formatted.company),
  ].filter(Boolean);

  let enr = null;
  let seed = null;
  let master = null;
  for (const c of candidates) {
    const n = normalizeCompanyName(c);
    if (!n) continue;
    if (!enr) enr = getEnrichmentForCompany(c);
    if (!seed) seed = seedEmployerByNorm.get(n) || null;
    if (!master) master = companyByNorm.get(n) || null;
  }

  const normSet = new Set(candidates.map((c) => normalizeCompanyName(c)).filter(Boolean));
  const benches = webBenchmarks.filter((b) => {
    const bn = normalizeCompanyName(b.company);
    return bn && normSet.has(bn);
  });

  const ugVals = [];
  const msVals = [];
  const phdVals = [];
  if (seed) {
    for (const p of seed.positions || []) {
      const u = parsePayBounds(p.ug_pay);
      if (u) ugVals.push(...u);
      const m = parsePayBounds(p.ms_pay);
      if (m) msVals.push(...m);
      const ph = parsePayBounds(p.phd_pay);
      if (ph) phdVals.push(...ph);
    }
  }
  for (const b of benches) {
    const lo = Number(b.low_wan);
    const hi = Number(b.high_wan);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) continue;
    if (b.degree === '本科') ugVals.push(lo, hi);
    else if (b.degree === '硕士') msVals.push(lo, hi);
    else if (b.degree === '博士') phdVals.push(lo, hi);
  }

  const officialSite =
    (master?.official_site && master.official_site !== '/' ? master.official_site : '') ||
    enr?.official_site ||
    benches.find((b) => b.source_url)?.source_url ||
    '';

  const ugRange = ugVals.length ? fmtPayRange(Math.min(...ugVals), Math.max(...ugVals)) : '';
  const msRange = msVals.length ? fmtPayRange(Math.min(...msVals), Math.max(...msVals)) : '';
  const phdRange = phdVals.length ? fmtPayRange(Math.min(...phdVals), Math.max(...phdVals)) : '';

  if (!enr && !seed && !ugRange && !msRange && !phdRange && !officialSite) return null;

  return {
    matched_name: seed?.company || enr?.company || master?.short_name || formatted.company,
    official_site: officialSite,
    pay_structure: enr?.pay_structure || (seed ? '岗位定级基本薪资 + 绩效奖金 / 校招专项补贴' : ''),
    benefits: enr?.benefits || [],
    campus_note: enr?.campus_note || seed?.campus_note || benches[0]?.note || '',
    ug_range: ugRange,
    ms_range: msRange,
    phd_range: phdRange,
    source_label: enr?.source_label || (seed ? '重点校招基准库' : benches[0]?.source_label || '公开校招行情'),
    verified_year: enr?.verified_year || benches[0]?.year || '2026',
  };
}

export function getOfferDetail(chunkId) {
  const target = allValidOffersCache.find((r) => Number(r.chunk_id) === Number(chunkId));
  if (!target) return null;
  const formatted = {
    ...formatOfferRow(target),
    extracted_perks: extractOfferPerks(target.content),
  };

  // Find up to 6 similar-background offers (same major_group & degree)
  const sameGroupDeg = allValidOffersCache.filter(
    (r) =>
      r.chunk_id !== target.chunk_id &&
      r.major_group === target.major_group &&
      (r.degree || r.pay_degree) === (target.degree || target.pay_degree)
  );

  const similar = sameGroupDeg
    .sort((a, b) => {
      const sameTierA = a.school_tier === target.school_tier ? 1 : 0;
      const sameTierB = b.school_tier === target.school_tier ? 1 : 0;
      if (sameTierB !== sameTierA) return sameTierB - sameTierA;
      return (b.cash_annual_wan || 0) - (a.cash_annual_wan || 0);
    })
    .slice(0, 6)
    .map(formatOfferRow);

  // Build peer reference stats (prefer same city + major + degree when >= 4 priced samples)
  const targetCity = formatted.city && formatted.city !== '未标注' ? formatted.city : '';
  const cityPeerVals = targetCity
    ? sameGroupDeg
        .filter((r) => (r.city || r.pay_city || '').includes(targetCity) && (r.cash_annual_wan ?? r.annual_wan) != null)
        .map((r) => Number(r.cash_annual_wan ?? r.annual_wan))
    : [];
  const allPeerVals = sameGroupDeg
    .filter((r) => (r.cash_annual_wan ?? r.annual_wan) != null)
    .map((r) => Number(r.cash_annual_wan ?? r.annual_wan));
  const useCityPeer = cityPeerVals.length >= 4;
  const peerStats = computePayStats(useCityPeer ? cityPeerVals : allPeerVals);
  const peer_reference = peerStats.count >= 3
    ? {
        scope_label: useCityPeer
          ? `${targetCity} · ${formatted.major_group}（${formatted.degree}）实证参照`
          : `全国 · ${formatted.major_group}（${formatted.degree}）实证参照`,
        stats: peerStats,
      }
    : null;

  const employer_reference = buildEmployerReferenceForOffer(formatted);

  return { offer: formatted, similar, employer_reference, peer_reference };
}
