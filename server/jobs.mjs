import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  allValidOffersCache,
  cityMatchesRegion,
  companyById,
  companyByNorm,
  computePayStats,
  DATA_DIR,
  employerPositionsSeed,
  expandRegionTerms,
  extractParentBrandNames,
  fmtPayRange,
  getParentInfo,
  normalizeCompanyName,
  parsePayBounds,
  safeJsonParse,
  seedEmployerByNorm,
  webBenchmarks,
} from './db.mjs';

import { resolveEntityLogo } from './logos.mjs';

const JOBS_DB_PATH = path.join(DATA_DIR, 'jobs_2027.db');
const jobsDb = fs.existsSync(JOBS_DB_PATH) ? new DatabaseSync(JOBS_DB_PATH) : null;

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

function getLocalTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function diffDaysFromToday(dateStr, todayIso) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

function detectApplyChannel(applyUrl, sourceUrl, linkAudit, email) {
  const raw = String(applyUrl || '').trim();
  const lower = raw.toLowerCase();
  if (email && (!/^https?:\/\//i.test(raw) || String(linkAudit || '').includes('含邮箱'))) {
    return '邮箱投递';
  }
  if (/\.zhiye\.com/.test(lower) || /italent\.cn|beisen\.com|bsurl\.cn/.test(lower)) return '北森系统';
  if (/mokahr\.com/.test(lower)) return 'Moka系统';
  if (/mp\.weixin\.qq\.com|weixin\.qq\.com|weixinbridge\.com/.test(lower)) return '公众号';
  if (/hotjob\.cn|dayee\.com|wintalent\.cn|tupu360\.com|moseeker\.com|ajinga\.com|ihr360\.com|xinrenxinshi\.com|hcmcloud\.cn|gllue\.com/.test(lower)) return '校招系统';
  if (/51job\.com|zhaopin\.com|liepin\.com|zhipin\.com|bosszhipin\.com|iguopin\.com|shixiseng\.com|nowcoder\.com|yingjiesheng\.com|ncss\.cn|cqbys\.com|cqrc\.net/.test(lower)) return '招聘平台';
  if (/wjx\.cn|wjx\.top|jsj\.top|jsjform\.com|jinshuju\.net|feishu\.cn|kdocs\.cn|mikecrm\.com|jiandaoyun\.com|dingtalk|docs\.qq\.com|qr61\.cn/.test(lower)) return '表单投递';
  if (/^https?:\/\//i.test(raw)) return '官网直申';
  if (email) return '邮箱投递';
  if (/mp\.weixin\.qq\.com/.test(String(sourceUrl || '').toLowerCase())) return '公众号';
  return '';
}

function extractApplyEmail(applyUrl, sourceUrl, positions) {
  for (const field of [applyUrl, sourceUrl, positions]) {
    if (!field) continue;
    const m = String(field).match(EMAIL_RE);
    if (m) return m[0];
  }
  return '';
}

// Build fast in-memory historical pay hint index keyed by normalized employer name
const payHintByNorm = new Map();

function buildPayHintIndex() {
  // Group real offer values by normalized company & company_id
  const offersByNorm = new Map();
  const offersByMasterId = new Map();

  for (const r of allValidOffersCache) {
    const cash = r.cash_annual_wan ?? r.annual_wan;
    const deg = r.degree || r.pay_degree || '';
    const item = { cash: cash != null ? Number(cash) : null, deg };
    if (r.company_id) {
      if (!offersByMasterId.has(r.company_id)) offersByMasterId.set(r.company_id, []);
      offersByMasterId.get(r.company_id).push(item);
    }
    const n = normalizeCompanyName(r.company || r.company_key);
    if (n) {
      if (!offersByNorm.has(n)) offersByNorm.set(n, []);
      offersByNorm.get(n).push(item);
    }
  }

  // Group benchmark ranges by normalized company & aliases
  const benchByNorm = new Map();
  for (const b of webBenchmarks) {
    const names = [b.company, ...(b.aliases || [])].filter(Boolean);
    for (const nm of names) {
      const n = normalizeCompanyName(nm);
      if (!n) continue;
      if (!benchByNorm.has(n)) benchByNorm.set(n, []);
      benchByNorm.get(n).push(b);
    }
  }

  function makeHint(canonicalName, masterId, seedObj, lookupNorm = '') {
    const norm = normalizeCompanyName(canonicalName);
    const isSubEntity = /od|外包|海思/i.test(canonicalName);
    const offerList = isSubEntity
      ? offersByNorm.get(norm) || (lookupNorm ? offersByNorm.get(lookupNorm) : null) || []
      : (masterId ? offersByMasterId.get(masterId) : null) ||
        offersByNorm.get(norm) ||
        (lookupNorm ? offersByNorm.get(lookupNorm) : null) ||
        [];

    const allVals = offerList.filter((x) => x.cash != null).map((x) => x.cash);
    const msVals = offerList.filter((x) => x.cash != null && x.deg === '硕士').map((x) => x.cash);
    const ugVals = offerList.filter((x) => x.cash != null && x.deg === '本科').map((x) => x.cash);

    const overall = computePayStats(allVals);
    const ms = computePayStats(msVals);
    const ug = computePayStats(ugVals);

    let payBadge = '';
    if (ms.count >= 2 && ms.median != null) {
      payBadge = `往届硕中位 ${ms.median}万 · ${offerList.length}条Offer`;
    } else if (overall.count >= 1 && overall.median != null) {
      payBadge = `往届Offer中位 ${overall.median}万 · ${offerList.length}条`;
    } else if (seedObj) {
      const seedMs = [];
      const seedUg = [];
      for (const p of seedObj.positions || []) {
        const m = parsePayBounds(p.ms_pay);
        if (m) seedMs.push(...m);
        const u = parsePayBounds(p.ug_pay);
        if (u) seedUg.push(...u);
      }
      if (seedMs.length) payBadge = `重点岗薪 · 硕 ${fmtPayRange(Math.min(...seedMs), Math.max(...seedMs))}`;
      else if (seedUg.length) payBadge = `重点岗薪 · 本 ${fmtPayRange(Math.min(...seedUg), Math.max(...seedUg))}`;
    } else {
      const benches =
        (benchByNorm.get(norm)?.length ? benchByNorm.get(norm) : null) ||
        (lookupNorm && benchByNorm.get(lookupNorm)?.length ? benchByNorm.get(lookupNorm) : null) ||
        [];
      if (benches.length) {
        const lows = benches.map((b) => Number(b.low_wan)).filter((v) => Number.isFinite(v) && v > 0);
        const highs = benches.map((b) => Number(b.high_wan)).filter((v) => Number.isFinite(v) && v > 0);
        if (lows.length && highs.length) {
          payBadge = `公开行情 ${fmtPayRange(Math.min(...lows), Math.max(...highs))}`;
        }
      }
    }

    if (!payBadge && !seedObj && offerList.length === 0) return null;

    return {
      employer_name: seedObj?.company || canonicalName,
      master_id: masterId || null,
      has_flagship: Boolean(seedObj),
      track_count: seedObj ? (seedObj.positions || []).length : 0,
      offer_count: offerList.length,
      median_wan: ms.median ?? overall.median ?? null,
      pay_badge: payBadge || (seedObj ? `${seedObj.positions.length}条重点岗线` : ''),
    };
  }

  // Register flagship employers + aliases
  for (const emp of employerPositionsSeed) {
    const master = companyByNorm.get(normalizeCompanyName(emp.company));
    const hint = makeHint(emp.company, master?.id || null, emp);
    if (!hint) continue;
    for (const alias of [emp.company, ...(emp.aliases || [])]) {
      const na = normalizeCompanyName(alias);
      if (na && !payHintByNorm.has(na)) payHintByNorm.set(na, hint);
    }
  }

  // Register benchmark & offer companies (including enriched benchmarks not yet in company_master)
  for (const norm of new Set([...offersByNorm.keys(), ...benchByNorm.keys()])) {
    if (payHintByNorm.has(norm)) continue;
    const master = companyByNorm.get(norm);
    const seed = seedEmployerByNorm.get(norm);
    const disp = seed?.company || master?.short_name || master?.canonical_name || benchByNorm.get(norm)?.[0]?.company;
    if (!disp) continue;
    const hint = makeHint(disp, master?.id || null, seed || null, norm);
    if (hint) payHintByNorm.set(norm, hint);
  }
}

buildPayHintIndex();

export function getPayHintForCompany(name) {
  if (!name) return null;
  const n = normalizeCompanyName(name);
  if (n && payHintByNorm.has(n)) return payHintByNorm.get(n);
  for (const pb of extractParentBrandNames(name)) {
    const pn = normalizeCompanyName(pb);
    if (pn && payHintByNorm.has(pn)) return payHintByNorm.get(pn);
  }
  return null;
}

// Load all 12,829 jobs into memory once (~10MB) for instant sub-5ms multi-filter queries & facets
const allJobsCache = [];
let viewCountsMeta = {};
let viewOrderMeta = [
  '全部岗位',
  '最新发布',
  '即将截止',
  '央国企',
  '民企',
  '外企及合资',
  '银行金融',
  '事业单位及社会机构',
  '实习岗位',
  '其他岗位',
];
let latestPublishDate = '';

if (jobsDb) {
  const rows = jobsDb
    .prepare(
      `SELECT id, unique_key, company_name, company_norm, matched_employer, matched_master_id,
              has_flagship, ownership, finance_tag, positions, majors, degree_raw, degree_norm,
              job_type, batch_tags, locations, cohort, publish_date, start_date,
              deadline_text, deadline_date, source_url, apply_url, updated_date,
              record_status, link_audit, views, is_latest, is_urgent, is_intern, search_text
       FROM jobs_2027`
    )
    .all();

  for (const r of rows) {
    const views = safeJsonParse(r.views, []);
    const batchTags = safeJsonParse(r.batch_tags, []);
    const matchedNorm = normalizeCompanyName(r.matched_employer || r.company_name);
    const payHint =
      payHintByNorm.get(r.company_norm) ||
      payHintByNorm.get(matchedNorm) ||
      getPayHintForCompany(r.company_name) ||
      null;
    const masterRow =
      (payHint?.master_id ? companyById.get(payHint.master_id) : null) ||
      (r.matched_master_id ? companyById.get(r.matched_master_id) : null) ||
      companyByNorm.get(r.company_norm) ||
      companyByNorm.get(matchedNorm) ||
      null;
    if (r.publish_date && r.publish_date > latestPublishDate) {
      latestPublishDate = r.publish_date;
    }
    const parentInfo = getParentInfo(masterRow);
    const matchedEmployer = payHint?.employer_name || r.matched_employer || '';
    const officialSite = masterRow?.official_site || '';
    const logoInfo = resolveEntityLogo({
      name: r.company_name,
      matchedEmployer,
      officialSite,
      parentCompany: parentInfo.parent_company,
      parentOfficialSite: parentInfo.parent_official_site,
      applyUrl: r.apply_url || '',
      sourceUrl: r.source_url || '',
    });
    const applyEmail = extractApplyEmail(r.apply_url, r.source_url, r.positions);
    const applyChannel = detectApplyChannel(r.apply_url, r.source_url, r.link_audit, applyEmail);

    allJobsCache.push({
      id: r.id,
      unique_key: r.unique_key,
      company_name: r.company_name,
      company_norm: r.company_norm,
      matched_employer: matchedEmployer,
      matched_master_id: payHint?.master_id ?? r.matched_master_id ?? null,
      official_site: officialSite,
      parent_company: parentInfo.parent_company,
      parent_official_site: parentInfo.parent_official_site,
      logo_url: logoInfo.logo_url,
      logo_domain: logoInfo.logo_domain,
      apply_channel: applyChannel,
      apply_email: applyEmail,
      has_flagship: Boolean(r.has_flagship || payHint?.has_flagship),
      ownership: r.ownership || '性质待核',
      finance_tag: r.finance_tag || '',
      positions: r.positions || '',
      majors: r.majors || '',
      degree_raw: r.degree_raw || '',
      degree_norm: r.degree_norm || '不限/见公告',
      job_type: r.job_type || '',
      batch_tags: batchTags,
      locations: r.locations || '',
      cohort: r.cohort || '',
      publish_date: r.publish_date || '',
      start_date: r.start_date || '',
      deadline_text: r.deadline_text || '',
      deadline_date: r.deadline_date || '',
      source_url: r.source_url || '',
      apply_url: r.apply_url || '',
      updated_date: r.updated_date || '',
      record_status: r.record_status || '',
      link_audit: r.link_audit || '',
      views,
      view_set: new Set(views),
      is_latest: Boolean(r.is_latest),
      is_urgent: Boolean(r.is_urgent),
      is_intern: Boolean(r.is_intern),
      pay_hint: payHint,
      search_text: r.search_text || '',
    });
  }

  for (const row of jobsDb.prepare('SELECT key, value FROM jobs_meta').all()) {
    if (row.key === 'view_counts') viewCountsMeta = safeJsonParse(row.value, {});
    if (row.key === 'view_order') viewOrderMeta = safeJsonParse(row.value, viewOrderMeta);
  }
}

function serializeJob(j, todayIso) {
  const safeToday =
    typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? todayIso
      : getLocalTodayIso();
  const daysLeft = diffDaysFromToday(j.deadline_date, safeToday);
  const isExpired = daysLeft !== null && daysLeft < 0;
  const isUrgentLive = daysLeft !== null ? daysLeft >= 0 && daysLeft <= 7 : false;
  return {
    id: j.id,
    unique_key: j.unique_key,
    company_name: j.company_name,
    matched_employer: j.matched_employer,
    matched_master_id: j.matched_master_id,
    official_site: j.official_site,
    parent_company: j.parent_company,
    parent_official_site: j.parent_official_site,
    logo_url: j.logo_url,
    logo_domain: j.logo_domain,
    apply_channel: j.apply_channel,
    apply_email: j.apply_email,
    has_flagship: j.has_flagship,
    ownership: j.ownership,
    finance_tag: j.finance_tag,
    positions: j.positions,
    majors: j.majors,
    degree_raw: j.degree_raw,
    degree_norm: j.degree_norm,
    job_type: j.job_type,
    batch_tags: j.batch_tags,
    locations: j.locations,
    cohort: j.cohort,
    publish_date: j.publish_date,
    start_date: j.start_date,
    deadline_text: j.deadline_text,
    deadline_date: j.deadline_date,
    days_left: daysLeft,
    is_expired: isExpired,
    source_url: j.source_url,
    apply_url: j.apply_url,
    updated_date: j.updated_date,
    record_status: j.record_status,
    link_audit: j.link_audit,
    views: j.views,
    is_latest: j.is_latest,
    is_urgent: isUrgentLive,
    is_intern: j.is_intern,
    pay_hint: j.pay_hint,
  };
}

function computeLiveDeadlineSummary(todayIso = getLocalTodayIso()) {
  let urgentLive = 0;
  let expiredCount = 0;
  let withPay = 0;
  let withDeadline = 0;
  for (const j of allJobsCache) {
    if (j.pay_hint) withPay++;
    if (j.deadline_date) {
      withDeadline++;
      const d = diffDaysFromToday(j.deadline_date, todayIso);
      if (d !== null) {
        if (d < 0) expiredCount++;
        else if (d <= 7) urgentLive++;
      }
    }
  }
  return { urgentLive, expiredCount, withPay, withDeadline };
}

export function getJobsOverviewStats() {
  const todayIso = getLocalTodayIso();
  const { urgentLive, expiredCount, withPay, withDeadline } = computeLiveDeadlineSummary(todayIso);
  return {
    total: allJobsCache.length,
    latest_count: viewCountsMeta['最新发布'] || 0,
    urgent_count: urgentLive > 0 ? urgentLive : viewCountsMeta['即将截止'] || 0,
    expired_count: expiredCount,
    soe_count: viewCountsMeta['央国企'] || 0,
    intern_count: viewCountsMeta['实习岗位'] || 0,
    with_pay_hint: withPay,
    with_deadline: withDeadline,
    latest_publish_date: latestPublishDate,
  };
}

export function getJobsFacets() {
  const cityCounts = new Map();
  const degreeCounts = new Map();
  const batchCounts = new Map();
  const ownershipCounts = new Map();
  const cohortCounts = new Map();

  for (const j of allJobsCache) {
    degreeCounts.set(j.degree_norm, (degreeCounts.get(j.degree_norm) || 0) + 1);
    ownershipCounts.set(j.ownership, (ownershipCounts.get(j.ownership) || 0) + 1);
    for (const bt of j.batch_tags) {
      batchCounts.set(bt, (batchCounts.get(bt) || 0) + 1);
    }
    if (j.locations) {
      const seenCity = new Set();
      for (const c of j.locations.split('、')) {
        const clean = c.trim();
        if (clean && clean.length <= 6 && !seenCity.has(clean)) {
          seenCity.add(clean);
          cityCounts.set(clean, (cityCounts.get(clean) || 0) + 1);
        }
      }
    }
    for (const yr of ['2027届', '2026届', '2028届']) {
      if (j.cohort.includes(yr)) {
        cohortCounts.set(yr, (cohortCounts.get(yr) || 0) + 1);
      }
    }
  }

  const toSorted = (m, limit = 24) =>
    Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([value, count]) => ({ value, count }));

  const overview = getJobsOverviewStats();
  const views = viewOrderMeta.map((name) => ({
    value: name,
    count:
      name === '全部岗位'
        ? allJobsCache.length
        : name === '即将截止'
          ? overview.urgent_count
          : viewCountsMeta[name] || 0,
  }));

  return {
    ...overview,
    views,
    cities: toSorted(cityCounts, 24),
    degrees: toSorted(degreeCounts, 10),
    batches: toSorted(batchCounts, 10),
    ownerships: toSorted(ownershipCounts, 10),
    cohorts: ['2027届', '2026届', '2028届']
      .filter((k) => cohortCounts.has(k))
      .map((value) => ({ value, count: cohortCounts.get(value) })),
  };
}

export function searchJobs({
  view = '全部岗位',
  q = '',
  city = '',
  degree = '',
  batch = '',
  cohort = '',
  ownership = '',
  has_deadline = false,
  has_pay = false,
  hide_expired = false,
  keys = '',
  sort = 'latest',
  page = 1,
  pageSize = 20,
}) {
  const todayIso = getLocalTodayIso();
  const { urgentLive } = computeLiveDeadlineSummary(todayIso);
  const useLiveUrgent = urgentLive > 0;
  const effectiveHideExpired = Boolean(hide_expired || view === '即将截止');

  const qLower = String(q || '').trim().toLowerCase();
  // Support OR groups separated by `|` (e.g. "算法|后端") and AND tokens separated by whitespace
  const orGroups = qLower
    ? qLower
        .split('|')
        .map((g) => g.trim().split(/\s+/).filter(Boolean))
        .filter((g) => g.length > 0)
    : [];

  // Support comma-separated multi-city OR matching (e.g. "上海,北京,深圳")
  const cityTerms = city
    ? Array.from(
        new Set(
          String(city)
            .split(/[,，、]/)
            .map((c) => c.trim())
            .filter(Boolean)
            .flatMap((c) => expandRegionTerms(c))
        )
      )
    : [];
  const keySet = keys
    ? new Set(
        String(keys)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    : null;

  const matched = [];
  let urgentInSlice = 0;
  let expiredInSlice = 0;
  let payInSlice = 0;

  for (const j of allJobsCache) {
    if (keySet && !keySet.has(j.unique_key)) continue;

    const daysLeft = diffDaysFromToday(j.deadline_date, todayIso);
    const isExpired = daysLeft !== null && daysLeft < 0;
    const isUrgentLive = useLiveUrgent
      ? daysLeft !== null && daysLeft >= 0 && daysLeft <= 7
      : Boolean(j.is_urgent);

    if (effectiveHideExpired && isExpired) continue;
    if (view === '即将截止') {
      if (!isUrgentLive) continue;
    } else if (view && view !== '全部岗位' && !j.view_set.has(view)) {
      continue;
    }

    if (degree && j.degree_norm !== degree) continue;
    if (ownership && j.ownership !== ownership && !j.view_set.has(ownership)) continue;
    if (batch && !j.batch_tags.includes(batch)) continue;
    if (cohort && !j.cohort.includes(cohort)) continue;
    if (has_deadline && !j.deadline_date) continue;
    if (has_pay && !j.pay_hint) continue;
    if (cityTerms.length && !cityMatchesRegion(j.locations, cityTerms)) continue;
    if (
      orGroups.length &&
      !orGroups.some((tokens) => tokens.every((t) => j.search_text.includes(t)))
    ) {
      continue;
    }

    if (isUrgentLive) urgentInSlice++;
    if (isExpired) expiredInSlice++;
    if (j.pay_hint) payInSlice++;
    matched.push({ job: j, daysLeft, isExpired });
  }

  matched.sort((a, b) => {
    if (sort === 'urgent') {
      // Upcoming (daysLeft >= 0) first sorted soonest-first, then rolling (null), then expired (<0)
      const rank = (x) => (x.daysLeft !== null && x.daysLeft >= 0 ? 0 : x.daysLeft === null ? 1 : 2);
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;
      if (ra === 0 && a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
      return b.job.publish_date.localeCompare(a.job.publish_date);
    }
    if (sort === 'pay_first') {
      if (a.isExpired !== b.isExpired) return a.isExpired ? 1 : -1;
      const pa = (a.job.has_flagship ? 1000 : 0) + (a.job.pay_hint?.offer_count || 0) * 5 + (a.job.pay_hint ? 50 : 0);
      const pb = (b.job.has_flagship ? 1000 : 0) + (b.job.pay_hint?.offer_count || 0) * 5 + (b.job.pay_hint ? 50 : 0);
      if (pb !== pa) return pb - pa;
      return b.job.publish_date.localeCompare(a.job.publish_date);
    }
    // default 'latest'
    if (b.job.publish_date !== a.job.publish_date) return b.job.publish_date.localeCompare(a.job.publish_date);
    return (b.job.pay_hint ? 1 : 0) - (a.job.pay_hint ? 1 : 0);
  });

  const p = Math.max(1, Number(page) || 1);
  const ps = Math.min(50, Math.max(6, Number(pageSize) || 20));
  const total = matched.length;
  const start = (p - 1) * ps;

  return {
    total,
    page: p,
    page_size: ps,
    total_pages: Math.max(1, Math.ceil(total / ps)),
    slice_stats: {
      urgent_count: urgentInSlice,
      expired_count: expiredInSlice,
      with_pay_count: payInSlice,
    },
    items: matched.slice(start, start + ps).map((x) => serializeJob(x.job, todayIso)),
  };
}

/**
 * Find live 2027 open recruitment postings matching a given employer (for EmployerDrawer linkage).
 */
export function getOpenJobsForEmployer(displayName, matchNorms, masterId) {
  if (!allJobsCache.length) return [];
  const isOd = /od|外包|德科/i.test(displayName);
  const isHiSilicon = /海思/.test(displayName);
  const targetNorm = normalizeCompanyName(displayName);

  const hits = [];
  for (const j of allJobsCache) {
    if (!isOd && /od|外包/i.test(j.company_name)) continue;
    if (!isHiSilicon && displayName === '华为' && /海思/.test(j.company_name)) continue;

    let ok = false;
    if (masterId && j.matched_master_id && Number(j.matched_master_id) === Number(masterId)) {
      ok = true;
    } else if (matchNorms.has(j.company_norm)) {
      ok = true;
    } else if (j.matched_employer && matchNorms.has(normalizeCompanyName(j.matched_employer))) {
      ok = true;
    } else if (targetNorm.length >= 3 && j.company_norm.startsWith(targetNorm) && j.company_norm.length <= targetNorm.length + 5) {
      ok = true;
    }
    if (ok) hits.push(j);
  }

  const todayIso = getLocalTodayIso();
  hits.sort((a, b) => {
    const da = diffDaysFromToday(a.deadline_date, todayIso);
    const db = diffDaysFromToday(b.deadline_date, todayIso);
    const expA = da !== null && da < 0 ? 1 : 0;
    const expB = db !== null && db < 0 ? 1 : 0;
    if (expA !== expB) return expA - expB;
    const urgA = da !== null && da >= 0 && da <= 7 ? 1 : 0;
    const urgB = db !== null && db >= 0 && db <= 7 ? 1 : 0;
    if (urgA !== urgB) return urgB - urgA;
    return b.publish_date.localeCompare(a.publish_date);
  });

  return hits.slice(0, 30).map((j) => serializeJob(j, todayIso));
}

/**
 * Group 2027 campus recruitment jobs with explicit deadline_date by day for a given YYYY-MM month.
 */
export function getJobsDeadlineCalendar(monthStr = '') {
  const todayIso = getLocalTodayIso();
  const ym = /^\d{4}-\d{2}$/.test(String(monthStr || '').trim())
    ? String(monthStr).trim()
    : todayIso.slice(0, 7);

  const byDate = new Map();
  let totalInMonth = 0;

  for (const j of allJobsCache) {
    if (!j.deadline_date || !j.deadline_date.startsWith(ym + '-')) continue;
    totalInMonth++;
    if (!byDate.has(j.deadline_date)) byDate.set(j.deadline_date, []);
    byDate.get(j.deadline_date).push(j);
  }

  const days = {};
  for (const [date, list] of byDate.entries()) {
    // Sort flagship / historical-pay-linked / SOE jobs first for each day
    list.sort((a, b) => {
      const sa = (a.has_flagship ? 100 : 0) + (a.pay_hint ? 40 : 0) + (a.ownership === '央国企' ? 10 : 0);
      const sb = (b.has_flagship ? 100 : 0) + (b.pay_hint ? 40 : 0) + (b.ownership === '央国企' ? 10 : 0);
      if (sb !== sa) return sb - sa;
      return b.publish_date.localeCompare(a.publish_date);
    });
    days[date] = {
      count: list.length,
      with_pay_count: list.filter((x) => Boolean(x.pay_hint)).length,
      items: list.slice(0, 40).map((j) => serializeJob(j, todayIso)),
    };
  }

  return {
    month: ym,
    total_in_month: totalInMonth,
    days,
  };
}
