import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NATIONWIDE_PROVINCE_CITIES, normalizeCompanyName } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, '../data/index.db');
const db = new DatabaseSync(dbPath);

// Build lookup of known Chinese cities & provinces for safe extraction
const ALL_PLACES = new Set();
for (const [prov, cities] of Object.entries(NATIONWIDE_PROVINCE_CITIES)) {
  ALL_PLACES.add(prov);
  for (const c of cities) {
    if (c.length >= 2) ALL_PLACES.add(c);
  }
}
for (const extra of ['珠三角', '长三角', '大湾区', '雄安', '昆山', '义乌', '顺德', '南沙', '横琴']) {
  ALL_PLACES.add(extra);
}
const SORTED_PLACES = Array.from(ALL_PLACES).sort((a, b) => b.length - a.length);

// Build company_master norm map
const masterRows = db.prepare('SELECT id, canonical_name, short_name, hq_city FROM company_master').all();
const masterByNorm = new Map();
for (const m of masterRows) {
  const n1 = normalizeCompanyName(m.canonical_name);
  if (n1 && !masterByNorm.has(n1)) masterByNorm.set(n1, m);
  if (m.short_name) {
    const n2 = normalizeCompanyName(m.short_name);
    if (n2 && !masterByNorm.has(n2)) masterByNorm.set(n2, m);
  }
}

const stats = {
  excludedNoise: 0,
  patchedTargeted: 0,
  filledCompany: 0,
  linkedMaster: 0,
  filledRole: 0,
  filledCity: 0,
  filledMonths: 0,
};

// 1. Exclude verified non-employment chunks (保研录取 / 评论分析段落 / 读博纠结段)
const EXCLUDE_CHUNK_IDS = [
  2542, 2543, 2544, 2545, // 电子科学保研offer
  2617, 2618, 2619, 2620, // 西南土木保研offer
  2151, 2152, 2153,       // 安家费计算逻辑 / 外派补贴风险 / 岗位发展对比分析段
  2491,                   // 岗位要求与特点分析段
  2627,                   // "想去读博搞科研" 纠结段
];

const excludeStmt = db.prepare(`UPDATE offer_pay SET review_status = '已排除' WHERE chunk_id = ?`);
for (const cid of EXCLUDE_CHUNK_IDS) {
  const res = excludeStmt.run(cid);
  if (res.changes > 0) stats.excludedNoise++;
}

// 2. Targeted verified repairs where original text explicitly gives company/role/city/pay
const TARGETED_FIXES = [
  { chunk_id: 1743, company: '航天五院总体部（501部）', role: '航天总体研发（博士）', city: '北京', cash: 30, pay_text: '首年年薪超过30万，第二年35-40万，第三年超过50万，解决北京户口+事业编制' },
  { chunk_id: 2232, company: '珠三角某国企', role: '机械工程岗', city: '珠三角', cash: 17, pay_text: '年到手约17万，餐补1.8万，六险二金顶格，单人宿舍' },
  { chunk_id: 2740, company: '科大讯飞', role: 'Java后端开发', city: '合肥', cash: 35, pay_text: '年包约35万' },
  { chunk_id: 2431, company: '阿里巴巴', role: '算法工程师', city: '杭州', monthly: 2.7, months: 16, cash: 43.2, pay_text: '27k×16薪（约43.2万）' },
  { chunk_id: 2365, company: '西门子', role: 'Sales100 技术销售', city: '郑州', cash: 18, pay_text: '总包18万，六险二金，WLB' },
  { chunk_id: 1248, company: '株洲某初中', role: '数学教师', city: '株洲' },
  { chunk_id: 1249, company: '长沙某高中', role: '数学教师', city: '长沙' },
  { chunk_id: 1292, company: '某矿山研究院', role: '技术开发岗' },
  { chunk_id: 1581, company: '河南某省厅选调生', role: '省直选调生', city: '郑州' },
  { chunk_id: 2363, company: '比亚迪', role: '产品开发工程师（结构件设计）', city: '深圳' },
  { chunk_id: 2846, company: '某出海游戏公司', role: '战略数分岗位', city: '上海', months: 17 },
  { chunk_id: 2837, company: '北京某国企车企（多Offer对比）', role: '汽车结构耐久试验工程师', city: '北京' },
  { chunk_id: 3004, company: '宁波某国企汽车零部件公司', role: 'ASQE工程师', city: '宁波', monthly: 0.83, months: 15, cash: 12.5, pay_text: '8300×12薪 + 2–4个月年终奖（约11.6–13.3万）' },
  { chunk_id: 3072, company: '美的集团 / 长鑫存储（多Offer对比）', role: '热力学/工艺整合研发', city: '无锡' },
  { chunk_id: 3073, company: '青岛物元半导体', role: 'TDPE薄膜/扩散工程师', city: '青岛', months: 15 },
];

for (const fix of TARGETED_FIXES) {
  const ocSets = [];
  const ocVals = [];
  if (fix.company) { ocSets.push('company = ?'); ocVals.push(fix.company); }
  if (fix.role) { ocSets.push('role = ?'); ocVals.push(fix.role); }
  if (fix.city) { ocSets.push('city = ?'); ocVals.push(fix.city); }
  if (fix.cash != null) { ocSets.push('annual_wan = ?'); ocVals.push(fix.cash); }
  if (fix.pay_text) { ocSets.push('pay_text = ?'); ocVals.push(fix.pay_text); }
  if (ocSets.length) {
    ocVals.push(fix.chunk_id);
    db.prepare(`UPDATE offer_cases SET ${ocSets.join(', ')} WHERE chunk_id = ?`).run(...ocVals);
  }

  const opSets = [];
  const opVals = [];
  if (fix.company) {
    opSets.push('company_key = ?');
    opVals.push(fix.company);
    const m = masterByNorm.get(normalizeCompanyName(fix.company));
    if (m) {
      opSets.push('company_id = ?');
      opVals.push(m.id);
    }
  }
  if (fix.city) { opSets.push('city = ?'); opVals.push(fix.city); }
  if (fix.cash != null) {
    opSets.push('cash_annual_wan = ?');
    opVals.push(fix.cash);
    opSets.push("caliber = CASE WHEN caliber = '无薪资' OR caliber IS NULL OR caliber = '' THEN '首年税前现金年薪' ELSE caliber END");
  }
  if (fix.monthly != null) { opSets.push('monthly_wan = ?'); opVals.push(fix.monthly); }
  if (fix.months != null) { opSets.push('months = ?'); opVals.push(fix.months); }
  if (opSets.length) {
    opVals.push(fix.chunk_id);
    db.prepare(`UPDATE offer_pay SET ${opSets.join(', ')} WHERE chunk_id = ?`).run(...opVals);
  }
  stats.patchedTargeted++;
}

// 3. Generic safe re-extraction for ALL remaining active offers
const rows = db.prepare(`
  SELECT oc.chunk_id, oc.company, oc.role, oc.city, oc.content,
         op.company_key, op.company_id, op.monthly_wan, op.months, op.cash_annual_wan
  FROM offer_cases oc
  LEFT JOIN offer_pay op ON oc.chunk_id = op.chunk_id
  WHERE COALESCE(op.review_status, 'auto') != '已排除'
    AND COALESCE(op.source_type, '个人Offer') != '网络统计/评论'
`).all();

function findMasterForLabel(label) {
  if (!label) return null;
  const norm = normalizeCompanyName(label);
  if (norm && masterByNorm.has(norm)) return masterByNorm.get(norm);
  // Safe known SOE group prefixes
  const groupHints = [
    [/南方电网|广东电网|云南电网|贵州电网|广西电网|海南电网/, '南方电网'],
    [/国家电网|国网/, '国家电网'],
    [/华电/, '中国华电'],
    [/华能/, '中国华能'],
    [/大唐/, '中国大唐'],
    [/国家能源|国能/, '国家能源集团'],
    [/江铜/, '江西铜业'],
    [/中石油|中国石油/, '中国石油'],
    [/中石化|中国石化/, '中国石化'],
    [/中海油|中国海油/, '中国海油'],
    [/航天五院/, '中国空间技术研究院'],
  ];
  for (const [re, canon] of groupHints) {
    if (re.test(label)) {
      const m = masterByNorm.get(normalizeCompanyName(canon));
      if (m) return m;
    }
  }
  return null;
}

function extractPlace(text) {
  if (!text) return '';
  for (const p of SORTED_PLACES) {
    // Avoid false positive '海南' inside '海南州' or '上海' inside random? Actually '上海' is always Shanghai!
    if (p === '海南' && /海南州|海南藏族/.test(text)) continue;
    if (text.includes(p)) return p;
  }
  return '';
}

const updOcCompany = db.prepare('UPDATE offer_cases SET company = ? WHERE chunk_id = ?');
const updOpCompany = db.prepare('UPDATE offer_pay SET company_key = COALESCE(NULLIF(company_key, \'\'), ?), company_id = COALESCE(company_id, ?) WHERE chunk_id = ?');
const updOcRole = db.prepare('UPDATE offer_cases SET role = ? WHERE chunk_id = ?');
const updOcCity = db.prepare('UPDATE offer_cases SET city = ? WHERE chunk_id = ?');
const updOpCity = db.prepare('UPDATE offer_pay SET city = ? WHERE chunk_id = ?');
const updOpMonths = db.prepare('UPDATE offer_pay SET months = ? WHERE chunk_id = ?');

for (const row of rows) {
  const content = String(row.content || '');
  let currCompany = String(row.company || '').trim();
  let currRole = String(row.role || '').trim();
  let currCity = String(row.city || '').trim();

  // Extract from "独立Offer：<company>｜<role>。"
  const offerHeader = content.match(/独立Offer[：:]\s*([^｜|。\n]+?)(?:[｜|]([^。\n]+))?[。\n]/);

  // 3a. Fill missing company
  if (!currCompany && offerHeader && offerHeader[1]) {
    const candidate = offerHeader[1].trim().replace(/^[0-9]+[、.．]\s*/, '');
    if (candidate && candidate.length >= 2 && candidate.length <= 28 && !/未明确|风险|对比|特点/.test(candidate)) {
      currCompany = candidate;
      updOcCompany.run(currCompany, row.chunk_id);
      const m = findMasterForLabel(currCompany);
      updOpCompany.run(currCompany, m ? m.id : null, row.chunk_id);
      stats.filledCompany++;
      if (m) stats.linkedMaster++;
    }
  }

  // 3b. Fill missing role
  if (!currRole) {
    let roleCand = '';
    if (offerHeader && offerHeader[2] && !/岗位未明确|未明确/.test(offerHeader[2])) {
      roleCand = offerHeader[2].trim();
    } else {
      const mRole = content.match(/(?:工作岗位|担任)[：:\s]*([^，,。；;\n]{2,22})/);
      if (mRole) roleCand = mRole[1].trim();
    }
    if (roleCand && roleCand.length >= 2 && roleCand.length <= 26) {
      currRole = roleCand;
      updOcRole.run(currRole, row.chunk_id);
      stats.filledRole++;
    }
  }

  // 3c. Fill missing or '未知' city
  if (!currCity || currCity === '未知') {
    let cityCand = '';
    const locMatch = content.match(/(?:工作地点|base|Base|地点)[：:\s]*([^，,。；;\n]{2,20})/);
    if (locMatch) {
      const locStr = locMatch[1].trim();
      if (/无固定|全国|随机分配|轮岗|项目/.test(locStr)) {
        cityCand = '全国/随项目';
      } else {
        cityCand = extractPlace(locStr);
      }
    }
    if (!cityCand && currCompany) {
      cityCand = extractPlace(currCompany);
    }
    if (!cityCand && offerHeader && offerHeader[1]) {
      cityCand = extractPlace(offerHeader[1]);
    }
    // Check master hq_city ONLY if company matches a specific non-nationwide master
    if (!cityCand && row.company_id) {
      const m = masterRows.find((x) => x.id === row.company_id);
      if (m && m.hq_city && m.hq_city !== '全国') {
        cityCand = extractPlace(m.hq_city) || m.hq_city;
      }
    }
    if (cityCand) {
      currCity = cityCand;
      updOcCity.run(currCity, row.chunk_id);
      updOpCity.run(currCity, row.chunk_id);
      stats.filledCity++;
    }
  }

  // 3d. Recover explicit months (e.g. "16薪", "×15", "*14") when op.months is null
  if (row.months == null) {
    let mo = null;
    const m1 = content.match(/(?:共|发|按|大概|约|一年)?\s*(1[2-9](?:\.5)?|2[0-4])\s*薪/);
    if (m1) mo = Number(m1[1]);
    if (mo == null) {
      const m2 = content.match(/\d+(?:\.\d+)?\s*[kKwW万]?\s*[*×xX]\s*(1[2-9](?:\.5)?|2[0-4])(?![0-9])/);
      if (m2) mo = Number(m2[1]);
    }
    if (mo != null && mo >= 12 && mo <= 24) {
      updOpMonths.run(mo, row.chunk_id);
      stats.filledMonths++;
    }
  }
}

console.log('=== Cleanup & Re-Parse Results ===', stats);

// Print post-cleanup quality summary
const after = db.prepare(`
  SELECT
    COUNT(*) total,
    SUM(CASE WHEN oc.company IS NULL OR oc.company='' THEN 1 ELSE 0 END) no_company,
    SUM(CASE WHEN oc.role IS NULL OR oc.role='' THEN 1 ELSE 0 END) no_role,
    SUM(CASE WHEN oc.city IS NULL OR oc.city='' OR oc.city='未知' THEN 1 ELSE 0 END) no_city,
    SUM(CASE WHEN oc.annual_wan IS NULL AND op.cash_annual_wan IS NULL THEN 1 ELSE 0 END) no_annual,
    SUM(CASE WHEN op.months IS NULL THEN 1 ELSE 0 END) no_months
  FROM offer_cases oc LEFT JOIN offer_pay op ON oc.chunk_id = op.chunk_id
  WHERE COALESCE(op.review_status,'auto') != '已排除'
    AND COALESCE(op.source_type,'个人Offer') != '网络统计/评论'
`).get();
console.log('=== Post-Cleanup Remaining Gaps ===', after);
