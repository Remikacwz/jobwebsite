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
export const employerEnrichment = fs.existsSync(path.join(DATA_DIR, 'employer_enrichment.json'))
  ? readJson('employer_enrichment.json')
  : [];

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

export const enrichmentByNorm = new Map();
const enrichedCompDegKeys = new Set();
for (const item of employerEnrichment) {
  const allNames = [item.company, ...(item.aliases || [])].filter(Boolean);
  const norms = new Set(allNames.map((nm) => normalizeCompanyName(nm)).filter(Boolean));
  for (const n of norms) {
    if (!enrichmentByNorm.has(n)) enrichmentByNorm.set(n, item);
  }
  for (const b of item.benchmarks || []) {
    const deg = b.degree || '硕士';
    for (const n of norms) {
      enrichedCompDegKeys.add(`${n}|${deg}`);
    }
  }
}

// Supersede legacy raw web_offer_benchmarks rows when freshly verified enrichment covers the same (company, degree)
const keptLegacy = webBenchmarks.filter((b) => {
  const deg = b.degree || '硕士';
  const rawNames = [b.company, ...(b.aliases || [])].filter(Boolean);
  for (const nm of rawNames) {
    const n = normalizeCompanyName(nm);
    if (n && enrichedCompDegKeys.has(`${n}|${deg}`)) return false;
  }
  return true;
});
webBenchmarks.splice(0, webBenchmarks.length, ...keptLegacy);

let enrBenchIdx = 0;
for (const item of employerEnrichment) {
  for (const b of item.benchmarks || []) {
    enrBenchIdx++;
    webBenchmarks.push({
      id: `enr_${enrBenchIdx}`,
      major_group: b.major_group || '其他',
      sub_majors: [],
      company: item.company,
      aliases: item.aliases || [],
      ownership: item.ownership || '',
      role: b.role || '校招综合岗',
      degree: b.degree || '硕士',
      cities: b.cities || (item.hq_city ? [item.hq_city] : []),
      school_tiers: ['985', '211', '强双非'],
      low_wan: Number(b.low_wan),
      high_wan: Number(b.high_wan),
      year: item.verified_year || '2026',
      source_label: item.source_label || '官方校招与公开行情',
      note: b.note || item.campus_note || '',
      source_url: item.official_site || '',
      enriched: true,
    });
  }
}

export function extractParentBrandNames(rawName) {
  const raw = String(rawName || '').trim();
  if (!raw) return [];
  const out = new Set();
  // 1. Extract bracketed short name e.g. "上海浦东发展银行股份有限公司（浦发银行）" -> "浦发银行"
  const parenMatch = raw.match(/[（(]([^）)]{2,20})[）)]/);
  if (parenMatch) out.add(parenMatch[1].trim());
  const stripped = raw.replace(/[（(][^）)]*[）)]/g, '').trim();
  if (stripped && stripped !== raw) out.add(stripped);

  // 2. Strip bank / SOE / major-group branch suffixes: XX分行 / XX支行 / XX省分公司 / 事业群
  const brandPrefixRules = [
    [/^中国移动(?:通信集团)?/, '中国移动'],
    [/^中国电信(?:股份)?/, '中国电信'],
    [/^中国联通|^中国联合网络通信|^联通数字/, '中国联通'],
    [/^中国铁塔/, '中国铁塔'],
    [/^国网|^国家电网/, '国家电网'],
    [/^南网|^南方电网|^(?:广东|广西|云南|贵州|海南)电网/, '南方电网'],
    [/^华为(?!od|外包|德科|海思)/i, '华为'],
    [/^(?:杭州)?网易/, '网易'],
    [/^淘宝|^淘天|^天猫|^阿里(?!健康)/, '阿里巴巴'],
    [/^腾讯/, '腾讯'],
    [/^字节跳动|^抖音/, '字节跳动'],
    [/^北方华创/, '北方华创'],
    [/^(?:江苏)?长电科技/, '长电科技'],
    [/^中国宝武|^宝钢|^武钢/, '中国宝武'],
    [/^(?:[\u4e00-\u9fa5]{2,4})?新东方/, '新东方'],
    [/^中石化|^中国石化|^中国石油化工/, '中国石化'],
    [/^中石油|^中国石油(?!化工)/, '中国石油'],
    [/^中海油|^中国海油|^中国海洋石油/, '中国海油'],
    [/^人保财险|^人保寿险|^人保健康|^人保科技|^人保资产|^中国人保|^中国人民保险|^中国人民财产保险|^中国人民人寿保险/, '中国人保'],
    [/^中国太保|^中国太平洋|^太平洋产险|^太平洋寿险|^太保/, '中国太保'],
    [/^中国人寿|^国寿/, '中国人寿'],
    [/^中国太平|^太平人寿|^太平财险|^太平养老|^太平资产|^太平金科/, '中国太平'],
    [/^中国平安|^平安银行|^平安证券|^平安科技|^平安产险|^平安人寿|^平安养老|^平安健康|^平安理财|^平安资管|^平安信托|^平安普惠|^平安利顺/, '中国平安'],
    [/^泰康/, '泰康资产'],
    [/^中国光大|^光大银行|^光大证券|^光大科技|^光大永明|^光大信托|^光大理财/, '中国光大集团'],
    [/^中信证券/, '中信证券'],
    [/^中信建投/, '中信建投'],
    [/^中信银行/, '中信银行'],
    [/^广发证券/, '广发证券'],
    [/^国泰君安|^国泰海通|^海通证券/, '国泰君安'],
    [/^招商证券/, '招商证券'],
    [/^中信期货/, '中信期货'],
    [/^东方财富/, '东方财富'],
    [/^中国中化/, '中国中化'],
    [/^中冶南方/, '中冶南方'],
    [/^中冶京诚/, '中冶京诚'],
    [/^中冶赛迪/, '中冶赛迪'],
    [/^中国联合工程/, '中国联合工程'],
    [/^中国寰球工程|^寰球工程/, '中国寰球工程'],
    [/^上海建科/, '上海建科'],
    [/^华侨城|欢乐谷/, '华侨城'],
    [/^中国旅游|^中旅|^中国中免|^中免/, '中国旅游集团'],
    [/^龙湖/, '龙湖集团'],
    [/^万物云|^万科物业/, '万物云'],
    [/^万科/, '万科'],
    [/^绿城/, '绿城中国'],
    [/^越秀/, '越秀集团'],
    [/^厦门象屿|^象屿/, '厦门象屿'],
    [/^物产中大/, '物产中大'],
    [/^厦门国贸|^国贸控股|^国贸股份/, '厦门国贸'],
    [/^浙江交投|^浙江省?交通(?:投资)?集团|^浙江交工/, '浙江交投'],
    [/^江苏交控|^江苏交通控股/, '江苏交控'],
    [/^四川路桥/, '四川路桥'],
    [/^广东交通|^广东省交通集团/, '广东交通集团'],
    [/^北京建工/, '北京建工'],
    [/^北京地铁/, '北京地铁'],
    [/^上海申通地铁|^申通地铁/, '上海申通地铁'],
    [/^广州地铁/, '广州地铁'],
    [/^深圳地铁|^深铁/, '深圳地铁'],
    [/^杭州地铁/, '杭州地铁'],
    [/^南京地铁/, '南京地铁'],
    [/^华阳集团|^华阳通用|^华阳多媒体/, '华阳集团'],
    [/^三花智控|^三花控股/, '三花智控'],
    [/^福建(?:省)?三钢/, '福建三钢'],
    [/^南山集团|^南山铝业/, '南山集团'],
    [/^莉莉丝/, '莉莉丝游戏'],
    [/^吉比特|^雷霆游戏/, '吉比特'],
    [/^心动(?:公司|网络)/, '心动公司'],
    [/^沐瞳/, '沐瞳科技'],
    [/^点点互动/, '点点互动'],
    [/^冰川网络/, '冰川网络'],
    [/^申万宏源/, '申万宏源'],
    [/^中国银河证券|^银河证券/, '中国银河证券'],
    [/^国信证券/, '国信证券'],
    [/^兴业证券/, '兴业证券'],
    [/^东方证券/, '东方证券'],
    [/^浙商证券/, '浙商证券'],
    [/^长江证券/, '长江证券'],
    [/^财通证券/, '财通证券'],
    [/^国金证券/, '国金证券'],
    [/^易方达/, '易方达基金'],
    [/^华夏基金/, '华夏基金'],
    [/^广发基金/, '广发基金'],
    [/^南方基金/, '南方基金'],
    [/^博时基金/, '博时基金'],
    [/^汇添富/, '汇添富基金'],
    [/^富国基金/, '富国基金'],
    [/^招商基金/, '招商基金'],
    [/^鹏华基金/, '鹏华基金'],
    [/^中欧基金/, '中欧基金'],
    [/^景顺长城/, '景顺长城'],
    [/^银华基金/, '银华基金'],
    [/^兴证全球|^兴全基金/, '兴证全球'],
    [/^万家基金/, '万家基金'],
    [/^中国信达|^信达资产/, '中国信达'],
    [/^中国东方资产/, '中国东方资产'],
    [/^中国农业发展银行|^农发行/, '中国农业发展银行'],
    [/^渣打银行/, '渣打银行'],
    [/^浙江泰隆商业银行|^泰隆银行/, '浙江泰隆商业银行'],
    [/^中国铁路|^国铁集团/, '中国铁路'],
    [/^中国国际航空|^国航/, '中国国航'],
    [/^上港集团|^上海国际港务/, '上港集团'],
    [/^招商港口/, '招商港口'],
    [/^上海机场|^浦东国际机场|^虹桥国际机场/, '上海机场'],
    [/^深圳机场/, '深圳机场'],
    [/^中储粮|^中国储备粮/, '中储粮'],
    [/^中集/, '中集集团'],
    [/^恒力/, '恒力集团'],
    [/^沙钢/, '沙钢集团'],
    [/^巨化/, '巨化集团'],
    [/^中信泰富特钢|^中信特钢/, '中信特钢'],
    [/^中天科技/, '中天科技'],
    [/^德力西/, '德力西'],
    [/^星网锐捷/, '星网锐捷'],
    [/^正大(?:集团|食品|农牧|制药|康地|卜蜂)/, '正大集团'],
    [/^李锦记/, '李锦记'],
    [/^亿滋/, '亿滋中国'],
    [/^太古可口可乐|^中粮可口可乐|^可口可乐/, '可口可乐中国'],
    [/^百威/, '百威中国'],
    [/^玛氏/, '玛氏中国'],
    [/^星巴克/, '星巴克中国'],
    [/^麦当劳|^金拱门/, '麦当劳中国'],
    [/^中国邮政储蓄银行|^邮储银行/, '邮储银行'],
    [/^中国邮政(?!储蓄)/, '中国邮政'],
    [/^中国建筑(?!材料)|^中建(?:[一二三四五六七八]局|科工|装饰|安装|方程|交通|市政|国际|设计|西南|西北|东北|上海|北京|深圳|新疆|西部|海峡|港务|土木|地下|丝路|生态环境|发展|城发|港航|电力|铁路|电子|科技|幕墙|钢构)/, '中国建筑'],
    [/^中国铁建|^中铁建|^中铁(?:十一|十二|十三|十四|十五|十六|十七|十八|十九|二十[一二三四五]?|建设|城建|房地产|物资)/, '中国铁建'],
    [/^中国中铁|^中铁(?!建|建设|十一|十二|十三|十四|十五|十六|十七|十八|十九|二十|城建|房地产|物资)/, '中国中铁'],
    [/^中国交建|^中国交通建设|^中交(?!通)/, '中国交建'],
    [/^中国电建|^中国电力建设|^中国水利水电|^中国水电/, '中国电建'],
    [/^中国能建|^中国能源建设|^中能建|^中国电力工程顾问/, '中国能建'],
    [/^中国华能|^华能/, '中国华能'],
    [/^国家能源|^国能(?!建)/, '国家能源集团'],
    [/^中国大唐|^大唐(?:发电|新能源|国际|科研|电力|环境|煤炭|财务|资本|黑龙江|吉林|辽宁|山东|山西|陕西|河南|河北|江苏|浙江|广东|广西|云南|贵州|四川|重庆|湖南|湖北|江西|福建|安徽|甘肃|青海|宁夏|新疆|内蒙古|西藏|海南)/, '中国大唐'],
    [/^中国华电|^华电(?!子|电控)/, '中国华电'],
    [/^国家电投|^国家电力投资/, '国家电投'],
    [/^中国三峡|^长江三峡|^三峡(?:新能源|能源|水利|电力|资本|国际|科技|建工|基地|上海|湖北|四川|云南|广东|福建|江苏)/, '三峡集团'],
    [/^中国广核|^中广核/, '中国广核集团'],
    [/^中国核工业|^中国核电|^中核(?!心)/, '中国核工业集团'],
    [/^中国航空工业|^(?:汉中|新乡)?航空工业|^(?:陕西|昌河)飞机工业|^中航(?:工业|西飞|成飞|沈飞|贵飞|洪都|昌飞|哈飞|通飞|光电|机载|电子|飞机|动控|重机|国际|证券|信托|财务|期货|电测|凯迈|洛阳|雷达|计算|自控)/, '航空工业'],
    [/^中国航天科技|^航天科技|^航天[一四五六七八九十一]+院/, '航天科技'],
    [/^中国航天科工|^航天科工/, '中国航天科工'],
    [/^中国电科|^中国电子科技|^中电科|^电科/, '中国电科'],
    [/^中国船舶|^中船/, '中国船舶'],
    [/^中国兵器|^兵器工业|^兵器装备/, '中国兵器'],
    [/^中国航发|^中国航空发动机|^航发/, '中国航发'],
    [/^(?:株洲)?中车时代电气|^时代电气/, '时代电气'],
    [/^中国中车|^中车/, '中国中车'],
    [/^中国保利|^保利/, '保利集团'],
    [/^中国五矿|^五矿/, '中国五矿'],
    [/^中国铝业|^中铝/, '中国铝业集团'],
    [/^中国化学|^中化学/, '中国化学'],
    [/^中国远洋|^(?:舟山|扬州|深圳|上海|广州|大连|天津|青岛|厦门|海南)?中远海运/, '中远海运'],
    [/^招商局/, '招商局'],
    [/^中粮/, '中粮集团'],
    [/^中国建材|^中建材/, '中国建材集团'],
    [/^上海电气/, '上海电气'],
    [/^东方电气|^中国东方电气/, '东方电气'],
    [/^中物院/, '中物院软件中心'],
    [/^远景(?:能源|动力|智能|科技)/, '远景能源'],
    [/^华润电力/, '华润电力控股有限公司'],
    [/^华润双鹤/, '华润双鹤'],
    [/^华润燃气/, '华润燃气'],
    [/^华润/, '华润集团'],
    [/^美团/, '美团'],
    [/^比亚迪/, '比亚迪'],
    [/^宁德时代/, '宁德时代'],
    [/^小红书|^行吟信息科技/, '小红书'],
    [/^飞猪|^盒马/, '阿里巴巴'],
    [/^(?:深圳市)?大疆创新/, '大疆'],
    [/^(?:浙江)?吉利(?:控股|科技)/, '吉利汽车'],
    [/^中国一汽|^中国第一汽车|^一汽/, '中国一汽'],
    [/^东风岚图|^岚图汽车/, '岚图汽车'],
    [/^深蓝汽车|^长安深蓝/, '深蓝汽车'],
    [/^东风汽车|^东风柳州|^东风本田|^东风日产|^东风商用车|^东风乘用车|^东风猛士|^东风悦享/, '东风汽车'],
    [/^上汽|^上海汽车/, '上汽集团'],
    [/^广汽|^广州汽车/, '广汽集团'],
    [/^大众汽车（中国）|^大众中国|^大众安徽/, '大众中国'],
    [/^TCL(?!中环)/i, 'TCL'],
    [/^中兴通讯|^中兴微电子|^中兴新云|^中兴财经|^中兴软创|^中兴网信/, '中兴通讯'],
    [/^(?:深圳)?传音控股/, '传音控股'],
    [/^(?:广州)?视源电子|CVTE视源/, '视源股份'],
    [/^得物/, '得物'],
    [/^懂车帝/, '字节跳动'],
    [/^歌尔/, '歌尔股份'],
    [/^(?:珠海)?格力/, '格力电器'],
    [/^立讯/, '立讯精密'],
    [/^蓝思/, '蓝思科技'],
    [/^(?:无锡|上海|北京|苏州|天津|成都|南京|武汉)?药明康德/, '药明康德'],
    [/^华大(?:基因|智造|生命|集团)/, '华大集团'],
    [/^科伦(?:博泰|药业)/, '科伦博泰'],
    [/^GE医疗|^通用电气医疗/i, 'GE医疗'],
    [/^CARIAD/i, 'CARIAD'],
    [/^万兴科技/, '万兴科技'],
    [/^SHEIN$|^希音/i, '希音SHEIN'],
    [/^搜狐|^北京搜狐/, '搜狐集团'],
    [/^作业帮|^北京作业帮/, '作业帮'],
    [/^TP-?LINK|^普联技术|^联洲国际/i, 'TP-LINK'],
    [/^中控(?:技术|信息)/, '中控技术'],
    [/^四方股份|^北京四方继保/, '四方股份'],
    [/^九号(?:公司|机器人|科技)/, '九号公司'],
    [/^360|^三六零|^奇虎360/, '360集团'],
    [/^沃尔玛|^山姆/, '沃尔玛中国'],
    [/^名创优品/, '名创优品'],
    [/^卫龙/, '卫龙美味'],
    [/^货拉拉/, '货拉拉'],
    [/^同程/, '同程旅行'],
    [/^圆通/, '圆通速递'],
    [/^中通(?:快递|冷链|快运|云仓|国际)/, '中通快递'],
    [/^锦江(?:国际|酒店|旅游)/, '锦江国际'],
    [/^三星/, '三星中国'],
    [/^戴尔/, '戴尔中国'],
    [/^松下/, '松下中国'],
    [/^凯捷/, '凯捷中国'],
    [/^埃森哲/, '埃森哲'],
    [/^(?:成都)?新易盛/, '新易盛'],
    [/^(?:苏州)?天孚(?:通信|光通信)/, '天孚通信'],
    [/^(?:武汉)?光迅科技/, '光迅科技'],
    [/^浪潮(?:信息|集团|电子信息|软件|云|计算机)/, '浪潮信息'],
    [/^瑞声科技|^AAC\s*(?:Technologies)?\s*瑞声/i, '瑞声科技'],
    [/^(?:长沙)?景嘉微/, '景嘉微'],
    [/^(?:西安)?紫光国[微芯]/, '紫光国微'],
    [/^(?:嘉兴|上海)?斯达半导/, '斯达半导'],
    [/^(?:扬州)?扬杰科技/, '扬杰科技'],
    [/^星展(?:银行|科技)/, '星展银行'],
    [/^恒生银行/, '恒生银行'],
    [/^东亚银行/, '东亚银行'],
    [/^华侨银行/, '华侨银行'],
    [/^富邦华一/, '富邦华一银行'],
    [/^(?:中信)?百信银行/, '百信银行'],
    [/^(?:四川)?新网银行/, '新网银行'],
    [/^齐鲁银行/, '齐鲁银行'],
    [/^西安银行/, '西安银行'],
    [/^长安银行/, '长安银行'],
    [/^贵阳银行/, '贵阳银行'],
    [/^中原银行/, '中原银行'],
    [/^(?:江苏)?常熟农(?:村)?商(?:业)?银行|^常熟银行/, '常熟农商银行'],
    [/^成都农(?:村)?商(?:业)?银行/, '成都农商银行'],
    [/^东莞农(?:村)?商(?:业)?银行/, '东莞农商银行'],
    [/^(?:宁波)?鄞州(?:农(?:村)?商(?:业)?)?银行/, '鄞州银行'],
    [/^昆仑银行/, '昆仑银行'],
    [/^中泰证券/, '中泰证券'],
    [/^西部证券/, '西部证券'],
    [/^国元证券/, '国元证券'],
    [/^方正证券/, '方正证券'],
    [/^华西证券/, '华西证券'],
    [/^国泰基金/, '国泰基金'],
    [/^华泰柏瑞/, '华泰柏瑞'],
    [/^华安基金/, '华安基金'],
    [/^交银施罗德/, '交银施罗德'],
    [/^工银瑞信/, '工银瑞信'],
    [/^天弘基金/, '天弘基金'],
    [/^(?:中国)?中信金融资产|^中国华融/, '中信金融资产'],
    [/^上海票据交易所|^票交所/, '上海票据交易所'],
    [/^中信信托/, '中信信托'],
    [/^建信信托/, '建信信托'],
    [/^(?:中国)?(?:对外经济贸易|中化)?外贸信托/, '外贸信托'],
    [/^云南(?:国际)?信托/, '云南信托'],
    [/^(?:北京市?)?环球律师事务所/, '环球律师事务所'],
    [/^(?:北京市?)?通商律师事务所/, '通商律师事务所'],
    [/^国浩律师/, '国浩律师事务所'],
    [/^(?:北京)?当升(?:科技|材料)/, '当升科技'],
    [/^(?:浙江)?恒逸(?:石化|集团|研究院)/, '恒逸石化'],
    [/^桐昆集团/, '桐昆集团'],
    [/^(?:湖北)?兴发(?:集团|化工)/, '兴发集团'],
    [/^顺丰航空/, '顺丰航空'],
    [/^招商轮船|^招商局能源运输/, '招商轮船'],
    [/^广州港/, '广州港'],
    [/^青岛港|^山东港口/, '青岛港'],
    [/^(?:广州)?白云(?:国际)?机场/, '白云机场'],
    [/^(?:北京)?首都(?:国际)?机场/, '首都机场'],
    [/^河南(?:省)?交通?投/, '河南交投'],
    [/^北汽福田|^福田汽车/, '福田汽车'],
    [/^(?:天津|无锡)?雅迪/, '雅迪'],
    [/^爱玛(?:科技|集团)/, '爱玛'],
    [/^欧派家居/, '欧派家居'],
    [/^索菲亚(?:家居|集团)/, '索菲亚'],
    [/^(?:杭州)?老板电器/, '老板电器'],
    [/^九阳(?:股份|集团|电器|$)/, '九阳股份'],
    [/^(?:浙江)?苏泊尔/, '苏泊尔'],
    [/^欧普照明/, '欧普照明'],
    [/^稳健医疗|^(?:深圳)?全棉时代/, '稳健医疗'],
    [/^特步/, '特步'],
    [/^海澜(?:之家|集团)/, '海澜之家'],
    [/^(?:浙江)?森马/, '森马'],
    [/^(?:上海|中国)?旺旺(?:集团|食品)/, '旺旺'],
    [/^统一企业/, '统一企业'],
    [/^(?:福建)?达利食品/, '达利食品'],
    [/^安琪(?:酵母|集团)/, '安琪酵母'],
    [/^(?:宁波)?幻方量化/, '幻方量化'],
    [/^(?:上海)?宽德(?:投资|私募|智能学习)/, '宽德投资'],
    [/^(?:上海)?明汯投资/, '明汯投资'],
    [/^(?:上海|宁波)?灵均(?:投资|$)/, '灵均投资'],
    [/^(?:上海)?衍复投资/, '衍复投资'],
    [/^(?:上海)?启林投资/, '启林投资'],
    [/^(?:上海)?佳期(?:投资|私募)/, '佳期投资'],
    [/^(?:上海|北京)?黑翼资产/, '黑翼资产'],
    [/^(?:上海)?思勰投资/, '思勰投资'],
    [/^(?:上海)?稳博投资/, '稳博投资'],
    [/^(?:深圳市?)?诚奇资产/, '诚奇资产'],
    [/^(?:上海)?保银(?:私募|投资)/, '保银私募'],
    [/^(?:上海)?高毅(?:资产|投资)/, '高毅资产'],
    [/^永安期货/, '永安期货'],
    [/^兴业(?:国际)?信托/, '兴业国际信托'],
    [/^招银(?:金融)?租赁|^招银金租/, '招银金租'],
    [/^远东宏信|^宏信建发/, '远东宏信'],
    [/^昆仑芯/, '昆仑芯'],
    [/^(?:上海)?壁仞科技/, '壁仞科技'],
    [/^沐曦(?:股份|集成电路)/, '沐曦集成电路'],
    [/^(?:上海)?天数智芯/, '天数智芯'],
    [/^(?:上海)?晶丰明源/, '晶丰明源'],
    [/^(?:上海)?艾为电子/, '艾为电子'],
    [/^杰华特/, '杰华特'],
    [/^矽力杰/, '矽力杰'],
    [/^北京君正/, '北京君正'],
    [/^普冉(?:股份|半导体)/, '普冉股份'],
    [/^(?:北京)?华峰测控/, '华峰测控'],
    [/^(?:沈阳)?芯源微/, '芯源微'],
    [/^(?:深圳)?中科飞测/, '中科飞测'],
    [/^(?:武汉|上海)?精测(?:电子|半导体)/, '精测电子'],
    [/^安集(?:科技|微电子)/, '安集科技'],
    [/^(?:宁波)?江丰电子/, '江丰电子'],
    [/^胜宏科技/, '胜宏科技'],
    [/^普源精电/, '普源精电'],
    [/^(?:深圳市?)?鼎阳科技/, '鼎阳科技'],
    [/^优利德/, '优利德'],
    [/^(?:上海)?仙工智能/, '仙工智能'],
    [/^(?:深圳市?)?普渡(?:科技|机器人)/, '普渡科技'],
    [/^云鲸(?:智能|机器人)/, '云鲸智能'],
    [/^珞石(?:机器人|科技)/, '珞石机器人'],
    [/^(?:深圳市?)?海柔创新/, '海柔创新'],
    [/^华夏航空/, '华夏航空'],
    [/^厦门航空/, '厦门航空'],
    [/^(?:上海)?吉祥航空/, '吉祥航空'],
    [/^深圳航空/, '深圳航空'],
    [/^(?:浙江)?长龙航空/, '长龙航空'],
    [/^四川航空/, '四川航空'],
    [/^山东航空/, '山东航空'],
    [/^天津港(?:集团|（集团）|\(集团\)|股份|$)/, '天津港'],
    [/^辽宁港口|^辽港(?:集团|股份)/, '辽宁港口'],
    [/^(?:广州)?广之旅/, '广之旅'],
    [/^(?:深圳市?)?新产业生物/, '新产业生物'],
    [/^爱尔眼科/, '爱尔眼科'],
    [/^华厦眼科/, '华厦眼科'],
    [/^(?:江苏)?鱼跃(?:医疗|集团)/, '鱼跃医疗'],
    [/^(?:北京)?诺禾致源/, '诺禾致源'],
    [/^(?:深圳市?)?亚辉龙/, '亚辉龙'],
    [/^健帆生物/, '健帆生物'],
    [/^(?:深圳)?惠泰医疗/, '惠泰医疗'],
    [/^乐普(?:医疗|（北京）医疗)/, '乐普医疗'],
    [/^九州通/, '九州通'],
    [/^东阿阿胶/, '东阿阿胶'],
    [/^(?:广州|广药)?白云山/, '白云山'],
    [/^(?:湖北)?济川药业/, '济川药业'],
    [/^(?:江苏)?康缘药业/, '康缘药业'],
    [/^(?:北京|厦门)?万泰(?:生物|沧海)/, '万泰生物'],
    [/^(?:重庆|北京|安徽)?智飞(?:生物|绿竹|龙科马)/, '智飞生物'],
    [/^(?:长春)?金赛药业/, '金赛药业'],
    [/^甘李药业/, '甘李药业'],
    [/^丽珠(?:集团|医药|福兴)/, '丽珠集团'],
    [/^(?:浙江)?华海药业/, '华海药业'],
    [/^(?:浙江)?九洲药业/, '九洲药业'],
    [/^(?:重庆)?博腾(?:股份|制药)/, '博腾股份'],
    [/^(?:北京)?昭衍新药/, '昭衍新药'],
    [/^(?:上海)?美迪西/, '美迪西'],
    [/^深圳市燃气集团|^深圳燃气/, '深圳燃气'],
    [/^北京市燃气集团|^北京燃气/, '北京燃气'],
    [/^上海燃气/, '上海燃气'],
    [/^新奥(?:能源|科技发展|天然气|集团)/, '新奥能源'],
    [/^(?:中石油)?昆仑能源/, '昆仑能源'],
    [/^中国燃气/, '中国燃气'],
    [/^(?:广东|湖南|Brunp)?邦普循环/i, '邦普循环'],
    [/^藏格矿业/, '藏格矿业'],
    [/^中钨高新/, '中钨高新'],
    [/^(?:云南)?锡业(?:股份|集团)|^云锡集团/, '锡业股份'],
    [/^西部超导/, '西部超导'],
    [/^宝钛(?:股份|集团)|^宝鸡钛业/, '宝钛股份'],
    [/^人民网/, '人民网'],
    [/^(?:浙江)?华策影视/, '华策影视'],
    [/^(?:北京)?光线传媒/, '光线传媒'],
    [/^(?:北京)?华图(?:教育|宏阳)/, '华图教育'],
    [/^古茗/, '古茗'],
    [/^(?:郑州)?思念食品/, '思念食品'],
    [/^劲仔食品/, '劲仔食品'],
    [/^绝味(?:食品|鸭脖)/, '绝味食品'],
    [/^(?:安徽)?老乡鸡/, '老乡鸡'],
    // Existing verified brands: expanded branch / special-track prefix rules
    [/^拼多多/, '拼多多'],
    [/^海康威视/, '海康威视'],
    [/^(?:上海)?米哈游/, '米哈游'],
    [/^科大讯飞/, '科大讯飞'],
    [/^(?:广东)?南方财经全媒体集团/, '南方财经全媒体集团'],
    [/^深信服/, '深信服'],
    [/^施耐德电气/, '施耐德电气'],
    [/^中国重汽/, '中国重汽'],
    [/^安克创新/, '安克创新'],
    [/^好未来|^(?:北京|上海|广州|深圳)?学而思/, '好未来'],
    [/^理想汽车/, '理想汽车'],
    [/^(?:深圳)?迈瑞(?:医疗|生物医疗)/, '迈瑞医疗'],
    [/^大华股份/, '大华股份'],
    [/^(?:深圳市?)?汇川技术/, '汇川技术'],
    [/^长鑫存储/, '长鑫存储'],
    [/^(?:陕西)?法士特/, '法士特'],
    [/^顺丰集团|^(?:深圳)?顺丰泰森/, '顺丰集团'],
    [/^芒果TV|^湖南广电|^芒果音乐台/i, '芒果TV'],
    [/^(?:广东省东莞)?国药集团/, '国药集团'],
    [/^(?:苏州)?京东方/, '京东方'],
    [/^(?:惠州)?亿纬锂能/, '亿纬锂能'],
    [/^用友(?:网络|$)/, '用友网络'],
    [/^(?:中国电气装备)?许继(?:集团|电气)/, '许继集团'],
    [/^(?:北京)?地平线(?:机器人|$)/, '地平线'],
    [/^Momenta|^北京初速度科技/i, 'Momenta'],
    [/^(?:重庆)?长安汽车/, '长安汽车'],
    [/^博世中国/, '博世中国'],
    [/^中联重科/, '中联重科'],
    [/^江西铜业/, '江西铜业集团'],
    [/^安踏集团/, '安踏集团'],
    [/^阿斯利康/, '阿斯利康中国'],
    [/^叠纸游戏/, '叠纸游戏'],
    [/^(?:济南)?邦德激光/, '邦德激光'],
    [/^(?:惠州市?)?德赛西威/, '德赛西威'],
    [/^海尔集团/, '海尔集团'],
    [/^中国商飞/, '中国商飞'],
    [/^(?:武汉)?高德红外/, '高德红外'],
    [/^超聚变/, '超聚变'],
    [/^(?:CTI\s*)?华测检测/i, '华测检测'],
    [/^蚂蚁(?:科技)?集团/, '蚂蚁集团'],
    [/^鹰角网络/, '鹰角网络'],
    [/^英特尔/, '英特尔'],
    [/^(?:西安)?诺瓦星云/, '诺瓦星云'],
    [/^(?:深圳)?开立(?:医疗|生物医疗)/, '开立医疗'],
    [/^海信/, '海信'],
    [/^网易有道|^有道领世/, '网易有道'],
    [/^致同会计师事务所/, '致同会计师事务所'],
    // Batch 10 new & upgraded brands
    [/^正浩(?:\s*EcoFlow|创新)/i, '正浩EcoFlow'],
    [/^(?:深圳市?)?绿联科技/, '绿联科技'],
    [/^(?:深圳市?)?华宝新能/, '华宝新能'],
    [/^卧安机器人/, '卧安机器人'],
    [/^松灵机器人/, '松灵机器人'],
    [/^自变量机器人/, '自变量机器人'],
    [/^(?:北京)?星海图/, '星海图'],
    [/^(?:浙江)?强脑科技|^BrainCo/i, '强脑科技'],
    [/^(?:杭州)?群核(?:科技|信息)/, '群核科技'],
    [/^(?:北京)?金山云/, '金山云'],
    [/^(?:杭州)?涂鸦(?:智能|信息)/, '涂鸦智能'],
    [/^(?:UCloud)?优刻得/i, '优刻得'],
    [/^网宿科技/, '网宿科技'],
    [/^万国数据/, '万国数据'],
    [/^鸿钧微电子/, '鸿钧微电子'],
    [/^格见(?:半导体|构知)/, '格见半导体'],
    [/^(?:深圳市?)?鹏芯微/, '鹏芯微'],
    [/^联芯集成电路/, '联芯集成电路'],
    [/^此芯科技/, '此芯科技'],
    [/^(?:杭州)?禾迈(?:股份|电力电子)/, '禾迈股份'],
    [/^(?:浙江)?双环传动/, '双环传动'],
    [/^海目星/, '海目星'],
    [/^佳都科技/, '佳都科技'],
    [/^(?:深圳市?)?赢合科技/, '赢合科技'],
    [/^(?:深圳)?顺络电子/, '顺络电子'],
    [/^(?:深圳市?)?英维克/, '英维克'],
    [/^中策橡胶/, '中策橡胶'],
    [/^科华(?:数据|数能|集团)/, '科华数据'],
    [/^(?:苏州)?绿的谐波/, '绿的谐波'],
    [/^(?:上海)?鸣志电器/, '鸣志电器'],
    [/^豪迈(?:科技|集团|-|$)/, '豪迈科技'],
    [/^斯伦贝谢/, '斯伦贝谢'],
    [/^舍弗勒/, '舍弗勒'],
    [/^阿特拉斯[·・]?科普柯/, '阿特拉斯·科普柯'],
    [/^日立能源/, '日立能源'],
    [/^(?:南京)?泉峰(?:科技|控股|汽车精密)/, '泉峰科技'],
    [/^树根(?:科技|互联)/, '树根科技'],
    [/^(?:上海)?步科(?:股份|自动化)/, '步科股份'],
    [/^(?:上海)?因诺资产/, '因诺资产'],
    [/^(?:上海)?鸣石(?:基金|私募|投资)/, '鸣石基金'],
    [/^(?:上海)?蒙玺投资/, '蒙玺投资'],
    [/^(?:北京)?聚宽投资|^JoinQuant/i, '聚宽投资'],
    [/^(?:上海)?磐松(?:资产|私募)/, '磐松资产'],
    [/^(?:北京)?涵德投资/, '涵德投资'],
    [/^(?:上海)?半鞅私募/, '半鞅私募'],
    [/^永赢基金/, '永赢基金'],
    [/^长城证券/, '长城证券'],
    [/^众安(?:保险|在线|信科)/, '众安保险'],
    [/^长江养老/, '长江养老'],
    [/^(?:深圳市?)?金证(?:股份|科技)/, '金证股份'],
    [/^信永中和/, '信永中和'],
    [/^容诚(?:会计师事务所|$)/, '容诚会计师事务所'],
    [/^(?:北京)?淡水泉/, '淡水泉'],
    [/^(?:上海)?景林资产/, '景林资产'],
    [/^鲁南制药/, '鲁南制药'],
    [/^远大医药/, '远大医药'],
    [/^(?:珠海)?联邦制药/, '联邦制药'],
    [/^英科医疗/, '英科医疗'],
    [/^益丰(?:大药房|集团|$)/, '益丰大药房'],
    [/^漱玉平民/, '漱玉平民'],
    [/^(?:福州)?朴朴(?:超市|电子商务|$)/, '朴朴超市'],
    [/^(?:广州|江苏|深圳|湖北|湖南|武汉|南京|重庆)?茶颜悦色|^湖南茶悦文化/, '茶颜悦色'],
    [/^迪卡侬/, '迪卡侬'],
    [/^飒拉商业|^ZARA$/i, 'ZARA'],
    [/^水羊(?:股份|集团|国际)/, '水羊股份'],
    [/^(?:深圳)?歌力思/, '歌力思'],
    [/^(?:上海)?高顿(?:教育|$)/, '高顿教育'],
    [/^(?:北京)?粉笔(?:教育|蓝天|$)/, '粉笔'],
    [/^中公教育/, '中公教育'],
    [/^(?:北京)?紫龙(?:游戏|互娱)/, '紫龙游戏'],
    [/^中节能|^中国节能环保/, '中节能'],
    [/^上海城投/, '上海城投'],
    [/^湖南(?:省)?高速/, '湖南高速'],
    [/^成都兴城/, '成都兴城'],
    [/^云南(?:省)?交通?投/, '云南交投'],
    [/^江西(?:省)?交投|^江西省交通投资/, '江西交投'],
    [/^苏州(?:市)?轨道交通|^苏州地铁/, '苏州轨道交通'],
    [/^黑龙江(?:省)?建设?投资?/, '黑龙江建投'],
    [/^(?:江苏)?盛虹(?:控股|石化)/, '盛虹控股'],
    [/^(?:江苏)?扬农化工/, '扬农化工'],
    [/^(?:浙江)?伟星新(?:材|型建材)/, '伟星新材'],
    [/^(?:浙江)?伟明环保/, '伟明环保'],
    [/^山钢|^山东钢铁/, '山钢集团'],
    [/^河南钢铁/, '河南钢铁集团'],
    [/^佛燃能源|^佛山燃气/, '佛燃能源'],
    [/^中国盐业|^中盐(?!（常州）)/, '中盐集团'],
  ];
  for (const [re, canon] of brandPrefixRules) {
    if (re.test(raw) && raw !== canon) out.add(canon);
    if (stripped && re.test(stripped) && stripped !== canon) out.add(canon);
  }

  const baseCandidates = [raw, stripped, ...(parenMatch ? [parenMatch[1].trim()] : [])];
  for (const s of baseCandidates) {
    if (!s) continue;
    const bankHead = s.match(/^(.{2,14}?银行)/);
    if (bankHead && bankHead[1].length < s.length) {
      out.add(bankHead[1]);
      if (bankHead[1].startsWith('中国') && bankHead[1].length >= 5) {
        out.add(bankHead[1].slice(2));
      }
    }
    const branchTrim = s
      .replace(/(?:股份有限公司|有限责任公司|集团有限公司|有限公司)/g, '')
      .replace(/(?:北京|上海|天津|重庆|广东|江苏|浙江|山东|四川|湖北|湖南|河南|河北|福建|安徽|陕西|山西|辽宁|吉林|黑龙江|江西|广西|海南|云南|贵州|西藏|甘肃|青海|宁夏|新疆|内蒙古|深圳|广州|杭州|南京|苏州|武汉|成都|西安|青岛|大连|宁波|厦门|东莞|合肥|郑州|长沙|昆明|福州|济南|太原|哈尔滨|长春|沈阳|南昌|南宁|海口|贵阳|拉萨|兰州|西宁|银川|乌鲁木齐|温州|佛山|无锡|常州|泉州|烟台|石家庄|呼和浩特)[省市自治区]?(?:分行|支行|分公司|公司|营业部|中心|研究院|电力公司).*$/, '')
      .replace(/(?:总行|总部)(?:金融科技部|软件中心|研发中心|数据中心|信用卡中心|运营中心)?$/, '')
      .trim();
    if (branchTrim && branchTrim.length >= 2 && branchTrim !== s) {
      out.add(branchTrim);
    }
  }
  return Array.from(out).filter((x) => x.length >= 2);
}

export function getEnrichmentForCompany(name, extraAliases = []) {
  const candidates = [name, ...extraAliases, ...extractParentBrandNames(name)].filter(Boolean);
  for (const c of candidates) {
    const n = normalizeCompanyName(c);
    if (n && enrichmentByNorm.has(n)) return enrichmentByNorm.get(n);
  }
  return null;
}

export const benchmarkCountByNormName = new Map();
for (const b of webBenchmarks) {
  const names = [b.company, ...(b.aliases || [])].filter(Boolean);
  const uniqNorms = new Set(names.map((nm) => normalizeCompanyName(nm)).filter(Boolean));
  for (const n of uniqNorms) {
    benchmarkCountByNormName.set(n, (benchmarkCountByNormName.get(n) || 0) + 1);
  }
}

// Complete 34-province -> prefecture-level city expansion map for nationwide coverage
export const NATIONWIDE_PROVINCE_CITIES = {
  北京: ['北京'],
  天津: ['天津'],
  上海: ['上海'],
  重庆: ['重庆'],
  河北: ['石家庄', '保定', '唐山', '廊坊', '邯郸', '秦皇岛', '沧州', '邢台', '张家口', '衡水', '承德', '雄安'],
  山西: ['太原', '大同', '长治', '阳泉', '晋城', '运城', '临汾', '晋中', '吕梁', '忻州', '朔州'],
  内蒙古: ['呼和浩特', '包头', '鄂尔多斯', '赤峰', '通辽', '呼伦贝尔', '乌海', '巴彦淖尔'],
  辽宁: ['沈阳', '大连', '鞍山', '抚顺', '本溪', '丹东', '锦州', '营口', '盘锦', '葫芦岛'],
  吉林: ['长春', '吉林', '四平', '通化', '延边', '松原', '白城'],
  黑龙江: ['哈尔滨', '齐齐哈尔', '大庆', '牡丹江', '佳木斯', '绥化', '鸡西'],
  江苏: ['南京', '苏州', '无锡', '常州', '南通', '徐州', '扬州', '镇江', '泰州', '盐城', '连云港', '淮安', '宿迁', '昆山'],
  浙江: ['杭州', '宁波', '温州', '嘉兴', '湖州', '绍兴', '金华', '台州', '衢州', '舟山', '丽水', '义乌'],
  安徽: ['合肥', '芜湖', '蚌埠', '马鞍山', '安庆', '滁州', '阜阳', '宿州', '宣城', '铜陵', '淮南', '六安'],
  福建: ['福州', '厦门', '泉州', '宁德', '漳州', '莆田', '龙岩', '三明', '南平'],
  江西: ['南昌', '赣州', '九江', '上饶', '吉安', '宜春', '抚州', '景德镇', '萍乡', '新余', '鹰潭'],
  山东: ['济南', '青岛', '烟台', '潍坊', '威海', '淄博', '济宁', '临沂', '泰安', '东营', '德州', '聊城', '滨州', '菏泽', '日照', '枣庄'],
  河南: ['郑州', '洛阳', '新乡', '南阳', '开封', '平顶山', '安阳', '焦作', '许昌', '商丘', '信阳', '周口', '驻马店', '濮阳'],
  湖北: ['武汉', '宜昌', '襄阳', '荆州', '黄石', '十堰', '孝感', '荆门', '咸宁', '黄冈', '鄂州', '恩施'],
  湖南: ['长沙', '株洲', '湘潭', '衡阳', '岳阳', '常德', '郴州', '永州', '怀化', '益阳', '邵阳', '娄底'],
  广东: ['深圳', '广州', '东莞', '佛山', '珠海', '惠州', '中山', '江门', '湛江', '茂名', '汕头', '肇庆', '揭阳', '清远', '梅州', '韶关', '潮州', '阳江'],
  广西: ['南宁', '柳州', '桂林', '北海', '玉林', '百色', '梧州', '钦州', '防城港', '贵港'],
  海南: ['海口', '三亚', '儋州', '澄迈', '琼海', '文昌'],
  四川: ['成都', '绵阳', '宜宾', '德阳', '泸州', '南充', '乐山', '眉山', '达州', '自贡', '攀枝花', '内江', '遂宁', '雅安', '广元'],
  贵州: ['贵阳', '遵义', '六盘水', '安顺', '毕节', '铜仁', '黔南', '黔东南'],
  云南: ['昆明', '曲靖', '玉溪', '大理', '红河', '昭通', '楚雄', '保山', '丽江'],
  西藏: ['拉萨', '林芝', '日喀则', '昌都', '山南', '那曲'],
  陕西: ['西安', '咸阳', '宝鸡', '渭南', '榆林', '延安', '汉中', '安康', '商洛', '铜川'],
  甘肃: ['兰州', '天水', '白银', '酒泉', '嘉峪关', '庆阳', '张掖', '武威'],
  青海: ['西宁', '海东市', '海西州', '格尔木', '海南藏族'],
  宁夏: ['银川', '石嘴山', '吴忠', '固原', '中卫'],
  新疆: ['乌鲁木齐', '克拉玛依', '昌吉', '喀什', '库尔勒', '伊犁', '阿克苏', '哈密', '石河子'],
  香港: ['香港'],
  澳门: ['澳门'],
  台湾: ['台湾', '台北', '新竹', '台中', '高雄'],
};

export const NATIONWIDE_PROVINCE_GROUPS = [
  { group: '华东', provinces: ['上海', '江苏', '浙江', '安徽', '福建', '江西', '山东'] },
  { group: '华北', provinces: ['北京', '天津', '河北', '山西', '内蒙古'] },
  { group: '华南', provinces: ['广东', '广西', '海南'] },
  { group: '华中', provinces: ['湖北', '湖南', '河南'] },
  { group: '西南', provinces: ['四川', '重庆', '贵州', '云南', '西藏'] },
  { group: '西北', provinces: ['陕西', '甘肃', '青海', '宁夏', '新疆'] },
  { group: '东北', provinces: ['辽宁', '吉林', '黑龙江'] },
  { group: '港澳台', provinces: ['香港', '澳门', '台湾'] },
];

export function normalizeRegionShortName(region) {
  return String(region || '')
    .trim()
    .replace(/(?:壮族|回族|维吾尔)?自治区$/, '')
    .replace(/特别行政区$/, '')
    .replace(/[省市]$/, '');
}

export function getRegionDrilldownCities(region) {
  const clean = normalizeRegionShortName(region);
  if (taxonomy.cluster_to_cities[region]?.length) return taxonomy.cluster_to_cities[region];
  if (taxonomy.cluster_to_cities[clean]?.length) return taxonomy.cluster_to_cities[clean];
  const provCities = NATIONWIDE_PROVINCE_CITIES[clean];
  if (provCities && provCities.length > 1) return provCities.slice(0, 8);
  return [];
}

// Expand region/province/cluster into concrete city keywords across all 34 provincial units
export function expandRegionTerms(region) {
  const r = String(region || '').trim();
  if (!r || r === '全国' || r === '全部') return [];
  const terms = new Set([r]);
  const clean = normalizeRegionShortName(r);
  if (clean) terms.add(clean);
  if (taxonomy.cluster_to_cities[r]) {
    for (const c of taxonomy.cluster_to_cities[r]) terms.add(c);
  }
  if (taxonomy.cluster_to_cities[clean]) {
    for (const c of taxonomy.cluster_to_cities[clean]) terms.add(c);
  }
  if (NATIONWIDE_PROVINCE_CITIES[clean]) {
    for (const c of NATIONWIDE_PROVINCE_CITIES[clean]) terms.add(c);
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
