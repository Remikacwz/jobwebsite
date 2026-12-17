import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  Check,
  ClipboardCheck,
  Copy,
  HelpCircle,
  MoreHorizontal,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  api,
  type CompareOfferItem,
  type ComparePreset,
  type EmployerDetailResponse,
  type TrackedApplication,
} from '../api/client';
import { CompanyLogo } from '../components/CompanyMonogram';
import { OfferEditDrawer } from '../components/OfferEditDrawer';
import { ScoreRubricSheet } from '../components/ScoreRubricSheet';
import {
  computeOfferMetrics,
  computeOfferRadarSeries,
  computeScoreBreakdowns,
  createEmptyOffer,
  DEMO_OFFERS,
  type OfferMetrics,
  PRESET_META,
  RADAR_AXIS_LABELS,
  suggestCityLiving,
} from '../utils/offerCalc';

type StudioPage = 'overview' | 'radar' | 'matrix' | 'pool';

const OFFER_SERIES_COLORS = ['#83358e', '#b68535', '#2a1834', '#5b6f8a'];

const PRESET_SHORT: Record<ComparePreset, string> = {
  balanced: '综合平衡',
  money: '搞钱优先',
  wlb: '舒适 WLB',
  growth: '平台成长',
};

function fmtSigned(diff: number, suffix: string, digits = 1): string {
  const factor = 10 ** digits;
  const v = Math.round(diff * factor) / factor;
  if (Math.abs(v) < 1 / factor) return '持平';
  return `${v > 0 ? '+' : ''}${v}${suffix}`;
}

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
    monthly_tax_deduction_yuan: 0,
    score_wlb: isSoe ? 5 : 3,
    score_growth: isSoe ? 3 : 4,
    score_stability: isSoe ? 5 : 3,
    score_city: 4,
    note: app.notes || '',
    active: true,
  };
}

function normalizeActiveFlags(list: CompareOfferItem[]): CompareOfferItem[] {
  const explicitlyActive = list.filter((o) => o.active === true);
  if (explicitlyActive.length >= 2) {
    let count = 0;
    return list.map((o) => {
      if (o.active && count < 4) {
        count += 1;
        return { ...o, active: true };
      }
      return { ...o, active: false };
    });
  }
  return list.map((o, idx) => ({ ...o, active: idx < 4 }));
}

export function OfferComparePage({
  trackedApplications,
  onSelectEmployer,
}: {
  trackedApplications: TrackedApplication[];
  onSelectEmployer: (name: string) => void;
}) {
  const [offers, setOffers] = useState<CompareOfferItem[]>(() =>
    normalizeActiveFlags(DEMO_OFFERS)
  );
  const [preset, setPreset] = useState<ComparePreset>('balanced');
  const [pageTab, setPageTab] = useState<StudioPage>('overview');
  const [loaded, setLoaded] = useState(false);

  // User-selectable comparison baseline Offer ID (defaults to Rank #1, clickable to switch)
  const [baselineId, setBaselineId] = useState<string>('');
  const [matrixDeltaMode, setMatrixDeltaMode] = useState(false);
  // Mobile A vs B pair picker for 逐项对照
  const [pkIdA, setPkIdA] = useState<string>('');
  const [pkIdB, setPkIdB] = useState<string>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [rubricOpen, setRubricOpen] = useState(false);
  const [benchCache, setBenchCache] = useState<Record<string, EmployerDetailResponse | null>>({});
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [importSubOpen, setImportSubOpen] = useState(false);
  const [poolTip, setPoolTip] = useState('');
  const [copied, setCopied] = useState(false);
  const [saveTip, setSaveTip] = useState('');
  const [hoveredRadarIdx, setHoveredRadarIdx] = useState<number | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.body.classList.add('page-jobs-mist');
    return () => {
      document.body.classList.remove('page-jobs-mist');
    };
  }, []);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
        setImportSubOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setImportSubOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreMenuOpen]);

  // Load persisted compare state from local SQLite
  useEffect(() => {
    api
      .getCompareState()
      .then((res) => {
        if (res.offers && res.offers.length >= 2) {
          setOffers(normalizeActiveFlags(res.offers));
          setPreset(res.preset || 'balanced');
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  // Auto-save changes
  useEffect(() => {
    if (!loaded) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      api
        .saveCompareState({ preset, offers })
        .then(() => {
          setSaveTip('已保存');
          setTimeout(() => setSaveTip(''), 1600);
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
        .then((res) => setBenchCache((prev) => ({ ...prev, [name]: res })))
        .catch(() => setBenchCache((prev) => ({ ...prev, [name]: null })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyNamesKey]);

  // Active 2-4 Offers participating in live comparison
  const activeOffers = useMemo(() => {
    const picked = offers.filter((o) => o.active !== false).slice(0, 4);
    return picked.length >= 2 ? picked : offers.slice(0, Math.min(4, offers.length));
  }, [offers]);

  const metricsById = useMemo(() => {
    const map = new Map<string, OfferMetrics>();
    for (const o of offers) {
      map.set(o.id, computeOfferMetrics(o));
    }
    return map;
  }, [offers]);

  const activeMetrics = useMemo(
    () => activeOffers.map((o) => metricsById.get(o.id) || computeOfferMetrics(o)),
    [activeOffers, metricsById]
  );

  const activeBreakdowns = useMemo(
    () => computeScoreBreakdowns(activeOffers, activeMetrics, preset),
    [activeOffers, activeMetrics, preset]
  );
  const activeScores = useMemo(() => activeBreakdowns.map((b) => b.total), [activeBreakdowns]);
  const radarSeries = useMemo(
    () => computeOfferRadarSeries(activeOffers, activeMetrics),
    [activeOffers, activeMetrics]
  );

  // Ranked active entries (#1 -> #4) sorted live by current preset score
  const rankedActive = useMemo(() => {
    return activeOffers
      .map((offer, idx) => ({
        offer,
        idx,
        metrics: activeMetrics[idx],
        score: activeScores[idx] ?? 0,
        breakdown: activeBreakdowns[idx],
        color: OFFER_SERIES_COLORS[idx % OFFER_SERIES_COLORS.length],
      }))
      .sort((a, b) => b.score - a.score || b.metrics.threeYearRealWan - a.metrics.threeYearRealWan);
  }, [activeOffers, activeMetrics, activeScores, activeBreakdowns]);

  // Keep baselineId & mobile A/B IDs valid whenever activeOffers changes
  useEffect(() => {
    if (!rankedActive.length) return;
    if (!baselineId || !activeOffers.some((o) => o.id === baselineId)) {
      setBaselineId(rankedActive[0].offer.id);
    }
    if (!pkIdA || !activeOffers.some((o) => o.id === pkIdA)) {
      setPkIdA(rankedActive[0].offer.id);
    }
    if (!pkIdB || !activeOffers.some((o) => o.id === pkIdB) || pkIdB === pkIdA) {
      const second = rankedActive[1]?.offer.id || rankedActive[0].offer.id;
      setPkIdB(second);
    }
  }, [activeOffers, rankedActive, baselineId, pkIdA, pkIdB]);

  const baselineEntry =
    rankedActive.find((r) => r.offer.id === baselineId) || rankedActive[0] || null;

  const winners = useMemo(() => {
    if (!activeOffers.length) {
      return { score: 0, cash: 0, real: 0, threeYear: 0, savings: 0, hourly: 0, taxLow: 0, waterLow: 0 };
    }
    const argMax = (vals: number[]) => {
      let best = 0;
      for (let i = 1; i < vals.length; i++) if (vals[i] > vals[best]) best = i;
      return best;
    };
    const argMin = (vals: number[]) => {
      let best = 0;
      for (let i = 1; i < vals.length; i++) if (vals[i] < vals[best]) best = i;
      return best;
    };
    return {
      score: argMax(activeScores),
      cash: argMax(activeMetrics.map((m) => m.cashAnnualWan)),
      real: argMax(activeMetrics.map((m) => m.realAnnualValueWan)),
      threeYear: argMax(activeMetrics.map((m) => m.threeYearRealWan)),
      savings: argMax(activeMetrics.map((m) => m.annualSavingsWan)),
      hourly: argMax(activeMetrics.map((m) => m.hourlyWageYuan)),
      taxLow: argMin(activeMetrics.map((m) => m.annualTaxWan)),
      waterLow: argMin(activeMetrics.map((m) => m.waterRatioPct)),
    };
  }, [activeOffers, activeMetrics, activeScores]);

  const allSeparateBonus = offers.every((o) => o.separate_bonus_tax ?? true);

  function showPoolNotice(msg: string) {
    setPoolTip(msg);
    setTimeout(() => setPoolTip(''), 2400);
  }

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

  function toggleOfferActive(id: string) {
    const target = offers.find((o) => o.id === id);
    if (!target) return;
    const isCurrentlyActive = target.active !== false;
    const activeCount = offers.filter((o) => o.active !== false).length;

    if (isCurrentlyActive) {
      if (activeCount <= 2) {
        showPoolNotice('至少保留 2 个 Offer 参与对比');
        return;
      }
      updateOffer(id, { active: false });
    } else {
      if (activeCount >= 4) {
        showPoolNotice('最多同时对比 4 个 Offer，请先取消勾选一个');
        return;
      }
      updateOffer(id, { active: true });
    }
  }

  function addOffer() {
    if (offers.length >= 16) {
      showPoolNotice('Offer 池最多保存 16 条记录');
      return;
    }
    const activeCount = offers.filter((o) => o.active !== false).length;
    const created: CompareOfferItem = {
      ...createEmptyOffer(offers.length + 1),
      active: activeCount < 4,
    };
    setOffers((prev) => [...prev, created]);
    setEditingId(created.id);
    if (activeCount >= 4) {
      showPoolNotice('已存入 Offer 池（当前在比已满 4 个，可在池中勾选替换）');
    }
  }

  function removeOffer(id: string) {
    if (offers.length <= 2) return;
    setOffers((prev) => normalizeActiveFlags(prev.filter((o) => o.id !== id)));
    if (editingId === id) setEditingId(null);
  }

  function handleImportFromTracker(app: TrackedApplication) {
    const activeCount = offers.filter((o) => o.active !== false).length;
    const imported: CompareOfferItem = {
      ...offerFromTracked(app),
      active: activeCount < 4,
    };
    setOffers((prev) => {
      const emptyIdx = prev.findIndex((x) => !x.company_name.trim());
      if (emptyIdx >= 0) {
        const copy = [...prev];
        copy[emptyIdx] = { ...imported, active: prev[emptyIdx].active ?? true };
        return copy;
      }
      return [...prev.slice(0, 15), imported];
    });
    setMoreMenuOpen(false);
    setImportSubOpen(false);
    setEditingId(imported.id);
  }

  function copyComparisonText() {
    const lines = [
      `【校招 Offer 横向对比报告 · 偏好：${PRESET_META[preset].label}（共 ${activeOffers.length} 个参比）】`,
      '',
    ];
    rankedActive.forEach((r, rank) => {
      const o = r.offer;
      const m = r.metrics;
      const name = o.company_name || `Offer ${r.idx + 1}`;
      lines.push(
        `#${rank + 1} ${name}｜${o.role || '校招'}｜${o.city}｜综合 ${r.score}分（客观 ${r.breakdown.objectivePts} + 主观 ${r.breakdown.subjectivePts}）`
      );
      lines.push(
        `   · 薪资包：${o.monthly_k}k×${o.months}薪，首年税前现金 ${m.cashAnnualWan}万/年（HR总包 ${m.headlinePackageWan}万，水分 ${m.waterRatioPct}%）`
      );
      lines.push(
        `   · 真实到手：税后现金 ${m.netCashWan}万 + 公积金 ${m.totalHousingWan}万 + 福利 ${m.welfareAnnualWan}万 = 实际年入账 ${m.realAnnualValueWan}万/年`
      );
      lines.push(
        `   · 净存与长期：年净存 ${m.annualSavingsWan}万/年｜时薪 ${m.hourlyWageYuan}元/h｜3年真实总价值 ${m.threeYearRealWan}万`
      );
      lines.push('');
    });
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  }

  const editingIdx = editingId ? offers.findIndex((o) => o.id === editingId) : -1;
  const editingOffer = editingIdx >= 0 ? offers[editingIdx] : null;

  const maxVColReal = Math.max(30, ...activeMetrics.map((m) => m.realAnnualValueWan)) * 1.12;
  const maxVCol3Y = Math.max(60, ...activeMetrics.map((m) => m.threeYearRealWan)) * 1.12;

  // Grouped Apple-style Pure Numeral Comparison Rows (ZERO Progress Bars!)
  const matrixGroups: Array<{
    groupTitle: string;
    rows: Array<{
      label: string;
      shortLabel: string;
      render: (m: OfferMetrics) => string;
      value?: (m: OfferMetrics) => number;
      deltaRender?: (m: OfferMetrics, base: OfferMetrics) => string;
      bestIdx?: number;
      direction?: 'high' | 'low';
      bold?: boolean;
    }>;
  }> = [
    {
      groupTitle: '收入与总包口径',
      rows: [
        {
          label: '税前固定底薪 + 补贴',
          shortLabel: '固定底薪 + 补贴',
          render: (m) => `${m.fixedCashWan}万`,
          value: (m) => m.fixedCashWan,
          deltaRender: (m, b) => fmtSigned(m.fixedCashWan - b.fixedCashWan, '万'),
          direction: 'high',
        },
        {
          label: '首年税前现金（统一口径）',
          shortLabel: '首年税前现金',
          render: (m) => `${m.cashAnnualWan}万/年`,
          value: (m) => m.cashAnnualWan,
          deltaRender: (m, b) => fmtSigned(m.cashAnnualWan - b.cashAnnualWan, '万'),
          bestIdx: winners.cash,
          direction: 'high',
          bold: true,
        },
        {
          label: 'HR 宣称总包（含签字/股票）',
          shortLabel: 'HR 宣称总包',
          render: (m) => `${m.headlinePackageWan}万`,
          value: (m) => m.headlinePackageWan,
          deltaRender: (m, b) => fmtSigned(m.headlinePackageWan - b.headlinePackageWan, '万'),
        },
        {
          label: '一次性/股票水分占比',
          shortLabel: '总包水分占比',
          render: (m) => `${m.waterRatioPct}%`,
          value: (m) => m.waterRatioPct,
          deltaRender: (m, b) => fmtSigned(m.waterRatioPct - b.waterRatioPct, '%', 0),
          bestIdx: winners.waterLow,
          direction: 'low',
        },
      ],
    },
    {
      groupTitle: '税费、社保与公积金',
      rows: [
        {
          label: '个人社保扣除（当地封顶）',
          shortLabel: '个人社保',
          render: (m) => `-${m.personalSocialWan}万`,
          deltaRender: (m, b) => fmtSigned(m.personalSocialWan - b.personalSocialWan, '万'),
        },
        {
          label: '预估全年个税',
          shortLabel: '全年个税',
          render: (m) => `-${m.annualTaxWan}万`,
          value: (m) => m.annualTaxWan,
          deltaRender: (m, b) => fmtSigned(m.annualTaxWan - b.annualTaxWan, '万'),
          bestIdx: winners.taxLow,
          direction: 'low',
        },
        {
          label: '个人专项附加扣除',
          shortLabel: '专项附加扣除',
          render: (m) => (m.monthlyTaxDeductionYuan > 0 ? `${m.monthlyTaxDeductionYuan}元/月` : '0（未填）'),
        },
        {
          label: '税后到手现金',
          shortLabel: '税后现金',
          render: (m) => `${m.netCashWan}万`,
          value: (m) => m.netCashWan,
          deltaRender: (m, b) => fmtSigned(m.netCashWan - b.netCashWan, '万'),
          direction: 'high',
        },
        {
          label: '双边免税公积金',
          shortLabel: '双边公积金',
          render: (m) => `+${m.totalHousingWan}万`,
          value: (m) => m.totalHousingWan,
          deltaRender: (m, b) => fmtSigned(m.totalHousingWan - b.totalHousingWan, '万'),
          direction: 'high',
        },
      ],
    },
    {
      groupTitle: '真实入账、净存与长期价值',
      rows: [
        {
          label: '实际年入账（到手+公积金+福利）',
          shortLabel: '实际年入账',
          render: (m) => `${m.realAnnualValueWan}万/年`,
          value: (m) => m.realAnnualValueWan,
          deltaRender: (m, b) => fmtSigned(m.realAnnualValueWan - b.realAnnualValueWan, '万'),
          bestIdx: winners.real,
          direction: 'high',
          bold: true,
        },
        {
          label: '扣城市开支后 · 年净存款',
          shortLabel: '预计年净存',
          render: (m) => `${m.annualSavingsWan}万/年`,
          value: (m) => m.annualSavingsWan,
          deltaRender: (m, b) => fmtSigned(m.annualSavingsWan - b.annualSavingsWan, '万'),
          bestIdx: winners.savings,
          direction: 'high',
          bold: true,
        },
        {
          label: '真实税后时薪',
          shortLabel: '真实税后时薪',
          render: (m) => `${m.hourlyWageYuan}元/h`,
          value: (m) => m.hourlyWageYuan,
          deltaRender: (m, b) => fmtSigned(m.hourlyWageYuan - b.hourlyWageYuan, '元/h', 0),
          bestIdx: winners.hourly,
          direction: 'high',
          bold: true,
        },
        {
          label: '3 年累计真实经济价值',
          shortLabel: '3 年真实总值',
          render: (m) => `${m.threeYearRealWan}万`,
          value: (m) => m.threeYearRealWan,
          deltaRender: (m, b) => fmtSigned(m.threeYearRealWan - b.threeYearRealWan, '万'),
          bestIdx: winners.threeYear,
          direction: 'high',
          bold: true,
        },
      ],
    },
  ];

  // Mobile A vs B pair resolution
  const entryA = rankedActive.find((r) => r.offer.id === pkIdA) || rankedActive[0];
  const entryB =
    rankedActive.find((r) => r.offer.id === pkIdB) || rankedActive[1] || rankedActive[0];

  return (
    <div className="compare-redesign">
      {/* 1. Velvet-Plum Multi-Offer Ranking Console */}
      <section className="cmp-velvet-console" aria-label="Offer 多方评比控制台">
        <div className="jvc-bg-layer" aria-hidden="true" />

        <div className="trk-vc-top">
          <div className="jvc-title-stack">
            <span className="jvc-eyebrow num">
              OFFER LAB · 2027{saveTip ? ` · ${saveTip}` : ''}
            </span>
            <h1>Offer 对比</h1>
          </div>

          <div className="trk-vc-actions">
            <button type="button" className="jvc-glass-btn" onClick={() => setRubricOpen(true)}>
              <HelpCircle size={12} />
              <span>评分标准</span>
            </button>

            <button type="button" className="jvc-glass-btn is-gold" onClick={addOffer}>
              <Plus size={13} />
              <span>添加</span>
            </button>

            <div className="trk-more-wrap" ref={moreMenuRef}>
              <button
                type="button"
                className={`trk-more-btn ${moreMenuOpen ? 'is-open' : ''}`}
                aria-label="更多对比选项"
                aria-expanded={moreMenuOpen}
                onClick={() => {
                  setMoreMenuOpen((v) => !v);
                  setImportSubOpen(false);
                }}
              >
                <MoreHorizontal size={16} />
              </button>

              {moreMenuOpen && (
                <div className="trk-more-popover cmp-more-popover" role="menu">
                  {trackedApplications.length > 0 && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="trk-more-item"
                        onClick={() => setImportSubOpen((v) => !v)}
                      >
                        <ClipboardCheck size={14} color="var(--accent)" />
                        <span>从我的投递导入</span>
                        <small className="num">{trackedApplications.length}</small>
                      </button>

                      {importSubOpen && (
                        <div className="cmp-import-sublist">
                          {trackedApplications.slice(0, 8).map((app) => (
                            <button
                              key={app.id}
                              type="button"
                              className="cmp-import-row"
                              onClick={() => handleImportFromTracker(app)}
                            >
                              <strong>{app.company_name}</strong>
                              <small>{app.city || '校招'}</small>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}

                  <button type="button" role="menuitem" className="trk-more-item" onClick={copyComparisonText}>
                    {copied ? (
                      <Check size={14} color="#216650" />
                    ) : (
                      <Copy size={14} color="var(--ink-secondary)" />
                    )}
                    <span>{copied ? '已复制对比结论' : '复制对比报告'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => {
                      setOffers(
                        normalizeActiveFlags(
                          DEMO_OFFERS.map((d) => ({ ...d, id: `${d.id}_${Date.now()}` }))
                        )
                      );
                      setMoreMenuOpen(false);
                    }}
                  >
                    <RotateCcw size={14} color="var(--ink-secondary)" />
                    <span>加载示例（华为/字节/国网）</span>
                  </button>

                  <div className="trk-more-divider" />

                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() =>
                      setOffers((prev) =>
                        prev.map((o) => ({ ...o, separate_bonus_tax: !allSeparateBonus }))
                      )
                    }
                  >
                    <span style={{ flex: 1 }}>全局：年终奖单独计税</span>
                    {allSeparateBonus && <Check size={13} color="var(--accent)" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Multi-Offer Live Ranking Strip (Click Any Item to Switch Baseline!) */}
        <div className="cmp-rank-panel">
          <div className="cmp-rank-head">
            <span>
              按「<strong>{PRESET_SHORT[preset]}</strong>」横向评比 {activeOffers.length} 家 Offer · 点击切换对比基准
            </span>
          </div>

          <div
            className="cmp-rank-grid"
            style={{
              gridTemplateColumns: `repeat(${Math.min(4, Math.max(2, rankedActive.length))}, minmax(0, 1fr))`,
            }}
          >
            {rankedActive.map((r, rankIdx) => {
              const isBase = baselineEntry?.offer.id === r.offer.id;
              const scoreDiff = baselineEntry ? r.score - baselineEntry.score : 0;
              return (
                <button
                  key={r.offer.id}
                  type="button"
                  className={`cmp-rank-tile ${isBase ? 'is-baseline' : ''}`}
                  onClick={() => setBaselineId(r.offer.id)}
                >
                  <div className="cmp-rank-tile-top">
                    <span className={`cmp-rank-num num ${rankIdx === 0 ? 'is-first' : ''}`}>
                      {rankIdx === 0 ? <Award size={11} /> : `#${rankIdx + 1}`}
                    </span>
                    <span className="cmp-rank-score num">{r.score}分</span>
                  </div>
                  <div className="cmp-rank-brand">
                    {r.offer.company_name.trim() && (
                      <CompanyLogo
                        name={r.offer.company_name.trim()}
                        ownership={r.offer.ownership}
                        size="xs"
                        variant="velvet"
                      />
                    )}
                    <strong className="cmp-rank-name">
                      {r.offer.company_name.trim() || `Offer ${r.idx + 1}`}
                    </strong>
                  </div>
                  <small className={`cmp-rank-tag num ${isBase ? 'is-base' : ''}`}>
                    {isBase ? '当前基准' : fmtSigned(scoreDiff, '分', 0)}
                  </small>
                </button>
              );
            })}
          </div>

          {/* 4-Preset Decision Weight Switcher */}
          <div className="cmp-preset-bar" role="group" aria-label="决策权重偏好">
            {(['balanced', 'money', 'wlb', 'growth'] as ComparePreset[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`cmp-preset-pill ${preset === p ? 'is-active' : ''}`}
                onClick={() => setPreset(p)}
              >
                {PRESET_SHORT[p]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {poolTip && <div className="trk-notice-banner">{poolTip}</div>}

      {/* 2. True 4-Page Equal-Width iOS Workspace Segmented Bar (Zero Stacked Card Wall Above Charts!) */}
      <div className="cmp-page-bar">
        <nav className="jobs-primary-seg cmp-page-seg" role="tablist" aria-label="Offer 对比分页">
          {(
            [
              { value: 'overview', label: '总览' },
              { value: 'radar', label: '雷达税负' },
              { value: 'matrix', label: '逐项对照' },
              { value: 'pool', label: `Offer池(${offers.length})` },
            ] as Array<{ value: StudioPage; label: string }>
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={pageTab === t.value}
              className={`jobs-seg-btn ${pageTab === t.value ? 'is-active' : ''}`}
              onClick={() => setPageTab(t.value)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="cmp-page-bar-right">
          {baselineEntry && pageTab !== 'pool' && (
            <button
              type="button"
              className="jobs-qpill"
              onClick={() => setEditingId(baselineEntry.offer.id)}
              title="直接微调当前基准 Offer 的薪资参数"
            >
              <SlidersHorizontal size={11} />
              <span>调参：{baselineEntry.offer.company_name || '基准'}</span>
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          PAGE 1: OVERVIEW (Baseline Deltas + Vertical Stacked Column Charts)
         ===================================================================== */}
      {pageTab === 'overview' && (
        <div className="cmp-panel-stack">
          {/* Baseline Delta Summary Cards */}
          {baselineEntry && (
            <section className="cmp-surface-card cmp-delta-card">
              <div className="cmp-card-sec-head" style={{ marginBottom: 10 }}>
                <h3>
                  以「{baselineEntry.offer.company_name || '基准'}」为参照的实时差值
                </h3>
                <small>点击顶部排行榜任意公司可随时切换参照基准</small>
              </div>
              <div className="cmp-delta-grid">
                {rankedActive.map((r) => {
                  const isBase = r.offer.id === baselineEntry.offer.id;
                  const payDelta = r.metrics.realAnnualValueWan - baselineEntry.metrics.realAnnualValueWan;
                  const savDelta = r.metrics.annualSavingsWan - baselineEntry.metrics.annualSavingsWan;
                  const hrDelta = r.metrics.hourlyWageYuan - baselineEntry.metrics.hourlyWageYuan;
                  return (
                    <div
                      key={r.offer.id}
                      className={`cmp-delta-tile ${isBase ? 'is-base' : ''}`}
                      onClick={() => setBaselineId(r.offer.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setBaselineId(r.offer.id);
                        }
                      }}
                    >
                      <div className="cmp-delta-tile-head">
                        <span className="cmp-delta-brand">
                          {r.offer.company_name.trim() ? (
                            <CompanyLogo
                              name={r.offer.company_name.trim()}
                              ownership={r.offer.ownership}
                              size="xs"
                            />
                          ) : (
                            <i className="cmp-series-dot" style={{ background: r.color }} />
                          )}
                          <strong>{r.offer.company_name || `Offer ${r.idx + 1}`}</strong>
                        </span>
                        <span className="num cmp-delta-score">{r.score}分</span>
                      </div>

                      <div className="cmp-delta-main num">
                        {isBase ? (
                          <strong style={{ color: 'var(--pay)' }}>
                            {r.metrics.realAnnualValueWan}万<small className="jcard-pay-unit">/年</small>
                          </strong>
                        ) : (
                          <strong className={payDelta >= 0 ? 'is-pos' : 'is-neg'}>
                            {fmtSigned(payDelta, '万/年')}
                          </strong>
                        )}
                        <small>{isBase ? '基准年入账' : `实际 ${r.metrics.realAnnualValueWan}万/年`}</small>
                      </div>

                      <div className="cmp-delta-sub num">
                        <span>
                          净存 {isBase ? `${r.metrics.annualSavingsWan}万` : fmtSigned(savDelta, '万')}
                        </span>
                        <span>
                          时薪 {isBase ? `${r.metrics.hourlyWageYuan}元` : fmtSigned(hrDelta, '元', 0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Side-by-Side Vertical Column Charts (Replaces Horizontal Progress Bars!) */}
          <div className="cmp-charts-2col">
            {/* Vertical Stacked Column Chart 1: Annual Real Value */}
            <section className="cmp-surface-card">
              <div className="cmp-card-sec-head">
                <h3>每年真实入账构成（竖向对比）</h3>
                <small>税后现金 + 双边公积金 + 福利折现</small>
              </div>

              <div className="cmp-vcol-stage">
                <div className="cmp-vcol-gridlines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="cmp-vcol-columns">
                  {activeOffers.map((o, i) => {
                    const m = activeMetrics[i];
                    const isBase = baselineEntry?.offer.id === o.id;
                    const totalPct = Math.max(8, (m.realAnnualValueWan / maxVColReal) * 100);
                    const cashShare = m.realAnnualValueWan > 0 ? (m.netCashWan / m.realAnnualValueWan) * 100 : 100;
                    const housShare = m.realAnnualValueWan > 0 ? (m.totalHousingWan / m.realAnnualValueWan) * 100 : 0;
                    const welfShare = Math.max(0, 100 - cashShare - housShare);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className={`cmp-vcol-col ${isBase ? 'is-base' : ''}`}
                        onClick={() => setBaselineId(o.id)}
                        title={`到手 ${m.netCashWan}万 + 公积金 ${m.totalHousingWan}万 + 福利 ${m.welfareAnnualWan}万`}
                      >
                        <span className="cmp-vcol-val num">{m.realAnnualValueWan}万</span>
                        <div className="cmp-vcol-track">
                          <div className="cmp-vcol-stack" style={{ height: `${totalPct}%` }}>
                            {welfShare > 0.5 && (
                              <div className="cmp-vseg-welfare" style={{ height: `${welfShare}%` }} />
                            )}
                            {housShare > 0.5 && (
                              <div className="cmp-vseg-housing" style={{ height: `${housShare}%` }} />
                            )}
                            <div className="cmp-vseg-cash" style={{ height: `${cashShare}%` }} />
                          </div>
                        </div>
                        <div className="cmp-vcol-brand">
                          {o.company_name.trim() && (
                            <CompanyLogo
                              name={o.company_name.trim()}
                              ownership={o.ownership}
                              size="xs"
                            />
                          )}
                          <strong className="cmp-vcol-label">
                            {o.company_name.trim() || `Offer ${i + 1}`}
                          </strong>
                        </div>
                        <small className="cmp-vcol-sub num">
                          {o.city} · 净存{m.annualSavingsWan}万
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cmp-legend-row">
                <span><i className="legend-dot cmp-vseg-cash" /> 税后到手现金</span>
                <span><i className="legend-dot cmp-vseg-housing" /> 双边免税公积金</span>
                <span><i className="legend-dot cmp-vseg-welfare" /> 福利折现</span>
              </div>
            </section>

            {/* Vertical Column Chart 2: 3-Year Real Economic Value */}
            <section className="cmp-surface-card">
              <div className="cmp-card-sec-head">
                <h3>3 年累计真实经济价值</h3>
                <small>摊薄签字费 + 保守股票折现（单位：万元）</small>
              </div>

              <div className="cmp-vcol-stage">
                <div className="cmp-vcol-gridlines" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="cmp-vcol-columns">
                  {activeOffers.map((o, i) => {
                    const m = activeMetrics[i];
                    const isWin = winners.threeYear === i;
                    const isBase = baselineEntry?.offer.id === o.id;
                    const totalPct = Math.max(10, (m.threeYearRealWan / maxVCol3Y) * 100);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className={`cmp-vcol-col ${isBase ? 'is-base' : ''}`}
                        onClick={() => setBaselineId(o.id)}
                      >
                        <span className={`cmp-vcol-val num ${isWin ? 'is-win' : ''}`}>
                          {m.threeYearRealWan}万
                        </span>
                        <div className="cmp-vcol-track">
                          <div
                            className={`cmp-vcol-solid ${isWin ? 'is-win' : ''}`}
                            style={{ height: `${totalPct}%` }}
                          />
                        </div>
                        <div className="cmp-vcol-brand">
                          {o.company_name.trim() && (
                            <CompanyLogo
                              name={o.company_name.trim()}
                              ownership={o.ownership}
                              size="xs"
                            />
                          )}
                          <strong className="cmp-vcol-label">
                            {o.company_name.trim() || `Offer ${i + 1}`}
                          </strong>
                        </div>
                        <small className="cmp-vcol-sub num">
                          时薪 {m.hourlyWageYuan}元/h
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cmp-legend-row">
                <span>
                  3 年预计最高可存：<strong className="num" style={{ color: 'var(--pay)' }}>
                    {Math.round((activeMetrics[winners.savings]?.annualSavingsWan ?? 0) * 3 * 10) / 10}万
                  </strong>（{activeOffers[winners.savings]?.company_name || ''}）
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* =====================================================================
          PAGE 2: RADAR + NET RETENTION DONUT RINGS (Replaces 4-Color Tax Bars!)
         ===================================================================== */}
      {pageTab === 'radar' && (
        <div className="cmp-panel-stack">
          <section className="cmp-surface-card">
            <div className="cmp-card-sec-head">
              <h3>五维综合雷达对比</h3>
              <small>点选或悬停企业名聚焦单条曲线</small>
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
                          key={activeOffers[offerIdx]?.id || offerIdx}
                          style={{ opacity: isDimmed ? 0.16 : 1, transition: 'opacity 0.2s ease' }}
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
              {activeOffers.map((o, i) => {
                const color = OFFER_SERIES_COLORS[i % OFFER_SERIES_COLORS.length];
                return (
                  <button
                    key={o.id}
                    type="button"
                    className={`compare-radar-legend-btn ${hoveredRadarIdx === i ? 'active' : ''}`}
                    onMouseEnter={() => setHoveredRadarIdx(i)}
                    onMouseLeave={() => setHoveredRadarIdx(null)}
                    onClick={() => setHoveredRadarIdx((prev) => (prev === i ? null : i))}
                  >
                    <i className="compare-radar-swatch" style={{ background: color }} />
                    {o.company_name.trim() && (
                      <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="xs" />
                    )}
                    <span>{o.company_name || `Offer ${i + 1}`}</span>
                    <small className="num">{activeScores[i]}分</small>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Net Retention Donut Rings (Replaces 4-Color Stacked Horizontal Tax Bars!) */}
          <section className="cmp-surface-card">
            <div className="cmp-card-sec-head">
              <h3>净留存率与税负账单</h3>
              <small>净留存率 = 扣生活费后年净存 ÷ 实际年入账（含双边公积金）</small>
            </div>

            <div className="cmp-donut-grid">
              {activeOffers.map((o, i) => {
                const m = activeMetrics[i];
                const totalFlow = Math.max(
                  1,
                  Math.max(0, m.annualSavingsWan) + m.livingAnnualWan + m.personalSocialWan + m.annualTaxWan
                );
                const saveFrac = Math.max(0, m.annualSavingsWan) / totalFlow;
                const livFrac = m.livingAnnualWan / totalFlow;
                const taxSocFrac = (m.personalSocialWan + m.annualTaxWan) / totalFlow;
                const retentionPct =
                  m.realAnnualValueWan > 0
                    ? Math.max(0, Math.round((m.annualSavingsWan / m.realAnnualValueWan) * 100))
                    : 0;
                const effTaxRate =
                  m.cashAnnualWan > 0 ? Math.round((m.annualTaxWan / m.cashAnnualWan) * 1000) / 10 : 0;

                const radius = 34;
                const circ = 2 * Math.PI * radius;
                const lenSave = saveFrac * circ;
                const lenLiv = livFrac * circ;
                const lenTaxSoc = taxSocFrac * circ;

                return (
                  <div key={o.id} className="cmp-donut-card">
                    <div className="cmp-donut-head">
                      <span className="cmp-donut-brand">
                        {o.company_name.trim() && (
                          <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="xs" />
                        )}
                        <strong>{o.company_name || `Offer ${i + 1}`}</strong>
                      </span>
                      <small>{o.city} · 有效税率 {effTaxRate}%</small>
                    </div>

                    <div className="cmp-donut-body">
                      <div className="cmp-donut-ring-wrap">
                        <svg viewBox="0 0 84 84" className="cmp-donut-svg" aria-hidden="true">
                          <circle cx="42" cy="42" r={radius} fill="none" stroke="#efeaf4" strokeWidth="7.5" />
                          <circle
                            cx="42"
                            cy="42"
                            r={radius}
                            fill="none"
                            stroke="#83358e"
                            strokeWidth="7.5"
                            strokeDasharray={`${lenSave} ${circ}`}
                            strokeDashoffset={0}
                            transform="rotate(-90 42 42)"
                          />
                          <circle
                            cx="42"
                            cy="42"
                            r={radius}
                            fill="none"
                            stroke="#cfa456"
                            strokeWidth="7.5"
                            strokeDasharray={`${lenLiv} ${circ}`}
                            strokeDashoffset={-lenSave}
                            transform="rotate(-90 42 42)"
                          />
                          <circle
                            cx="42"
                            cy="42"
                            r={radius}
                            fill="none"
                            stroke="#a59cb0"
                            strokeWidth="7.5"
                            strokeDasharray={`${lenTaxSoc} ${circ}`}
                            strokeDashoffset={-(lenSave + lenLiv)}
                            transform="rotate(-90 42 42)"
                          />
                        </svg>
                        <div className="cmp-donut-center">
                          <strong className="num">{retentionPct}%</strong>
                          <span>留存率</span>
                        </div>
                      </div>

                      <div className="cmp-receipt">
                        <div>
                          <span><i className="cmp-rc-dot is-plum" />年净存款</span>
                          <strong className="num" style={{ color: 'var(--accent)' }}>{m.annualSavingsWan}万</strong>
                        </div>
                        <div>
                          <span><i className="cmp-rc-dot is-gold" />租房生活</span>
                          <strong className="num">{m.livingAnnualWan}万</strong>
                        </div>
                        <div>
                          <span><i className="cmp-rc-dot is-slate" />个税 + 社保</span>
                          <strong className="num">{Math.round((m.annualTaxWan + m.personalSocialWan) * 10) / 10}万</strong>
                        </div>
                        <div className="cmp-receipt-sub">
                          <span className="num">个税 {m.annualTaxWan}万 · 社保 {m.personalSocialWan}万</span>
                          {m.bonusCashWan > 0 && m.usedSeparateBonusTax && m.bonusTaxSavedWan <= -0.05 && (
                            <button
                              type="button"
                              className="jobs-reset-link"
                              style={{ padding: 0, fontSize: 11 }}
                              onClick={() => updateOffer(o.id, { separate_bonus_tax: false })}
                            >
                              并入省{Math.abs(m.bonusTaxSavedWan)}万
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          PAGE 3: PURE NUMERAL COMPARISON (ZERO Progress Bars! Apple Style)
         ===================================================================== */}
      {pageTab === 'matrix' && (
        <div className="cmp-panel-stack">
          {/* Mobile Head-to-Head A vs B Pure Numeral Ledger (< 768px) */}
          {entryA && entryB && (
            <div className="cmp-ab-mobile">
              <div className="cmp-ab-selector">
                <div className="cmp-ab-pick">
                  {entryA.offer.company_name.trim() && (
                    <CompanyLogo
                      name={entryA.offer.company_name.trim()}
                      ownership={entryA.offer.ownership}
                      size="xs"
                    />
                  )}
                  <select
                    className="cmp-ab-select-native"
                    value={entryA.offer.id}
                    onChange={(e) => setPkIdA(e.target.value)}
                    aria-label="选择左侧对比 Offer"
                  >
                    {activeOffers.map((o, i) => (
                      <option key={o.id} value={o.id}>
                        {o.company_name.trim() || `Offer ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="cmp-ab-vs num">VS</span>
                <div className="cmp-ab-pick">
                  {entryB.offer.company_name.trim() && (
                    <CompanyLogo
                      name={entryB.offer.company_name.trim()}
                      ownership={entryB.offer.ownership}
                      size="xs"
                    />
                  )}
                  <select
                    className="cmp-ab-select-native"
                    value={entryB.offer.id}
                    onChange={(e) => setPkIdB(e.target.value)}
                    aria-label="选择右侧对比 Offer"
                  >
                    {activeOffers.map((o, i) => (
                      <option key={o.id} value={o.id}>
                        {o.company_name.trim() || `Offer ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {matrixGroups.map((grp) => (
                <section key={grp.groupTitle} className="cmp-ab-group">
                  <div className="cmp-ab-group-head">{grp.groupTitle}</div>
                  {grp.rows.map((row) => {
                    const mA = entryA.metrics;
                    const mB = entryB.metrics;
                    const diffPair =
                      entryA.idx !== entryB.idx && row.value && row.direction
                        ? row.value(mA) - row.value(mB)
                        : 0;
                    const winA =
                      Math.abs(diffPair) > 1e-6 &&
                      (row.direction === 'low' ? diffPair < 0 : diffPair > 0);
                    const winB =
                      Math.abs(diffPair) > 1e-6 &&
                      (row.direction === 'low' ? diffPair > 0 : diffPair < 0);
                    const deltaAB = row.deltaRender ? row.deltaRender(mA, mB) : '';
                    return (
                      <div key={row.label} className="cmp-ab-row">
                        <div className="cmp-ab-row-label">
                          <span>{row.shortLabel}</span>
                          {deltaAB && deltaAB !== '持平' && (
                            <em className="num">左较右 {deltaAB}</em>
                          )}
                        </div>
                        <div className="cmp-ab-pair">
                          <div className={`cmp-ab-cell num ${winA ? 'is-win' : ''} ${row.bold ? 'is-bold' : ''}`}>
                            {row.render(mA)}
                            {winA && <i className="cmp-win-star">★</i>}
                          </div>
                          <div className={`cmp-ab-cell num ${winB ? 'is-win' : ''} ${row.bold ? 'is-bold' : ''}`}>
                            {row.render(mB)}
                            {winB && <i className="cmp-win-star">★</i>}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          )}

          {/* Desktop Grouped Pure Numeral Matrix (>= 768px) with Value / Delta Toggle */}
          <section className="cmp-matrix-desktop cmp-surface-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="cmp-matrix-toolbar">
              <span>
                {matrixDeltaMode && baselineEntry
                  ? `差值模式 · 以「${baselineEntry.offer.company_name || '基准'}」为 0 基准`
                  : '纯净数值对照 · 胜出项已淡紫高亮（个税与水分越低越优）'}
              </span>
              <div className="cmp-mode-pills">
                <button
                  type="button"
                  className={!matrixDeltaMode ? 'is-active' : ''}
                  onClick={() => setMatrixDeltaMode(false)}
                >
                  具体数值
                </button>
                <button
                  type="button"
                  className={matrixDeltaMode ? 'is-active' : ''}
                  onClick={() => setMatrixDeltaMode(true)}
                >
                  相对基准差值
                </button>
              </div>
            </div>

            <div className="table-wrap" style={{ border: 0, borderRadius: 0 }}>
              <table className="data-table cmp-pure-table">
                <thead>
                  <tr>
                    <th style={{ width: 230 }}>财务对比维度</th>
                    {activeOffers.map((o, i) => {
                      const isBase = baselineEntry?.offer.id === o.id;
                      return (
                        <th key={o.id}>
                          <span className="cmp-th-brand">
                            {o.company_name.trim() && (
                              <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="xs" />
                            )}
                            <span>{o.company_name || `Offer ${i + 1}`}</span>
                            <small style={{ fontWeight: 500, color: 'var(--ink-muted)' }}>
                              {o.city}
                            </small>
                            {isBase && <em className="cmp-th-base">基准</em>}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {matrixGroups.map((grp) => (
                    <Fragment key={grp.groupTitle}>
                      <tr className="cmp-table-sec-row">
                        <td colSpan={activeOffers.length + 1}>{grp.groupTitle}</td>
                      </tr>
                      {grp.rows.map((row) => (
                        <tr key={row.label}>
                          <td style={{ fontWeight: row.bold ? 700 : 500, color: 'var(--ink-secondary)' }}>
                            {row.label}
                          </td>
                          {activeMetrics.map((m, i) => {
                            const isWin = row.bestIdx === i;
                            const isBase = baselineEntry?.offer.id === activeOffers[i].id;
                            const text =
                              matrixDeltaMode && baselineEntry && !isBase && row.deltaRender
                                ? row.deltaRender(m, baselineEntry.metrics)
                                : row.render(m);
                            return (
                              <td
                                key={activeOffers[i].id}
                                className={`num ${isWin ? 'cmp-td-win' : ''} ${row.bold ? 'cmp-td-bold' : ''} ${matrixDeltaMode && isBase ? 'cmp-td-base' : ''}`}
                              >
                                {text} {isWin && '★'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* =====================================================================
          PAGE 4: OFFER POOL (Manage up to 16 Offers, Pick 2-4 Active for PK)
         ===================================================================== */}
      {pageTab === 'pool' && (
        <div className="cmp-panel-stack">
          <div className="cmp-pool-bar">
            <span>
              已保存 <strong className="num">{offers.length}</strong> 个备选 Offer · 当前已选{' '}
              <strong className="num" style={{ color: 'var(--accent)' }}>
                {activeOffers.length}/4
              </strong>{' '}
              个参与对比
            </span>
            <button type="button" className="jcard-btn-plum" onClick={addOffer}>
              <Plus size={12} /> 新增备选 Offer
            </button>
          </div>

          <section className="cmp-summary-grid" aria-label="备选 Offer 池">
            {offers.map((o, poolIdx) => {
              const m = metricsById.get(o.id) || computeOfferMetrics(o);
              const activeRankIdx = rankedActive.findIndex((r) => r.offer.id === o.id);
              const isActive = activeRankIdx >= 0;
              const rankEntry = isActive ? rankedActive[activeRankIdx] : null;
              const isBest = activeRankIdx === 0;

              const bench = benchCache[o.company_name.trim()];
              const degStats =
                bench?.summary.offer_stats_by_degree?.[o.degree] ||
                bench?.summary.overall_offer_stats;
              const hasBench = Boolean(degStats && degStats.count > 0 && degStats.median != null);

              let benchNote = '';
              let benchTone: 'plum' | 'gold' | 'warn' = 'gold';
              if (hasBench && degStats) {
                if (degStats.p75 != null && m.cashAnnualWan >= degStats.p75) {
                  benchNote = `高于往届 P75（常规 ${degStats.p25}–${degStats.p75}万）`;
                  benchTone = 'plum';
                } else if (degStats.p25 != null && m.cashAnnualWan < degStats.p25) {
                  benchNote = `低于往届 P25（常规 ${degStats.p25}–${degStats.p75}万）`;
                  benchTone = 'warn';
                } else {
                  benchNote = `符合往届区间（中位 ${degStats.median}万/年）`;
                  benchTone = 'gold';
                }
              }

              return (
                <article
                  key={o.id}
                  className={`cmp-card ${isBest ? 'is-best' : ''} ${!isActive ? 'is-benched' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setEditingId(o.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setEditingId(o.id);
                    }
                  }}
                >
                  <div className="cmp-card-top">
                    <div className="tcard-company-col">
                      {o.company_name.trim() ? (
                        <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="sm" />
                      ) : (
                        <span className="oed-num-badge num">#{poolIdx + 1}</span>
                      )}
                      <div className="tcard-company-text">
                        <h3 className="jcard-name">
                          {o.company_name.trim() || `Offer ${poolIdx + 1}`}
                        </h3>
                        <div className="jcard-subchain">
                          <span>{[o.city || '未设城市', o.role || '校招', `${o.monthly_k}k×${o.months}薪`].join(' · ')}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`cmp-pool-toggle ${isActive ? 'is-on' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleOfferActive(o.id);
                      }}
                    >
                      {isActive ? (
                        <>
                          <Check size={11} /> 参比 · {rankEntry?.score}分
                        </>
                      ) : (
                        '加入对比'
                      )}
                    </button>
                  </div>

                  <div className="cmp-card-hero-pay">
                    <div>
                      <strong className="num">
                        {m.realAnnualValueWan}万<small className="jcard-pay-unit">/年</small>
                      </strong>
                      <span>实际年入账（到手+公积金+福利）</span>
                    </div>
                    {m.waterRatioPct >= 15 ? (
                      <span className="cmp-water-chip num">
                        <AlertTriangle size={10} /> 水分 {m.waterRatioPct}%
                      </span>
                    ) : (
                      <span className="cmp-cash-chip num">税前 {m.cashAnnualWan}万</span>
                    )}
                  </div>

                  <div className="cmp-mini-kpis">
                    <div>
                      <span>年净存款</span>
                      <strong className="num">{m.annualSavingsWan}万</strong>
                    </div>
                    <div>
                      <span>税后时薪</span>
                      <strong className="num">{m.hourlyWageYuan}元/h</strong>
                    </div>
                    <div>
                      <span>3年总值</span>
                      <strong className="num">{m.threeYearRealWan}万</strong>
                    </div>
                  </div>

                  {hasBench && benchNote && (
                    <div className={`cmp-bench-line is-${benchTone}`}>
                      <Sparkles size={11} style={{ flexShrink: 0 }} />
                      <span className="num">{benchNote}</span>
                    </div>
                  )}

                  <div className="cmp-card-foot" onClick={(e) => e.stopPropagation()}>
                    {o.company_name.trim() ? (
                      <button
                        type="button"
                        className="cmp-archive-link"
                        onClick={() => onSelectEmployer(o.company_name.trim())}
                      >
                        <Building2 size={12} /> 企业档案 ↗
                      </button>
                    ) : (
                      <span className="cmp-archive-muted">点击完善 Offer</span>
                    )}

                    <button
                      type="button"
                      className="jcard-btn-ghost"
                      onClick={() => setEditingId(o.id)}
                    >
                      <SlidersHorizontal size={12} /> 调参
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        </div>
      )}

      <p className="cmp-footnote">
        测算说明：个税按中国现行综合所得累进税率及「全年一次性奖金单独计税」月度税率表估算，起征点 6 万/年，社保按各城市最新社平基数上限自动封顶；专项附加扣除默认计 0 元，可在各 Offer「调参」中按个人实际情况自由填写。
      </p>

      {/* Parameter Editor Drawer */}
      <OfferEditDrawer
        offer={editingOffer}
        offerIndex={editingIdx}
        canRemove={offers.length > 2}
        benchmark={editingOffer ? benchCache[editingOffer.company_name.trim()] : null}
        onChange={(patch) => {
          if (editingOffer) updateOffer(editingOffer.id, patch);
        }}
        onApplyTaxDeductionAll={(val) => {
          const clean = Math.max(0, Number(val) || 0);
          setOffers((prev) => prev.map((o) => ({ ...o, monthly_tax_deduction_yuan: clean })));
        }}
        onOpenRubric={() => {
          setEditingId(null);
          setRubricOpen(true);
        }}
        onRemove={() => {
          if (editingOffer) removeOffer(editingOffer.id);
        }}
        onSelectEmployer={onSelectEmployer}
        onClose={() => setEditingId(null)}
      />

      {/* Transparent 100-Point Scoring Rubric & Live Breakdown */}
      <ScoreRubricSheet
        open={rubricOpen}
        preset={preset}
        offers={activeOffers}
        breakdowns={activeBreakdowns}
        onChangePreset={setPreset}
        onClose={() => setRubricOpen(false)}
      />
    </div>
  );
}
