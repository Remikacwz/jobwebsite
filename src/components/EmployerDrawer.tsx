import { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Layers,
  MapPin,
  Plus,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';
import {
  api,
  type ApplicationInput,
  type CompareOfferItem,
  type EmployerDetailResponse,
  type TrackedApplication,
} from '../api/client';
import { suggestCityLiving } from '../utils/offerCalc';
import { OwnershipBadge, TierBadge } from './Badge';
import { CompanyLogo } from './CompanyMonogram';
import { SalaryBar } from './SalaryBar';

type InnerTab = 'positions' | 'jobs2027' | 'bases' | 'offers' | 'benchmarks';

export function EmployerDrawer({
  employerName,
  employerId,
  trackedByJobKey,
  onTrackApplication,
  onAddToCompare,
  onClose,
  onSelectEmployer,
  onSelectOffer,
}: {
  employerName: string | null;
  employerId?: number | null;
  trackedByJobKey: Map<string, TrackedApplication>;
  onTrackApplication: (payload: ApplicationInput) => Promise<void>;
  onAddToCompare?: (item: CompareOfferItem) => Promise<void>;
  onClose: () => void;
  onSelectEmployer: (name: string) => void;
  onSelectOffer: (chunkId: number) => void;
}) {
  const [data, setData] = useState<EmployerDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<InnerTab>('positions');
  const [addedEmployer, setAddedEmployer] = useState(false);
  const [addedCompare, setAddedCompare] = useState(false);
  const [expandedJobKeys, setExpandedJobKeys] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!employerName && !employerId) return;
    setLoading(true);
    setError('');
    setAddedEmployer(false);
    setAddedCompare(false);
    setExpandedJobKeys({});
    api
      .employerDetail({ name: employerName || undefined, id: employerId || undefined })
      .then((res) => {
        setData(res);
        if (res.seed_positions.length > 0) setTab('positions');
        else if (res.benchmarks.length > 0) setTab('benchmarks');
        else if (res.open_jobs_2027.length > 0) setTab('jobs2027');
        else if (res.real_offers.length > 0) setTab('offers');
        else setTab('benchmarks');
      })
      .catch((e) => setError(e instanceof Error ? e.message : '加载失败'))
      .finally(() => setLoading(false));
  }, [employerName, employerId]);

  useEffect(() => {
    if (!employerName && !employerId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [employerName, employerId, onClose]);

  if (!employerName && !employerId) return null;

  // Compute smart headline metrics so non-flagship enriched employers never display useless 0 KPIs
  const benchLows = (data?.benchmarks || []).map((b) => Number(b.low_wan)).filter((x) => Number.isFinite(x) && x > 0);
  const benchHighs = (data?.benchmarks || []).map((b) => Number(b.high_wan)).filter((x) => Number.isFinite(x) && x > 0);
  const benchMin = benchLows.length ? Math.min(...benchLows) : null;
  const benchMax = benchHighs.length ? Math.max(...benchHighs) : null;
  const headlinePayText =
    benchMin != null && benchMax != null
      ? Math.abs(benchMin - benchMax) < 0.5
        ? `约${benchMin}万`
        : `${benchMin}–${benchMax}万`
      : data?.summary.overall_offer_stats.median != null
        ? `中位 ${data.summary.overall_offer_stats.median}万`
        : data?.peer_reference?.ms_stats?.median != null
          ? `参照 ${data.peer_reference.ms_stats.median}万`
          : '';

  const estimatedAnnualWan =
    benchMin != null && benchMax != null
      ? Math.round(((benchMin + benchMax) / 2) * 10) / 10
      : data?.summary.overall_offer_stats.median ??
        data?.peer_reference?.ms_stats?.median ??
        null;

  const coveredCities = (() => {
    if (!data) return [] as string[];
    const set = new Set<string>();
    for (const b of data.by_base) {
      if (b.base && b.base !== '全国') set.add(b.base);
    }
    for (const bm of data.benchmarks) {
      for (const c of bm.cities || []) {
        if (c && c !== '全国' && c !== '海外') set.add(c);
      }
    }
    if (data.profile.hq_city && data.profile.hq_city !== '全国') {
      set.add(data.profile.hq_city);
    }
    return Array.from(set);
  })();

  function buildCompareItemFromEmployer(d: EmployerDetailResponse): CompareOfferItem {
    const targetAnnual = estimatedAnnualWan || 22;
    const isSoe = /央企|国企|国有|科研院所|银行/.test(d.profile.ownership || '');
    const months = isSoe ? 14 : 15;
    const monthlyK = Math.max(6, Math.round(((targetAnnual * 10) / months) * 2) / 2);
    const city = coveredCities[0] || d.profile.hq_city || '上海';
    const topBench = d.benchmarks[0];
    const deg =
      topBench?.degree === '本科' || topBench?.degree === '硕士' || topBench?.degree === '博士'
        ? topBench.degree
        : '硕士';
    return {
      id: `emp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      company_name: d.profile.name,
      role: topBench?.role || d.seed_positions[0]?.role || '校招参考岗',
      city,
      degree: deg,
      ownership: d.profile.ownership || (isSoe ? '央国企' : '民企'),
      monthly_k: monthlyK,
      months,
      extra_bonus_wan: 0,
      monthly_allowance_yuan: isSoe ? 1000 : 0,
      housing_rate_pct: 12,
      housing_base_ratio: 1,
      welfare_monthly_yuan: isSoe ? 1200 : 0,
      sign_on_wan: 0,
      stock_total_wan: 0,
      stock_years: 4,
      stock_discount_pct: 70,
      weekly_hours: isSoe ? 42 : 52,
      monthly_living_yuan: suggestCityLiving(city),
      separate_bonus_tax: true,
      monthly_tax_deduction_yuan: 0,
      score_wlb: isSoe ? 5 : 3,
      score_growth: isSoe ? 3 : 4,
      score_stability: isSoe ? 5 : 3,
      score_city: 4,
      note: headlinePayText ? `源自公开校招行情参考：${headlinePayText}` : '',
    };
  }

  const visibleTabs: Array<{ id: InnerTab; label: string; count?: number }> = data
    ? [
        ...(data.seed_positions.length > 0
          ? [{ id: 'positions' as const, label: '往届岗薪', count: data.seed_positions.length }]
          : []),
        ...(data.benchmarks.length + data.group_units.length > 0
          ? [
              {
                id: 'benchmarks' as const,
                label: '行情 & 集团',
                count: data.benchmarks.length + data.group_units.length,
              },
            ]
          : []),
        ...(data.open_jobs_2027.length > 0
          ? [{ id: 'jobs2027' as const, label: '2027 在招', count: data.open_jobs_2027.length }]
          : []),
        ...(data.by_base.length > 0
          ? [{ id: 'bases' as const, label: 'Base 矩阵', count: data.by_base.length }]
          : []),
        ...(data.real_offers.length > 0
          ? [{ id: 'offers' as const, label: '真实 Offer', count: data.real_offers.length }]
          : []),
      ]
    : [];

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, minWidth: 0 }}>
            <CompanyLogo
              name={data?.profile.name || employerName || ''}
              logoUrl={data?.profile.logo_url}
              logoDomain={data?.profile.logo_domain}
              officialSite={data?.profile.official_site}
              parentCompany={data?.profile.parent_company}
              parentOfficialSite={data?.profile.parent_official_site}
              ownership={data?.profile.ownership}
              industry={data?.profile.industry}
              size="lg"
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>
                  {data?.profile.name || employerName}
                </h2>
                {data?.profile.ownership && (
                  <OwnershipBadge ownership={data.profile.ownership} />
                )}
                {data?.profile.industry && (
                  <span className="badge badge-neutral">{data.profile.industry}</span>
                )}
              </div>
              {data && (
                <div
                  style={{
                    marginTop: 6,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                    fontSize: 12.5,
                    color: 'var(--ink-secondary)',
                  }}
                >
                  {data.profile.canonical_name !== data.profile.name && (
                    <span>全称：{data.profile.canonical_name}</span>
                  )}
                  {data.profile.hq_city && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <MapPin size={13} />
                      总部/核心：{data.profile.hq_city}
                    </span>
                  )}
                  {data.profile.parent_group && (
                    <button
                      type="button"
                      className="link-btn"
                      style={{ fontSize: 12.5, color: 'var(--accent)' }}
                      onClick={() => onSelectEmployer(data.profile.parent_group!.name)}
                    >
                      隶属集团：{data.profile.parent_group.name} ↗
                    </button>
                  )}
                  {data.profile.official_site && (
                    <a
                      href={
                        data.profile.official_site.startsWith('http')
                          ? data.profile.official_site
                          : `https://${data.profile.official_site}`
                      }
                      target="_blank"
                      rel="noreferrer"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}
                    >
                      官方网申/官网 <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="drawer-header-actions">
            {data && onAddToCompare && estimatedAnnualWan != null && (
              <button
                type="button"
                className={`btn btn-sm ${addedCompare ? 'track-active' : ''}`}
                onClick={async () => {
                  await onAddToCompare(buildCompareItemFromEmployer(data));
                  setAddedCompare(true);
                }}
                title="按参考年薪带入 Offer 横向对比器"
              >
                {addedCompare ? (
                  <>
                    <Check size={13} /> 已入对比
                  </>
                ) : (
                  <>
                    <Scale size={13} /> 对比 Offer
                  </>
                )}
              </button>
            )}
            {data && (
              <button
                type="button"
                className={`btn btn-sm ${addedEmployer ? 'track-active' : 'btn-primary'}`}
                onClick={async () => {
                  await onTrackApplication({
                    company_name: data.profile.name,
                    matched_employer: data.profile.name,
                    matched_master_id: data.profile.master_id,
                    ownership: data.profile.ownership,
                    city: data.profile.hq_city,
                    apply_url: data.profile.official_site,
                    stage: 'wishlist',
                    priority: 'target',
                    position: data.seed_positions[0]?.category || data.benchmarks[0]?.role || '校招意向岗位',
                  });
                  setAddedEmployer(true);
                }}
              >
                {addedEmployer ? (
                  <>
                    <Check size={13} /> 已加入投递
                  </>
                ) : (
                  <>
                    <Plus size={13} /> 加入投递清单
                  </>
                )}
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="关闭">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {loading && <div className="loading-state">正在聚合企业岗薪、真实 Offer 与校招基准…</div>}
          {error && <div className="empty-state">{error}</div>}

          {!loading && data && (
            <>
              {data.profile.campus_note && (
                <div
                  className="card"
                  style={{
                    padding: '13px 16px',
                    background: 'var(--surface-subtle)',
                    borderLeft: '3px solid var(--rule-ink)',
                  }}
                >
                  <div
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: 'var(--ink-secondary)',
                      marginBottom: 4,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Sparkles size={13} color="var(--accent)" /> 校招定级与求职要点
                    </span>
                    {data.profile.enrichment_source && (
                      <span className="enr-source-pill">
                        {data.profile.enrichment_source}
                        {data.profile.enrichment_year ? ` · ${data.profile.enrichment_year}核验` : ''}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                    {data.profile.campus_note}
                  </div>
                </div>
              )}

              {(data.profile.pay_structure || (data.profile.benefits?.length ?? 0) > 0) && (
                <div className="enr-card">
                  <div className="enr-card-head">
                    <span className="enr-card-title">公开薪酬结构与福利政策</span>
                    {data.profile.enrichment_source && (
                      <span className="enr-source-pill">
                        {data.profile.enrichment_source}
                        {data.profile.enrichment_year ? ` · ${data.profile.enrichment_year}` : ''}
                      </span>
                    )}
                  </div>
                  {data.profile.pay_structure && (
                    <div className="enr-meta-line">
                      <span>薪酬构成：</span>
                      <strong>{data.profile.pay_structure}</strong>
                    </div>
                  )}
                  {(data.profile.benefits?.length ?? 0) > 0 && (
                    <div className="enr-perks">
                      {data.profile.benefits!.map((b) => (
                        <span key={b} className="enr-perk-chip is-soft">
                          {b}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {data.profile.inherited_from && (
                <div className="enr-inherit-banner">
                  当前分支机构暂未单独披露校招薪资，下方已自动关联总行/集团「{data.profile.inherited_from}」公开校招行情供参考。
                </div>
              )}

              {data.peer_reference &&
                data.seed_positions.length === 0 &&
                data.real_offers.length === 0 &&
                data.benchmarks.length === 0 && (
                  <div className="enr-peer-card">
                    <div className="enr-card-head">
                      <span className="enr-card-title">{data.peer_reference.scope_label}</span>
                      <span className="enr-source-pill">暂无直采样本 · 同类参照</span>
                    </div>
                    <div className="enr-peer-dual">
                      {data.peer_reference.ug_stats && (
                        <div className="enr-peer-box">
                          <span>本科参考（P25 – 中位 – P75）</span>
                          <strong className="num">
                            {data.peer_reference.ug_stats.p25} –{' '}
                            <em>{data.peer_reference.ug_stats.median}</em> –{' '}
                            {data.peer_reference.ug_stats.p75} 万/年
                          </strong>
                        </div>
                      )}
                      {data.peer_reference.ms_stats && (
                        <div className="enr-peer-box">
                          <span>硕士参考（P25 – 中位 – P75）</span>
                          <strong className="num">
                            {data.peer_reference.ms_stats.p25} –{' '}
                            <em>{data.peer_reference.ms_stats.median}</em> –{' '}
                            {data.peer_reference.ms_stats.p75} 万/年
                          </strong>
                        </div>
                      )}
                    </div>
                    <p className="enr-disclaimer" style={{ marginTop: 6 }}>
                      该单位官网未公开具体薪资数字，以上基于同地区同类性质企业实证样本聚合，仅作定薪参照。
                    </p>
                  </div>
                )}

              {/* Adaptive Summary strip — zero empty 0 clutter */}
              <div className="drawer-kpi-grid">
                <button
                  type="button"
                  className={`kpi-card drawer-kpi-btn ${data.summary.open_jobs_2027_count > 0 ? 'is-clickable' : ''}`}
                  onClick={() => {
                    if (data.summary.open_jobs_2027_count > 0) setTab('jobs2027');
                  }}
                >
                  <div className="kpi-label">2027 在招岗位</div>
                  <div
                    className="kpi-value"
                    style={{
                      fontSize: 22,
                      color: data.summary.open_jobs_2027_count > 0 ? 'var(--accent)' : 'var(--ink-muted)',
                    }}
                  >
                    {data.summary.open_jobs_2027_count}
                  </div>
                </button>

                {data.summary.seed_track_count > 0 ? (
                  <button
                    type="button"
                    className="kpi-card drawer-kpi-btn is-clickable"
                    onClick={() => setTab('positions')}
                  >
                    <div className="kpi-label">重点校招岗位线</div>
                    <div className="kpi-value" style={{ fontSize: 22 }}>
                      {data.summary.seed_track_count}
                    </div>
                  </button>
                ) : headlinePayText ? (
                  <button
                    type="button"
                    className="kpi-card drawer-kpi-btn is-clickable"
                    onClick={() => setTab(data.benchmarks.length > 0 ? 'benchmarks' : 'offers')}
                  >
                    <div className="kpi-label">校招参考年薪</div>
                    <div className="kpi-value num" style={{ fontSize: 20, color: 'var(--pay)' }}>
                      {headlinePayText}
                      {headlinePayText.endsWith('万') && <small className="jcard-pay-unit">/年</small>}
                    </div>
                  </button>
                ) : (
                  <div className="kpi-card" style={{ padding: '12px 14px' }}>
                    <div className="kpi-label">企业性质</div>
                    <div className="kpi-value" style={{ fontSize: 18 }}>
                      {data.profile.ownership || '校招企业'}
                    </div>
                  </div>
                )}

                <div className="kpi-card" style={{ padding: '12px 14px' }}>
                  <div className="kpi-label">覆盖城市 Base</div>
                  <div className="kpi-value" style={{ fontSize: coveredCities.length > 0 ? 17 : 20, lineHeight: 1.3 }}>
                    {coveredCities.length > 0 ? coveredCities.slice(0, 3).join(' · ') : '全国'}
                  </div>
                </div>
              </div>

              {data.summary.overall_offer_stats.count > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <SalaryBar
                    label="往届 Offer 首年现金年薪（全学历）"
                    stats={data.summary.overall_offer_stats}
                    showCount={false}
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(['本科', '硕士', '博士', '专科'] as const).map((deg) => {
                      const st = data.summary.offer_stats_by_degree[deg];
                      if (!st || !st.count) return null;
                      return (
                        <span key={deg} className="badge badge-pay" style={{ padding: '4px 10px' }}>
                          {deg}中位 {st.median}万 ({st.min}–{st.max}万)
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Inner tabs — auto-hide empty (0) tabs for zero clutter */}
              {visibleTabs.length > 0 && (
                <div className="segmented drawer-tabs-strip">
                  {visibleTabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={tab === t.id ? 'active' : ''}
                      onClick={() => setTab(t.id)}
                    >
                      {t.id === 'positions' && <Briefcase size={13} />}
                      {t.id === 'jobs2027' && <Clock size={13} />}
                      {t.id === 'bases' && <MapPin size={13} />}
                      {t.id === 'offers' && <Layers size={13} />}
                      {t.id === 'benchmarks' && <Building2 size={13} />}
                      <span>
                        {t.label}
                        {t.id !== 'offers' && t.count != null ? ` (${t.count})` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Tab 1: Seeded positions */}
              {tab === 'positions' && (
                data.seed_positions.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {data.seed_positions.map((pos) => (
                      <div key={pos.id} className="card" style={{ padding: '14px 16px' }}>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            marginBottom: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span className="badge badge-accent">{pos.category}</span>
                            <strong style={{ fontSize: 14.5 }}>{pos.role}</strong>
                          </div>
                          {pos.threshold && (
                            <span className="badge badge-neutral">门槛：{pos.threshold}</span>
                          )}
                        </div>
                        <div className="employer-pay-grid" style={{ marginBottom: 8 }}>
                          <div className="employer-pay-cell">
                            <span>本科参考</span>
                            <strong>{pos.ug_pay || '—'}</strong>
                          </div>
                          <div className="employer-pay-cell">
                            <span>硕士参考</span>
                            <strong>{pos.ms_pay || '—'}</strong>
                          </div>
                          <div className="employer-pay-cell">
                            <span>博士参考</span>
                            <strong>{pos.phd_pay || '—'}</strong>
                          </div>
                        </div>
                        {pos.bases.length > 0 && (
                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: pos.note ? 6 : 0 }}>
                            {pos.bases.map((b) => (
                              <span key={b} className="badge badge-neutral">
                                {b}
                              </span>
                            ))}
                          </div>
                        )}
                        {pos.note && (
                          <p style={{ margin: '6px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                            {pos.note}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    该单位暂未录入标准重点岗位线，请切换到「真实 Offer」或「公开行情」标签查看实证数据。
                  </div>
                )
              )}

              {/* Tab 2: Live 2027 open jobs */}
              {tab === 'jobs2027' && (
                data.open_jobs_2027.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {data.open_jobs_2027.map((j) => {
                      const applyIsUrl = /^https?:\/\//i.test(j.apply_url);
                      const sourceIsUrl = /^https?:\/\//i.test(j.source_url);
                      return (
                        <div key={j.unique_key} className="card" style={{ padding: '14px 16px' }}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              marginBottom: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 14.5 }}>{j.company_name}</strong>
                              {j.is_urgent && <span className="badge badge-warn">即将截止</span>}
                              {j.cohort && <span className="badge badge-accent">{j.cohort}</span>}
                              {j.batch_tags.slice(0, 2).map((bt) => (
                                <span key={bt} className="badge badge-neutral">
                                  {bt}
                                </span>
                              ))}
                            </div>
                            <span className="num" style={{ fontSize: 12, color: j.is_urgent ? 'var(--warn)' : 'var(--ink-muted)' }}>
                              截止：{j.deadline_date || j.deadline_text || '招满即止'}
                            </span>
                          </div>
                          {(() => {
                            const isLong =
                              (j.positions?.length || 0) > 72 || (j.majors?.length || 0) > 58;
                            const isExp = Boolean(expandedJobKeys[j.unique_key]);
                            return (
                              <>
                                <div
                                  className={!isExp && isLong ? 'ed-job-clamp-2' : undefined}
                                  style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 6, lineHeight: 1.5 }}
                                >
                                  {j.positions || '详见官方公告'}
                                </div>
                                {j.majors && (
                                  <div
                                    className={!isExp && isLong ? 'ed-job-clamp-1' : undefined}
                                    style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginBottom: 6, lineHeight: 1.5 }}
                                  >
                                    专业要求：{j.majors}
                                  </div>
                                )}
                                {isLong && (
                                  <button
                                    type="button"
                                    className="link-btn"
                                    style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 8, fontWeight: 600 }}
                                    onClick={() =>
                                      setExpandedJobKeys((prev) => ({
                                        ...prev,
                                        [j.unique_key]: !prev[j.unique_key],
                                      }))
                                    }
                                  >
                                    {isExp ? '收起岗位详情 ▴' : '展开全部岗位与专业要求 ▾'}
                                  </button>
                                )}
                              </>
                            );
                          })()}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              flexWrap: 'wrap',
                            }}
                          >
                            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--ink-muted)' }}>
                              {j.locations && (
                                <span>
                                  <MapPin size={12} style={{ verticalAlign: -2 }} /> {j.locations.slice(0, 28)}
                                </span>
                              )}
                              <span>学历：{j.degree_raw || j.degree_norm}</span>
                              {j.publish_date && (
                                <span className="num">
                                  <Calendar size={12} style={{ verticalAlign: -2 }} /> 发布 {j.publish_date}
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {trackedByJobKey.has(j.unique_key) ? (
                                <span className="badge badge-accent" style={{ padding: '4px 9px' }}>
                                  <Check size={12} /> 已在投递清单
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() =>
                                    onTrackApplication({
                                      job_unique_key: j.unique_key,
                                      company_name: j.company_name,
                                      matched_employer: data.profile.name,
                                      matched_master_id: data.profile.master_id,
                                      ownership: j.ownership,
                                      position: j.positions.slice(0, 120),
                                      city: j.locations.slice(0, 60),
                                      batch: j.batch_tags.join(' / ') || j.job_type,
                                      cohort: j.cohort || '2027届',
                                      stage: 'wishlist',
                                      priority: 'target',
                                      apply_url: j.apply_url,
                                      source_url: j.source_url,
                                      deadline_date: j.deadline_date,
                                      deadline_text: j.deadline_text,
                                    })
                                  }
                                >
                                  <Plus size={12} /> 加入投递
                                </button>
                              )}
                              {applyIsUrl && (
                                <a
                                  href={j.apply_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn-primary btn-sm"
                                >
                                  网申直达 <ExternalLink size={12} />
                                </a>
                              )}
                              {sourceIsUrl && j.source_url !== j.apply_url && (
                                <a
                                  href={j.source_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn-sm"
                                >
                                  公告原文
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="empty-state">
                    2027 届招聘总表暂未匹配到该企业的最新在招条目，可先点击顶部官方网申链接查看。
                  </div>
                )
              )}

              {/* Tab 2: By Base matrix */}
              {tab === 'bases' && (
                data.by_base.length > 0 ? (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Base 城市</th>
                          <th>涉及方向</th>
                          <th>本科参考</th>
                          <th>硕士参考</th>
                          <th>博士参考</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.by_base.map((b) => (
                          <tr key={b.base}>
                            <td>
                              <strong>{b.base}</strong>
                            </td>
                            <td style={{ color: 'var(--ink-secondary)' }}>
                              {b.categories.join('、') || '综合岗位'}
                            </td>
                            <td className={b.ug_range ? 'pay-cell' : 'pay-cell-muted'}>
                              {b.ug_range || '—'}
                            </td>
                            <td className={b.ms_range ? 'pay-cell' : 'pay-cell-muted'}>
                              {b.ms_range || '—'}
                            </td>
                            <td className={b.phd_range ? 'pay-cell' : 'pay-cell-muted'}>
                              {b.phd_range || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state">暂无分城市 Base 矩阵数据</div>
                )
              )}

              {/* Tab 3: Real offers */}
              {tab === 'offers' && (
                data.real_offers.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {data.real_offers.map((o) => (
                      <div
                        key={o.chunk_id}
                        className="card"
                        style={{
                          padding: '12px 15px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 14,
                        }}
                        onClick={() => onSelectOffer(o.chunk_id)}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong>{o.role || o.major_group || '校招岗位'}</strong>
                            <TierBadge tier={o.school_tier} />
                            <span className="badge badge-neutral">{o.degree || '学历未标'}</span>
                            {o.city && <span className="badge badge-neutral">{o.city}</span>}
                            {o.year && <span className="badge badge-neutral">{o.year}届</span>}
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 4 }}>
                            {o.school || '院校未标注'} · {o.major_group}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div className="pay-cell" style={{ fontSize: 17 }}>
                            {o.cash_annual_wan != null ? `${o.cash_annual_wan} 万/年` : '待核验'}
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                            {o.caliber ? o.caliber.slice(0, 14) : '点击看原文'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">本地案例库暂未匹配到该企业的个人 Offer 记录</div>
                )
              )}

              {/* Tab 4: Benchmarks & Group units */}
              {tab === 'benchmarks' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {data.benchmarks.length > 0 && (
                    <>
                      <div className="table-wrap bench-desktop-table">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>专业方向 / 岗位</th>
                              <th>学历</th>
                              <th>参考城市</th>
                              <th>公开年薪区间</th>
                              <th>来源说明</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.benchmarks.map((b) => (
                              <tr key={b.id}>
                                <td>
                                  <strong>{b.role}</strong>
                                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                                    {b.major_group}
                                    {b.sub_majors.length ? ` · ${b.sub_majors.slice(0, 3).join(' / ')}` : ''}
                                  </div>
                                </td>
                                <td>{b.degree}</td>
                                <td style={{ fontSize: 12.5 }}>{b.cities.slice(0, 4).join('、') || '全国'}</td>
                                <td className="pay-cell">{b.pay_range}</td>
                                <td style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
                                  {b.year}届 · {b.source_label.slice(0, 26)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="bench-mobile-cards">
                        {data.benchmarks.map((b) => (
                          <div key={`mb_${b.id}`} className="bench-mobile-card">
                            <div className="bench-mobile-head">
                              <strong className="bench-mobile-role">{b.role}</strong>
                              <span className="bench-mobile-pay num">{b.pay_range}</span>
                            </div>
                            <div className="bench-mobile-meta">
                              <span className="badge badge-accent">{b.degree}</span>
                              <span className="badge badge-neutral">{b.major_group}</span>
                              <span className="badge badge-neutral">
                                {b.cities.slice(0, 3).join('、') || '全国'}
                              </span>
                            </div>
                            <div className="bench-mobile-source">
                              {b.year}届 · {b.source_label}
                              {b.note ? ` · ${b.note}` : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {data.profile.siblings.length > 0 && (
                    <div className="card card-pad">
                      <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>关联 / 独立区分实体</h4>
                      <div className="chip-group">
                        {data.profile.siblings.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="chip"
                            onClick={() => onSelectEmployer(s)}
                          >
                            {s} ↗
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {data.group_units.length > 0 && (
                    <div className="card card-pad">
                      <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>
                        同集团下属单位 / 科研院所（{data.group_units.length} 家）
                      </h4>
                      <div className="chip-group">
                        {data.group_units.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            className="chip"
                            onClick={() => onSelectEmployer(u.name)}
                          >
                            {u.name}
                            {u.hq_city ? <small>{u.hq_city}</small> : null}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {data.benchmarks.length === 0 && data.group_units.length === 0 && (
                    <div className="empty-state">暂无额外公开行情或关联子公司记录</div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
