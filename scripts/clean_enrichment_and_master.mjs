import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const ENR_PATH = path.join(DATA_DIR, 'employer_enrichment.json');
const DB_PATH = path.join(DATA_DIR, 'index.db');

// 1. Canonical 24-industry taxonomy map (consolidates all 150 fragmented strings)
const INDUSTRY_MAP = new Map([
  // 1. 互联网与软件
  ['互联网与基础软件', '互联网与软件'],
  ['工业软件与智能制造', '互联网与软件'],
  ['工业软件与数字建筑', '互联网与软件'],
  ['企业通信与音视频', '互联网与软件'],
  ['互联网与出海', '互联网与软件'],
  ['跨境电商与出海科技', '互联网与软件'],
  ['互联网与媒体', '互联网与软件'],
  ['互联网与AI音频', '互联网与软件'],
  ['国有新媒体与互联网', '互联网与软件'],
  ['AI营销出海', '互联网与软件'],
  ['互联网与软件', '互联网与软件'],
  // 2. 人工智能与大模型
  ['人工智能与大模型', '人工智能与大模型'],
  ['智慧物联与AI视觉', '人工智能与大模型'],
  ['工业AI视觉', '人工智能与大模型'],
  ['AI视觉与智能驾驶', '人工智能与大模型'],
  // 3. 芯片半导体
  ['芯片半导体', '芯片半导体'],
  ['半导体与集成电路', '芯片半导体'],
  ['芯片半导体设备', '芯片半导体'],
  ['芯片半导体材料', '芯片半导体'],
  ['光通信芯片与器件', '芯片半导体'],
  ['工业自控与IC分销', '芯片半导体'],
  // 4. 机器人与具身智能
  ['机器人与具身智能', '机器人与具身智能'],
  ['低空经济与飞行控制', '机器人与具身智能'],
  // 5. 消费电子与智能硬件
  ['消费电子与智能终端', '消费电子与智能硬件'],
  ['消费电子与娱乐科技', '消费电子与智能硬件'],
  ['电子制造与PCB', '消费电子与智能硬件'],
  ['智能硬件与消费电子', '消费电子与智能硬件'],
  ['智能硬件与光显', '消费电子与智能硬件'],
  ['智能硬件与3D打印', '消费电子与智能硬件'],
  ['智能显示终端', '消费电子与智能硬件'],
  ['消费电子与智能硬件', '消费电子与智能硬件'],
  // 6. 新能源汽车与智驾
  ['新能源汽车与智驾', '新能源汽车与智驾'],
  ['汽车零部件与智能座舱', '新能源汽车与智驾'],
  ['汽车研发', '新能源汽车与智驾'],
  ['自动驾驶与无人货运', '新能源汽车与智驾'],
  // 7. 高端装备与智能制造
  ['高端装备与精密制造', '高端装备与智能制造'],
  ['高端装备', '高端装备与智能制造'],
  ['装备制造', '高端装备与智能制造'],
  ['高端装备制造', '高端装备与智能制造'],
  ['高端重型装备', '高端装备与智能制造'],
  ['机械与高端装备', '高端装备与智能制造'],
  ['工业物联网与测试仪器', '高端装备与智能制造'],
  ['精密仪器与工业传感', '高端装备与智能制造'],
  ['电力电子与工业自动化', '高端装备与智能制造'],
  ['光电智能装备', '高端装备与智能制造'],
  ['农牧智能装备', '高端装备与智能制造'],
  ['智能纺织制造', '高端装备与智能制造'],
  ['高端装备与智能制造', '高端装备与智能制造'],
  // 8. 医药健康与生命科学
  ['医药健康与生命科学', '医药健康与生命科学'],
  ['医药健康', '医药健康与生命科学'],
  ['医药医疗', '医药健康与生命科学'],
  ['中医药健康', '医药健康与生命科学'],
  ['生物医药(ADC)', '医药健康与生命科学'],
  ['精细化工与医药生物', '医药健康与生命科学'],
  // 9. 医疗器械与诊断
  ['医疗器械与影像', '医疗器械与诊断'],
  ['医药医疗器械(IVD)', '医疗器械与诊断'],
  ['医疗器械与诊断', '医疗器械与诊断'],
  // 10. 银行金融
  ['银行金融', '银行金融'],
  ['银行与保险金融', '银行金融'],
  ['互联网银行与金融科技', '银行金融'],
  // 11. 券商投行与资管
  ['券商投行与资管', '券商投行与资管'],
  ['券商金融', '券商投行与资管'],
  ['外资投行金融', '券商投行与资管'],
  ['国有资本投资', '券商投行与资管'],
  ['创投金融', '券商投行与资管'],
  ['金融担保', '券商投行与资管'],
  ['综合驻澳央企', '券商投行与资管'],
  // 12. 公募私募与量化投资
  ['公募私募与买方投资', '公募私募与量化投资'],
  ['公募基金', '公募私募与量化投资'],
  ['量化金融', '公募私募与量化投资'],
  ['量化交易科技', '公募私募与量化投资'],
  ['公募私募与量化投资', '公募私募与量化投资'],
  // 13. 保险金融
  ['保险金融', '保险金融'],
  ['资管与保险金融', '保险金融'],
  // 14. 金融科技与基础设施
  ['金融科技与清结算', '金融科技与基础设施'],
  ['金融基础设施', '金融科技与基础设施'],
  ['金融科技', '金融科技与基础设施'],
  ['金融监管自律', '金融科技与基础设施'],
  ['金融科技与支付清算', '金融科技与基础设施'],
  ['金融科技与基础设施', '金融科技与基础设施'],
  // 15. 法律审计与咨询
  ['专业服务与管理咨询', '法律审计与咨询'],
  ['法律服务', '法律审计与咨询'],
  ['法律与合规服务', '法律审计与咨询'],
  ['审计财会', '法律审计与咨询'],
  ['审计咨询', '法律审计与咨询'],
  ['法律审计与咨询', '法律审计与咨询'],
  // 16. 航空航天与国防军工
  ['航空航天与国防军工', '航空航天与国防军工'],
  ['国防军工', '航空航天与国防军工'],
  ['商业航天', '航空航天与国防军工'],
  ['军工新材料', '航空航天与国防军工'],
  ['航空航天与空天遥感', '航空航天与国防军工'],
  ['国防军工与海洋电子', '航空航天与国防军工'],
  ['航空科技与信息软件', '航空航天与国防军工'],
  ['航空器材与装备', '航空航天与国防军工'],
  ['航空航天与卫星应用', '航空航天与国防军工'],
  ['航空航天', '航空航天与国防军工'],
  ['空间科技服务', '航空航天与国防军工'],
  // 17. 能源电力与双碳
  ['能源电力与双碳', '能源电力与双碳'],
  ['清洁能源电力', '能源电力与双碳'],
  ['能源电力', '能源电力与双碳'],
  ['数据中心电力与液冷', '能源电力与双碳'],
  ['电力装备与高压电缆', '能源电力与双碳'],
  ['环保双碳与绿色金融', '能源电力与双碳'],
  ['能源化工与环保', '能源电力与双碳'],
  ['能源装备与煤炭', '能源电力与双碳'],
  ['能源电力与储能装备', '能源电力与双碳'],
  ['跨国能源与新能源', '能源电力与双碳'],
  ['能源航油', '能源电力与双碳'],
  // 18. 新能源与锂电储能
  ['新能源与锂电储能', '新能源与锂电储能'],
  ['化工与新能源材料', '新能源与锂电储能'],
  ['锂电化工与资源', '新能源与锂电储能'],
  ['锂电材料与精细化工', '新能源与锂电储能'],
  ['绿色化工与新能源', '新能源与锂电储能'],
  // 19. 化工新材与有色钢铁
  ['基础化工与新材料', '化工新材与有色钢铁'],
  ['有色金属', '化工新材与有色钢铁'],
  ['有色金属与新能源材料', '化工新材与有色钢铁'],
  ['钢铁冶金', '化工新材与有色钢铁'],
  ['化工材料', '化工新材与有色钢铁'],
  ['化工工程', '化工新材与有色钢铁'],
  ['钢铁稀土', '化工新材与有色钢铁'],
  ['稀土与新材料', '化工新材与有色钢铁'],
  ['矿冶科研与新材料', '化工新材与有色钢铁'],
  ['绿色建材与化工', '化工新材与有色钢铁'],
  ['绿色造纸与林浆纸', '化工新材与有色钢铁'],
  ['化工新材与有色钢铁', '化工新材与有色钢铁'],
  // 20. 土木建筑与交通基建
  ['土木建筑与地产基建', '土木建筑与交通基建'],
  ['交通基建投资', '土木建筑与交通基建'],
  ['建筑工程', '土木建筑与交通基建'],
  ['交通基建与信创', '土木建筑与交通基建'],
  ['土木建筑与交通基建', '土木建筑与交通基建'],
  // 21. 交通运输与物流
  ['物流快递与供应链', '交通运输与物流'],
  ['民航运输', '交通运输与物流'],
  ['交通运输', '交通运输与物流'],
  ['物流与供应链', '交通运输与物流'],
  ['物流科技与供应链', '交通运输与物流'],
  ['航运港口与物流', '交通运输与物流'],
  ['石化仓储物流', '交通运输与物流'],
  ['交通运输与物流', '交通运输与物流'],
  // 22. 消费零售与食品饮料
  ['消费零售与电商', '消费零售与食品饮料'],
  ['消费食品', '消费零售与食品饮料'],
  ['农林牧渔与食品饮料', '消费零售与食品饮料'],
  ['消费快消', '消费零售与食品饮料'],
  ['消费美妆', '消费零售与食品饮料'],
  ['消费零售与运动科技', '消费零售与食品饮料'],
  ['烟草专卖', '消费零售与食品饮料'],
  ['农林食品与乳业', '消费零售与食品饮料'],
  ['农林食品与动保', '消费零售与食品饮料'],
  ['农林食品', '消费零售与食品饮料'],
  ['农林食品与农牧', '消费零售与食品饮料'],
  ['农林食品与肉制品', '消费零售与食品饮料'],
  ['现代农业与食品', '消费零售与食品饮料'],
  ['现代农业', '消费零售与食品饮料'],
  ['生态林业', '消费零售与食品饮料'],
  ['新消费电商', '消费零售与食品饮料'],
  ['日化消费品', '消费零售与食品饮料'],
  ['消费零售与食品饮料', '消费零售与食品饮料'],
  // 23. 传媒游戏与教育
  ['传媒游戏', '传媒游戏与教育'],
  ['游戏传媒与文娱', '传媒游戏与教育'],
  ['教育科技', '传媒游戏与教育'],
  ['传媒与财经数据', '传媒游戏与教育'],
  ['传媒游戏与教育', '传媒游戏与教育'],
  // 24. 通信网络与云基建
  ['通信网络与云基建', '通信网络与云基建'],
]);

const SOURCE_MAP = new Map([
  ['官方校招简章', '官方校招简章'],
  ['官方校招公告', '官方校招简章'],
  ['官方招聘简章', '官方校招简章'],
  ['官方披露与校招公告', '官方校招简章'],
  ['高校就业网校招简章', '官方校招简章'],
  ['高校就业网官方简章', '官方校招简章'],
  ['官方校招公告与公开行情', '官方校招与公开行情'],
  ['官方校招与公开行情', '官方校招与公开行情'],
  ['官方校招与公开薪酬披露', '官方校招与公开行情'],
  ['官方校招与媒体披露', '官方校招与公开行情'],
  ['高校就业网与公开行情', '高校就业网与公开行情'],
  ['公开校招行情', '公开校招行情'],
  ['官方校招信息', '官方校招信息'],
  ['公开校招信息', '公开校招信息'],
]);

const OWNERSHIP_MAP = new Map([
  ['国有银行', '国有金融'],
  ['政策性银行', '国有金融'],
]);

const enr = JSON.parse(fs.readFileSync(ENR_PATH, 'utf8'));
const unmappedIndustries = new Set();
const unmappedSources = new Set();
let indChanged = 0;
let srcChanged = 0;
let ownChanged = 0;
let aliasFixes = 0;

for (const item of enr) {
  // Trim string fields
  item.company = String(item.company || '').trim();
  item.hq_city = String(item.hq_city || '').trim();
  item.official_site = String(item.official_site || '').trim();
  item.pay_structure = String(item.pay_structure || '').trim();
  item.campus_note = String(item.campus_note || '').trim();

  // Fix known cross-entry alias collisions
  if (item.company === '学而思网校') {
    item.aliases = ['学而思素养'];
    aliasFixes++;
  }
  if (item.company === '万科') {
    const before = (item.aliases || []).length;
    item.aliases = (item.aliases || []).filter((a) => a !== '万物云');
    if (item.aliases.length !== before) aliasFixes++;
  }

  // Deduplicate exact string aliases & remove self-copy
  if (Array.isArray(item.aliases)) {
    const seen = new Set([item.company]);
    const cleanAliases = [];
    for (const a of item.aliases) {
      const s = String(a || '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        cleanAliases.push(s);
      }
    }
    item.aliases = cleanAliases;
  }

  // Canonicalize industry
  const mappedInd = INDUSTRY_MAP.get(item.industry);
  if (!mappedInd) {
    unmappedIndustries.add(item.industry);
  } else if (mappedInd !== item.industry) {
    item.industry = mappedInd;
    indChanged++;
  }

  // Canonicalize source_label
  const mappedSrc = SOURCE_MAP.get(item.source_label);
  if (!mappedSrc) {
    unmappedSources.add(item.source_label);
  } else if (mappedSrc !== item.source_label) {
    item.source_label = mappedSrc;
    srcChanged++;
  }

  // Canonicalize ownership
  const mappedOwn = OWNERSHIP_MAP.get(item.ownership);
  if (mappedOwn && mappedOwn !== item.ownership) {
    item.ownership = mappedOwn;
    ownChanged++;
  }
}

if (unmappedIndustries.size > 0 || unmappedSources.size > 0) {
  console.error('UNMAPPED LABELS FOUND:', {
    unmappedIndustries: [...unmappedIndustries],
    unmappedSources: [...unmappedSources],
  });
  process.exit(1);
}

fs.writeFileSync(ENR_PATH, JSON.stringify(enr, null, 2) + '\n', 'utf8');

// 2. Clean company_master dirty official_site URLs in index.db
const db = new DatabaseSync(DB_PATH);
const masterSites = db
  .prepare("SELECT id, canonical_name, official_site FROM company_master WHERE official_site IS NOT NULL AND TRIM(official_site) != ''")
  .all();

const updSite = db.prepare('UPDATE company_master SET official_site = ? WHERE id = ?');
let clearedPlaceholders = 0;
let addedHttps = 0;
let fixedNewsLinks = 0;

const KNOWN_SITE_FIXES = new Map([
  ['上海浦东发展银行股份有限公司', 'https://www.spdb.com.cn/'],
  ['盛虹控股集团有限公司', 'https://www.shenghongholding.com/'],
  ['中国银河证券股份有限公司', 'https://www.chinastock.com.cn/'],
]);

db.exec('BEGIN');
try {
  for (const row of masterSites) {
    const raw = String(row.official_site || '').trim();
    if (KNOWN_SITE_FIXES.has(row.canonical_name)) {
      const target = KNOWN_SITE_FIXES.get(row.canonical_name);
      if (raw !== target) {
        updSite.run(target, row.id);
        fixedNewsLinks++;
      }
      continue;
    }
    if (
      /^[-—–_\/.]+$|^(无|暂无|待补充|N\/A|null|none)$/i.test(raw) ||
      /^https?:\/\/\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?:\/|$)/i.test(raw) ||
      /global-trade-center\.com|baike\.baidu\.com|qichacha\.com|tianyancha\.com/i.test(raw)
    ) {
      updSite.run('', row.id);
      clearedPlaceholders++;
      continue;
    }
    if (!/^https?:\/\//i.test(raw)) {
      // Bare domain like www.regcc.cn/ or example.com
      if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(raw)) {
        updSite.run(`https://${raw}`, row.id);
        addedHttps++;
      } else {
        updSite.run('', row.id);
        clearedPlaceholders++;
      }
    }
  }
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}

const uniqueFinalIndustries = [...new Set(enr.map((e) => e.industry))].sort();
const uniqueFinalSources = [...new Set(enr.map((e) => e.source_label))].sort();
const uniqueFinalOwnerships = [...new Set(enr.map((e) => e.ownership))].sort();

console.log('=== Enrichment & Master URL Cleaning Summary ===', {
  enrichmentTotal: enr.length,
  indChanged,
  srcChanged,
  ownChanged,
  aliasFixes,
  finalIndustryCount: uniqueFinalIndustries.length,
  finalSourceCount: uniqueFinalSources.length,
  finalOwnerships: uniqueFinalOwnerships,
  masterClearedPlaceholders: clearedPlaceholders,
  masterAddedHttps: addedHttps,
  masterFixedNewsLinks: fixedNewsLinks,
});
