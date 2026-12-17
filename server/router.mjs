import {
  allValidOffersCache,
  companyMasterRows,
  computePayStats,
  employerPositionsSeed,
  taxonomy,
  webBenchmarks,
} from './db.mjs';
import {
  getEmployerDetail,
  getEmployersCatalog,
  queryCompanyDirectory,
  queryEnrichedEmployers,
  suggestEmployers,
} from './employers.mjs';
import { getOfferDetail, getOfferFacets, searchOffers } from './offers.mjs';
import {
  getJobsDeadlineCalendar,
  getJobsFacets,
  getJobsOverviewStats,
  searchJobs,
} from './jobs.mjs';
import {
  deleteApplication,
  exportApplicationsCsv,
  exportApplicationsIcs,
  getCompareState,
  getUserProfile,
  listApplications,
  saveCompareState,
  saveUserProfile,
  updateApplication,
  upsertApplication,
} from './tracker.mjs';
import {
  getRegionIndustryCatalog,
  queryRegionIndustryChain,
  queryRegionIndustrySalary,
} from './regionIndustry.mjs';
import { resolveEntityLogo, resolveLogoMapForNames } from './logos.mjs';

function buildOverview() {
  const byMajor = new Map();
  for (const r of allValidOffersCache) {
    const mg = r.major_group;
    if (!mg || mg === '其他') continue;
    const cash = r.cash_annual_wan ?? r.annual_wan;
    if (!byMajor.has(mg)) byMajor.set(mg, { total: 0, vals: [], ug: [], ms: [] });
    const entry = byMajor.get(mg);
    entry.total++;
    if (cash != null) {
      entry.vals.push(cash);
      if ((r.degree || r.pay_degree) === '本科') entry.ug.push(cash);
      if ((r.degree || r.pay_degree) === '硕士') entry.ms.push(cash);
    }
  }

  const majorRank = Array.from(byMajor.entries())
    .map(([major_group, data]) => {
      const all = computePayStats(data.vals);
      const ug = computePayStats(data.ug);
      const ms = computePayStats(data.ms);
      return {
        major_group,
        offer_count: data.total,
        median: all.median,
        p25: all.p25,
        p75: all.p75,
        ug_median: ug.median,
        ms_median: ms.median,
      };
    })
    .filter((x) => x.median != null)
    .sort((a, b) => (b.median || 0) - (a.median || 0));

  const withSite = companyMasterRows.filter((r) => r.official_site && r.official_site.trim()).length;
  const validPriced = allValidOffersCache.filter((r) => (r.cash_annual_wan ?? r.annual_wan) != null);
  const overallPay = computePayStats(validPriced.map((r) => r.cash_annual_wan ?? r.annual_wan));
  const jobsStats = getJobsOverviewStats();

  return {
    kpis: {
      total_companies: companyMasterRows.length,
      companies_with_site: withSite,
      flagship_employers: employerPositionsSeed.length,
      flagship_tracks: employerPositionsSeed.reduce((acc, e) => acc + (e.positions || []).length, 0),
      real_offers: allValidOffersCache.length,
      priced_offers: validPriced.length,
      benchmarks: webBenchmarks.length,
      industries: taxonomy.industries.length,
      overall_median_wan: overallPay.median,
      jobs_2027_total: jobsStats.total,
      jobs_2027_latest: jobsStats.latest_count,
      jobs_2027_urgent: jobsStats.urgent_count,
      jobs_2027_soe: jobsStats.soe_count,
      jobs_2027_intern: jobsStats.intern_count,
      jobs_2027_with_pay: jobsStats.with_pay_hint,
      jobs_2027_latest_date: jobsStats.latest_publish_date,
    },
    major_salary_chart: majorRank,
    featured_employers: [
      '华为', '字节跳动', '比亚迪', '中芯国际', '国家电网', '腾讯',
      '大疆', '宁德时代', '中国航天科技集团', '中电科14所', '恒瑞医药', '招商银行',
    ],
    logo_map: resolveLogoMapForNames([
      '华为', '华为海思', '字节跳动', '比亚迪', '中芯国际', '国家电网', '腾讯',
      '大疆', '宁德时代', '中国航天科技集团', '中国航天科技', '中电科14所', '恒瑞医药', '招商银行',
      '阿里巴巴', '美团', '小红书', '长鑫存储', '南方电网', '中国移动', '中国船舶',
      '工商银行', '中国银行', '中信证券', '中金公司', '蚂蚁集团', '百度', '京东',
    ]),
    featured_combos: [
      { region: '长三角', industry: 'semiconductor', label: '长三角 · 芯片半导体', mode: 'chain' },
      { region: '上海', industry: 'semiconductor', label: '上海 · 芯片半导体', mode: 'table' },
      { region: '北京', industry: 'ai_llm', label: '北京 · AI 与大模型', mode: 'table' },
      { region: '深圳', industry: 'internet_software', label: '深圳 · 互联网软件', mode: 'table' },
      { region: '武汉', industry: 'auto_ev', label: '武汉 · 新能源汽车', mode: 'table' },
      { region: '成都', industry: 'defense_aero', label: '成都 · 国防军工', mode: 'table' },
      { region: '苏州', industry: 'robotics_auto', label: '苏州 · 机器人自动化', mode: 'chain' },
      { region: '西安', industry: 'energy_power', label: '西安 · 能源电力', mode: 'table' },
    ],
  };
}

export const overviewCache = buildOverview();

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-cache',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Handles all `/api/*` requests. Returns `true` if handled, `false` otherwise.
 */
export function handleApiRequest(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/')) return false;

  try {
    const sp = url.searchParams;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return true;
    }

    // Personal Tracker & Profile CRUD
    if (pathname === '/api/tracker/compare') {
      if (req.method === 'GET') {
        sendJson(res, 200, getCompareState());
        return true;
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        readJsonBody(req)
          .then((body) => sendJson(res, 200, saveCompareState(body)))
          .catch((e) => sendJson(res, 400, { error: e.message }));
        return true;
      }
    }

    if (pathname === '/api/tracker/profile') {
      if (req.method === 'GET') {
        sendJson(res, 200, getUserProfile());
        return true;
      }
      if (req.method === 'PUT' || req.method === 'POST') {
        readJsonBody(req)
          .then((body) => sendJson(res, 200, saveUserProfile(body)))
          .catch((e) => sendJson(res, 400, { error: e.message }));
        return true;
      }
    }

    if (pathname === '/api/tracker/applications') {
      if (req.method === 'GET') {
        sendJson(res, 200, listApplications());
        return true;
      }
      if (req.method === 'POST') {
        readJsonBody(req)
          .then((body) => sendJson(res, 201, upsertApplication(body)))
          .catch((e) => sendJson(res, 400, { error: e.message }));
        return true;
      }
    }

    if (pathname === '/api/tracker/applications/import' && req.method === 'POST') {
      readJsonBody(req)
        .then((body) => {
          const arr = Array.isArray(body?.items) ? body.items : [];
          let imported = 0;
          for (const item of arr) {
            if (item && item.company_name) {
              upsertApplication(item);
              imported++;
            }
          }
          sendJson(res, 200, { imported, ...listApplications() });
        })
        .catch((e) => sendJson(res, 400, { error: e.message }));
      return true;
    }

    if (pathname === '/api/tracker/calendar.ics' && req.method === 'GET') {
      const ics = exportApplicationsIcs();
      const filename = `校招投递提醒_${new Date().toISOString().slice(0, 10)}.ics`;
      res.writeHead(200, {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(ics);
      return true;
    }

    if (pathname === '/api/tracker/export.csv' && req.method === 'GET') {
      const csv = exportApplicationsCsv();
      const filename = `校招投递管理_${new Date().toISOString().slice(0, 10)}.csv`;
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(csv);
      return true;
    }

    const appIdMatch = pathname.match(/^\/api\/tracker\/applications\/(\d+)$/);
    if (appIdMatch) {
      const appId = Number(appIdMatch[1]);
      if (req.method === 'PATCH' || req.method === 'PUT') {
        readJsonBody(req)
          .then((body) => {
            const updated = updateApplication(appId, body);
            if (!updated) sendJson(res, 404, { error: '未找到该投递记录' });
            else sendJson(res, 200, updated);
          })
          .catch((e) => sendJson(res, 400, { error: e.message }));
        return true;
      }
      if (req.method === 'DELETE') {
        const ok = deleteApplication(appId);
        if (!ok) sendJson(res, 404, { error: '未找到该投递记录' });
        else sendJson(res, 200, { deleted: true, id: appId });
        return true;
      }
    }

    if (pathname === '/api/health') {
      sendJson(res, 200, {
        status: 'ok',
        mode: 'local-pure-data',
        kpis: overviewCache.kpis,
      });
      return true;
    }

    if (pathname === '/api/overview') {
      const liveJobs = getJobsOverviewStats();
      sendJson(res, 200, {
        ...overviewCache,
        kpis: {
          ...overviewCache.kpis,
          jobs_2027_total: liveJobs.total,
          jobs_2027_latest: liveJobs.latest_count,
          jobs_2027_urgent: liveJobs.urgent_count,
          jobs_2027_expired: liveJobs.expired_count,
          jobs_2027_soe: liveJobs.soe_count,
          jobs_2027_intern: liveJobs.intern_count,
          jobs_2027_with_pay: liveJobs.with_pay_hint,
          jobs_2027_latest_date: liveJobs.latest_publish_date,
        },
      });
      return true;
    }

    if (pathname === '/api/logos/resolve') {
      sendJson(
        res,
        200,
        resolveEntityLogo({
          name: sp.get('name') || '',
          matchedEmployer: sp.get('matched') || '',
          officialSite: sp.get('site') || '',
          parentCompany: sp.get('parent') || '',
          parentOfficialSite: sp.get('parent_site') || '',
          applyUrl: sp.get('apply_url') || '',
          sourceUrl: sp.get('source_url') || '',
        })
      );
      return true;
    }

    if (pathname === '/api/employers/catalog') {
      sendJson(res, 200, getEmployersCatalog());
      return true;
    }
    if (pathname === '/api/employers/suggest') {
      const q = sp.get('q') || '';
      const limit = Math.min(25, Math.max(1, Number(sp.get('limit') || 12)));
      sendJson(res, 200, { items: suggestEmployers(q, limit) });
      return true;
    }
    if (pathname === '/api/employers/detail') {
      const name = sp.get('name') || '';
      const id = sp.get('id') || '';
      const detail = getEmployerDetail({ name, id });
      if (!detail) sendJson(res, 404, { error: '未找到该企业信息' });
      else sendJson(res, 200, detail);
      return true;
    }
    if (pathname === '/api/employers/directory') {
      sendJson(
        res,
        200,
        queryCompanyDirectory({
          q: sp.get('q') || '',
          ownership: sp.get('ownership') || '',
          industry: sp.get('industry') || '',
          source: sp.get('source') || '',
          city: sp.get('city') || '',
          hasSite: sp.get('has_site') === '1' || sp.get('has_site') === 'true',
          page: Number(sp.get('page') || 1),
          pageSize: Number(sp.get('page_size') || 24),
        })
      );
      return true;
    }
    if (pathname === '/api/employers/enriched') {
      sendJson(
        res,
        200,
        queryEnrichedEmployers({
          q: sp.get('q') || '',
          industry: sp.get('industry') || '',
          ownership: sp.get('ownership') || '',
          city: sp.get('city') || '',
          onlyPriced: sp.get('only_priced') === '1' || sp.get('only_priced') === 'true',
          sort: sp.get('sort') || 'default',
          page: Number(sp.get('page') || 1),
          pageSize: Number(sp.get('page_size') || 24),
        })
      );
      return true;
    }

    if (pathname === '/api/region-industry/catalog') {
      sendJson(res, 200, getRegionIndustryCatalog());
      return true;
    }
    if (pathname === '/api/region-industry/salary') {
      sendJson(
        res,
        200,
        queryRegionIndustrySalary({
          region: sp.get('region') || '上海',
          industry: sp.get('industry') || 'semiconductor',
          degree: sp.get('degree') || '',
          ownership: sp.get('ownership') || '',
          sort: sp.get('sort') || 'evidence',
        })
      );
      return true;
    }
    if (pathname === '/api/region-industry/chain') {
      sendJson(
        res,
        200,
        queryRegionIndustryChain({
          region: sp.get('region') || '长三角',
          industry: sp.get('industry') || 'semiconductor',
        })
      );
      return true;
    }

    if (pathname === '/api/jobs/calendar') {
      sendJson(res, 200, getJobsDeadlineCalendar(sp.get('month') || ''));
      return true;
    }

    if (pathname === '/api/jobs/facets') {
      sendJson(res, 200, getJobsFacets());
      return true;
    }
    if (pathname === '/api/jobs/search') {
      sendJson(
        res,
        200,
        searchJobs({
          view: sp.get('view') || '全部岗位',
          q: sp.get('q') || '',
          city: sp.get('city') || '',
          degree: sp.get('degree') || '',
          batch: sp.get('batch') || '',
          cohort: sp.get('cohort') || '',
          ownership: sp.get('ownership') || '',
          has_deadline: sp.get('has_deadline') === '1' || sp.get('has_deadline') === 'true',
          has_pay: sp.get('has_pay') === '1' || sp.get('has_pay') === 'true',
          hide_expired: sp.get('hide_expired') === '1' || sp.get('hide_expired') === 'true',
          keys: sp.get('keys') || '',
          sort: sp.get('sort') || 'latest',
          page: Number(sp.get('page') || 1),
          pageSize: Number(sp.get('page_size') || 20),
        })
      );
      return true;
    }

    if (pathname === '/api/offers/facets') {
      sendJson(res, 200, getOfferFacets());
      return true;
    }
    if (pathname === '/api/offers/search') {
      sendJson(
        res,
        200,
        searchOffers({
          q: sp.get('q') || '',
          school_tier: sp.get('school_tier') || '',
          major_group: sp.get('major_group') || '',
          degree: sp.get('degree') || '',
          city: sp.get('city') || '',
          ownership: sp.get('ownership') || '',
          year: sp.get('year') || '',
          min_pay: sp.get('min_pay'),
          max_pay: sp.get('max_pay'),
          priced_only: sp.get('priced_only') === '1' || sp.get('priced_only') === 'true',
          sort: sp.get('sort') || 'pay_desc',
          page: Number(sp.get('page') || 1),
          pageSize: Number(sp.get('page_size') || 20),
        })
      );
      return true;
    }

    const offerDetailMatch = pathname.match(/^\/api\/offers\/(\d+)$/);
    if (offerDetailMatch) {
      const detail = getOfferDetail(Number(offerDetailMatch[1]));
      if (!detail) sendJson(res, 404, { error: '未找到该 Offer 记录' });
      else sendJson(res, 200, detail);
      return true;
    }

    sendJson(res, 404, { error: `Unknown API route: ${pathname}` });
    return true;
  } catch (err) {
    console.error('[API Error]', err);
    sendJson(res, 500, { error: err?.message || 'Internal Server Error' });
    return true;
  }
}
