import { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  GraduationCap,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  api,
  type OfferFacetsResponse,
  type OfferSearchResponse,
  type UserProfile,
} from '../api/client';
import { OwnershipBadge, TierBadge } from '../components/Badge';
import { CompanyLogo } from '../components/CompanyMonogram';
import { SalaryBar } from '../components/SalaryBar';

export function OffersPage({
  initialMajorGroup = '',
  autoApplyProfileSeq = 0,
  profile,
  onOpenProfileModal,
  onSelectOffer,
  onSelectEmployer,
}: {
  initialMajorGroup?: string;
  autoApplyProfileSeq?: number;
  profile: UserProfile | null;
  onOpenProfileModal: () => void;
  onSelectOffer: (chunkId: number) => void;
  onSelectEmployer: (name: string) => void;
}) {
  const [facets, setFacets] = useState<OfferFacetsResponse | null>(null);
  const [q, setQ] = useState('');
  const [schoolTier, setSchoolTier] = useState('');
  const [majorGroup, setMajorGroup] = useState(initialMajorGroup);
  const [degree, setDegree] = useState('');
  const [city, setCity] = useState('');
  const [ownership, setOwnership] = useState('');
  const [year, setYear] = useState('');
  const [pricedOnly, setPricedOnly] = useState(true);
  const [sort, setSort] = useState('pay_desc');
  const [page, setPage] = useState(1);

  const [data, setData] = useState<OfferSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  useEffect(() => {
    setMajorGroup(initialMajorGroup);
    setPage(1);
  }, [initialMajorGroup]);

  function applyMyBackground() {
    if (!profile?.configured) {
      onOpenProfileModal();
      return;
    }
    setSchoolTier(profile.school_tier || '');
    setMajorGroup(profile.major_group || '');
    setDegree(profile.degree || '');
    setCity(profile.target_cities[0] || '');
    setPage(1);
  }

  useEffect(() => {
    if (autoApplyProfileSeq > 0 && profile?.configured) {
      applyMyBackground();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoApplyProfileSeq]);

  useEffect(() => {
    api.offerFacets().then(setFacets).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setApiError('');
    const t = setTimeout(() => {
      api
        .offersSearch({
          q: q.trim(),
          school_tier: schoolTier,
          major_group: majorGroup,
          degree,
          city,
          ownership,
          year,
          priced_only: pricedOnly,
          sort,
          page,
          page_size: 20,
        })
        .then(setData)
        .catch((e) => setApiError(e instanceof Error ? e.message : 'Offer 数据加载失败'))
        .finally(() => setLoading(false));
    }, 100);
    return () => clearTimeout(t);
  }, [q, schoolTier, majorGroup, degree, city, ownership, year, pricedOnly, sort, page]);

  function resetFilters() {
    setQ('');
    setSchoolTier('');
    setMajorGroup('');
    setDegree('');
    setCity('');
    setOwnership('');
    setYear('');
    setPricedOnly(true);
    setSort('pay_desc');
    setPage(1);
  }

  const hasFilters = Boolean(q || schoolTier || majorGroup || degree || city || ownership || year);
  const maxHist = Math.max(1, ...(data?.stats.histogram.map((h) => h.count) || [1]));

  return (
    <div>
      <div className="page-banner page-banner-gold">
        <div>
          <p className="eyebrow">REAL OFFER EXPLORER · 真实学生 Offer 案例库</p>
          <h1 className="page-title">真实校招 Offer 案例与薪资库</h1>
          <p className="page-subtitle">
            精选清洗后的个人真实校招 Offer（已排除网传汇总帖），所有薪资统一折算为「首年税前现金年薪（不含一次性签字费/股票）」，点击任意条目可核对原始文案与分项明细。
          </p>
        </div>
        <button type="button" className="btn" onClick={applyMyBackground}>
          <Sparkles size={14} color="var(--accent)" />
          {profile?.configured ? '一键匹配我的背景' : '配置画像匹配同背景 Offer'}
        </button>
      </div>

      {/* Filter Panel */}
      <div className="filter-bar">
        <div className="filter-row" style={{ alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: 420 }}>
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
              value={q}
              placeholder="搜学校、企业、岗位或关键词（空格支持多词，如：华科 华为 算法）"
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            className="select-control"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            aria-label="按城市筛选"
          >
            <option value="">全部城市</option>
            {(facets?.cities || []).map((c) => (
              <option key={c.value} value={c.value}>
                {c.value} ({c.count})
              </option>
            ))}
          </select>

          <select
            className="select-control"
            value={ownership}
            onChange={(e) => {
              setOwnership(e.target.value);
              setPage(1);
            }}
            aria-label="按企业性质筛选"
          >
            <option value="">全部单位性质</option>
            <option value="soe">国央企 / 科研院所</option>
            <option value="private">民企 / 外企</option>
          </select>

          <select
            className="select-control"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
            aria-label="按年份筛选"
          >
            <option value="">全部年份</option>
            {(facets?.years || []).map((y) => (
              <option key={y.value} value={y.value}>
                {y.value}届 ({y.count})
              </option>
            ))}
          </select>

          <select
            className="select-control"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="排序方式"
          >
            <option value="pay_desc">现金年薪从高到低</option>
            <option value="pay_asc">现金年薪从低到高</option>
            <option value="year_desc">按最新年份优先</option>
          </select>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              color: 'var(--ink-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={pricedOnly}
              onChange={(e) => {
                setPricedOnly(e.target.checked);
                setPage(1);
              }}
            />
            仅看含有效年薪
          </label>

          {hasFilters && (
            <button type="button" className="btn btn-sm" onClick={resetFilters}>
              清空筛选
            </button>
          )}
        </div>

        {/* School tier + Degree */}
        <div className="filter-row">
          <span className="filter-label">院校层次</span>
          <div className="chip-group">
            <button
              type="button"
              className={`chip ${schoolTier === '' ? 'active' : ''}`}
              onClick={() => {
                setSchoolTier('');
                setPage(1);
              }}
            >
              全部
            </button>
            {(facets?.school_tiers || []).map((t) => (
              <button
                key={t.value}
                type="button"
                className={`chip ${schoolTier === t.value ? 'active' : ''}`}
                onClick={() => {
                  setSchoolTier(t.value);
                  setPage(1);
                }}
              >
                {t.value} <small>{t.count}</small>
              </button>
            ))}
          </div>
          <span className="filter-label" style={{ width: 42 }}>
            学历
          </span>
          <div className="chip-group" style={{ flex: '0 1 auto' }}>
            <button
              type="button"
              className={`chip ${degree === '' ? 'active' : ''}`}
              onClick={() => {
                setDegree('');
                setPage(1);
              }}
            >
              全部
            </button>
            {(facets?.degrees || []).map((d) => (
              <button
                key={d.value}
                type="button"
                className={`chip ${degree === d.value ? 'active' : ''}`}
                onClick={() => {
                  setDegree(d.value);
                  setPage(1);
                }}
              >
                {d.value} <small>{d.count}</small>
              </button>
            ))}
          </div>
        </div>

        {/* 14 Major groups */}
        <div className="filter-row">
          <span className="filter-label">专业大类</span>
          <div className="chip-group">
            <button
              type="button"
              className={`chip ${majorGroup === '' ? 'active' : ''}`}
              onClick={() => {
                setMajorGroup('');
                setPage(1);
              }}
            >
              全部专业
            </button>
            {(facets?.major_groups || []).map((m) => (
              <button
                key={m.value}
                type="button"
                className={`chip ${majorGroup === m.value ? 'active' : ''}`}
                onClick={() => {
                  setMajorGroup(m.value);
                  setPage(1);
                }}
              >
                {m.value} <small>{m.count}</small>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Analytics Dashboard for current slice */}
      {data && (
        <section className="offers-analytics">
          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                当前筛选样本统计
              </span>
              <span className="num" style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 700 }}>
                命中 {data.total.toLocaleString()} 条 · 国央企 {data.stats.soe_count} / 民外企{' '}
                {data.stats.private_count}
              </span>
            </div>
            {data.stats.pay.count > 0 ? (
              <SalaryBar label="首年现金年薪分布" stats={data.stats.pay} />
            ) : (
              <div style={{ fontSize: 13, color: 'var(--ink-muted)', padding: '16px 0' }}>
                当前筛选下暂无有效薪资数值
              </div>
            )}
          </div>

          <div className="card card-pad">
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 4 }}>
              年薪档位分布（单位：条）
            </div>
            <div className="histogram">
              {data.stats.histogram.map((b) => (
                <div key={b.label} className="hist-col">
                  <span className="hist-val">{b.count || ''}</span>
                  <div className="hist-bar-wrap">
                    <div
                      className="hist-bar"
                      style={{ height: `${Math.max(4, Math.round((b.count / maxHist) * 100))}%` }}
                    />
                  </div>
                  <span className="hist-label">{b.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: 8 }}>
              当前高频去向单位（点击查看企业档案）
            </div>
            <div className="chip-group">
              {data.stats.top_companies.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className="chip"
                  onClick={() => onSelectEmployer(c.name)}
                >
                  {c.name} <small>{c.count}</small>
                </button>
              ))}
              {data.stats.top_companies.length === 0 && (
                <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>暂无数据</span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Offer List */}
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
      {loading && !data ? (
        <div className="loading-state">正在检索本地真实 Offer 案例库…</div>
      ) : data && data.items.length > 0 ? (
        <>
          <div className="offer-list">
            {data.items.map((item) => {
              const breakdown = [
                item.monthly_wan != null
                  ? `${item.monthly_wan}万${item.months ? `×${item.months}薪` : '/月'}`
                  : '',
                item.bonus_wan != null ? `奖金${item.bonus_wan}万` : '',
                item.allowance_wan != null ? `补贴${item.allowance_wan}万` : '',
              ]
                .filter(Boolean)
                .join(' + ');

              return (
                <article
                  key={item.chunk_id}
                  className="offer-card"
                  onClick={() => onSelectOffer(item.chunk_id)}
                >
                  <div style={{ minWidth: 0 }}>
                    <div className="offer-card-head">
                      <CompanyLogo
                        name={item.company}
                        logoUrl={item.logo_url}
                        logoDomain={item.logo_domain}
                        matchedEmployer={item.canonical_company}
                        officialSite={item.official_site}
                        parentCompany={item.parent_company}
                        parentOfficialSite={item.parent_official_site}
                        ownership={item.ownership}
                        size="sm"
                      />
                      <button
                        type="button"
                        className="link-btn offer-company-title"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectEmployer(item.canonical_company || item.company);
                        }}
                      >
                        {item.company}
                      </button>
                      {item.role && <span className="offer-role">· {item.role}</span>}
                      <OwnershipBadge ownership={item.ownership} />
                      {item.review_status === '已确认' && (
                        <span className="badge badge-accent">
                          <ShieldCheck size={11} /> 已复核
                        </span>
                      )}
                    </div>

                    <div className="offer-meta-row">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <GraduationCap size={14} color="var(--accent)" />
                        <strong>{item.school}</strong>
                        <TierBadge tier={item.school_tier} />
                      </span>
                      <span className="badge badge-neutral">{item.major_group}</span>
                      <span className="badge badge-neutral">{item.degree}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                        <MapPin size={13} color="var(--ink-muted)" /> {item.city}
                      </span>
                      {item.year && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Calendar size={13} color="var(--ink-muted)" /> {item.year}届
                        </span>
                      )}
                      {breakdown && (
                        <span className="num" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                          {breakdown}
                        </span>
                      )}
                    </div>

                    <p className="offer-snippet">{item.snippet}</p>
                  </div>

                  <div className="offer-pay-box">
                    <div className="offer-pay-num">
                      {item.cash_annual_wan != null ? (
                        <>
                          {item.cash_annual_wan}
                          <small>万/年</small>
                        </>
                      ) : (
                        <span style={{ fontSize: 15, color: 'var(--ink-muted)' }}>待核验</span>
                      )}
                    </div>
                    <div className="offer-pay-sub">
                      {item.stock_total_wan || item.one_off_wan
                        ? '已剔除股票/签字费'
                        : '首年税前现金口径'}
                    </div>
                    <div style={{ marginTop: 6 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                        <Building2 size={11} style={{ verticalAlign: -1, marginRight: 3 }} />
                        查看原文与拆解 →
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pagination">
            <span>
              共 <strong className="num">{data.total.toLocaleString()}</strong> 条真实 Offer · 第{' '}
              <strong className="num">{data.page}</strong> / {data.total_pages} 页
            </span>
            <div className="pagination-btns">
              <button
                type="button"
                className="btn btn-sm"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={data.page >= data.total_pages}
                onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              >
                下一页
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="empty-state">
          <p style={{ margin: '0 0 12px' }}>当前组合筛选条件下没有匹配的 Offer 案例。</p>
          <button type="button" className="btn btn-primary" onClick={resetFilters}>
            重置全部筛选条件
          </button>
        </div>
      )}
    </div>
  );
}
