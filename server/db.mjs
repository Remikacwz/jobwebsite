import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(ROOT_DIR, 'data');

export const db = new DatabaseSync(path.join(DATA_DIR, 'index.db'));

function readJson(filename) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));
}

export const webBenchmarks = readJson('web_offer_benchmarks.json');
export const employerPositionsSeed = readJson('employer_positions_seed.json');
export const companySeed = readJson('company_seed.json');
export const companyCurated = readJson('company_curated.json');
export const taxonomy = readJson('industry_taxonomy.json');

export const SOE_OWNERSHIPS = new Set([
  '央企',
  '地方国企',
  '国有金融',
  '国有控股',
  '中央文化企业',
  '国央企/国有单位',
  '国企',
  '国有银行',
  '政策性银行',
  '科研院所',
]);

export function isSoeOwnership(ownership) {
  if (!ownership) return false;
  if (SOE_OWNERSHIPS.has(ownership)) return true;
  return /央企|国企|国有|事业|科研院所|政策性银行/.test(ownership);
}

export function normalizeOwnershipLabel(raw) {
  if (!raw) return '其他';
  const s = String(raw).trim();
  if (!s) return '其他';
  if (s.includes('央企') || s === '中央文化企业') return '央企';
  if (s.includes('国有金融') || s.includes('国有银行') || s.includes('政策性银行')) return '国有金融';
  if (s.includes('地方国企')) return '地方国企';
  if (s.includes('国有控股')) return '国有控股';
  if (s.includes('国央企') || s === '国企') return '国央企';
  if (s.includes('科研院所')) return '科研院所';
  if (s.includes('外企')) return '外企';
  if (s.includes('民企') || s.includes('私企')) return '民企';
  return s;
}

const SUFFIX_RE = /(股份有限公司|有限责任公司|集团有限公司|有限公司|集团|总公司|控股|股份)$/g;

export function normalizeCompanyName(name) {
  if (!name) return '';
  let s = String(name)
    .trim()
    .toLowerCase()
    .replace(/[\s（）()【】\[\]·•\-—_,，、.。]/g, '');
  for (let i = 0; i < 3; i++) {
    const next = s.replace(SUFFIX_RE, '');
    if (next === s) break;
    s = next;
  }
  return s;
}

export function parsePayBounds(text) {
  if (!text) return null;
  const s = String(text);
  const nums = [];
  const rangeMatch = s.match(/(\d+(?:\.\d+)?)\s*[—–\-~～至到]\s*(\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (a > 0 && b > 0) return [Math.min(a, b), Math.max(a, b)];
  }
  const singleMatch = s.match(/(\d+(?:\.\d+)?)\s*[wW万]/);
  if (singleMatch) {
    const v = Number(singleMatch[1]);
    if (v > 0) return [v, v];
  }
  return nums.length ? [Math.min(...nums), Math.max(...nums)] : null;
}

export function fmtWan(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '';
  const rounded = Math.round(Number(n) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function fmtPayRange(low, high) {
  if (low == null && high == null) return '';
  if (low == null) return `${fmtWan(high)}万`;
  if (high == null) return `${fmtWan(low)}万`;
  const a = Math.min(low, high);
  const b = Math.max(low, high);
  if (Math.abs(a - b) < 0.5) return `约${fmtWan(a)}万`;
  return `${fmtWan(a)}–${fmtWan(b)}万`;
}

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const frac = idx - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

export function computePayStats(values) {
  const valid = values
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v) && v >= 3 && v <= 300)
    .sort((a, b) => a - b);
  if (!valid.length) {
    return { count: 0, min: null, p25: null, median: null, p75: null, max: null, avg: null };
  }
  const sum = valid.reduce((acc, v) => acc + v, 0);
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return {
    count: valid.length,
    min: r1(valid[0]),
    p25: r1(percentile(valid, 0.25)),
    median: r1(percentile(valid, 0.5)),
    p75: r1(percentile(valid, 0.75)),
    max: r1(valid[valid.length - 1]),
    avg: r1(sum / valid.length),
  };
}

// Build fast in-memory indexes on startup
export const companyMasterRows = db
  .prepare(
    'SELECT id, canonical_name, short_name, parent_id, ownership, industry, hq_city, official_site, source FROM company_master'
  )
  .all();

export const companyAliasRows = db
  .prepare('SELECT alias, company_id FROM company_alias')
  .all();

export const companyById = new Map();
export const companyByNorm = new Map();
export const aliasesByCompanyId = new Map();

export function getParentInfo(masterRow) {
  if (!masterRow?.parent_id) return { parent_company: '', parent_official_site: '' };
  const visited = new Set([masterRow.id]);
  let curr = companyById.get(masterRow.parent_id);
  let firstName = '';
  for (let depth = 0; depth < 4 && curr && !visited.has(curr.id); depth++) {
    visited.add(curr.id);
    if (!firstName) firstName = curr.short_name || curr.canonical_name || '';
    if (curr.official_site && curr.official_site.trim()) {
      return {
        parent_company: curr.short_name || curr.canonical_name || firstName,
        parent_official_site: curr.official_site.trim(),
      };
    }
    curr = curr.parent_id ? companyById.get(curr.parent_id) : null;
  }
  return { parent_company: firstName, parent_official_site: '' };
}

for (const row of companyMasterRows) {
  companyById.set(row.id, row);
  const n1 = normalizeCompanyName(row.canonical_name);
  if (n1 && !companyByNorm.has(n1)) companyByNorm.set(n1, row);
  if (row.short_name) {
    const n2 = normalizeCompanyName(row.short_name);
    if (n2 && !companyByNorm.has(n2)) companyByNorm.set(n2, row);
  }
}

for (const row of companyAliasRows) {
  const target = companyById.get(row.company_id);
  if (!target) continue;
  if (!aliasesByCompanyId.has(row.company_id)) {
    aliasesByCompanyId.set(row.company_id, []);
  }
  aliasesByCompanyId.get(row.company_id).push(row.alias);
  const na = normalizeCompanyName(row.alias);
  if (na && !companyByNorm.has(na)) companyByNorm.set(na, target);
}

// Index employer_positions_seed by normalized name and aliases
export const seedEmployerByNorm = new Map();
export const seedEmployerByName = new Map();
for (const emp of employerPositionsSeed) {
  seedEmployerByName.set(emp.company, emp);
  const n0 = normalizeCompanyName(emp.company);
  if (n0) seedEmployerByNorm.set(n0, emp);
  for (const a of emp.aliases || []) {
    const na = normalizeCompanyName(a);
    if (na && !seedEmployerByNorm.has(na)) seedEmployerByNorm.set(na, emp);
  }
}

// Pre-compute offer counts per company_id and per normalized company string
export const offerCountByCompanyId = new Map();
export const offerCountByNormName = new Map();
export const allValidOffersCache = db
  .prepare(`
    SELECT
      oc.chunk_id, oc.document_id, oc.file_name, oc.school, oc.school_tier,
      oc.major_group, oc.degree, oc.locations, oc.company, oc.role,
      oc.content, oc.document_date, oc.city, oc.pay_text, oc.annual_wan, oc.ownership,
      op.source_type, op.monthly_wan, op.months, op.bonus_wan, op.bonus_months,
      op.allowance_wan, op.one_off_wan, op.stock_total_wan, op.stock_years,
      op.stated_total_wan, op.cash_annual_wan, op.caliber, op.flags, op.review_status,
      op.company_key, op.company_id, op.city AS pay_city, op.degree AS pay_degree, op.year
    FROM offer_cases oc
    LEFT JOIN offer_pay op ON oc.chunk_id = op.chunk_id
    WHERE COALESCE(op.review_status, 'auto') != '已排除'
      AND COALESCE(op.source_type, '个人Offer') != '网络统计/评论'
  `)
  .all();

for (const row of allValidOffersCache) {
  if (row.company_id) {
    offerCountByCompanyId.set(row.company_id, (offerCountByCompanyId.get(row.company_id) || 0) + 1);
  }
  const n = normalizeCompanyName(row.company || row.company_key);
  if (n) {
    offerCountByNormName.set(n, (offerCountByNormName.get(n) || 0) + 1);
  }
}

export const benchmarkCountByNormName = new Map();
for (const b of webBenchmarks) {
  const n = normalizeCompanyName(b.company);
  if (n) {
    benchmarkCountByNormName.set(n, (benchmarkCountByNormName.get(n) || 0) + 1);
  }
}

// Expand region/province/cluster into concrete city keywords
export function expandRegionTerms(region) {
  const r = String(region || '').trim();
  if (!r || r === '全国' || r === '全部') return [];
  const terms = new Set([r]);
  const clean = r.replace(/[省市]$/, '');
  if (clean) terms.add(clean);
  if (taxonomy.cluster_to_cities[r]) {
    for (const c of taxonomy.cluster_to_cities[r]) terms.add(c);
  }
  if (taxonomy.cluster_to_cities[clean]) {
    for (const c of taxonomy.cluster_to_cities[clean]) terms.add(c);
  }
  if (taxonomy.region_aliases[r]) {
    for (const c of taxonomy.region_aliases[r]) terms.add(c);
  }
  if (taxonomy.region_aliases[clean]) {
    for (const c of taxonomy.region_aliases[clean]) terms.add(c);
  }
  return Array.from(terms).filter(Boolean);
}

export function cityMatchesRegion(cityText, regionTerms) {
  if (!regionTerms || !regionTerms.length) return true;
  if (!cityText) return false;
  const txt = String(cityText);
  return regionTerms.some((t) => txt.includes(t));
}

export function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  if (typeof str !== 'string') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}
