import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  ExternalLink,
  ListFilter,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  api,
  type DirectoryResponse,
  type EmployersCatalogResponse,
  type EmployerSuggestItem,
  type EnrichedEmployersResponse,
} from '../api/client';
import { OwnershipBadge } from '../components/Badge';
import { CompanyLogo, resolveCompanyTone } from '../components/CompanyMonogram';
import { parseHashRoute, patchCurrentHashParams } from '../utils/urlState';

type SubMode = 'positions' | 'enriched' | 'directory';

const HOT_CITIES = ['北京', '上海', '深圳', '杭州', '广州', '苏州', '成都', '南京', '武汉', '西安'];

export function EmployersPage({
  onSelectEmployer,
}: {
  onSelectEmployer: (name: string, id?: number) => void;
}) {
  const initHash = parseHashRoute().params;
  const [subMode, setSubMode] = useState<SubMode>(() => {
    const sub = initHash.get('sub');
    if (sub === 'directory') return 'directory';
    if (sub === 'enriched') return 'enriched';
    return 'positions';
  });
  const [catalog, setCatalog] = useState<EmployersCatalogResponse | null>(null);
  const [apiError, setApiError] = useState('');

  // Flagship / instant search state
  const [searchQ, setSearchQ] = useState('');
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggests, setSuggests] = useState<EmployerSuggestItem[]>([]);
  const [flagshipIndustry, setFlagshipIndustry] = useState('');
  const [flagshipOwnership, setFlagshipOwnership] = useState('');
  const searchWrapRef = useRef<HTMLDivElement>(null);

  // 833 Enriched Verified Employers state
  const [enrQ, setEnrQ] = useState(() => initHash.get('eq') || '');
  const [enrIndustry, setEnrIndustry] = useState(() => initHash.get('eind') || '');
  const [enrOwnership, setEnrOwnership] = useState('');
  const [enrCity, setEnrCity] = useState('');
  const [enrOnlyPriced, setEnrOnlyPriced] = useState(false);
  const [enrSort, setEnrSort] = useState<'default' | 'pay_desc' | 'pay_asc'>('default');
  const [enrPage, setEnrPage] = useState(1);
  const [enrData, setEnrData] = useState<EnrichedEmployersResponse | null>(null);
  const [enrLoading, setEnrLoading] = useState(false);

  // 4,001 Directory state
  const [dirQ, setDirQ] = useState(() => initHash.get('dq') || '');
  const [dirOwnership, setDirOwnership] = useState('');
  const [dirIndustry, setDirIndustry] = useState('');
  const [dirSource, setDirSource] = useState('');
  const [dirCity, setDirCity] = useState('');
  const [dirHasSite, setDirHasSite] = useState(false);
  const [dirPage, setDirPage] = useState(1);
  const [dirData, setDirData] = useState<DirectoryResponse | null>(null);
  const [dirLoading, setDirLoading] = useState(false);

  useEffect(() => {
    const onHash = () => {
      const p = parseHashRoute().params;
      const sub = p.get('sub');
      if (sub === 'directory') setSubMode('directory');
      else if (sub === 'enriched') setSubMode('enriched');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    patchCurrentHashParams(
      {
        sub: subMode === 'positions' ? undefined : subMode,
        dq: subMode === 'directory' && dirQ.trim() ? dirQ.trim() : undefined,
        eq: subMode === 'enriched' && enrQ.trim() ? enrQ.trim() : undefined,
        eind: subMode === 'enriched' && enrIndustry ? enrIndustry : undefined,
      },
      true
    );
  }, [subMode, dirQ, enrQ, enrIndustry]);

  useEffect(() => {
    api
      .employersCatalog()
      .then((res) => {
        setCatalog(res);
        setApiError('');
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : '企业目录加载失败'));
  }, []);

  // Pre-fetch enriched summary count on mount so tab pill shows exact total
  useEffect(() => {
    api
      .enrichedEmployers({ page: 1, page_size: 24 })
      .then((res) => setEnrData((prev) => prev || res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!suggestOpen && !searchQ.trim()) return;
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
    if (subMode !== 'enriched') return;
    setEnrLoading(true);
    const t = setTimeout(() => {
      api
        .enrichedEmployers({
          q: enrQ.trim(),
          industry: enrIndustry,
          ownership: enrOwnership,
          city: enrCity,
          only_priced: enrOnlyPriced,
          sort: enrSort,
          page: enrPage,
          page_size: 24,
        })
        .then(setEnrData)
        .catch(() => {})
        .finally(() => setEnrLoading(false));
    }, 100);
    return () => clearTimeout(t);
  }, [subMode, enrQ, enrIndustry, enrOwnership, enrCity, enrOnlyPriced, enrSort, enrPage]);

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

  function scrollTopSmooth() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div>
      <div className="page-banner">
        <div>
          <p className="eyebrow">EMPLOYERS &amp; DIRECTORY · 单位查岗查薪与企业名录</p>
          <h1 className="page-title">单位查岗查薪 &amp; 重点企业档案</h1>
          <p className="page-subtitle">
            支持全国 4,001 家校招企业实时联想：覆盖 122 家重点雇主岗位线、{enrData?.total_all ?? 833} 家全网核验校招行情与官网直达入口。
          </p>
        </div>
        <div className="segmented emp-mode-segmented">
          <button
            type="button"
            className={subMode === 'positions' ? 'active' : ''}
            onClick={() => setSubMode('positions')}
          >
            <Sparkles size={14} /> 重点雇主 ({catalog?.total_flagship ?? 122})
          </button>
          <button
            type="button"
            className={subMode === 'enriched' ? 'active' : ''}
            onClick={() => setSubMode('enriched')}
          >
            <ShieldCheck size={14} /> 核验行情库 ({enrData?.total_all ?? 833})
          </button>
          <button
            type="button"
            className={subMode === 'directory' ? 'active' : ''}
            onClick={() => setSubMode('directory')}
          >
            <Building2 size={14} /> 全部名录 ({(catalog?.total_master ?? 4001).toLocaleString()})
          </button>
        </div>
      </div>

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

      {/* Mode 1: Flagship Employers & Instant Omnibox */}
      {subMode === 'positions' && (
        <>
          <div className="filter-bar">
            <div className="filter-row" style={{ alignItems: 'center' }}>
              <div ref={searchWrapRef} className="search-input-clearable" style={{ flex: '1 1 360px', maxWidth: 560 }}>
                <Search size={15} className="search-input-icon" />
                <input
                  className="input-control"
                  style={{ width: '100%', paddingLeft: 36, paddingRight: searchQ ? 34 : 12 }}
                  value={searchQ}
                  placeholder="搜索任意企业名/简称（联想覆盖全部 4,001 家企业），如：宽德投资、中电科14所、比亚迪..."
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
                {searchQ && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setSearchQ('')}
                    aria-label="清空搜索"
                  >
                    <X size={13} />
                  </button>
                )}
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
                          {item.pay_range && (
                            <span className="badge badge-pay num">{item.pay_range}</span>
                          )}
                          {!item.pay_range && item.has_seed_positions && (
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
              <div className="chip-group chip-group-scroll-mobile">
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

          <div
            style={{
              marginBottom: 12,
              fontSize: 13,
              color: 'var(--ink-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span>
              当前展示 <strong className="num">{filteredFlagship.length}</strong> 家重点校招雇主（点击卡片查看岗位线、Base 矩阵、Offer 与官网）
            </span>
            <button
              type="button"
              className="link-btn"
              style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 650 }}
              onClick={() => setSubMode('enriched')}
            >
              浏览全部 {enrData?.total_all ?? 833} 家核验行情库 →
            </button>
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
            <div className="empty-state" style={{ textAlign: 'left', padding: '22px 24px' }}>
              <p style={{ margin: '0 0 12px', color: 'var(--ink-secondary)' }}>
                122 家重点雇主中未匹配到“<strong style={{ color: 'var(--ink)' }}>{searchQ}</strong>”
                {suggests.length > 0 ? '，以下为全库实时匹配的核验与名录企业：' : '，可切换至核验行情库或全部企业名录检索。'}
              </p>
              {suggests.length > 0 && (
                <div className="emp-fallback-hits">
                  {suggests.slice(0, 6).map((item) => (
                    <button
                      key={`fb_${item.name}_${item.master_id || ''}`}
                      type="button"
                      className="emp-fallback-hit-card"
                      onClick={() => onSelectEmployer(item.name, item.master_id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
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
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: 'block', fontSize: 14 }}>{item.name}</strong>
                          <small style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
                            {[item.ownership, item.industry, item.hq_city].filter(Boolean).join(' · ')}
                          </small>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                        {item.pay_range && <span className="badge badge-pay num">{item.pay_range}</span>}
                        <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>查看 →</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setEnrQ(searchQ);
                    setEnrPage(1);
                    setSubMode('enriched');
                  }}
                >
                  在 {enrData?.total_all ?? 833} 家核验行情库中搜 “{searchQ}”
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setDirQ(searchQ);
                    setDirPage(1);
                    setSubMode('directory');
                  }}
                >
                  在 4,001 家企业名录中搜 “{searchQ}”
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mode 2: 833 Verified Enriched Employers Browseable Atlas */}
      {subMode === 'enriched' && (
        <>
          <div className="filter-bar">
            <div className="filter-row" style={{ alignItems: 'center' }}>
              <div className="search-input-clearable" style={{ flex: '1 1 280px', maxWidth: 420 }}>
                <Search size={15} className="search-input-icon" />
                <input
                  className="input-control"
                  style={{ width: '100%', paddingLeft: 36, paddingRight: enrQ ? 34 : 12 }}
                  value={enrQ}
                  placeholder="搜企业名、别名、福利或岗位（如：量化 / 液冷 / 落户 / 公寓）..."
                  onChange={(e) => {
                    setEnrQ(e.target.value);
                    setEnrPage(1);
                  }}
                />
                {enrQ && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => {
                      setEnrQ('');
                      setEnrPage(1);
                    }}
                    aria-label="清空搜索"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <select
                className="select-control"
                value={enrOwnership}
                onChange={(e) => {
                  setEnrOwnership(e.target.value);
                  setEnrPage(1);
                }}
                aria-label="按企业性质筛选"
              >
                <option value="">全部企业性质</option>
                {(enrData?.facets.ownerships || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value} ({o.count})
                  </option>
                ))}
              </select>

              <select
                className="select-control"
                value={enrCity}
                onChange={(e) => {
                  setEnrCity(e.target.value);
                  setEnrPage(1);
                }}
                aria-label="按城市筛选"
              >
                <option value="">全国 34 省市</option>
                {HOT_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                className="select-control"
                value={enrSort}
                onChange={(e) => {
                  setEnrSort(e.target.value as 'default' | 'pay_desc' | 'pay_asc');
                  setEnrPage(1);
                }}
                aria-label="排序方式"
              >
                <option value="default">按数据完整度推荐</option>
                <option value="pay_desc">按参考年薪从高到低</option>
                <option value="pay_asc">按参考年薪从低到高</option>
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
                  checked={enrOnlyPriced}
                  onChange={(e) => {
                    setEnrOnlyPriced(e.target.checked);
                    setEnrPage(1);
                  }}
                />
                仅看含公开薪资区间 ({enrData?.priced_total ?? 790})
              </label>

              {(enrQ || enrIndustry || enrOwnership || enrCity || enrOnlyPriced || enrSort !== 'default') && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setEnrQ('');
                    setEnrIndustry('');
                    setEnrOwnership('');
                    setEnrCity('');
                    setEnrOnlyPriced(false);
                    setEnrSort('default');
                    setEnrPage(1);
                  }}
                >
                  重置
                </button>
              )}
            </div>

            <div className="filter-row">
              <span className="filter-label">24 大行业</span>
              <div className="chip-group chip-group-scroll-mobile">
                <button
                  type="button"
                  className={`chip ${enrIndustry === '' ? 'active' : ''}`}
                  onClick={() => {
                    setEnrIndustry('');
                    setEnrPage(1);
                  }}
                >
                  全部 <small>{enrData?.total_all ?? 833}</small>
                </button>
                {(enrData?.facets.industries || []).map((ind) => (
                  <button
                    key={ind.value}
                    type="button"
                    className={`chip ${enrIndustry === ind.value ? 'active' : ''}`}
                    onClick={() => {
                      setEnrIndustry(ind.value);
                      setEnrPage(1);
                    }}
                  >
                    {ind.value} <small>{ind.count}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 12, fontSize: 13, color: 'var(--ink-secondary)' }}>
            共命中 <strong className="num">{(enrData?.total ?? 0).toLocaleString()}</strong> 家已核验校招企业（含薪酬结构、福利亮点、公开年薪区间与直达官网）
          </div>

          {enrLoading && !enrData ? (
            <div className="employer-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="skeleton-card" style={{ height: 210 }} />
              ))}
            </div>
          ) : (
            <>
              <div className="employer-grid">
                {(enrData?.items || []).map((item, idx) => {
                  const tone = resolveCompanyTone(item.ownership, item.industry, item.company);
                  return (
                    <button
                      key={item.company}
                      type="button"
                      className={`employer-card enriched-browse-card stagger-item tone-${tone}`}
                      style={{ animationDelay: `${Math.min(idx, 11) * 14}ms` }}
                      onClick={() => onSelectEmployer(item.company, item.master_id || undefined)}
                    >
                      <div className="employer-card-top">
                        <div className="employer-card-id">
                          <CompanyLogo
                            name={item.company}
                            logoUrl={item.logo_url}
                            logoDomain={item.logo_domain}
                            officialSite={item.official_site}
                            ownership={item.ownership}
                            industry={item.industry}
                            size="md"
                          />
                          <div style={{ minWidth: 0 }}>
                            <h3>{item.company}</h3>
                            <div style={{ marginTop: 5, display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                              <OwnershipBadge ownership={item.ownership} />
                              <span className="badge badge-neutral">{item.industry}</span>
                            </div>
                          </div>
                        </div>
                        {item.pay_range ? (
                          <span className="enr-browse-pay num">
                            {item.pay_range}
                            {item.pay_range.endsWith('万') && <small className="jcard-pay-unit">/年</small>}
                          </span>
                        ) : (
                          <span className="badge badge-neutral">政策福利</span>
                        )}
                      </div>

                      {item.pay_structure && (
                        <div className="enr-browse-structure">{item.pay_structure}</div>
                      )}

                      {item.benefits.length > 0 && (
                        <div className="enr-browse-perks">
                          {item.benefits.slice(0, 2).map((b) => (
                            <span key={b} className="enr-perk-chip is-soft">
                              {b}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="employer-card-foot">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={12} />
                          {item.cities.slice(0, 3).join(' / ') || item.hq_city || '全国'}
                        </span>
                        <span style={{ color: 'var(--accent)', fontWeight: 600 }}>
                          {item.verified_year}核验 →
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {enrData && enrData.items.length === 0 && (
                <div className="empty-state">
                  当前筛选条件下暂无匹配核验企业，请放宽行业或城市条件重试。
                </div>
              )}

              {enrData && enrData.total_pages > 1 && (
                <div className="pagination">
                  <span>
                    共 <strong className="num">{enrData.total.toLocaleString()}</strong> 家核验企业 · 第{' '}
                    <strong className="num">{enrData.page}</strong> / {enrData.total_pages} 页
                  </span>
                  <div className="pagination-btns">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={enrData.page <= 1}
                      onClick={() => {
                        setEnrPage((p) => Math.max(1, p - 1));
                        scrollTopSmooth();
                      }}
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={enrData.page >= enrData.total_pages}
                      onClick={() => {
                        setEnrPage((p) => Math.min(enrData.total_pages, p + 1));
                        scrollTopSmooth();
                      }}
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

      {/* Mode 3: 4,001 Company Directory */}
      {subMode === 'directory' && (
        <>
          <div className="filter-bar">
            <div className="filter-row" style={{ alignItems: 'center' }}>
              <div className="search-input-clearable" style={{ flex: '1 1 260px', maxWidth: 380 }}>
                <Search size={15} className="search-input-icon" />
                <input
                  className="input-control"
                  style={{ width: '100%', paddingLeft: 36, paddingRight: dirQ ? 34 : 12 }}
                  value={dirQ}
                  placeholder="搜索公司全称、简称、别名、行业或城市..."
                  onChange={(e) => {
                    setDirQ(e.target.value);
                    setDirPage(1);
                  }}
                />
                {dirQ && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => {
                      setDirQ('');
                      setDirPage(1);
                    }}
                    aria-label="清空搜索"
                  >
                    <X size={13} />
                  </button>
                )}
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
              <div className="chip-group chip-group-scroll-mobile">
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
              {/* Desktop 7-column Table */}
              <div className="table-wrap dir-desktop-table">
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
                              <span className="badge badge-neutral">参考年薪</span>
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

              {/* Mobile Native Touch Cards (< 768px) */}
              <div className="dir-mobile-cards">
                {(dirData?.items || []).map((row) => (
                  <div
                    key={`m_${row.id}`}
                    className="dir-mobile-card"
                    onClick={() => onSelectEmployer(row.name, row.id)}
                  >
                    <div className="dir-mobile-card-top">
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
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong className="dir-mobile-card-title">{row.name}</strong>
                        <div className="dir-mobile-card-meta">
                          {row.ownership && <OwnershipBadge ownership={row.ownership} />}
                          {row.industry && <span className="badge badge-neutral">{row.industry}</span>}
                          {row.hq_city && <span className="badge badge-neutral">{row.hq_city}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="dir-mobile-card-foot">
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {row.has_seed_positions && <span className="badge badge-pay">重点岗薪</span>}
                        {row.offer_count > 0 && <span className="badge badge-accent">含 Offer</span>}
                        {row.benchmark_count > 0 && <span className="badge badge-neutral">参考年薪</span>}
                        {!row.has_seed_positions && !row.offer_count && !row.benchmark_count && (
                          <span style={{ color: 'var(--ink-muted)', fontSize: 12 }}>查看企业档案 →</span>
                        )}
                      </div>
                      {row.official_site && (
                        <a
                          href={
                            row.official_site.startsWith('http')
                              ? row.official_site
                              : `https://${row.official_site}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          官网 <ExternalLink size={11} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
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
                      onClick={() => {
                        setDirPage((p) => Math.max(1, p - 1));
                        scrollTopSmooth();
                      }}
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={dirData.page >= dirData.total_pages}
                      onClick={() => {
                        setDirPage((p) => Math.min(dirData.total_pages, p + 1));
                        scrollTopSmooth();
                      }}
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
