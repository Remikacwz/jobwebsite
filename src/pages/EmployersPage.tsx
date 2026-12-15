import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ExternalLink, ListFilter, Search, Sparkles } from 'lucide-react';
import {
  api,
  type DirectoryResponse,
  type EmployersCatalogResponse,
  type EmployerSuggestItem,
} from '../api/client';
import { OwnershipBadge } from '../components/Badge';
import { CompanyLogo, resolveCompanyTone } from '../components/CompanyMonogram';
import { parseHashRoute, patchCurrentHashParams } from '../utils/urlState';

type SubMode = 'positions' | 'directory';

export function EmployersPage({
  onSelectEmployer,
}: {
  onSelectEmployer: (name: string, id?: number) => void;
}) {
  const initHash = parseHashRoute().params;
  const [subMode, setSubMode] = useState<SubMode>(() =>
    initHash.get('sub') === 'directory' ? 'directory' : 'positions'
  );
  const [catalog, setCatalog] = useState<EmployersCatalogResponse | null>(null);
  const [apiError, setApiError] = useState('');

  // Flagship / instant search state
  const [searchQ, setSearchQ] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggests, setSuggests] = useState<EmployerSuggestItem[]>([]);
  const [flagshipIndustry, setFlagshipIndustry] = useState('');
  const [flagshipOwnership, setFlagshipOwnership] = useState('');
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // 4,001 Directory state
  const [dirQ, setDirQ] = useState(() => initHash.get('dq') || '');

  useEffect(() => {
    patchCurrentHashParams(
      {
        sub: subMode === 'directory' ? 'directory' : undefined,
        dq: subMode === 'directory' && dirQ.trim() ? dirQ.trim() : undefined,
      },
      true
    );
  }, [subMode, dirQ]);
  const [dirOwnership, setDirOwnership] = useState('');
  const [dirIndustry, setDirIndustry] = useState('');
  const [dirSource, setDirSource] = useState('');
  const [dirCity, setDirCity] = useState('');
  const [dirHasSite, setDirHasSite] = useState(false);
  const [dirPage, setDirPage] = useState(1);
  const [dirData, setDirData] = useState<DirectoryResponse | null>(null);
  const [dirLoading, setDirLoading] = useState(false);

  useEffect(() => {
    api
      .employersCatalog()
      .then((res) => {
        setCatalog(res);
        setApiError('');
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : '企业目录加载失败'));
  }, []);

  useEffect(() => {
    if (!suggestOpen) return;
    const t = setTimeout(() => {
      api
        .employersSuggest(searchQ.trim(), 10)
        .then((res) => setSuggests(res.items))
        .catch(() => {});
    }, 100);
    return () => clearTimeout(t);
  }, [searchQ, suggestOpen]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (subMode !== 'directory') return;
    setDirLoading(true);
    const t = setTimeout(() => {
      api
        .companyDirectory({
          q: dirQ.trim(),
          ownership: dirOwnership,
          industry: dirIndustry,
          source: dirSource,
          city: dirCity,
          has_site: dirHasSite,
          page: dirPage,
          page_size: 24,
        })
        .then(setDirData)
        .catch(() => {})
        .finally(() => setDirLoading(false));
    }, 120);
    return () => clearTimeout(t);
  }, [subMode, dirQ, dirOwnership, dirIndustry, dirSource, dirCity, dirHasSite, dirPage]);

  const filteredFlagship = useMemo(() => {
    if (!catalog) return [];
    const ql = searchQ.trim().toLowerCase();
    return catalog.flagship.filter((emp) => {
      if (flagshipIndustry && emp.industry !== flagshipIndustry) return false;
      if (flagshipOwnership && emp.ownership !== flagshipOwnership) return false;
      if (ql) {
        const hit =
          emp.company.toLowerCase().includes(ql) ||
          emp.industry.toLowerCase().includes(ql) ||
          emp.hq_city.toLowerCase().includes(ql) ||
          emp.aliases.some((a) => a.toLowerCase().includes(ql));
        if (!hit) return false;
      }
      return true;
    });
  }, [catalog, searchQ, flagshipIndustry, flagshipOwnership]);

  return (
    <div>
      <div className="page-banner">
        <div>
          <p className="eyebrow">EMPLOYERS &amp; DIRECTORY · 单位查岗查薪与企业名录</p>
          <h1 className="page-title">单位查岗查薪 &amp; 重点企业档案</h1>
          <p className="page-subtitle">
            支持全国重点校招企业实时联想：聚合核心校招岗位线、本硕博参考待遇、往届 Offer 与官网入口。
          </p>
        </div>
        <div className="segmented">
          <button
            type="button"
            className={subMode === 'positions' ? 'active' : ''}
            onClick={() => setSubMode('positions')}
          >
            <Sparkles size={14} /> 重点雇主查岗查薪
          </button>
          <button
            type="button"
            className={subMode === 'directory' ? 'active' : ''}
            onClick={() => setSubMode('directory')}
          >
            <Building2 size={14} /> 全部企业名录
          </button>
        </div>
      </div>

      {/* Mode 1: Flagship Employers & Instant Omnibox */}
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
      {subMode === 'positions' && (
        <>
          <div className="filter-bar">
            <div className="filter-row" style={{ alignItems: 'center' }}>
              <div ref={searchWrapRef} style={{ position: 'relative', flex: '1 1 360px', maxWidth: 560 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  className="input-control"
                  style={{ width: '100%', paddingLeft: 36 }}
                  value={searchQ}
                  placeholder="搜索任意企业名/简称（联想覆盖全部 4,001 家企业），如：中电科14所、比亚迪、华为..."
                  onFocus={() => setSuggestOpen(true)}
                  onChange={(e) => {
                    setSearchQ(e.target.value);
                    setSuggestOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && searchQ.trim()) {
                      onSelectEmployer(suggests[0]?.name || searchQ.trim());
                      setSuggestOpen(false);
                    }
                  }}
                />
                {suggestOpen && searchQ.trim() && suggests.length > 0 && (
                  <div className="suggest-dropdown">
                    {suggests.map((item) => (
                      <button
                        key={`${item.name}_${item.master_id || ''}`}
                        type="button"
                        className="suggest-item"
                        onClick={() => {
                          onSelectEmployer(item.name, item.master_id);
                          setSuggestOpen(false);
                        }}
                      >
                        <span className="suggest-item-main" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <CompanyLogo
                            name={item.name}
                            logoUrl={item.logo_url}
                            logoDomain={item.logo_domain}
                            officialSite={item.official_site}
                            parentCompany={item.parent_company}
                            parentOfficialSite={item.parent_official_site}
                            ownership={item.ownership}
                            industry={item.industry}
                            size="sm"
                          />
                          <span style={{ minWidth: 0 }}>
                            <strong>{item.name}</strong>
                            <small>
                              {[item.ownership, item.industry, item.hq_city].filter(Boolean).join(' · ')}
                            </small>
                          </span>
                        </span>
                        <span className="suggest-item-meta">
                          {item.has_seed_positions && (
                            <span className="badge badge-pay">重点岗薪</span>
                          )}
                          {item.offer_count > 0 && (
                            <span className="badge badge-accent">含 Offer</span>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <select
                className="select-control"
                value={flagshipOwnership}
                onChange={(e) => setFlagshipOwnership(e.target.value)}
                aria-label="按企业性质筛选"
              >
                <option value="">全部企业性质</option>
                {(catalog?.flagship_ownerships || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value} ({o.count})
                  </option>
                ))}
              </select>

              {(searchQ || flagshipIndustry || flagshipOwnership) && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSearchQ('');
                    setFlagshipIndustry('');
                    setFlagshipOwnership('');
                  }}
                >
                  清空筛选
                </button>
              )}
            </div>

            <div className="filter-row">
              <span className="filter-label">重点赛道</span>
              <div className="chip-group">
                <button
                  type="button"
                  className={`chip ${flagshipIndustry === '' ? 'active' : ''}`}
                  onClick={() => setFlagshipIndustry('')}
                >
                  全部 <small>{catalog?.total_flagship ?? 122}</small>
                </button>
                {(catalog?.flagship_industries || []).map((ind) => (
                  <button
                    key={ind.value}
                    type="button"
                    className={`chip ${flagshipIndustry === ind.value ? 'active' : ''}`}
                    onClick={() => setFlagshipIndustry(ind.value)}
                  >
                    {ind.value} <small>{ind.count}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--ink-secondary)' }}>
            当前展示 <strong className="num">{filteredFlagship.length}</strong> 家重点校招雇主（点击任意卡片查看完整岗位线、Base 矩阵、真实 Offer 与官网）
          </div>

          <div className="employer-grid">
            {filteredFlagship.map((emp, idx) => {
              const tone = resolveCompanyTone(emp.ownership, emp.industry, emp.company);
              return (
                <button
                  key={emp.company}
                  type="button"
                  className={`employer-card stagger-item tone-${tone}`}
                  style={{ animationDelay: `${Math.min(idx, 11) * 18}ms` }}
                  onClick={() => onSelectEmployer(emp.company, emp.master_id || undefined)}
                >
                  <div className="employer-card-top">
                    <div className="employer-card-id">
                      <CompanyLogo
                        name={emp.company}
                        logoUrl={emp.logo_url}
                        logoDomain={emp.logo_domain}
                        officialSite={emp.official_site}
                        ownership={emp.ownership}
                        industry={emp.industry}
                        size="md"
                      />
                      <div style={{ minWidth: 0 }}>
                        <h3>{emp.company}</h3>
                        <div style={{ marginTop: 5, display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                          <OwnershipBadge ownership={emp.ownership} />
                          <span className="badge badge-neutral">{emp.industry}</span>
                          {emp.hq_city && <span className="badge badge-neutral">{emp.hq_city}</span>}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge-accent">{emp.track_count} 岗线</span>
                  </div>

                  <div className="employer-pay-grid">
                    <div className="employer-pay-cell">
                      <span>本科参考</span>
                      <strong>{emp.ug_range || '—'}</strong>
                    </div>
                    <div className="employer-pay-cell">
                      <span>硕士参考</span>
                      <strong>{emp.ms_range || '—'}</strong>
                    </div>
                    <div className="employer-pay-cell">
                      <span>博士参考</span>
                      <strong>{emp.phd_range || '—'}</strong>
                    </div>
                  </div>

                  {emp.campus_note && <p className="employer-card-note">{emp.campus_note}</p>}

                  <div className="employer-card-foot">
                    <span>主要 Base：{emp.bases.slice(0, 4).join(' / ') || emp.hq_city}</span>
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>查看详情 →</span>
                  </div>
                </button>
              );
            })}
          </div>

          {filteredFlagship.length === 0 && (
            <div className="empty-state">
              <p style={{ margin: '0 0 12px' }}>122 家重点雇主中未匹配到“{searchQ}”，可直接检索全部 4,001 家企业主表。</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setDirQ(searchQ);
                  setDirPage(1);
                  setSubMode('directory');
                }}
              >
                在 4,001 家企业名录中搜索 “{searchQ}”
              </button>
            </div>
          )}
        </>
      )}

      {/* Mode 2: 4,001 Company Directory */}
      {subMode === 'directory' && (
        <>
          <div className="filter-bar">
            <div className="filter-row" style={{ alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: 380 }}>
                <Search
                  size={15}
                  style={{
                    position: 'absolute',
                    left: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  className="input-control"
                  style={{ width: '100%', paddingLeft: 36 }}
                  value={dirQ}
                  placeholder="搜索公司全称、简称、别名、行业或城市..."
                  onChange={(e) => {
                    setDirQ(e.target.value);
                    setDirPage(1);
                  }}
                />
              </div>

              <select
                className="select-control"
                value={dirOwnership}
                onChange={(e) => {
                  setDirOwnership(e.target.value);
                  setDirPage(1);
                }}
              >
                <option value="">全部企业性质</option>
                {(catalog?.directory_facets.ownerships || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value} ({o.count})
                  </option>
                ))}
              </select>

              <select
                className="select-control"
                value={dirIndustry}
                onChange={(e) => {
                  setDirIndustry(e.target.value);
                  setDirPage(1);
                }}
              >
                <option value="">全部行业领域</option>
                {(catalog?.directory_facets.industries || []).map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.value} ({i.count})
                  </option>
                ))}
              </select>

              <select
                className="select-control"
                value={dirSource}
                onChange={(e) => {
                  setDirSource(e.target.value);
                  setDirPage(1);
                }}
              >
                <option value="">全部名录来源</option>
                {(catalog?.directory_facets.sources || []).map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.value} ({s.count})
                  </option>
                ))}
              </select>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  color: 'var(--ink-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={dirHasSite}
                  onChange={(e) => {
                    setDirHasSite(e.target.checked);
                    setDirPage(1);
                  }}
                />
                仅看含官网链接
              </label>

              {(dirQ || dirOwnership || dirIndustry || dirSource || dirCity || dirHasSite) && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setDirQ('');
                    setDirOwnership('');
                    setDirIndustry('');
                    setDirSource('');
                    setDirCity('');
                    setDirHasSite(false);
                    setDirPage(1);
                  }}
                >
                  重置
                </button>
              )}
            </div>

            <div className="filter-row">
              <span className="filter-label">
                <ListFilter size={12} style={{ verticalAlign: -1 }} /> 热门省市
              </span>
              <div className="chip-group">
                <button
                  type="button"
                  className={`chip ${dirCity === '' ? 'active' : ''}`}
                  onClick={() => {
                    setDirCity('');
                    setDirPage(1);
                  }}
                >
                  全国
                </button>
                {(catalog?.directory_facets.cities || []).slice(0, 16).map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`chip ${dirCity === c.value ? 'active' : ''}`}
                    onClick={() => {
                      setDirCity(c.value);
                      setDirPage(1);
                    }}
                  >
                    {c.value} <small>{c.count}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {dirLoading && !dirData ? (
            <div className="loading-state">正在检索企业主表…</div>
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>企业名称</th>
                      <th>性质</th>
                      <th>行业</th>
                      <th>地区</th>
                      <th>数据来源</th>
                      <th>实证/岗薪</th>
                      <th>官网入口</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(dirData?.items || []).map((row) => (
                      <tr key={row.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <CompanyLogo
                              name={row.name}
                              logoUrl={row.logo_url}
                              logoDomain={row.logo_domain}
                              officialSite={row.official_site}
                              parentCompany={row.parent_company}
                              parentOfficialSite={row.parent_official_site}
                              ownership={row.ownership}
                              industry={row.industry}
                              size="sm"
                            />
                            <div style={{ minWidth: 0 }}>
                              <button
                                type="button"
                                className="link-btn"
                                onClick={() => onSelectEmployer(row.name, row.id)}
                              >
                                {row.name}
                              </button>
                              {row.canonical_name !== row.name && (
                                <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                  {row.canonical_name}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <OwnershipBadge ownership={row.ownership} />
                        </td>
                        <td style={{ color: 'var(--ink-secondary)' }}>{row.industry || '—'}</td>
                        <td style={{ color: 'var(--ink-secondary)' }}>{row.hq_city || '—'}</td>
                        <td>
                          <span className="badge badge-neutral">{row.source || '主表'}</span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            {row.has_seed_positions && (
                              <span className="badge badge-pay">重点岗薪</span>
                            )}
                            {row.offer_count > 0 && (
                              <span className="badge badge-accent">含 Offer</span>
                            )}
                            {row.benchmark_count > 0 && (
                              <span className="badge badge-neutral">公开行情</span>
                            )}
                            {!row.has_seed_positions && !row.offer_count && !row.benchmark_count && (
                              <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>点击看档案</span>
                            )}
                          </div>
                        </td>
                        <td>
                          {row.official_site ? (
                            <a
                              href={
                                row.official_site.startsWith('http')
                                  ? row.official_site
                                  : `https://${row.official_site}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, fontWeight: 600 }}
                            >
                              官网 <ExternalLink size={12} />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--ink-muted)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {dirData && (
                <div className="pagination">
                  <span>
                    共匹配 <strong className="num">{dirData.total.toLocaleString()}</strong> 家企业 · 第{' '}
                    <strong className="num">{dirData.page}</strong> / {dirData.total_pages} 页
                  </span>
                  <div className="pagination-btns">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={dirData.page <= 1}
                      onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={dirData.page >= dirData.total_pages}
                      onClick={() => setDirPage((p) => Math.min(dirData.total_pages, p + 1))}
                    >
                      下一页
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
