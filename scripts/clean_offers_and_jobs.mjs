import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { normalizeCompanyName } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const INDEX_DB_PATH = path.join(DATA_DIR, 'index.db');
const JOBS_DB_PATH = path.join(DATA_DIR, 'jobs_2027.db');

// === PART 1: Clean index.db (offer_cases, offer_pay, company_master.industry) ===
const idb = new DatabaseSync(INDEX_DB_PATH);

let zeroPayCleared = 0;
let dirtyCompFixed = 0;
let trimmedFields = 0;
let excludedDuplicates = 0;
let masterIndNormalized = 0;

idb.exec('BEGIN');
try {
  // 1a. Clear annual_wan = 0 placeholder values (never a real annual salary)
  const rZero = idb
    .prepare("UPDATE offer_cases SET annual_wan = NULL WHERE annual_wan = 0")
    .run();
  zeroPayCleared = rZero.changes;

  // 1b. Fix trailing "： base北京" / " base上海" pasted into offer_cases.company
  const dirtyCompRows = idb
    .prepare("SELECT chunk_id, company FROM offer_cases WHERE company LIKE '%base%' OR company LIKE '%：%'")
    .all();
  const updComp = idb.prepare('UPDATE offer_cases SET company = ? WHERE chunk_id = ?');
  const updPayKey = idb.prepare('UPDATE offer_pay SET company_key = ? WHERE chunk_id = ?');
  for (const r of dirtyCompRows) {
    const cleaned = String(r.company || '')
      .replace(/[：:\s]*base\s*[\u4e00-\u9fa5A-Za-z]+$/i, '')
      .replace(/[：:\s]+$/, '')
      .trim();
    if (cleaned && cleaned !== r.company) {
      updComp.run(cleaned, r.chunk_id);
      updPayKey.run(cleaned, r.chunk_id);
      dirtyCompFixed++;
    }
  }

  // 1c. Trim surrounding whitespace across offer_cases.company / role / city
  const allCases = idb.prepare('SELECT chunk_id, company, role, city FROM offer_cases').all();
  const updTrim = idb.prepare('UPDATE offer_cases SET company = ?, role = ?, city = ? WHERE chunk_id = ?');
  for (const r of allCases) {
    const c = r.company != null ? String(r.company).trim() : r.company;
    const ro = r.role != null ? String(r.role).trim() : r.role;
    const ci = r.city != null ? String(r.city).trim() : r.city;
    if (c !== r.company || ro !== r.role || ci !== r.city) {
      updTrim.run(c, ro, ci, r.chunk_id);
      trimmedFields++;
    }
  }

  // 1d. Deduplicate verified cross-file duplicate Offer rows
  // Score helper: prefer richer full narrative over raw Douyin video stubs
  function scoreOfferRow(o) {
    const text = String(o.content || '');
    const isVideoStub = /来源信息：发布时间:/.test(text) && text.length < 320;
    return (isVideoStub ? 0 : 10000) + text.length + (o.pay_text && !/待核验/.test(o.pay_text) ? 500 : 0);
  }

  const activeOffers = idb
    .prepare(`
      SELECT oc.chunk_id, oc.file_name, oc.company, oc.role, oc.degree, oc.city, oc.school, oc.annual_wan, oc.pay_text, oc.content,
             op.flags, op.chunk_id AS op_exists
      FROM offer_cases oc
      LEFT JOIN offer_pay op ON oc.chunk_id = op.chunk_id
      WHERE COALESCE(op.review_status, 'auto') != '已排除'
        AND COALESCE(op.source_type, '个人Offer') != '网络统计/评论'
      ORDER BY oc.chunk_id ASC
    `)
    .all();

  const toExclude = new Map(); // dupChunkId -> keptChunkId

  // Pass 1: Strict 6-field exact duplicate groups (company + role + degree + city + annual_wan + school)
  const strictGroups = new Map();
  for (const o of activeOffers) {
    if (!o.company || !o.role || !o.school || o.annual_wan == null) continue;
    const sig = `${normalizeCompanyName(o.company)}|${o.role.trim()}|${o.degree || ''}|${o.city || ''}|${o.annual_wan}|${o.school.trim()}`;
    if (!strictGroups.has(sig)) strictGroups.set(sig, []);
    strictGroups.get(sig).push(o);
  }
  for (const arr of strictGroups.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => scoreOfferRow(b) - scoreOfferRow(a) || a.chunk_id - b.chunk_id);
    const keep = arr[0];
    for (let i = 1; i < arr.length; i++) {
      toExclude.set(arr[i].chunk_id, keep.chunk_id);
    }
  }

  // Pass 2: Manually verified same-student cross-file duplicates (slightly different role phrasing, identical decimal salary & school)
  const VERIFIED_LOOSE_GROUPS = [
    [1358, 1968],       // 南邮通信硕 苏州电信 25w
    [1359, 1969],       // 南邮通信硕 苏州移动 23w
    [1540, 1988, 3008], // 合工大控制硕 蔚来汽车 30.45w
    [1986, 3006],       // 合工大控制硕 上海联合汽车电子 30.35w
    [2571, 3132],       // 电科大计算机硕 字节跳动 成都 47.4w
    [2572, 3133, 3137], // 电科大计算机硕 蚂蚁 成都 41.8w
    [2573, 3131],       // 电科大计算机硕 腾讯 成都 39.2w
    [2574, 3134, 3138], // 电科大计算机硕 华为 成都 34.5w
  ];
  const byId = new Map(activeOffers.map((o) => [o.chunk_id, o]));
  for (const ids of VERIFIED_LOOSE_GROUPS) {
    const members = ids.map((id) => byId.get(id)).filter(Boolean);
    if (members.length < 2) continue;
    members.sort((a, b) => scoreOfferRow(b) - scoreOfferRow(a) || a.chunk_id - b.chunk_id);
    const keep = members[0];
    for (let i = 1; i < members.length; i++) {
      if (!toExclude.has(members[i].chunk_id)) {
        toExclude.set(members[i].chunk_id, keep.chunk_id);
      }
    }
  }

  const updExclude = idb.prepare(
    "UPDATE offer_pay SET review_status = '已排除', flags = ? WHERE chunk_id = ?"
  );
  const insExclude = idb.prepare(
    "INSERT INTO offer_pay (chunk_id, review_status, source_type, flags) VALUES (?, '已排除', '个人Offer', ?)"
  );

  for (const [dupId, keepId] of toExclude.entries()) {
    const row = byId.get(dupId);
    let flagsArr = [];
    if (row?.flags) {
      try {
        const parsed = JSON.parse(row.flags);
        flagsArr = Array.isArray(parsed) ? parsed : [String(row.flags)];
      } catch {
        flagsArr = [String(row.flags)];
      }
    }
    const tag = `dedup_of:${keepId}`;
    if (!flagsArr.includes(tag)) flagsArr.push(tag);
    const flagsStr = JSON.stringify(flagsArr);
    if (row?.op_exists != null) {
      updExclude.run(flagsStr, dupId);
    } else {
      insExclude.run(dupId, flagsStr);
    }
    excludedDuplicates++;
  }

  // 1e. Normalize fragmented enrichment industry strings on company_master rows
  const MASTER_IND_FIXES = new Map([
    ['半导体芯片', '芯片半导体'],
    ['半导体与集成电路', '芯片半导体'],
    ['芯片半导体设备', '芯片半导体'],
    ['芯片半导体材料', '芯片半导体'],
    ['光通信芯片与器件', '芯片半导体'],
    ['银行与保险金融', '银行金融'],
    ['互联网银行与金融科技', '银行金融'],
    ['券商金融', '券商投行与资管'],
    ['公募私募与买方投资', '公募私募与量化投资'],
    ['公募基金', '公募私募与量化投资'],
    ['量化金融', '公募私募与量化投资'],
    ['金融科技与清结算', '金融科技与基础设施'],
    ['互联网与基础软件', '互联网与软件'],
    ['基础化工与新材料', '化工新材与有色钢铁'],
    ['有色金属', '化工新材与有色钢铁'],
    ['钢铁冶金', '化工新材与有色钢铁'],
    ['土木建筑与地产基建', '土木建筑与交通基建'],
    ['交通基建投资', '土木建筑与交通基建'],
    ['物流快递与供应链', '交通运输与物流'],
    ['民航运输', '交通运输与物流'],
    ['消费零售与电商', '消费零售与食品饮料'],
    ['农林牧渔与食品饮料', '消费零售与食品饮料'],
    ['消费食品', '消费零售与食品饮料'],
    ['消费快消', '消费零售与食品饮料'],
    ['消费美妆', '消费零售与食品饮料'],
    ['消费电子与智能终端', '消费电子与智能硬件'],
    ['电子制造与PCB', '消费电子与智能硬件'],
    ['高端装备与精密制造', '高端装备与智能制造'],
    ['高端装备', '高端装备与智能制造'],
    ['机械与高端装备', '高端装备与智能制造'],
    ['传媒游戏', '传媒游戏与教育'],
    ['游戏传媒与文娱', '传媒游戏与教育'],
    ['教育科技', '传媒游戏与教育'],
    ['专业服务与管理咨询', '法律审计与咨询'],
    ['法律服务', '法律审计与咨询'],
    ['审计财会', '法律审计与咨询'],
    ['审计咨询', '法律审计与咨询'],
    ['清洁能源电力', '能源电力与双碳'],
    ['医药医疗器械(IVD)', '医疗器械与诊断'],
    ['医疗器械与影像', '医疗器械与诊断'],
    ['中医药健康', '医药健康与生命科学'],
  ]);
  const updMInd = idb.prepare('UPDATE company_master SET industry = ? WHERE industry = ?');
  for (const [oldInd, newInd] of MASTER_IND_FIXES.entries()) {
    const res = updMInd.run(newInd, oldInd);
    masterIndNormalized += res.changes;
  }

  idb.exec('COMMIT');
} catch (err) {
  idb.exec('ROLLBACK');
  throw err;
}

const activeAfter = idb
  .prepare(`
    SELECT COUNT(*) AS c FROM offer_cases oc
    LEFT JOIN offer_pay op ON oc.chunk_id = op.chunk_id
    WHERE COALESCE(op.review_status, 'auto') != '已排除'
      AND COALESCE(op.source_type, '个人Offer') != '网络统计/评论'
  `)
  .get().c;

// === PART 2: Clean jobs_2027.db (deduplicate exact rows + clean redundant city tokens) ===
const jdb = new DatabaseSync(JOBS_DB_PATH);
let jRemovedDups = 0;
let jCleanedLocations = 0;

function cleanLocationString(raw) {
  if (!raw) return raw;
  const s = String(raw).trim();
  if (!s) return s;
  const parts = s
    .split(/[、,，;；/]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length <= 1) return s;
  const seen = new Set();
  const out = [];
  for (const p of parts) {
    // Normalize canonical dedup key: "北京市" -> "北京", "全国各地" -> "全国"
    let key = p;
    if (key === '全国各地') key = '全国';
    else if (/^[\u4e00-\u9fa5]{2,4}市$/.test(key)) key = key.slice(0, -1);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(key === '全国' && p === '全国各地' ? '全国' : p.endsWith('市') && seen.has(key) ? key : p);
    }
  }
  return out.join('、');
}

jdb.exec('BEGIN');
try {
  // 2a. Remove exact duplicate postings (same company_name + positions + apply_url + publish_date)
  const jAll = jdb
    .prepare('SELECT id, company_name, positions, apply_url, publish_date, locations_raw, locations FROM jobs_2027 ORDER BY id ASC')
    .all();
  const jGroups = new Map();
  for (const r of jAll) {
    const k = `${(r.company_name || '').trim()}|${(r.positions || '').trim()}|${(r.apply_url || '').trim()}|${(r.publish_date || '').trim()}`;
    if (!jGroups.has(k)) jGroups.set(k, []);
    jGroups.get(k).push(r);
  }
  const delJob = jdb.prepare('DELETE FROM jobs_2027 WHERE id = ?');
  const deletedIds = new Set();
  for (const arr of jGroups.values()) {
    if (arr.length < 2) continue;
    // Prefer cleaner locations_raw (no "北京市" / "全国各地" stutter), then lower id
    arr.sort((a, b) => {
      const cleanA = /、[^、]+市|全国各地/.test(a.locations_raw || '') ? 1 : 0;
      const cleanB = /、[^、]+市|全国各地/.test(b.locations_raw || '') ? 1 : 0;
      return cleanA - cleanB || a.id - b.id;
    });
    for (let i = 1; i < arr.length; i++) {
      delJob.run(arr[i].id);
      deletedIds.add(arr[i].id);
      jRemovedDups++;
    }
  }

  // 2b. Clean redundant city tokens in locations_raw
  const updLoc = jdb.prepare('UPDATE jobs_2027 SET locations_raw = ? WHERE id = ?');
  for (const r of jAll) {
    if (deletedIds.has(r.id)) continue;
    const cleaned = cleanLocationString(r.locations_raw);
    if (cleaned && cleaned !== r.locations_raw) {
      updLoc.run(cleaned, r.id);
      jCleanedLocations++;
    }
  }

  jdb.exec('COMMIT');
} catch (err) {
  jdb.exec('ROLLBACK');
  throw err;
}

const jobsAfter = jdb.prepare('SELECT COUNT(*) AS c FROM jobs_2027').get().c;

console.log('=== Local Offers & 2027 Jobs Cleaning Summary ===', {
  zeroPayCleared,
  dirtyCompFixed,
  trimmedFields,
  excludedDuplicateOffers: excludedDuplicates,
  activeOffersAfter: activeAfter,
  masterIndNormalized,
  jobsRemovedExactDups: jRemovedDups,
  jobsCleanedLocationStrings: jCleanedLocations,
  totalJobs2027After: jobsAfter,
});
