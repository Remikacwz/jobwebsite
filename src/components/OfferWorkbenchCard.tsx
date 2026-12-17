import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react';
import type { CompareOfferItem } from '../api/client';
import { computeOfferMetrics, suggestCityLiving } from '../utils/offerCalc';

type WorkbenchMode = 'calc' | 'pk';

interface QuickOfferConfig {
  label: string;
  totalWan: number;
  waterPct: number;
  city: string;
  weeklyHours: number;
  housingPct: number;
  welfareMonthly: number;
}

const QUICK_CITIES = ['北京', '上海', '深圳', '杭州', '南京', '武汉', '成都', '西安'];
const WATER_OPTIONS = [0, 8, 14, 22];
const HOUR_OPTIONS = [
  { label: '42h 965', value: 42 },
  { label: '48h 常规', value: 48 },
  { label: '54h 995', value: 54 },
  { label: '60h 大小周', value: 60 },
];
const HOUSING_OPTIONS = [5, 8, 12];

const CALC_PRESETS: Array<{ id: string; tag: string; cfg: QuickOfferConfig }> = [
  {
    id: 'internet',
    tag: '互联网 48w',
    cfg: {
      label: '互联网研发',
      totalWan: 48,
      waterPct: 14,
      city: '北京',
      weeklyHours: 54,
      housingPct: 12,
      welfareMonthly: 500,
    },
  },
  {
    id: 'hardtech',
    tag: '硬科技 38w',
    cfg: {
      label: '芯片硬科技',
      totalWan: 38,
      waterPct: 8,
      city: '上海',
      weeklyHours: 48,
      housingPct: 12,
      welfareMonthly: 600,
    },
  },
  {
    id: 'soe',
    tag: '央国企 25w',
    cfg: {
      label: '电网/院所',
      totalWan: 25,
      waterPct: 0,
      city: '杭州',
      weeklyHours: 42,
      housingPct: 12,
      welfareMonthly: 1800,
    },
  },
  {
    id: 'finance',
    tag: '金融 28w',
    cfg: {
      label: '总行/券商',
      totalWan: 28,
      waterPct: 8,
      city: '南京',
      weeklyHours: 48,
      housingPct: 12,
      welfareMonthly: 1200,
    },
  },
];

const PK_PRESETS: Array<{
  id: string;
  label: string;
  a: QuickOfferConfig;
  b: QuickOfferConfig;
}> = [
  {
    id: 'bigtech_vs_grid',
    label: '大厂 48w vs 电网 26w',
    a: {
      label: '北京大厂研发',
      totalWan: 48,
      waterPct: 14,
      city: '北京',
      weeklyHours: 56,
      housingPct: 12,
      welfareMonthly: 500,
    },
    b: {
      label: '杭州电网/院所',
      totalWan: 26,
      waterPct: 0,
      city: '杭州',
      weeklyHours: 42,
      housingPct: 12,
      welfareMonthly: 1800,
    },
  },
  {
    id: 'chip_vs_inst',
    label: '上海芯片 40w vs 武汉院所 27w',
    a: {
      label: '上海芯片设计',
      totalWan: 40,
      waterPct: 8,
      city: '上海',
      weeklyHours: 50,
      housingPct: 12,
      welfareMonthly: 600,
    },
    b: {
      label: '武汉重点院所',
      totalWan: 27,
      waterPct: 0,
      city: '武汉',
      weeklyHours: 42,
      housingPct: 12,
      welfareMonthly: 1600,
    },
  },
  {
    id: 'bj_vs_hz',
    label: '北京算法 54w vs 杭州大厂 42w',
    a: {
      label: '北京大模型算法',
      totalWan: 54,
      waterPct: 16,
      city: '北京',
      weeklyHours: 58,
      housingPct: 12,
      welfareMonthly: 600,
    },
    b: {
      label: '杭州核心业务线',
      totalWan: 42,
      waterPct: 10,
      city: '杭州',
      weeklyHours: 50,
      housingPct: 12,
      welfareMonthly: 600,
    },
  },
];

function toCompareItem(id: string, cfg: QuickOfferConfig): CompareOfferItem {
  const cashWan = cfg.totalWan * (1 - cfg.waterPct / 100);
  const waterWan = Math.max(0, cfg.totalWan - cashWan);
  const months = 15;
  const monthlyK = (cashWan * 10) / months;
  const signOn = +(waterWan * 0.4).toFixed(2);
  const stockTotal = +(waterWan * 0.6 * 4).toFixed(2);
  const baseLiving = suggestCityLiving(cfg.city);
  const effectiveLiving = Math.max(2400, baseLiving - Math.round(cfg.welfareMonthly * 0.45));

  return {
    id,
    company_name: cfg.label,
    role: '校招岗位',
    city: cfg.city,
    degree: '硕士',
    ownership: cfg.welfareMonthly >= 1400 ? '央国企' : '民企',
    monthly_k: monthlyK,
    months,
    extra_bonus_wan: 0,
    monthly_allowance_yuan: 0,
    housing_rate_pct: cfg.housingPct,
    housing_base_ratio: 1,
    welfare_monthly_yuan: cfg.welfareMonthly,
    sign_on_wan: signOn,
    stock_total_wan: stockTotal,
    stock_years: 4,
    stock_discount_pct: 70,
    weekly_hours: cfg.weeklyHours,
    monthly_living_yuan: effectiveLiving,
    separate_bonus_tax: true,
    housing_rent_deduction: true,
    score_wlb: 3,
    score_growth: 4,
    score_stability: 3,
    score_city: 4,
    note: '',
  };
}

export function OfferWorkbenchCard({ onOpenCompare }: { onOpenCompare: () => void }) {
  const [mode, setMode] = useState<WorkbenchMode>('calc');
  const [activePresetId, setActivePresetId] = useState('internet');
  const [calcCfg, setCalcCfg] = useState<QuickOfferConfig>(CALC_PRESETS[0].cfg);
  const [advOpen, setAdvOpen] = useState(false);

  const [pkPresetId, setPkPresetId] = useState('bigtech_vs_grid');
  const [offerA, setOfferA] = useState<QuickOfferConfig>(PK_PRESETS[0].a);
  const [offerB, setOfferB] = useState<QuickOfferConfig>(PK_PRESETS[0].b);

  const calcMetrics = useMemo(() => computeOfferMetrics(toCompareItem('calc', calcCfg)), [calcCfg]);
  const metricsA = useMemo(() => computeOfferMetrics(toCompareItem('pk_a', offerA)), [offerA]);
  const metricsB = useMemo(() => computeOfferMetrics(toCompareItem('pk_b', offerB)), [offerB]);

  const waterStrippedWan = Math.max(0, +(calcCfg.totalWan - calcMetrics.cashAnnualWan).toFixed(1));
  const taxAndSocialWan = +(calcMetrics.annualTaxWan + calcMetrics.personalSocialWan).toFixed(1);
  const barMax = Math.max(10, calcMetrics.headlinePackageWan);

  const diffHeadline = +(metricsA.headlinePackageWan - metricsB.headlinePackageWan).toFixed(1);
  const diffSavings = +(metricsA.annualSavingsWan - metricsB.annualSavingsWan).toFixed(1);
  const diffHourly = Math.round(metricsA.hourlyWageYuan - metricsB.hourlyWageYuan);
  const savingsWinner =
    Math.abs(diffSavings) < 0.3 ? '平手' : diffSavings > 0 ? offerA.label : offerB.label;
  const hourlyWinner =
    Math.abs(diffHourly) <= 2 ? '相近' : diffHourly > 0 ? offerA.label : offerB.label;

  return (
    <section
      className="bento-section owb-ceramic-section"
      data-reveal
      aria-label="Offer 真实账本速算与双 Offer 同屏对比"
    >
      {/* Unified Editorial Hairline Header */}
      <div className="ed-feed-header" style={{ marginBottom: 20 }}>
        <div>
          <div className="chapter-eyebrow" style={{ marginBottom: 6 }}>
            03 · REAL COMPENSATION ENGINE &amp; DUAL PK
          </div>
          <h2 className="bento-title">算清每一份 Offer 的真实账本</h2>
        </div>

        <div className="ed-feed-nav-bar">
          <div className="ed-underline-tabs" role="tablist" aria-label="切换测算模式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'calc'}
              className={`ed-tab-item ${mode === 'calc' ? 'active' : ''}`}
              onClick={() => setMode('calc')}
            >
              单 Offer 速算
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'pk'}
              className={`ed-tab-item ${mode === 'pk' ? 'active' : ''}`}
              onClick={() => setMode('pk')}
            >
              双 Offer 同屏 PK
            </button>
          </div>

          <button type="button" className="ed-all-link" onClick={onOpenCompare}>
            <span>完整对比器</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* MODE A: Minimalist Instrument + Collapsible Advanced Params + Ceramic Gold Ledger */}
      {mode === 'calc' ? (
        <div key="mode_calc" className="owb-planA-grid live-swap-fade">
          {/* Left Minimalist Control Instrument */}
          <div className="owb-planA-controls">
            {/* 1. 4 Scenario Presets */}
            <div className="owb-mini-presets">
              {CALC_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`owb-mini-preset ${activePresetId === p.id ? 'active' : ''}`}
                  onClick={() => {
                    setActivePresetId(p.id);
                    setCalcCfg(p.cfg);
                  }}
                >
                  {p.tag}
                </button>
              ))}
            </div>

            {/* 2. Tactile Headline Package Slider */}
            <div className="owb-field">
              <div className="owb-field-top">
                <span className="owb-field-label">HR 口径名义总包</span>
                <strong className="owb-big-slider-val num">
                  {calcCfg.totalWan} <small>万/年</small>
                </strong>
              </div>
              <input
                type="range"
                className="owb-slider"
                min={12}
                max={85}
                step={1}
                value={calcCfg.totalWan}
                aria-label="调整 HR 口径名义总包"
                onChange={(e) => {
                  setActivePresetId('custom');
                  setCalcCfg((prev) => ({ ...prev, totalWan: Number(e.target.value) }));
                }}
              />
              <div className="owb-slider-scale num">
                <span>12万</span>
                <span>30万</span>
                <span>50万</span>
                <span>70万</span>
                <span>85万</span>
              </div>
            </div>

            {/* 3. Compact City Selector */}
            <div className="owb-field">
              <div className="owb-field-top">
                <span className="owb-field-label">工作城市</span>
                <span className="owb-field-sub num">
                  租房与生活基准 ¥{suggestCityLiving(calcCfg.city).toLocaleString()}/月
                </span>
              </div>
              <div className="owb-city-row">
                {QUICK_CITIES.map((city) => (
                  <button
                    key={city}
                    type="button"
                    className={`owb-city-pill ${calcCfg.city === city ? 'active' : ''}`}
                    onClick={() => {
                      setActivePresetId('custom');
                      setCalcCfg((prev) => ({ ...prev, city }));
                    }}
                  >
                    {city}
                  </button>
                ))}
              </div>
            </div>

            {/* Collapsible Hairline Advanced Parameters Drawer */}
            <div className="owb-adv-drawer">
              <button
                type="button"
                className="owb-adv-trigger"
                aria-expanded={advOpen}
                onClick={() => setAdvOpen((v) => !v)}
              >
                <span className="owb-adv-summary">
                  <SlidersHorizontal size={12} color="var(--accent)" />
                  <span>高级参数</span>
                  <small className="num">
                    水分 {calcCfg.waterPct}% · {calcCfg.weeklyHours}h/周 · 公积金 {calcCfg.housingPct}%
                  </small>
                </span>
                {advOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {advOpen && (
                <div className="owb-adv-body live-swap-fade">
                  <div className="owb-adv-item">
                    <span className="owb-adv-label">签字费 / 股票水分</span>
                    <div className="owb-chip-strip">
                      {WATER_OPTIONS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className={`owb-opt-chip num ${calcCfg.waterPct === pct ? 'active' : ''}`}
                          onClick={() => {
                            setActivePresetId('custom');
                            setCalcCfg((prev) => ({ ...prev, waterPct: pct }));
                          }}
                        >
                          {pct === 0 ? '0% 纯现金' : `${pct}%`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="owb-adv-item">
                    <span className="owb-adv-label">实际周工时</span>
                    <div className="owb-chip-strip">
                      {HOUR_OPTIONS.map((h) => (
                        <button
                          key={h.value}
                          type="button"
                          className={`owb-opt-chip ${calcCfg.weeklyHours === h.value ? 'active' : ''}`}
                          onClick={() => {
                            setActivePresetId('custom');
                            setCalcCfg((prev) => ({ ...prev, weeklyHours: h.value }));
                          }}
                        >
                          {h.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="owb-adv-item">
                    <span className="owb-adv-label">单边公积金</span>
                    <div className="owb-chip-strip">
                      {HOUSING_OPTIONS.map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          className={`owb-opt-chip num ${calcCfg.housingPct === rate ? 'active' : ''}`}
                          onClick={() => {
                            setActivePresetId('custom');
                            setCalcCfg((prev) => ({ ...prev, housingPct: rate }));
                          }}
                        >
                          {rate}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Ceramic-Gold Light Precision Ledger (Breathes cleanly against dark 3D Map above!) */}
          <div className="owb-porcelain-ledger">
            <div className="owb-porcelain-top">
              <span className="owb-porcelain-kicker">
                REAL NET LEDGER · {calcCfg.city}实时精算
              </span>
              <span className="owb-porcelain-sub num">
                3 年真实累计 {calcMetrics.threeYearRealWan.toFixed(1)} 万
              </span>
            </div>

            <div className="owb-porcelain-hero">
              <div>
                <span className="owb-porcelain-hero-label">
                  扣个税社保与当地房租 · 预计年净存款
                </span>
                <div className="owb-porcelain-hero-num num">
                  <strong>{calcMetrics.annualSavingsWan.toFixed(1)}</strong>
                  <span>万/年</span>
                </div>
              </div>
              <div className="owb-porcelain-hourly">
                <span>真实税后时薪</span>
                <strong className="num">¥{calcMetrics.hourlyWageYuan}/h</strong>
              </div>
            </div>

            {/* Clean 4-Stage Ceramic Plum-Gold Waterfall */}
            <div className="owb-porcelain-wf">
              {[
                {
                  label: 'HR 名义总包',
                  note: waterStrippedWan > 0 ? `剥离水分 -${waterStrippedWan}万` : '全额现金口径',
                  val: `${calcMetrics.headlinePackageWan.toFixed(1)} 万`,
                  pct: 100,
                  tone: 'slate',
                },
                {
                  label: '统一首年税前现金',
                  note: '对齐往届实证口径',
                  val: `${calcMetrics.cashAnnualWan.toFixed(1)} 万`,
                  pct: Math.max(12, (calcMetrics.cashAnnualWan / barMax) * 100),
                  tone: 'plum',
                },
                {
                  label: '税后现金 + 双边公积金',
                  note: `税险 -${taxAndSocialWan}万 / 公积金 +${calcMetrics.totalHousingWan.toFixed(1)}万`,
                  val: `${calcMetrics.realAnnualValueWan.toFixed(1)} 万`,
                  pct: Math.max(12, (calcMetrics.realAnnualValueWan / barMax) * 100),
                  tone: 'mix',
                },
                {
                  label: `扣${calcCfg.city}租房生活 · 年净存`,
                  note: `年生活 -${calcMetrics.livingAnnualWan.toFixed(1)}万`,
                  val: `${calcMetrics.annualSavingsWan.toFixed(1)} 万`,
                  pct: Math.max(8, (Math.max(0, calcMetrics.annualSavingsWan) / barMax) * 100),
                  tone: 'gold',
                },
              ].map((row) => (
                <div key={row.label} className="owb-pwf-row">
                  <div className="owb-pwf-meta">
                    <span>{row.label}</span>
                    <small className="num">{row.note}</small>
                    <strong className="num">{row.val}</strong>
                  </div>
                  <div className="owb-pwf-track">
                    <div
                      className={`owb-pwf-fill tone-${row.tone}`}
                      style={{ width: `${Math.min(100, row.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="owb-porcelain-foot">
              <span>支持 4 份 Offer 五维雷达打分与本地留存</span>
              <button type="button" className="owb-porcelain-cta" onClick={onOpenCompare}>
                进入完整对比器 <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* MODE B: Ceramic Porcelain Dual Offer PK */
        <div key="mode_pk" className="owb-pk-wrap live-swap-fade">
          <div className="owb-mini-presets" style={{ marginBottom: 14 }}>
            {PK_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`owb-mini-preset ${pkPresetId === p.id ? 'active' : ''}`}
                onClick={() => {
                  setPkPresetId(p.id);
                  setOfferA(p.a);
                  setOfferB(p.b);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="owb-pk-cards">
            {[
              {
                key: 'A' as const,
                badge: 'OFFER A',
                tone: 'plum',
                cfg: offerA,
                metrics: metricsA,
                setCfg: setOfferA,
              },
              {
                key: 'B' as const,
                badge: 'OFFER B',
                tone: 'gold',
                cfg: offerB,
                metrics: metricsB,
                setCfg: setOfferB,
              },
            ].map((side) => (
              <div key={side.key} className={`owb-pk-card is-${side.tone}`}>
                <div className="owb-pk-card-head">
                  <div>
                    <span className={`owb-pk-badge is-${side.tone}`}>{side.badge}</span>
                    <strong className="owb-pk-name">{side.cfg.label}</strong>
                  </div>
                  <div className="owb-pk-headline num">
                    <strong>{side.cfg.totalWan}</strong>
                    <span>万名义</span>
                  </div>
                </div>

                <input
                  type="range"
                  className={`owb-slider ${side.tone === 'gold' ? 'is-gold' : ''}`}
                  min={15}
                  max={80}
                  step={1}
                  value={side.cfg.totalWan}
                  aria-label={`调整 ${side.cfg.label} 名义总包`}
                  onChange={(e) => {
                    setPkPresetId('custom');
                    const val = Number(e.target.value);
                    side.setCfg((prev) => ({ ...prev, totalWan: val }));
                  }}
                />

                <div className="owb-pk-controls">
                  <div className="owb-pk-ctrl-group">
                    <span>城市</span>
                    <select
                      className="owb-pk-select"
                      value={side.cfg.city}
                      aria-label={`${side.cfg.label} 城市`}
                      onChange={(e) => {
                        setPkPresetId('custom');
                        const city = e.target.value;
                        side.setCfg((prev) => ({ ...prev, city }));
                      }}
                    >
                      {QUICK_CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="owb-pk-ctrl-group">
                    <span>周工时</span>
                    <select
                      className="owb-pk-select num"
                      value={side.cfg.weeklyHours}
                      aria-label={`${side.cfg.label} 周工时`}
                      onChange={(e) => {
                        setPkPresetId('custom');
                        const weeklyHours = Number(e.target.value);
                        side.setCfg((prev) => ({ ...prev, weeklyHours }));
                      }}
                    >
                      {[42, 46, 48, 50, 54, 56, 58, 60, 66].map((h) => (
                        <option key={h} value={h}>
                          {h}h/周
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="owb-pk-ctrl-group">
                    <span>水分</span>
                    <select
                      className="owb-pk-select num"
                      value={side.cfg.waterPct}
                      aria-label={`${side.cfg.label} 水分占比`}
                      onChange={(e) => {
                        setPkPresetId('custom');
                        const waterPct = Number(e.target.value);
                        side.setCfg((prev) => ({ ...prev, waterPct }));
                      }}
                    >
                      {[0, 6, 8, 10, 14, 16, 22].map((w) => (
                        <option key={w} value={w}>
                          {w}%
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="owb-pk-metrics">
                  <div>
                    <span>税前现金</span>
                    <strong className="num">{side.metrics.cashAnnualWan.toFixed(1)}万</strong>
                  </div>
                  <div>
                    <span>扣租年净存</span>
                    <strong className="num is-accent">
                      {side.metrics.annualSavingsWan.toFixed(1)}万
                    </strong>
                  </div>
                  <div>
                    <span>税后时薪</span>
                    <strong className="num">¥{side.metrics.hourlyWageYuan}/h</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Crisp Porcelain-Gold PK Verdict Strip */}
          <div className="owb-pk-porcelain-verdict">
            <div className="owb-pk-verdict-top">
              <div>
                <span className="owb-porcelain-kicker">LIVE PK VERDICT · 真实差距拆解</span>
                <div className="owb-pk-porcelain-summary">
                  名义总包差{' '}
                  <strong className="num">
                    {diffHeadline >= 0 ? `+${diffHeadline}` : diffHeadline} 万
                  </strong>
                  ，扣除税险与{offerA.city}/{offerB.city}生活成本后，年净存实差{' '}
                  <strong className="num" style={{ color: 'var(--pay)' }}>
                    {diffSavings >= 0 ? `+${diffSavings}` : diffSavings} 万
                  </strong>
                  （净存胜出：{savingsWinner} · 时薪胜出：{hourlyWinner}）
                </div>
              </div>
              <button type="button" className="owb-porcelain-cta" onClick={onOpenCompare}>
                深度 4 Offer 对比 <ArrowRight size={13} />
              </button>
            </div>

            <div className="owb-pk-bars is-light">
              {[
                {
                  label: '税后 + 双边公积金',
                  a: metricsA.realAnnualValueWan,
                  b: metricsB.realAnnualValueWan,
                  fmt: (v: number) => `${v.toFixed(1)}万`,
                },
                {
                  label: '扣房租 · 年净存款',
                  a: Math.max(0, metricsA.annualSavingsWan),
                  b: Math.max(0, metricsB.annualSavingsWan),
                  fmt: (v: number) => `${v.toFixed(1)}万`,
                },
                {
                  label: '折算工时 · 真实时薪',
                  a: metricsA.hourlyWageYuan,
                  b: metricsB.hourlyWageYuan,
                  fmt: (v: number) => `¥${Math.round(v)}/h`,
                },
              ].map((m) => {
                const maxVal = Math.max(1, m.a, m.b);
                return (
                  <div key={m.label} className="owb-pk-bar-item">
                    <div className="owb-pk-bar-head is-light">
                      <span>{m.label}</span>
                      <span className="num">
                        <b style={{ color: 'var(--brand-ink)' }}>{m.fmt(m.a)}</b> vs{' '}
                        <b style={{ color: 'var(--pay)' }}>{m.fmt(m.b)}</b>
                      </span>
                    </div>
                    <div className="owb-pk-dual-track is-light">
                      <div
                        className="owb-pk-fill-a"
                        style={{ width: `${(m.a / maxVal) * 100}%` }}
                      />
                    </div>
                    <div className="owb-pk-dual-track is-light">
                      <div
                        className="owb-pk-fill-b"
                        style={{ width: `${(m.b / maxVal) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
