import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  api,
  type CompareOfferItem,
  type EmployerDetailResponse,
  type EmployerSuggestItem,
} from '../api/client';
import {
  CITY_LIVING_PRESETS,
  computeOfferMetrics,
  SUBJECTIVE_SCORE_GUIDE,
  WORK_HOURS_PRESETS,
} from '../utils/offerCalc';
import { CompanyLogo } from './CompanyMonogram';

const HOUSING_RATES = [12, 10, 8, 7, 5, 0];
const DEGREES: Array<CompareOfferItem['degree']> = ['本科', '硕士', '博士', '专科'];

export function OfferEditDrawer({
  offer,
  offerIndex,
  canRemove,
  benchmark,
  onChange,
  onApplyTaxDeductionAll,
  onOpenRubric,
  onRemove,
  onSelectEmployer,
  onClose,
}: {
  offer: CompareOfferItem | null;
  offerIndex: number;
  canRemove: boolean;
  benchmark?: EmployerDetailResponse | null;
  onChange: (patch: Partial<CompareOfferItem>) => void;
  onApplyTaxDeductionAll?: (yuanPerMonth: number) => void;
  onOpenRubric?: () => void;
  onRemove: () => void;
  onSelectEmployer: (name: string) => void;
  onClose: () => void;
}) {
  const [suggestList, setSuggestList] = useState<EmployerSuggestItem[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [advOpen, setAdvOpen] = useState(false);

  useEffect(() => {
    setSuggestList([]);
    setSuggestOpen(false);
    setAdvOpen(false);
  }, [offer?.id]);

  useEffect(() => {
    if (!offer) return;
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
  }, [offer, onClose]);

  if (!offer) return null;

  const m = computeOfferMetrics(offer);
  const degStats =
    benchmark?.summary.offer_stats_by_degree?.[offer.degree] ||
    benchmark?.summary.overall_offer_stats;
  const hasBench = Boolean(degStats && degStats.count > 0 && degStats.median != null);

  let benchLabel = '';
  let benchTone: 'plum' | 'gold' | 'warn' = 'gold';
  if (hasBench && degStats) {
    if (degStats.p75 != null && m.cashAnnualWan >= degStats.p75) {
      benchLabel = '高于往届 P75（偏高 / SP+）';
      benchTone = 'plum';
    } else if (degStats.p25 != null && m.cashAnnualWan < degStats.p25) {
      benchLabel = '低于往届 P25（建议谈薪）';
      benchTone = 'warn';
    } else {
      benchLabel = '符合往届常规区间';
      benchTone = 'gold';
    }
  }

  function fetchSuggest(q: string) {
    if (!q.trim()) {
      setSuggestList([]);
      setSuggestOpen(false);
      return;
    }
    setSuggestOpen(true);
    api
      .employersSuggest(q.trim(), 6)
      .then((res) => setSuggestList(res.items))
      .catch(() => {});
  }

  return (
    <div
      className="jfs-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`调整 ${offer.company_name || `Offer ${offerIndex + 1}`} 参数`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="jfs-sheet oed-sheet">
        <div className="jfs-handle" aria-hidden="true" />

        {/* Drawer Header */}
        <div className="jfs-header">
          <div className="oed-head-lead">
            {offer.company_name.trim() ? (
              <CompanyLogo name={offer.company_name.trim()} ownership={offer.ownership} size="sm" />
            ) : (
              <span className="oed-num-badge num">#{offerIndex + 1}</span>
            )}
            <div style={{ minWidth: 0 }}>
              <strong>{offer.company_name.trim() || `Offer ${offerIndex + 1}`}</strong>
              <small>实时精调薪资结构与税费参数</small>
            </div>
          </div>
          <button type="button" className="jfs-close" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        {/* Live Calculated Preview Ribbon */}
        <div className="oed-live-strip">
          <div>
            <span>实际年入账</span>
            <strong className="num" style={{ color: 'var(--pay)' }}>
              {m.realAnnualValueWan}万<small className="jcard-pay-unit">/年</small>
            </strong>
          </div>
          <div>
            <span>预计年净存</span>
            <strong className="num">{m.annualSavingsWan}万</strong>
          </div>
          <div>
            <span>税后时薪</span>
            <strong className="num">{m.hourlyWageYuan}元/h</strong>
          </div>
          <div>
            <span>预估个税</span>
            <strong className="num">{m.annualTaxWan}万</strong>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <div className="jfs-body oed-body">
          {/* Live Tax Optimization Tip */}
          {m.bonusCashWan > 0 &&
            ((m.usedSeparateBonusTax && m.bonusTaxSavedWan <= -0.05) ||
              (!m.usedSeparateBonusTax && m.bonusTaxSavedWan >= 0.05)) && (
              <div className="oed-tip-bar is-plum">
                <span>
                  {m.usedSeparateBonusTax
                    ? `年终奖落入单独计税盲区，并入综合计税可省 ${Math.abs(m.bonusTaxSavedWan)} 万`
                    : `改用年终奖单独计税可节税 ${m.bonusTaxSavedWan} 万`}
                </span>
                <button
                  type="button"
                  className="jcard-btn-plum"
                  style={{ height: 26, padding: '0 9px', fontSize: 11.5 }}
                  onClick={() => onChange({ separate_bonus_tax: !m.usedSeparateBonusTax })}
                >
                  一键切换
                </button>
              </div>
            )}

          {m.waterRatioPct >= 15 && (
            <div className="oed-tip-bar is-warn">
              <AlertTriangle size={13} style={{ flexShrink: 0 }} />
              <span>
                一次性签字/股票占比 {m.waterRatioPct}%（HR 口径 {m.headlinePackageWan}万，现金{' '}
                {m.cashAnnualWan}万）
              </span>
            </div>
          )}

          {hasBench && degStats && (
            <div className="oed-bench-card">
              <div className="oed-bench-head">
                <span>
                  <Sparkles size={12} color="var(--pay)" /> 往届薪资校准（{offer.degree}）
                </span>
                <em className={`oed-bench-pill is-${benchTone}`}>{benchLabel}</em>
              </div>
              <div className="oed-bench-sub num">
                中位 <strong>{degStats.median}万/年</strong> · 常规 P25–P75：{degStats.p25}–
                {degStats.p75}万/年
              </div>
            </div>
          )}

          {/* Section 1: Company, Role, City, Degree */}
          <section className="oed-section">
            <div className="jfs-group-label">企业与基础信息</div>
            <div className="oed-field" style={{ position: 'relative' }}>
              <label>单位名称（输入自动联想 4,001 家企业库）</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input-control"
                  style={{ flex: 1, height: 36 }}
                  value={offer.company_name}
                  placeholder="如：华为、字节跳动、中芯国际"
                  onFocus={() => fetchSuggest(offer.company_name)}
                  onBlur={() => setTimeout(() => setSuggestOpen(false), 160)}
                  onChange={(e) => {
                    onChange({ company_name: e.target.value });
                    fetchSuggest(e.target.value);
                  }}
                />
                {offer.company_name.trim() && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 36 }}
                    title="查看该企业完整岗薪与 Offer 档案"
                    onClick={() => {
                      onClose();
                      onSelectEmployer(offer.company_name.trim());
                    }}
                  >
                    <Building2 size={14} />
                  </button>
                )}
              </div>

              {suggestOpen && suggestList.length > 0 && (
                <div className="suggest-dropdown">
                  {suggestList.map((s) => (
                    <button
                      key={`${s.name}_${s.master_id || ''}`}
                      type="button"
                      className="suggest-item"
                      onMouseDown={() => {
                        onChange({
                          company_name: s.name,
                          ownership: s.ownership || offer.ownership,
                          city: s.hq_city ? s.hq_city.replace(/[省市]$/, '') : offer.city,
                        });
                        setSuggestOpen(false);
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
                      {s.pay_range && (
                        <span className="badge badge-pay num">{s.pay_range}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="oed-grid-2">
              <div className="oed-field">
                <label>岗位名称</label>
                <input
                  className="input-control"
                  value={offer.role}
                  placeholder="算法 / 硬件 / 研发"
                  onChange={(e) => onChange({ role: e.target.value })}
                />
              </div>
              <div className="oed-field">
                <label>工作城市</label>
                <input
                  className="input-control"
                  list="compare-city-list"
                  value={offer.city}
                  placeholder="上海"
                  onChange={(e) => onChange({ city: e.target.value })}
                />
              </div>
            </div>

            <div className="oed-field">
              <label>学历基准</label>
              <div className="jfs-pills">
                {DEGREES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`jfs-pill ${offer.degree === d ? 'is-active' : ''}`}
                    onClick={() => onChange({ degree: d })}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Section 2: Core Pay Package */}
          <section className="oed-section">
            <div className="jfs-group-label">核心薪资构成</div>
            <div className="oed-grid-2">
              <div className="oed-field">
                <label>基本月薪（k/月）</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="input-control num"
                  style={{ fontWeight: 700 }}
                  value={offer.monthly_k}
                  onChange={(e) => onChange({ monthly_k: Number(e.target.value) })}
                />
              </div>
              <div className="oed-field">
                <label>年薪月数（薪）</label>
                <input
                  type="number"
                  step="0.5"
                  min="12"
                  max="36"
                  className="input-control num"
                  style={{ fontWeight: 700 }}
                  value={offer.months}
                  onChange={(e) => onChange({ months: Number(e.target.value) })}
                />
              </div>
              <div className="oed-field">
                <label>签字/安家费（万）</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  className="input-control num"
                  value={offer.sign_on_wan}
                  onChange={(e) => onChange({ sign_on_wan: Number(e.target.value) })}
                />
              </div>
              <div className="oed-field">
                <label>股票总额（万/4年）</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  className="input-control num"
                  value={offer.stock_total_wan}
                  onChange={(e) => onChange({ stock_total_wan: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="oed-field">
              <label>公积金缴纳比例（双边）</label>
              <div className="jfs-pills">
                {HOUSING_RATES.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    className={`jfs-pill num ${offer.housing_rate_pct === rate ? 'is-active' : ''}`}
                    onClick={() => onChange({ housing_rate_pct: rate })}
                  >
                    {rate}%{rate === 12 ? ' 顶格' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="oed-field">
              <label>周均工作强度</label>
              <div className="jfs-pills">
                {WORK_HOURS_PRESETS.map((w) => (
                  <button
                    key={w.hours}
                    type="button"
                    className={`jfs-pill ${offer.weekly_hours === w.hours ? 'is-active' : ''}`}
                    onClick={() => onChange({ weekly_hours: w.hours })}
                  >
                    {w.label} · {w.hours}h
                  </button>
                ))}
              </div>
            </div>

            {/* Personal Custom Tax Deduction Input (Zero Hardcoded City Assumption) */}
            <div className="oed-deduct-box">
              <div className="oed-deduct-head">
                <label htmlFor="oed-tax-deduct-input">个人个税专项附加扣除（元/月）</label>
                {onApplyTaxDeductionAll && (
                  <button
                    type="button"
                    className="jfs-clear-sub"
                    onClick={() =>
                      onApplyTaxDeductionAll(Math.max(0, Number(offer.monthly_tax_deduction_yuan) || 0))
                    }
                  >
                    同步到全部 Offer
                  </button>
                )}
              </div>
              <input
                id="oed-tax-deduct-input"
                type="number"
                step="100"
                min="0"
                max="15000"
                className="input-control num"
                value={offer.monthly_tax_deduction_yuan ?? 0}
                placeholder="0"
                onChange={(e) =>
                  onChange({
                    monthly_tax_deduction_yuan: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
              <small className="oed-field-hint">
                按个人实际申报填写（住宿舍/无扣除填 0；租房、房贷、赡养老人、继续教育等可自行叠加）
              </small>
            </div>
          </section>

          {/* Section 3: Collapsible Advanced Allowances, Tax & Subjective Scores */}
          <section className="oed-section">
            <button
              type="button"
              className="oed-adv-toggle"
              onClick={() => setAdvOpen((v) => !v)}
            >
              <span>进阶设置：补贴、城市生活费、个税与主观打分</span>
              {advOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {advOpen && (
              <div className="oed-adv-body">
                <div className="oed-grid-2">
                  <div className="oed-field">
                    <label>额外现金奖金（万/年）</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      className="input-control num"
                      value={offer.extra_bonus_wan}
                      onChange={(e) => onChange({ extra_bonus_wan: Number(e.target.value) })}
                    />
                  </div>
                  <div className="oed-field">
                    <label>股票保守折现率（%）</label>
                    <input
                      type="number"
                      step="10"
                      min="0"
                      max="100"
                      className="input-control num"
                      value={offer.stock_discount_pct}
                      onChange={(e) => onChange({ stock_discount_pct: Number(e.target.value) })}
                    />
                  </div>
                  <div className="oed-field">
                    <label>房/餐/交现金补贴（元/月）</label>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      className="input-control num"
                      value={offer.monthly_allowance_yuan}
                      onChange={(e) => onChange({ monthly_allowance_yuan: Number(e.target.value) })}
                    />
                  </div>
                  <div className="oed-field">
                    <label>包吃住/年金折现（元/月）</label>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      className="input-control num"
                      value={offer.welfare_monthly_yuan}
                      onChange={(e) => onChange({ welfare_monthly_yuan: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="oed-field">
                  <label>城市租房 + 生活费（元/月）</label>
                  <input
                    type="number"
                    step="200"
                    min="0"
                    className="input-control num"
                    value={offer.monthly_living_yuan}
                    onChange={(e) => onChange({ monthly_living_yuan: Number(e.target.value) })}
                  />
                </div>

                <div className="jfs-pills">
                  <button
                    type="button"
                    className={`jfs-pill ${(offer.separate_bonus_tax ?? true) ? 'is-active' : ''}`}
                    onClick={() =>
                      onChange({ separate_bonus_tax: !(offer.separate_bonus_tax ?? true) })
                    }
                  >
                    年终奖单独计税
                  </button>
                </div>

                <div className="oed-scores">
                  <div className="oed-scores-head">
                    <span>主观体验打分（1–5 分）</span>
                    {onOpenRubric && (
                      <button type="button" className="oed-rubric-link" onClick={onOpenRubric}>
                        <HelpCircle size={12} /> 评分标准
                      </button>
                    )}
                  </div>
                  {(
                    [
                      ['score_wlb', 'WLB 舒适度'],
                      ['score_growth', '成长与平台'],
                      ['score_stability', '岗位稳定性'],
                      ['score_city', '城市/离家偏好'],
                    ] as const
                  ).map(([field, lbl]) => {
                    const curVal = offer[field] || 3;
                    const guide = SUBJECTIVE_SCORE_GUIDE[curVal];
                    return (
                      <div key={field} className="oed-score-block">
                        <div className="oed-score-row">
                          <span>
                            {lbl}
                            {guide && <small className="oed-score-tag">· {guide.title}</small>}
                          </span>
                          <div className="oed-score-dots">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                className={`oed-score-dot num ${curVal === n ? 'is-active' : ''}`}
                                onClick={() => onChange({ [field]: n })}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer */}
        <div className="jfs-footer">
          {canRemove && (
            <button
              type="button"
              className="jfs-reset-btn"
              style={{ color: 'var(--warn)', borderColor: 'rgba(143, 45, 104, 0.25)' }}
              onClick={() => {
                onRemove();
                onClose();
              }}
            >
              <Trash2 size={13} /> 移除
            </button>
          )}
          <button type="button" className="jfs-apply-btn" onClick={onClose}>
            完成并查看对比结果
          </button>
        </div>
      </div>

      <datalist id="compare-city-list">
        {Object.keys(CITY_LIVING_PRESETS).map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  );
}
