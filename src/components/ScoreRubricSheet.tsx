import { useEffect } from 'react';
import { Award, HelpCircle, X } from 'lucide-react';
import type { CompareOfferItem, ComparePreset } from '../api/client';
import { CompanyLogo } from './CompanyMonogram';
import {
  type OfferScoreBreakdown,
  PRESET_META,
  SCORE_DIMENSION_META,
  SCORE_WEIGHTS,
  SUBJECTIVE_SCORE_GUIDE,
} from '../utils/offerCalc';

const PRESET_SHORT: Record<ComparePreset, string> = {
  balanced: '综合平衡',
  money: '搞钱优先',
  wlb: '舒适 WLB',
  growth: '平台成长',
};

export function ScoreRubricSheet({
  open,
  preset,
  offers,
  breakdowns,
  onChangePreset,
  onClose,
}: {
  open: boolean;
  preset: ComparePreset;
  offers: CompareOfferItem[];
  breakdowns: OfferScoreBreakdown[];
  onChangePreset: (p: ComparePreset) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  if (!open) return null;

  const w = SCORE_WEIGHTS[preset];
  const objPct = Math.round((w.y3 + w.sav + w.cash + w.hourly) * 100);
  const subPct = Math.round((w.wlb + w.growth + w.stab + w.city) * 100);
  const objDims = SCORE_DIMENSION_META.filter((d) => d.group === 'objective');
  const subDims = SCORE_DIMENSION_META.filter((d) => d.group === 'subjective');
  const bestTotal = Math.max(0, ...breakdowns.map((b) => b.total));

  return (
    <div
      className="jfs-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Offer 综合评分标准"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="jfs-sheet oed-sheet">
        <div className="jfs-handle" aria-hidden="true" />

        <div className="jfs-header">
          <div className="jfs-title">
            <HelpCircle size={16} color="var(--accent)" />
            <strong>综合评分标准（100 分制）</strong>
          </div>
          <button type="button" className="jfs-close" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="jfs-body srs-body">
          {/* 1. Interactive Preset Selector + Objective vs Subjective Split */}
          <section className="srs-block">
            <div className="srs-preset-seg" role="group" aria-label="切换权重查看配比">
              {(['balanced', 'money', 'wlb', 'growth'] as ComparePreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`srs-preset-btn ${preset === p ? 'is-active' : ''}`}
                  onClick={() => onChangePreset(p)}
                >
                  {PRESET_SHORT[p]}
                </button>
              ))}
            </div>
            <p className="srs-preset-desc">{PRESET_META[preset].desc}</p>

            <div className="srs-split-meter">
              <div className="srs-split-labels num">
                <span>
                  <i className="srs-dot is-plum" /> 客观经济指标 <strong>{objPct}%</strong>
                </span>
                <span>
                  <i className="srs-dot is-gold" /> 主观体验打分 <strong>{subPct}%</strong>
                </span>
              </div>
              <div className="srs-split-track">
                <div className="srs-split-obj" style={{ width: `${objPct}%` }} />
                <div className="srs-split-sub" style={{ width: `${subPct}%` }} />
              </div>
            </div>
          </section>

          {/* 2. Live Per-Offer Score Breakdown */}
          {offers.length > 0 && breakdowns.length === offers.length && (
            <section className="srs-block">
              <div className="jfs-group-label">当前对比组实时得分拆解</div>
              <div className="srs-live-list">
                {offers.map((o, i) => {
                  const bd = breakdowns[i];
                  const isTop = bd.total === bestTotal && bestTotal > 0;
                  return (
                    <div key={o.id} className={`srs-live-row ${isTop ? 'is-top' : ''}`}>
                      <div className="srs-live-name">
                        {o.company_name.trim() && (
                          <CompanyLogo name={o.company_name.trim()} ownership={o.ownership} size="xs" />
                        )}
                        {isTop && <Award size={12} color="var(--accent)" />}
                        <strong>{o.company_name || `Offer ${i + 1}`}</strong>
                      </div>
                      <div className="srs-live-nums num">
                        <span>客观 {bd.objectivePts}</span>
                        <span>+</span>
                        <span>主观 {bd.subjectivePts}</span>
                        <span>=</span>
                        <strong>{bd.total} 分</strong>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Exact 8-Dimension Weights */}
          <section className="srs-block">
            <div className="jfs-group-label">客观经济指标（组内最高计 100 分，按比例折算）</div>
            <div className="srs-dim-list">
              {objDims.map((d) => {
                const weightPct = Math.round(w[d.key] * 100);
                return (
                  <div key={d.key} className="srs-dim-row">
                    <div>
                      <strong>{d.label}</strong>
                      <small>{d.desc}</small>
                    </div>
                    <span className="srs-weight-pill is-plum num">{weightPct}%</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="srs-block">
            <div className="jfs-group-label">主观体验维度（个人 1–5 分评定，每分折 20 分）</div>
            <div className="srs-dim-list">
              {subDims.map((d) => {
                const weightPct = Math.round(w[d.key] * 100);
                return (
                  <div key={d.key} className="srs-dim-row">
                    <div>
                      <strong>{d.label}</strong>
                      <small>{d.desc}</small>
                    </div>
                    <span className="srs-weight-pill is-gold num">{weightPct}%</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. 1–5 Subjective Scoring Scale Guide */}
          <section className="srs-block">
            <div className="jfs-group-label">1–5 分主观评分参考标尺</div>
            <div className="srs-scale-list">
              {[5, 4, 3, 2, 1].map((n) => (
                <div key={n} className="srs-scale-row">
                  <span className={`srs-scale-num num ${n >= 4 ? 'is-hi' : ''}`}>{n} 分</span>
                  <div>
                    <strong>{SUBJECTIVE_SCORE_GUIDE[n].title}</strong>
                    <small>{SUBJECTIVE_SCORE_GUIDE[n].desc}</small>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="jfs-footer">
          <button type="button" className="jfs-apply-btn" onClick={onClose}>
            知道了
          </button>
        </div>
      </div>
    </div>
  );
}
