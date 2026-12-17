import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Globe2, Network, Table2 } from 'lucide-react';
import {
  api,
  type RegionIndustryCatalogResponse,
  type RegionIndustryChainResponse,
  type RegionIndustrySalaryResponse,
} from '../api/client';
import { OwnershipBadge, SourceBadge } from '../components/Badge';
import { CompanyLogo } from '../components/CompanyMonogram';
import { patchCurrentHashParams } from '../utils/urlState';

export function RegionIndustryPage({
  initialRegion = '上海',
  initialIndustry = 'semiconductor',
  initialMode = 'table',
  onSelectEmployer,
}: {
  initialRegion?: string;
  initialIndustry?: string;
  initialMode?: 'table' | 'chain';
  onSelectEmployer: (name: string) => void;
}) {
  const [catalog, setCatalog] = useState<RegionIndustryCatalogResponse | null>(null);
  const [region, setRegion] = useState(initialRegion);
  const [industry, setIndustry] = useState(initialIndustry);
  const [mode, setMode] = useState<'table' | 'chain'>(initialMode);

  // Salary table filters
  const [degree, setDegree] = useState('');
  const [ownership, setOwnership] = useState('');
  const [sort, setSort] = useState('evidence');

  const [salaryData, setSalaryData] = useState<RegionIndustrySalaryResponse | null>(null);
  const [chainData, setChainData] = useState<RegionIndustryChainResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showAllProvinces, setShowAllProvinces] = useState(false);

  useEffect(() => {
    setRegion(initialRegion);
    setIndustry(initialIndustry);
    setMode(initialMode);
  }, [initialRegion, initialIndustry, initialMode]);

  useEffect(() => {
    api.regionIndustryCatalog().then(setCatalog).catch(() => {});
  }, []);

  useEffect(() => {
    patchCurrentHashParams({ region, industry, mode }, true);
  }, [region, industry, mode]);

  useEffect(() => {
    setLoading(true);
    setApiError('');
    if (mode === 'table') {
      api
        .regionIndustrySalary({ region, industry, degree, ownership, sort })
        .then(setSalaryData)
        .catch((e) => setApiError(e instanceof Error ? e.message : '数据加载失败'))
        .finally(() => setLoading(false));
    } else {
      api
        .regionIndustryChain({ region, industry })
        .then(setChainData)
        .catch((e) => setApiError(e instanceof Error ? e.message : '产业链加载失败'))
        .finally(() => setLoading(false));
    }
  }, [region, industry, mode, degree, ownership, sort]);

  function copyChainText() {
    if (!chainData) return;
    const cnNums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const lines = [`${chainData.region} · ${chainData.industry.label}产业链代表企业名录（共${chainData.total_companies}家）`, ''];
    chainData.categories.forEach((cat, idx) => {
      const prefix = cnNums[idx] || String(idx + 1);
      lines.push(`${prefix}、${cat.name}（${cat.count}家）`);
      lines.push(
        cat.companies
          .map((c) => (c.pay_badge ? `${c.name}（${c.pay_badge}）` : c.name))
          .join('、')
      );
      lines.push('');
    });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  const activeParentCluster = mode === 'table' ? salaryData?.parent_cluster : chainData?.parent_cluster;
  const activeDrilldown = mode === 'table' ? salaryData?.drilldown_cities || [] : chainData?.drilldown_cities || [];
  const hotRegionIds = new Set((catalog?.regions || []).map((r) => r.id));
  const isCustomProvinceActive = Boolean(region && !hotRegionIds.has(region));

  return (
    <div>
      <div className="page-banner">
        <div>
          <p className="eyebrow">REGION × INDUSTRY · 全国 34 省市查薪与产业链全景</p>
          <h1 className="page-title">地区 × 行业查薪 &amp; 产业链全景名录</h1>
          <p className="page-subtitle">
            覆盖全国 34 省市、核心都市圈与 20 大标准行业，切换查看「本硕博待遇对比表」与「细分环节产业链名录」。
          </p>
        </div>
        <div className="segmented">
          <button
            type="button"
            className={mode === 'table' ? 'active' : ''}
            onClick={() => setMode('table')}
          >
            <Table2 size={14} /> 待遇明细表（本硕对比）
          </button>
          <button
            type="button"
            className={mode === 'chain' ? 'active' : ''}
            onClick={() => setMode('chain')}
          >
            <Network size={14} /> 产业链全景名录
          </button>
        </div>
      </div>

      {/* Region & Industry pickers */}
      <div className="filter-bar">
        <div className="filter-row">
          <span className="filter-label">地区范围</span>
          <div className="chip-group">
            {(catalog?.regions || []).map((r) => (
              <button
                key={r.id}
                type="button"
                className={`chip ${region === r.id ? 'active' : ''}`}
                onClick={() => setRegion(r.id)}
              >
                {r.label}
                {r.type === 'cluster' ? <small>群</small> : null}
              </button>
            ))}
            {isCustomProvinceActive && (
              <button
                type="button"
                className="chip active"
                onClick={() => setShowAllProvinces((v) => !v)}
                title="当前已选中全国省份，点击展开/收起全部 34 省市"
              >
                {region}
              </button>
            )}
            <button
              type="button"
              className={`chip ri-allprov-toggle ${showAllProvinces ? 'is-open' : ''}`}
              onClick={() => setShowAllProvinces((v) => !v)}
              aria-expanded={showAllProvinces}
            >
              <Globe2 size={12} />
              <span>全国34省市</span>
              <ChevronDown size={12} className={showAllProvinces ? 'is-rot' : ''} />
            </button>
          </div>
        </div>

        {(showAllProvinces || isCustomProvinceActive) && (catalog?.province_groups?.length ?? 0) > 0 && (
          <div className="ri-prov-matrix" role="region" aria-label="全国 34 省市按大区选择">
            {(catalog?.province_groups || []).map((grp) => (
              <div key={grp.group} className="ri-prov-row">
                <span className="ri-prov-group">{grp.group}</span>
                <div className="ri-prov-chips">
                  {grp.provinces.map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      className={`chip ri-prov-chip ${region === prov ? 'active' : ''}`}
                      onClick={() => setRegion(prov)}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="filter-row">
          <span className="filter-label">行业方向</span>
          <div className="chip-group">
            {(catalog?.industries || []).map((ind) => (
              <button
                key={ind.id}
                type="button"
                className={`chip ${industry === ind.id ? 'active' : ''}`}
                onClick={() => setIndustry(ind.id)}
              >
                {ind.label}
              </button>
            ))}
          </div>
        </div>

        {/* Cluster expand / drilldown bar */}
        {(activeParentCluster || activeDrilldown.length > 0) && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              paddingTop: 8,
              borderTop: '1px solid #f0eee7',
              fontSize: 12.5,
              color: 'var(--ink-secondary)',
            }}
          >
            {activeParentCluster && (
              <>
                <span>扩展范围：</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setRegion(activeParentCluster)}
                >
                  看整个「{activeParentCluster}」地区 ↗
                </button>
                <button type="button" className="btn btn-sm" onClick={() => setRegion('全国')}>
                  看「全国」全景
                </button>
              </>
            )}
            {activeDrilldown.length > 0 && (
              <>
                <span>下钻单城：</span>
                {activeDrilldown.map((c) => (
                  <button key={c} type="button" className="chip" onClick={() => setRegion(c)}>
                    {c}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      {/* MODE A: SALARY TABLE */}
      {apiError && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            marginBottom: 14,
            background: 'var(--warn-soft)',
            borderColor: '#efc4b8',
            color: 'var(--warn)',
            fontSize: 13,
          }}
        >
          本地数据接口加载异常：{apiError}
        </div>
      )}
      {mode === 'table' && (
        <>
          {salaryData && (
            <>
              {/* Degree Summary Cards */}
              <div className="degree-cards">
                {(['本科', '硕士', '博士', '专科'] as const).map((deg) => {
                  const st = salaryData.degree_summary[deg];
                  const isActive = degree === deg;
                  return (
                    <button
                      key={deg}
                      type="button"
                      className={`degree-card ${isActive ? 'active' : ''}`}
                      onClick={() => setDegree(isActive ? '' : deg)}
                    >
                      <div className="degree-card-label">
                        <span>{deg}校招参考</span>
                        <span className="num">{st?.count || 0} 家</span>
                      </div>
                      <div className="degree-card-val">
                        {st?.median != null ? `${st.median} 万/年` : '样本较少'}
                      </div>
                      <div className="degree-card-sub">
                        {st?.count ? `常见区间 ${st.p25}–${st.p75} 万` : '点击上方可扩展至城市群或全国'}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Sub-filter bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 15 }}>
                    {salaryData.region} · {salaryData.industry.label}
                  </strong>
                  <span className="badge badge-neutral">共 {salaryData.counts.total} 家企业</span>
                  <span className="badge badge-accent">
                    其中 {salaryData.counts.with_real_offers} 家含真实 Offer 实证
                  </span>
                  <div className="segmented" style={{ marginLeft: 4 }}>
                    <button
                      type="button"
                      className={ownership === '' ? 'active' : ''}
                      onClick={() => setOwnership('')}
                    >
                      全部 ({salaryData.counts.soe + salaryData.counts.private})
                    </button>
                    <button
                      type="button"
                      className={ownership === 'soe' ? 'active' : ''}
                      onClick={() => setOwnership('soe')}
                    >
                      国央企 ({salaryData.counts.soe})
                    </button>
                    <button
                      type="button"
                      className={ownership === 'private' ? 'active' : ''}
                      onClick={() => setOwnership('private')}
                    >
                      民企/外企 ({salaryData.counts.private})
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {degree && (
                    <button type="button" className="btn btn-sm" onClick={() => setDegree('')}>
                      已筛学历：{degree} ×
                    </button>
                  )}
                  <select
                    className="select-control"
                    style={{ height: 32, fontSize: 12.5 }}
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                    aria-label="排序方式"
                  >
                    <option value="evidence">综合实证优先</option>
                    <option value="ms_pay">按硕士薪资从高到低</option>
                    <option value="ug_pay">按本科薪资从高到低</option>
                    <option value="offers">按真实 Offer 样本数</option>
                  </select>
                </div>
              </div>
            </>
          )}

          {loading && !salaryData ? (
            <div className="loading-state">正在聚合地区行业企业与待遇数据…</div>
          ) : salaryData && salaryData.rows.length > 0 ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>代表单位</th>
                    <th>性质</th>
                    <th>典型岗位 / 方向</th>
                    <th>Base 城市</th>
                    <th>本科参考</th>
                    <th>硕士参考</th>
                    <th>博士参考</th>
                    <th>数据依据</th>
                  </tr>
                </thead>
                <tbody>
                  {salaryData.rows.map((row) => (
                    <tr key={row.company}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <CompanyLogo
                            name={row.company}
                            logoUrl={row.logo_url}
                            logoDomain={row.logo_domain}
                            officialSite={row.official_site}
                            parentCompany={row.parent_company}
                            parentOfficialSite={row.parent_official_site}
                            ownership={row.ownership}
                            size="sm"
                          />
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => onSelectEmployer(row.company)}
                          >
                            {row.company}
                          </button>
                          {row.official_site && (
                            <a
                              href={
                                row.official_site.startsWith('http')
                                  ? row.official_site
                                  : `https://${row.official_site}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              title="直达官网"
                            >
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </td>
                      <td>
                        <OwnershipBadge ownership={row.ownership} />
                      </td>
                      <td style={{ color: 'var(--ink-secondary)', maxWidth: 220 }}>
                        {row.roles.slice(0, 2).join('、') || '校招综合岗'}
                      </td>
                      <td style={{ color: 'var(--ink-secondary)', fontSize: 12.5 }}>
                        {row.cities.slice(0, 3).join('、') || row.hq_city || '—'}
                      </td>
                      <td className={row.ug_range ? 'pay-cell' : 'pay-cell-muted'}>
                        {row.ug_range || '—'}
                      </td>
                      <td className={row.ms_range ? 'pay-cell' : 'pay-cell-muted'}>
                        {row.ms_range || '—'}
                      </td>
                      <td className={row.phd_range ? 'pay-cell' : 'pay-cell-muted'}>
                        {row.phd_range || '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {row.offer_count > 0 && (
                            <span className="badge badge-accent">{row.offer_count} 实证</span>
                          )}
                          {row.sources
                            .filter((s) => s !== '真实Offer实证')
                            .slice(0, 1)
                            .map((s) => (
                              <SourceBadge key={s} source={s} />
                            ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <p style={{ margin: '0 0 12px' }}>
                当前「{region} · {salaryData?.industry.label}」下暂未命中带薪资标价的企业样本，可切换至全行业或产业链名录查看该省全部重点企业。
              </p>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setMode('chain')}
                >
                  查看「{region}」产业链重点企业名录 →
                </button>
                {industry !== 'all' && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setIndustry('all')}
                  >
                    切换「{region} · 全部重点产业」
                  </button>
                )}
                {activeParentCluster && (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setRegion(activeParentCluster)}
                  >
                    扩展到「{activeParentCluster}」查看
                  </button>
                )}
                <button type="button" className="btn" onClick={() => setRegion('全国')}>
                  查看「全国」该行业数据
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE B: VALUE CHAIN */}
      {mode === 'chain' && (
        <>
          {loading && !chainData ? (
            <div className="loading-state">正在构建细分产业链全景名录…</div>
          ) : chainData ? (
            <>
              <div
                className="card"
                style={{
                  padding: '15px 18px',
                  marginBottom: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  flexWrap: 'wrap',
                  background: 'var(--surface)',
                  borderTop: '2px solid var(--rule-ink)',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 16 }}>
                      {chainData.region} · {chainData.industry.label}产业链全景
                    </strong>
                    <span className="badge badge-accent">{chainData.source}</span>
                    <span className="badge badge-neutral">
                      {chainData.categories.length} 个细分环节 · 共 {chainData.total_companies} 家企业
                    </span>
                    <span className="badge badge-pay">
                      {chainData.priced_companies} 家附校招薪资参考
                    </span>
                  </div>
                  <p style={{ margin: '5px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                    {chainData.note}（蓝点代表国央企/科研院所；点击任意企业直接查看岗位、Base 与 Offer 实证）
                  </p>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={copyChainText}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? '已复制清单' : '复制纯文本名录'}
                </button>
              </div>

              {chainData.categories.length > 0 ? (
                <div className="chain-grid">
                  {chainData.categories.map((cat, idx) => (
                    <div key={cat.name} className="chain-card">
                      <div className="chain-card-head">
                        <h3>
                          <span className="chain-index">{idx + 1}</span>
                          {cat.name}
                        </h3>
                        <span className="badge badge-neutral">{cat.count} 家</span>
                      </div>
                      <div className="chain-chips">
                        {cat.companies.map((c) => (
                          <button
                            key={c.name}
                            type="button"
                            className="chain-company-chip"
                            onClick={() => onSelectEmployer(c.name)}
                            title={`${c.name}${c.ownership ? ` (${c.ownership})` : ''}${c.pay_badge ? ` · ${c.pay_badge}` : ''} — 点击查岗查薪`}
                          >
                            <CompanyLogo
                              name={c.name}
                              logoUrl={c.logo_url}
                              logoDomain={c.logo_domain}
                              officialSite={c.official_site}
                              parentCompany={c.parent_company}
                              parentOfficialSite={c.parent_official_site}
                              ownership={c.ownership}
                              size="xs"
                            />
                            {c.is_soe && <span className="chip-soe" title={c.ownership} />}
                            <span>{c.name}</span>
                            {c.pay_badge && <span className="chip-pay">{c.pay_badge}</span>}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <p style={{ margin: '0 0 12px' }}>
                    「{region}」本地暂无「{chainData.industry.label}」细分产业链样本，可切换至该省全部重点产业或全国全景。
                  </p>
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {industry !== 'all' && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setIndustry('all')}
                      >
                        查看「{region} · 全部重点产业」名录
                      </button>
                    )}
                    <button type="button" className="btn" onClick={() => setRegion('全国')}>
                      查看「全国 · {chainData.industry.label}」产业链全景
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
