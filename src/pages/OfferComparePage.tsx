import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  Plus,
  RotateCcw,
  Scale,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  api,
  type CompareOfferItem,
  type ComparePreset,
  type EmployerDetailResponse,
  type EmployerSuggestItem,
  type TrackedApplication,
} from '../api/client';
import { CompanyLogo } from '../components/CompanyMonogram';
import {
  CITY_LIVING_PRESETS,
  computeCompositeScores,
  computeOfferMetrics,
  computeOfferRadarSeries,
  createEmptyOffer,
  DEMO_OFFERS,
  PRESET_META,
  RADAR_AXIS_LABELS,
  suggestCityLiving,
  suggestCityRentDeductionMonthly,
  WORK_HOURS_PRESETS,
} from '../utils/offerCalc';

const OFFER_SERIES_COLORS = ['#83358e', '#946828', '#231429', '#5b6f8a'];

function offerFromTracked(app: TrackedApplication): CompareOfferItem {
  const targetAnnual = app.offer_pay_wan || app.pay_hint?.median_wan || 22;
  const monthlyK = Math.round((targetAnnual / 15) * 10 * 2) / 2;
  const city = (app.city || '上海').split(/[、,，/\s]/)[0] || '上海';
  const isSoe = /央企|国企|国有|事业|银行/.test(app.ownership || '');
  return {
    id: `tr_${app.id}_${Date.now()}`,
    company_name: app.company_name,
    role: app.position || '校招岗位',
    city,
    degree: '硕士',
    ownership: app.ownership || (isSoe ? '央国企' : '民企'),
    monthly_k: Math.max(6, monthlyK),
    months: isSoe ? 14 : 15,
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
    housing_rent_deduction: true,
    score_wlb: isSoe ? 5 : 3,
    score_growth: isSoe ? 3 : 4,
    score_stability: isSoe ? 5 : 3,
    score_city: 4,
    note: app.notes || '',
  };
}

export function OfferComparePage({
  trackedApplications,
  onSelectEmployer,
}: {
  trackedApplications: TrackedApplication[];
  onSelectEmployer: (name: string) => void;
}) {
  const [offers, setOffers] = useState<CompareOfferItem[]>(DEMO_OFFERS);
  const [preset, setPreset] = useState<ComparePreset>('balanced');
  const [loaded, setLoaded] = useState(false);
  const [expandedAdv, setExpandedAdv] = useState<Record<string, boolean>>({});
  const [benchCache, setBenchCache] = useState<Record<string, EmployerDetailResponse | null>>({});
  const [suggestForId, setSuggestForId] = useState<string | null>(null);
  const [suggestList, setSuggestList] = useState<EmployerSuggestItem[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveTip, setSaveTip] = useState('');
  const [hoveredRadarIdx, setHoveredRadarIdx] = useState<number | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load persisted compare state from local SQLite
  useEffect(() => {
    api
      .getCompareState()
      .then((res) => {
        if (res.offers && res.offers.length >= 2) {
          setOffers(res.offers);
          setPreset(res.preset || 'balanced');
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Auto-save changes to local SQLite (debounced)
  useEffect(() => {
    if (!loaded) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      api
        .saveCompareState({ preset, offers })
        .then(() => {
          setSaveTip('已自动保存至本地');
          setTimeout(() => setSaveTip(''), 1800);
        })
        .catch(() => {});
    }, 450);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [offers, preset, loaded]);

  // Fetch historical Offer benchmark for each named company
  const companyNamesKey = offers
    .map((o) => o.company_name.trim())
    .filter(Boolean)
    .join('|');

  useEffect(() => {
    const names = Array.from(
      new Set(offers.map((o) => o.company_name.trim()).filter((n) => n.length >= 2))
    );
    for (const name of names) {
      if (benchCache[name] !== undefined) continue;
      api
        .employerDetail({ name })
        .then((res) => {
          setBenchCache((prev) => ({ ...prev, [name]: res }));
        })
        .catch(() => {
          setBenchCache((prev) => ({ ...prev, [name]: null }));
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyNamesKey]);

  const metricsList = useMemo(() => offers.map(computeOfferMetrics), [offers]);
  const scores = useMemo(
    () => computeCompositeScores(offers, metricsList, preset),
    [offers, metricsList, preset]
  );
  const radarSeries = useMemo(
    () => computeOfferRadarSeries(offers, metricsList),
    [offers, metricsList]
  );

  const allSeparateBonus = offers.every((o) => (o.separate_bonus_tax ?? true));
  const allRentDeduction = offers.every((o) => (o.housing_rent_deduction ?? true));

  function toggleAllSeparateBonus(nextVal: boolean) {
    setOffers((prev) => prev.map((o) => ({ ...o, separate_bonus_tax: nextVal })));
  }

  function toggleAllRentDeduction(nextVal: boolean) {
    setOffers((prev) => prev.map((o) => ({ ...o, housing_rent_deduction: nextVal })));
  }

  // Determine winners for each key metric
  const winners = useMemo(() => {
    if (!offers.length) return {};
    const argMax = (vals: number[]) => {
      let bestIdx = 0;
      for (let i = 1; i < vals.length; i++) {
        if (vals[i] > vals[bestIdx]) bestIdx = i;
      }
      return bestIdx;
    };
    return {
      score: argMax(scores),
      cash: argMax(metricsList.map((m) => m.cashAnnualWan)),
      threeYear: argMax(metricsList.map((m) => m.threeYearRealWan)),
      savings: argMax(metricsList.map((m) => m.annualSavingsWan)),
      hourly: argMax(metricsList.map((m) => m.hourlyWageYuan)),
    };
  }, [offers, metricsList, scores]);

  function updateOffer(id: string, patch: Partial<CompareOfferItem>) {
    setOffers((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const next = { ...o, ...patch };
        if (patch.city !== undefined && patch.city !== o.city && patch.monthly_living_yuan === undefined) {
          next.monthly_living_yuan = suggestCityLiving(patch.city);
        }
        return next;
      })
    );
  }

  function addOffer() {
    if (offers.length >= 4) return;
    setOffers((prev) => [...prev, createEmptyOffer(prev.length + 1)]);
  }

  function removeOffer(id: string) {
    if (offers.length <= 2) return;
    setOffers((prev) => prev.filter((o) => o.id !== id));
  }

  function handleImportFromTracker(app: TrackedApplication) {
    const imported = offerFromTracked(app);
    setOffers((prev) => {
      // Replace first empty slot if exists, else append up to 4
      const emptyIdx = prev.findIndex((x) => !x.company_name.trim());
      if (emptyIdx >= 0) {
        const copy = [...prev];
        copy[emptyIdx] = imported;
        return copy;
      }
      if (prev.length < 4) return [...prev, imported];
      return [...prev.slice(0, 3), imported];
    });
    setImportOpen(false);
  }

  function copyComparisonText() {
    const lines = [
      `【校招 Offer 横向对比报告 · 偏好：${PRESET_META[preset].label}】`,
      '',
    ];
    offers.forEach((o, i) => {
      const m = metricsList[i];
      const name = o.company_name || `Offer ${i + 1}`;
      lines.push(
        `${i + 1}. ${name}｜${o.role || '校招'}｜${o.city}｜综合分 ${scores[i]}分${
          winners.score === i ? ' ★综合领先' : ''
        }`
      );
      lines.push(
        `   · 口径拆解：月薪 ${o.monthly_k}k×${o.months}薪，首年税前现金 ${m.cashAnnualWan}万（HR总包 ${m.headlinePackageWan}万，水分占比 ${m.waterRatioPct}%）`
      );
      lines.push(
        `   · 真实到手：税后现金 ${m.netCashWan}万（预估个税 ${m.annualTaxWan}万，${
          m.usedSeparateBonusTax ? '年终奖单独计税' : '合并综合计税'
        }${m.usedRentDeduction ? ' + 租房扣除' : ''}）+ 双边公积金 ${m.totalHousingWan}万 + 福利 ${m.welfareAnnualWan}万 = 实际年入账 ${m.realAnnualValueWan}万`
      );
      lines.push(
        `   · 净存与时薪：扣城市开支后年净存约 ${m.annualSavingsWan}万｜真实时薪约 ${m.hourlyWageYuan}元/h（${o.weekly_hours}h/周）｜3年真实总收益约 ${m.threeYearRealWan}万`
      );
      lines.push('');
    });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  function fetchSuggest(offerId: string, q: string) {
    setSuggestForId(offerId);
    if (!q.trim()) {
      setSuggestList([]);
      return;
    }
    api
      .employersSuggest(q.trim(), 6)
      .then((res) => setSuggestList(res.items))
      .catch(() => {});
  }

  const maxBarReal = Math.max(30, ...metricsList.map((m) => m.realAnnualValueWan));
  const maxBar3Y = Math.max(60, ...metricsList.map((m) => m.threeYearRealWan));

  return (
    <div>
      {/* Header */}
      <div className="page-banner page-banner-gold">
        <div>
          <p className="eyebrow">OFFER COMPARISON LAB · 校招 Offer 薪资横向对比器</p>
          <h1 className="page-title">Offer 真实含金量横向对比</h1>
          <p className="page-subtitle">
            支持 2–4 个 Offer 并排拆解：自动剥离一次性签字费与股票水分，核算税后到手、双边公积金、扣除城市房租后的年净存款、真实时薪、3 年总价值，并直连往届 Offer 校准分位。
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {saveTip && (
            <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>
              {saveTip}
            </span>
          )}
          {trackedApplications.length > 0 && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setImportOpen((v) => !v)}
              >
                <ClipboardCheck size={14} color="var(--accent)" /> 从我的投递导入 ({trackedApplications.length})
              </button>
              {importOpen && (
                <div className="suggest-dropdown" style={{ width: 310, right: 0, left: 'auto' }}>
                  {trackedApplications.map((app) => (
                    <button
                      key={app.id}
                      type="button"
                      className="suggest-item"
                      onClick={() => handleImportFromTracker(app)}
                    >
                      <span className="suggest-item-main">
                        <strong>{app.company_name}</strong>
                        <small>
                          {app.position || '校招'} · {app.city || '未标城市'}
                        </small>
                      </span>
                      {app.offer_pay_wan ? (
                        <span className="badge badge-pay">{app.offer_pay_wan}万</span>
                      ) : app.pay_hint ? (
                        <span className="badge badge-neutral">含往届参考</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {offers.length < 4 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={addOffer}>
              <Plus size={14} /> 添加对比 Offer ({offers.length}/4)
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setOffers(DEMO_OFFERS.map((d) => ({ ...d, id: `${d.id}_${Date.now()}` })))}
            title="加载「华为 vs 字节 vs 国网」对比示例"
          >
            <RotateCcw size={13} /> 示例对比
          </button>
          <button type="button" className="btn btn-sm" onClick={copyComparisonText}>
            {copied ? <Check size={13} /> : <Copy size={13} />}
            {copied ? '已复制对比结论' : '复制对比报告'}
          </button>
        </div>
      </div>

      {/* Decision Weight Preset Bar + Headline Insights */}
      <section className="card card-pad" style={{ marginBottom: 18 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
            flexWrap: 'wrap',
            marginBottom: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Scale size={15} color="var(--accent)" /> 决策权重偏好：
            </span>
            <div className="segmented">
              {(['balanced', 'money', 'wlb', 'growth'] as ComparePreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={preset === p ? 'active' : ''}
                  onClick={() => setPreset(p)}
                >
                  {PRESET_META[p].label}
                </button>
              ))}
            </div>
          </div>
          <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
            {PRESET_META[preset].desc}
          </span>
        </div>

        {/* Tax Policy & City Cap Controls */}
        <div className="compare-tax-bar">
          <span className="compare-tax-bar-label">
            <Calculator size={13} color="var(--accent)" /> 算税口径：
          </span>
          <label className="compare-tax-toggle">
            <input
              type="checkbox"
              checked={allSeparateBonus}
              onChange={(e) => toggleAllSeparateBonus(e.target.checked)}
            />
            <span>年终奖单独计税</span>
          </label>
          <label className="compare-tax-toggle">
            <input
              type="checkbox"
              checked={allRentDeduction}
              onChange={(e) => toggleAllRentDeduction(e.target.checked)}
            />
            <span>租房专项扣除（按城市 1500/1100/800 元/月）</span>
          </label>
          <span className="compare-tax-cap-hint">
            已按各城市社保/公积金上限基数自动封顶
          </span>
        </div>

        {/* Instant Winner Summary Strip */}
        <div className="compare-winners-grid">
          {[
            {
              label: `综合推荐（${PRESET_META[preset].label}）`,
              idx: winners.score ?? 0,
              val: `${scores[winners.score ?? 0] ?? 0} 分`,
              accent: true,
            },
            {
              label: '3 年真实收益最高',
              idx: winners.threeYear ?? 0,
              val: `${metricsList[winners.threeYear ?? 0]?.threeYearRealWan ?? 0} 万`,
            },
            {
              label: '年净存款最多（扣生活费）',
              idx: winners.savings ?? 0,
              val: `${metricsList[winners.savings ?? 0]?.annualSavingsWan ?? 0} 万/年`,
            },
            {
              label: '真实税后时薪最高',
              idx: winners.hourly ?? 0,
              val: `${metricsList[winners.hourly ?? 0]?.hourlyWageYuan ?? 0} 元/小时`,
            },
          ].map((w) => (
            <div
              key={w.label}
              className={`compare-winner-card ${w.accent ? 'primary' : ''}`}
            >
              <span className="compare-winner-label">
                {w.accent && <Award size={13} />} {w.label}
              </span>
              <div className="compare-winner-main">
                <strong>{offers[w.idx]?.company_name || `Offer ${w.idx + 1}`}</strong>
                <span className="num">{w.val}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Editable Side-by-Side Offer Input Cards */}
      <section className="compare-cards-grid">
        {offers.map((o, idx) => {
          const m = metricsList[idx];
          const isBest = winners.score === idx;
          const bench = benchCache[o.company_name.trim()];
          const degStats =
            bench?.summary.offer_stats_by_degree?.[o.degree] ||
            bench?.summary.overall_offer_stats;
          const hasBench = Boolean(degStats && degStats.count > 0 && degStats.median != null);

          let benchStatus: { text: string; cls: string } | null = null;
          if (hasBench && degStats) {
            if (degStats.p75 != null && m.cashAnnualWan >= degStats.p75) {
              benchStatus = { text: '高于往届 P75（偏高 / SP+）', cls: 'badge-accent' };
            } else if (degStats.p25 != null && m.cashAnnualWan < degStats.p25) {
              benchStatus = { text: '低于往届 P25（偏低 / 建议谈薪）', cls: 'badge-warn' };
            } else {
              benchStatus = { text: '符合往届常规区间', cls: 'badge-pay' };
            }
          }

          const advOpen = Boolean(expandedAdv[o.id]);

          return (
            <div key={o.id} className={`compare-card card ${isBest ? 'compare-card-best' : ''}`}>
              {/* Card top header */}
              <div className="compare-card-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {o.company_name.trim() ? (
                    <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="sm" />
                  ) : (
                    <span className="compare-index">#{idx + 1}</span>
                  )}
                  <strong className="num" style={{ fontSize: 15, color: isBest ? 'var(--accent)' : 'var(--ink)' }}>
                    综合 {scores[idx]} 分
                  </strong>
                  {isBest && <span className="badge badge-accent">当前首选</span>}
                </div>
                {offers.length > 2 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 26, padding: '0 7px' }}
                    onClick={() => removeOffer(o.id)}
                    title="移除该列"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              {/* Company + Role */}
              <div className="form-field" style={{ position: 'relative' }}>
                <label>单位名称（自动匹配往届薪资库）</label>
                <div style={{ display: 'flex', gap: 5 }}>
                  <input
                    className="input-control"
                    style={{ flex: 1, height: 34 }}
                    value={o.company_name}
                    placeholder="如：华为、比亚迪、中芯国际"
                    onFocus={() => fetchSuggest(o.id, o.company_name)}
                    onBlur={() => setTimeout(() => setSuggestForId(null), 180)}
                    onChange={(e) => {
                      updateOffer(o.id, { company_name: e.target.value });
                      fetchSuggest(o.id, e.target.value);
                    }}
                  />
                  {o.company_name.trim() && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ height: 34 }}
                      title="查看该企业完整岗薪与 Offer 档案"
                      onClick={() => onSelectEmployer(o.company_name.trim())}
                    >
                      <Building2 size={13} />
                    </button>
                  )}
                </div>
                {suggestForId === o.id && suggestList.length > 0 && (
                  <div className="suggest-dropdown">
                    {suggestList.map((s) => (
                      <button
                        key={`${s.name}_${s.master_id || ''}`}
                        type="button"
                        className="suggest-item"
                        onMouseDown={() => {
                          updateOffer(o.id, {
                            company_name: s.name,
                            ownership: s.ownership || o.ownership,
                            city: s.hq_city ? s.hq_city.replace(/[省市]$/, '') : o.city,
                          });
                          setSuggestForId(null);
                        }}
                      >
                        <span className="suggest-item-main" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <CompanyLogo
                            name={s.name}
                            logoUrl={s.logo_url}
                            logoDomain={s.logo_domain}
                            officialSite={s.official_site}
                            parentCompany={s.parent_company}
                            parentOfficialSite={s.parent_official_site}
                            ownership={s.ownership}
                            industry={s.industry}
                            size="xs"
                          />
                          <span>
                            <strong>{s.name}</strong>
                            <small>{[s.ownership, s.industry].filter(Boolean).join(' · ')}</small>
                          </span>
                        </span>
                        {s.offer_count > 0 && (
                          <span className="badge badge-accent">含 Offer</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="form-grid-2" style={{ gap: 8 }}>
                <div className="form-field">
                  <label>岗位名称</label>
                  <input
                    className="input-control"
                    style={{ height: 32, fontSize: 12.5 }}
                    value={o.role}
                    placeholder="算法 / 硬件 / 研发"
                    onChange={(e) => updateOffer(o.id, { role: e.target.value })}
                  />
                </div>
                <div className="form-field">
                  <label>工作城市</label>
                  <input
                    className="input-control"
                    style={{ height: 32, fontSize: 12.5 }}
                    list="compare-city-list"
                    value={o.city}
                    placeholder="上海"
                    onChange={(e) => updateOffer(o.id, { city: e.target.value })}
                  />
                </div>
              </div>

              {/* Core Salary Inputs */}
              <div className="compare-input-box">
                <div className="form-grid-2" style={{ gap: 8 }}>
                  <div className="form-field">
                    <label>基本月薪 (k/月)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className="input-control num"
                      style={{ height: 34, fontWeight: 700 }}
                      value={o.monthly_k}
                      onChange={(e) => updateOffer(o.id, { monthly_k: Number(e.target.value) })}
                    />
                  </div>
                  <div className="form-field">
                    <label>年薪月数 (薪)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="12"
                      max="36"
                      className="input-control num"
                      style={{ height: 34, fontWeight: 700 }}
                      value={o.months}
                      onChange={(e) => updateOffer(o.id, { months: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="form-grid-2" style={{ gap: 8, marginTop: 8 }}>
                  <div className="form-field">
                    <label>公积金比例 (%)</label>
                    <select
                      className="select-control num"
                      style={{ height: 32, fontSize: 12.5 }}
                      value={o.housing_rate_pct}
                      onChange={(e) =>
                        updateOffer(o.id, { housing_rate_pct: Number(e.target.value) })
                      }
                    >
                      <option value={12}>12%（顶格）</option>
                      <option value={10}>10%</option>
                      <option value={8}>8%</option>
                      <option value={7}>7%</option>
                      <option value={5}>5%（基础）</option>
                      <option value={0}>0%（无）</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label>工作强度 (h/周)</label>
                    <select
                      className="select-control num"
                      style={{ height: 32, fontSize: 12.5 }}
                      value={o.weekly_hours}
                      onChange={(e) =>
                        updateOffer(o.id, { weekly_hours: Number(e.target.value) })
                      }
                    >
                      {WORK_HOURS_PRESETS.map((w) => (
                        <option key={w.hours} value={w.hours}>
                          {w.label} ({w.hours}h)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-grid-2" style={{ gap: 8, marginTop: 8 }}>
                  <div className="form-field">
                    <label>签字费/安家费 (万)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className="input-control num"
                      style={{ height: 32, fontSize: 12.5 }}
                      value={o.sign_on_wan}
                      onChange={(e) => updateOffer(o.id, { sign_on_wan: Number(e.target.value) })}
                    />
                  </div>
                  <div className="form-field">
                    <label>股票总额 (万/4年)</label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      className="input-control num"
                      style={{ height: 32, fontSize: 12.5 }}
                      value={o.stock_total_wan}
                      onChange={(e) =>
                        updateOffer(o.id, { stock_total_wan: Number(e.target.value) })
                      }
                    />
                  </div>
                </div>
              </div>

              {/* Instant Calculated Highlight */}
              <div className="compare-quick-metrics">
                <div>
                  <span>首年税前现金</span>
                  <strong className="num" style={{ color: 'var(--pay)' }}>
                    {m.cashAnnualWan} 万
                  </strong>
                </div>
                <div>
                  <span>实际年入账(含公积金)</span>
                  <strong className="num" style={{ color: 'var(--ink)' }}>
                    {m.realAnnualValueWan} 万
                  </strong>
                </div>
                <div>
                  <span>预计年净存</span>
                  <strong className="num">{m.annualSavingsWan} 万</strong>
                </div>
                <div>
                  <span>税后时薪</span>
                  <strong className="num">{m.hourlyWageYuan} 元/h</strong>
                </div>
              </div>

              {/* Live Tax & City Cap Insight Pill */}
              <div className="compare-tax-pill">
                <span className="num">
                  估算个税 <strong>{m.annualTaxWan}万</strong>
                  <span style={{ color: 'var(--ink-muted)' }}>
                    {' '}· 基数上限 {(m.socialCapMonthly / 1000).toFixed(1)}k
                  </span>
                </span>
                {m.bonusCashWan > 0 && m.usedSeparateBonusTax && m.bonusTaxSavedWan >= 0.05 && (
                  <span className="badge badge-pay" style={{ fontSize: 10.5 }}>
                    单独计税省 {m.bonusTaxSavedWan}万
                  </span>
                )}
                {m.bonusCashWan > 0 && m.usedSeparateBonusTax && m.bonusTaxSavedWan <= -0.05 && (
                  <button
                    type="button"
                    className="badge badge-warn"
                    style={{ fontSize: 10.5, border: 0, cursor: 'pointer' }}
                    title="该年终奖区间落入单独计税盲区，点击切换为合并综合计税"
                    onClick={() => updateOffer(o.id, { separate_bonus_tax: false })}
                  >
                    并入更省 {Math.abs(m.bonusTaxSavedWan)}万 · 切换
                  </button>
                )}
                {m.bonusCashWan > 0 && !m.usedSeparateBonusTax && m.bonusTaxSavedWan >= 0.05 && (
                  <button
                    type="button"
                    className="badge badge-accent"
                    style={{ fontSize: 10.5, border: 0, cursor: 'pointer' }}
                    title="点击改用年终奖单独计税以节税"
                    onClick={() => updateOffer(o.id, { separate_bonus_tax: true })}
                  >
                    单独计税可省 {m.bonusTaxSavedWan}万 · 切换
                  </button>
                )}
              </div>

              {m.waterRatioPct >= 15 && (
                <div className="kanban-alert warn" style={{ fontSize: 11.5 }}>
                  <AlertTriangle size={12} />
                  <span>
                    总包水分提醒：一次性/股票占比 {m.waterRatioPct}%（HR总包 {m.headlinePackageWan}万）
                  </span>
                </div>
              )}

              {/* Live Historical Benchmark Calibration */}
              {hasBench && degStats && (
                <div className="compare-bench-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-secondary)' }}>
                      <Sparkles size={11} style={{ verticalAlign: -1 }} /> 往届实证参考 ({degStats.count}条)
                    </span>
                    {benchStatus && (
                      <span className={`badge ${benchStatus.cls}`} style={{ fontSize: 10.5 }}>
                        {benchStatus.text}
                      </span>
                    )}
                  </div>
                  <div className="num" style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 4 }}>
                    中位数 <strong>{degStats.median}万</strong> · 常规 P25–P75：
                    {degStats.p25}–{degStats.p75}万
                  </div>
                </div>
              )}

              {/* Toggle Advanced Inputs (allowance, welfare, living cost, subjective scores) */}
              <button
                type="button"
                className="btn btn-sm"
                style={{ width: '100%', justifyContent: 'space-between' }}
                onClick={() =>
                  setExpandedAdv((prev) => ({ ...prev, [o.id]: !prev[o.id] }))
                }
              >
                <span>补贴 / 福利 / 城市开支 / 主观打分</span>
                {advOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {advOpen && (
                <div className="compare-adv-box">
                  <div className="form-grid-2" style={{ gap: 8 }}>
                    <div className="form-field">
                      <label>学历基准</label>
                      <select
                        className="select-control"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.degree}
                        onChange={(e) =>
                          updateOffer(o.id, {
                            degree: e.target.value as CompareOfferItem['degree'],
                          })
                        }
                      >
                        <option value="本科">本科</option>
                        <option value="硕士">硕士</option>
                        <option value="博士">博士</option>
                        <option value="专科">专科</option>
                      </select>
                    </div>
                    <div className="form-field">
                      <label>额外现金奖金(万/年)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        className="input-control num"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.extra_bonus_wan}
                        onChange={(e) =>
                          updateOffer(o.id, { extra_bonus_wan: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-grid-2" style={{ gap: 8 }}>
                    <div className="form-field">
                      <label>房/餐/交现金补贴(元/月)</label>
                      <input
                        type="number"
                        step="100"
                        min="0"
                        className="input-control num"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.monthly_allowance_yuan}
                        onChange={(e) =>
                          updateOffer(o.id, { monthly_allowance_yuan: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label>包吃住/年金折现(元/月)</label>
                      <input
                        type="number"
                        step="100"
                        min="0"
                        className="input-control num"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.welfare_monthly_yuan}
                        onChange={(e) =>
                          updateOffer(o.id, { welfare_monthly_yuan: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-grid-2" style={{ gap: 8 }}>
                    <div className="form-field">
                      <label>城市租房+生活费(元/月)</label>
                      <input
                        type="number"
                        step="200"
                        min="0"
                        className="input-control num"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.monthly_living_yuan}
                        onChange={(e) =>
                          updateOffer(o.id, { monthly_living_yuan: Number(e.target.value) })
                        }
                      />
                    </div>
                    <div className="form-field">
                      <label>股票保守折现率 (%)</label>
                      <input
                        type="number"
                        step="10"
                        min="0"
                        max="100"
                        className="input-control num"
                        style={{ height: 30, fontSize: 12 }}
                        value={o.stock_discount_pct}
                        onChange={(e) =>
                          updateOffer(o.id, { stock_discount_pct: Number(e.target.value) })
                        }
                      />
                    </div>
                  </div>

                  <div className="compare-adv-tax-row">
                    <label className="compare-tax-toggle">
                      <input
                        type="checkbox"
                        checked={o.separate_bonus_tax ?? true}
                        onChange={(e) =>
                          updateOffer(o.id, { separate_bonus_tax: e.target.checked })
                        }
                      />
                      <span>年终奖单独计税</span>
                    </label>
                    <label className="compare-tax-toggle">
                      <input
                        type="checkbox"
                        checked={o.housing_rent_deduction ?? true}
                        onChange={(e) =>
                          updateOffer(o.id, { housing_rent_deduction: e.target.checked })
                        }
                      />
                      <span>
                        租房抵扣 ({suggestCityRentDeductionMonthly(o.city)}元/月)
                      </span>
                    </label>
                  </div>

                  <div className="compare-sliders">
                    {(
                      [
                        ['score_wlb', 'WLB 舒适度'],
                        ['score_growth', '成长与平台'],
                        ['score_stability', '岗位稳定性'],
                        ['score_city', '城市/离家偏好'],
                      ] as const
                    ).map(([field, lbl]) => (
                      <label key={field} className="compare-slider-row">
                        <span>
                          {lbl}: <strong className="num">{o[field]}/5</strong>
                        </span>
                        <input
                          type="range"
                          min={1}
                          max={5}
                          value={o[field]}
                          onChange={(e) =>
                            updateOffer(o.id, { [field]: Number(e.target.value) })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      <datalist id="compare-city-list">
        {Object.keys(CITY_LIVING_PRESETS).map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      {/* Visual Bar Comparison: Annual Spendable vs 3-Year Real Value */}
      <section className="home-grid" style={{ marginTop: 20 }}>
        <div className="card card-pad">
          <h3 style={{ margin: '0 0 12px', fontSize: 15.5 }}>
            每年真实入账构成（税后现金 + 双边免税公积金 + 隐性福利）
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {offers.map((o, i) => {
              const m = metricsList[i];
              const pCash = (m.netCashWan / maxBarReal) * 100;
              const pHous = (m.totalHousingWan / maxBarReal) * 100;
              const pWelf = (m.welfareAnnualWan / maxBarReal) * 100;
              return (
                <div key={o.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                    <strong>
                      {o.company_name || `Offer ${i + 1}`}
                      <small style={{ fontWeight: 500, color: 'var(--ink-muted)', marginLeft: 6 }}>
                        {o.city}
                      </small>
                    </strong>
                    <strong className="num" style={{ color: 'var(--accent)' }}>
                      {m.realAnnualValueWan} 万/年
                    </strong>
                  </div>
                  <div className="stacked-bar">
                    <div
                      className="sb-cash"
                      style={{ width: `${pCash}%` }}
                      title={`税后到手现金 ${m.netCashWan}万`}
                    />
                    <div
                      className="sb-housing"
                      style={{ width: `${pHous}%` }}
                      title={`双边公积金 ${m.totalHousingWan}万`}
                    />
                    <div
                      className="sb-welfare"
                      style={{ width: `${pWelf}%` }}
                      title={`福利折现 ${m.welfareAnnualWan}万`}
                    />
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }} className="num">
                    税后现金 {m.netCashWan}万 + 公积金 {m.totalHousingWan}万
                    {m.welfareAnnualWan > 0 ? ` + 福利 ${m.welfareAnnualWan}万` : ''}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 14, marginTop: 12, fontSize: 11.5, color: 'var(--ink-secondary)' }}>
            <span><i className="legend-dot sb-cash" /> 税后到手现金</span>
            <span><i className="legend-dot sb-housing" /> 双边免税公积金</span>
            <span><i className="legend-dot sb-welfare" /> 包食宿/福利折现</span>
          </div>
        </div>

        <div className="card card-pad">
          <h3 style={{ margin: '0 0 12px', fontSize: 15.5 }}>
            3 年累计真实经济价值（摊薄一次性签字费 + 保守股票折现）
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {offers.map((o, i) => {
              const m = metricsList[i];
              const pct = Math.max(4, (m.threeYearRealWan / maxBar3Y) * 100);
              return (
                <div key={o.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                    <strong>{o.company_name || `Offer ${i + 1}`}</strong>
                    <strong className="num" style={{ color: winners.threeYear === i ? 'var(--accent)' : 'var(--pay)' }}>
                      {m.threeYearRealWan} 万（3年）
                    </strong>
                  </div>
                  <div className="stacked-bar">
                    <div
                      style={{
                        width: `${pct}%`,
                        background:
                          winners.threeYear === i ? 'var(--accent)' : '#5d4a66',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 3 }} className="num">
                    年净存款约 {m.annualSavingsWan}万/年 · 3年预计可存约{' '}
                    {Math.round(m.annualSavingsWan * 3 * 10) / 10}万
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Multi-Dimensional 5-Axis Radar + Tax & Savings Efficiency */}
      <section className="card card-pad compare-radar-section" style={{ marginTop: 18 }}>
        <div className="compare-radar-grid">
          {/* Left: Pure SVG 5-Axis Pentagon Radar */}
          <div className="compare-radar-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15.5 }}>五维综合雷达对比</h3>
              <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                悬停图例聚焦单个 Offer
              </span>
            </div>

            <div className="compare-radar-svg-wrap">
              {(() => {
                const cx = 190;
                const cy = 144;
                const R = 86;
                const RLabel = 104;
                const count = RADAR_AXIS_LABELS.length;
                const pointAt = (axisIdx: number, ratio: number) => {
                  const angle = -Math.PI / 2 + (axisIdx * 2 * Math.PI) / count;
                  return {
                    x: cx + R * ratio * Math.cos(angle),
                    y: cy + R * ratio * Math.sin(angle),
                  };
                };
                const ringLevels = [0.25, 0.5, 0.75, 1];

                return (
                  <svg viewBox="0 0 380 278" className="compare-radar-svg" role="img" aria-label="Offer 五维对比雷达图">
                    {/* Concentric pentagon grid rings */}
                    {ringLevels.map((lvl) => {
                      const pts = RADAR_AXIS_LABELS.map((_, idx) => {
                        const p = pointAt(idx, lvl);
                        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                      }).join(' ');
                      return (
                        <polygon
                          key={lvl}
                          points={pts}
                          fill={lvl === 1 ? 'rgba(131, 53, 142, 0.025)' : 'none'}
                          stroke="var(--border)"
                          strokeWidth={lvl === 1 ? 1.2 : 0.85}
                          strokeDasharray={lvl === 1 ? undefined : '2.5 2.5'}
                        />
                      );
                    })}

                    {/* Axis spokes + labels */}
                    {RADAR_AXIS_LABELS.map((label, idx) => {
                      const end = pointAt(idx, 1);
                      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
                      const lx = cx + RLabel * Math.cos(angle);
                      const ly = cy + RLabel * Math.sin(angle);
                      const cos = Math.cos(angle);
                      const anchor = Math.abs(cos) < 0.15 ? 'middle' : cos > 0 ? 'start' : 'end';
                      const dy = Math.sin(angle) < -0.5 ? -3 : Math.sin(angle) > 0.5 ? 11 : 4;
                      return (
                        <g key={label}>
                          <line
                            x1={cx}
                            y1={cy}
                            x2={end.x}
                            y2={end.y}
                            stroke="var(--border)"
                            strokeWidth={0.9}
                          />
                          <text
                            x={lx}
                            y={ly + dy}
                            textAnchor={anchor}
                            fontSize="11.5"
                            fontWeight="600"
                            fill="var(--ink-secondary)"
                          >
                            {label}
                          </text>
                        </g>
                      );
                    })}

                    {/* Offer polygons */}
                    {radarSeries.map((vals, offerIdx) => {
                      const color = OFFER_SERIES_COLORS[offerIdx % OFFER_SERIES_COLORS.length];
                      const isDimmed = hoveredRadarIdx !== null && hoveredRadarIdx !== offerIdx;
                      const isFocused = hoveredRadarIdx === offerIdx;
                      const pts = vals
                        .map((v, axisIdx) => {
                          const p = pointAt(axisIdx, v / 100);
                          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                        })
                        .join(' ');
                      return (
                        <g
                          key={offers[offerIdx]?.id || offerIdx}
                          style={{
                            opacity: isDimmed ? 0.18 : 1,
                            transition: 'opacity 0.2s ease',
                          }}
                        >
                          <polygon
                            points={pts}
                            fill={color}
                            fillOpacity={isFocused ? 0.22 : 0.12}
                            stroke={color}
                            strokeWidth={isFocused ? 2.6 : 1.8}
                            strokeLinejoin="round"
                          />
                          {vals.map((v, axisIdx) => {
                            const p = pointAt(axisIdx, v / 100);
                            return (
                              <circle
                                key={axisIdx}
                                cx={p.x}
                                cy={p.y}
                                r={isFocused ? 3.8 : 2.8}
                                fill="#ffffff"
                                stroke={color}
                                strokeWidth={1.8}
                              />
                            );
                          })}
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>

            <div className="compare-radar-legend">
              {offers.map((o, i) => {
                const color = OFFER_SERIES_COLORS[i % OFFER_SERIES_COLORS.length];
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`compare-radar-legend-btn ${hoveredRadarIdx === i ? 'active' : ''}`}
                    onMouseEnter={() => setHoveredRadarIdx(i)}
                    onMouseLeave={() => setHoveredRadarIdx(null)}
                    onFocus={() => setHoveredRadarIdx(i)}
                    onBlur={() => setHoveredRadarIdx(null)}
                  >
                    <i className="compare-radar-swatch" style={{ background: color }} />
                    <span>{o.company_name || `Offer ${i + 1}`}</span>
                    <small className="num">{scores[i]}分</small>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Tax Burden & Net Savings Efficiency Breakdown */}
          <div className="compare-efficiency-box">
            <h3 style={{ margin: '0 0 10px', fontSize: 15.5 }}>
              税负与城市净留存效率（税前现金去向）
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              {offers.map((o, i) => {
                const m = metricsList[i];
                const color = OFFER_SERIES_COLORS[i % OFFER_SERIES_COLORS.length];
                const totalFlow = Math.max(
                  1,
                  m.annualTaxWan + m.personalSocialWan + m.livingAnnualWan + Math.max(0, m.annualSavingsWan)
                );
                const taxPct = (m.annualTaxWan / totalFlow) * 100;
                const socialPct = (m.personalSocialWan / totalFlow) * 100;
                const livingPct = (m.livingAnnualWan / totalFlow) * 100;
                const savingPct = (Math.max(0, m.annualSavingsWan) / totalFlow) * 100;
                const effTaxRate = m.cashAnnualWan > 0 ? Math.round((m.annualTaxWan / m.cashAnnualWan) * 1000) / 10 : 0;

                return (
                  <div
                    key={o.id}
                    className={`compare-eff-row ${hoveredRadarIdx === i ? 'is-focused' : ''}`}
                    onMouseEnter={() => setHoveredRadarIdx(i)}
                    onMouseLeave={() => setHoveredRadarIdx(null)}
                  >
                    <div className="compare-eff-head">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <i className="compare-radar-swatch" style={{ background: color }} />
                        <strong>{o.company_name || `Offer ${i + 1}`}</strong>
                        <small style={{ color: 'var(--ink-muted)' }}>{o.city}</small>
                      </span>
                      <span className="num" style={{ fontSize: 12 }}>
                        有效税率 <strong style={{ color: 'var(--ink)' }}>{effTaxRate}%</strong> · 净存{' '}
                        <strong style={{ color: 'var(--pay)' }}>{m.annualSavingsWan}万</strong>
                      </span>
                    </div>
                    <div className="stacked-bar" style={{ height: 10 }}>
                      <div
                        className="sb-saving"
                        style={{ width: `${savingPct}%` }}
                        title={`年净存款（含双边公积金）${m.annualSavingsWan}万`}
                      />
                      <div
                        className="sb-living"
                        style={{ width: `${livingPct}%` }}
                        title={`城市租房+生活开支 ${m.livingAnnualWan}万`}
                      />
                      <div
                        className="sb-social"
                        style={{ width: `${socialPct}%` }}
                        title={`个人社保 ${m.personalSocialWan}万`}
                      />
                      <div
                        className="sb-tax"
                        style={{ width: `${taxPct}%` }}
                        title={`预估个税 ${m.annualTaxWan}万`}
                      />
                    </div>
                    <div className="compare-eff-sub num">
                      <span>个税 {m.annualTaxWan}万</span>
                      <span>社保 {m.personalSocialWan}万</span>
                      <span>生活费 {m.livingAnnualWan}万</span>
                      <span>
                        {m.usedSeparateBonusTax ? '年终奖单独计税' : '合并综合计税'}
                        {m.usedRentDeduction ? ` · 租房抵扣${m.rentDeductionWan}万` : ''}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12, fontSize: 11.5, color: 'var(--ink-secondary)' }}>
              <span><i className="legend-dot sb-saving" /> 年净存款</span>
              <span><i className="legend-dot sb-living" /> 租房+生活开支</span>
              <span><i className="legend-dot sb-social" /> 个人社保</span>
              <span><i className="legend-dot sb-tax" /> 全年个税</span>
            </div>
          </div>
        </div>
      </section>

      {/* Full Side-by-Side Matrix Table */}
      <section className="table-wrap" style={{ marginTop: 18 }}>
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 210 }}>对比维度</th>
              {offers.map((o, i) => (
                <th key={o.id}>
                  {o.company_name || `Offer ${i + 1}`}{' '}
                  <small style={{ fontWeight: 500, color: 'var(--ink-muted)' }}>({o.city})</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(
              [
                {
                  label: '税前首年固定底薪+补贴',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.fixedCashWan} 万`,
                },
                {
                  label: '税前首年现金总包（统一口径）',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.cashAnnualWan} 万`,
                  bestIdx: winners.cash,
                  bold: true,
                },
                {
                  label: 'HR 口径总包（含签字/名义股票）',
                  render: (m: ReturnType<typeof computeOfferMetrics>) =>
                    `${m.headlinePackageWan} 万${m.waterRatioPct > 0 ? ` (水分${m.waterRatioPct}%)` : ''}`,
                },
                {
                  label: '当地基数上限 & 个人社保',
                  render: (m: ReturnType<typeof computeOfferMetrics>) =>
                    `- ${m.personalSocialWan} 万（上限 ${(m.socialCapMonthly / 1000).toFixed(1)}k）`,
                },
                {
                  label: '预估全年个税（含年终奖与扣除）',
                  render: (m: ReturnType<typeof computeOfferMetrics>) =>
                    `- ${m.annualTaxWan} 万${
                      m.usedSeparateBonusTax && m.bonusTaxSavedWan >= 0.05
                        ? ` (省${m.bonusTaxSavedWan}万)`
                        : !m.usedSeparateBonusTax
                          ? ' (合并)'
                          : ''
                    }`,
                },
                {
                  label: '税后到手现金',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.netCashWan} 万`,
                },
                {
                  label: '双边免税公积金',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `+ ${m.totalHousingWan} 万`,
                },
                {
                  label: '真实年入账（到手+公积金+福利）',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.realAnnualValueWan} 万/年`,
                  bold: true,
                },
                {
                  label: '扣除城市生活开支后·年净存款',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.annualSavingsWan} 万/年`,
                  bestIdx: winners.savings,
                  bold: true,
                },
                {
                  label: '真实税后时薪',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.hourlyWageYuan} 元/小时`,
                  bestIdx: winners.hourly,
                  bold: true,
                },
                {
                  label: '3 年累计真实经济价值',
                  render: (m: ReturnType<typeof computeOfferMetrics>) => `${m.threeYearRealWan} 万`,
                  bestIdx: winners.threeYear,
                  bold: true,
                },
              ] as Array<{
                label: string;
                render: (m: ReturnType<typeof computeOfferMetrics>) => string;
                bestIdx?: number;
                bold?: boolean;
              }>
            ).map((row) => (
              <tr key={row.label}>
                <td style={{ fontWeight: row.bold ? 700 : 500, color: 'var(--ink-secondary)' }}>
                  {row.label}
                </td>
                {metricsList.map((m, i) => {
                  const isWin = row.bestIdx === i;
                  return (
                    <td
                      key={offers[i].id}
                      className="num"
                      style={{
                        fontWeight: row.bold || isWin ? 750 : 500,
                        color: isWin ? 'var(--accent)' : row.bold ? 'var(--pay)' : 'var(--ink)',
                        background: isWin ? 'var(--surface-tint)' : undefined,
                      }}
                    >
                      {row.render(m)} {isWin && '★'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <p style={{ marginTop: 12, fontSize: 12, color: 'var(--ink-muted)' }}>
        测算说明：个税按中国现行综合所得累进税率及「全年一次性奖金单独计税」月度税率表（政策延续至 2027 年底）估算，起征点 6 万/年，社保个人按 10.5% 并按各城市最新社平基数上限自动封顶，支持按城市自动匹配住房租金专项附加扣除（1500/1100/800 元/月）；结果用于横向口径对齐，实际发放以企业薪资条与当地政策为准。
      </p>
    </div>
  );
}
