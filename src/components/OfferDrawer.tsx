import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Calendar,
  ExternalLink,
  GraduationCap,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { api, type OfferDetailResponse } from '../api/client';
import { OwnershipBadge, TierBadge } from './Badge';

export function OfferDrawer({
  chunkId,
  onClose,
  onSelectEmployer,
  onSelectOffer,
}: {
  chunkId: number | null;
  onClose: () => void;
  onSelectEmployer: (name: string) => void;
  onSelectOffer: (chunkId: number) => void;
}) {
  const [data, setData] = useState<OfferDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (chunkId == null) return;
    setLoading(true);
    api
      .offerDetail(chunkId)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [chunkId]);

  useEffect(() => {
    if (chunkId == null) return;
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
  }, [chunkId, onClose]);

  if (chunkId == null) return null;

  const offer = data?.offer;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel" style={{ width: 'min(740px, 94vw)' }}>
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
                {offer?.company || 'Offer 详情'}
              </h2>
              {offer?.ownership && <OwnershipBadge ownership={offer.ownership} />}
              {offer?.review_status === '已确认' && (
                <span className="badge badge-accent">
                  <ShieldCheck size={12} /> 人工复核确认
                </span>
              )}
            </div>
            {offer && (
              <div style={{ marginTop: 6, fontSize: 13.5, color: 'var(--ink-secondary)' }}>
                {offer.role || '校招岗位'} · {offer.city} · {offer.year ? `${offer.year}届` : '近年'}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {offer && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onClose();
                  onSelectEmployer(offer.canonical_company || offer.company);
                }}
              >
                <Building2 size={13} /> 看该企业岗薪
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose} aria-label="关闭">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {loading && <div className="loading-state">正在读取 Offer 原文与薪资拆解…</div>}

          {!loading && offer && (
            <>
              {/* Cash pay highlight card */}
              <div
                className="card"
                style={{
                  padding: '18px 20px',
                  background: 'var(--surface-subtle)',
                  borderTop: '2.5px solid var(--rule-ink)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--pay)', fontWeight: 700 }}>
                      统一口径 · 首年税前现金年收入（不含一次性签字费/股票）
                    </div>
                    <div className="num" style={{ fontSize: 32, fontWeight: 850, color: 'var(--pay)', marginTop: 4 }}>
                      {offer.cash_annual_wan != null ? `${offer.cash_annual_wan} 万/年` : '原文未明确现金年薪'}
                    </div>
                  </div>
                  {offer.stated_total_wan != null && offer.stated_total_wan !== offer.cash_annual_wan && (
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>原文声明总包</div>
                      <div className="num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--ink)' }}>
                        {offer.stated_total_wan} 万
                      </div>
                    </div>
                  )}
                </div>

                <div className="offer-breakdown-grid">
                  <div>
                    <span style={{ color: 'var(--ink-muted)', display: 'block', fontSize: 11 }}>月薪 / 薪数</span>
                    <strong className="num">
                      {offer.monthly_wan != null
                        ? `${offer.monthly_wan}万${offer.months ? ` × ${offer.months}薪` : ''}`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--ink-muted)', display: 'block', fontSize: 11 }}>奖金 / 经常补贴</span>
                    <strong className="num">
                      {[
                        offer.bonus_wan != null ? `奖 ${offer.bonus_wan}万` : '',
                        offer.allowance_wan != null ? `补 ${offer.allowance_wan}万` : '',
                      ]
                        .filter(Boolean)
                        .join(' + ') || '—'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--ink-muted)', display: 'block', fontSize: 11 }}>一次性(已剔除)</span>
                    <strong className="num">
                      {offer.one_off_wan != null ? `${offer.one_off_wan}万` : '无'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--ink-muted)', display: 'block', fontSize: 11 }}>股票期权(已剔除)</span>
                    <strong className="num">
                      {offer.stock_total_wan != null
                        ? `${offer.stock_total_wan}万${offer.stock_years ? `/${offer.stock_years}年` : ''}`
                        : '无'}
                    </strong>
                  </div>
                </div>

                {(offer.caliber || offer.flags.length > 0 || (offer.extracted_perks?.length ?? 0) > 0) && (
                  <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {offer.extracted_perks?.map((pk) => (
                      <span key={pk} className="enr-perk-chip">
                        {pk}
                      </span>
                    ))}
                    {offer.caliber && <span className="badge badge-neutral">口径：{offer.caliber}</span>}
                    {offer.flags.map((f) => (
                      <span key={f} className="badge badge-warn">
                        <AlertCircle size={11} /> {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Employer official/public compensation structure & benefits supplement */}
              {data?.employer_reference && (
                <div className="enr-card">
                  <div className="enr-card-head">
                    <span className="enr-card-title">
                      <Sparkles size={13} color="var(--accent)" />
                      企业公开校招结构与福利补位 · {data.employer_reference.matched_name}
                    </span>
                    <span className="enr-source-pill">
                      {data.employer_reference.source_label} · {data.employer_reference.verified_year}
                    </span>
                  </div>

                  {(data.employer_reference.ug_range ||
                    data.employer_reference.ms_range ||
                    data.employer_reference.phd_range) && (
                    <div className="enr-range-row">
                      {data.employer_reference.ug_range && (
                        <div className="enr-range-cell">
                          <span>本科参考</span>
                          <strong className="num">{data.employer_reference.ug_range}</strong>
                        </div>
                      )}
                      {data.employer_reference.ms_range && (
                        <div className="enr-range-cell">
                          <span>硕士参考</span>
                          <strong className="num">{data.employer_reference.ms_range}</strong>
                        </div>
                      )}
                      {data.employer_reference.phd_range && (
                        <div className="enr-range-cell">
                          <span>博士参考</span>
                          <strong className="num">{data.employer_reference.phd_range}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {data.employer_reference.pay_structure && (
                    <div className="enr-meta-line">
                      <span>薪酬构成：</span>
                      <strong>{data.employer_reference.pay_structure}</strong>
                    </div>
                  )}

                  {data.employer_reference.benefits.length > 0 && (
                    <div className="enr-perks">
                      {data.employer_reference.benefits.map((b) => (
                        <span key={b} className="enr-perk-chip is-soft">
                          {b}
                        </span>
                      ))}
                    </div>
                  )}

                  {data.employer_reference.campus_note && (
                    <p className="enr-note">{data.employer_reference.campus_note}</p>
                  )}

                  {data.employer_reference.official_site && (
                    <div className="enr-foot">
                      <span className="enr-disclaimer">
                        以上为公开校招口径补充，原始个人 Offer 保持真实不做改写
                      </span>
                      <a
                        href={
                          data.employer_reference.official_site.startsWith('http')
                            ? data.employer_reference.official_site
                            : `https://${data.employer_reference.official_site}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="enr-site-link"
                      >
                        官方校招/官网 <ExternalLink size={11} />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* Transparent peer reference when individual cash or breakdown is sparse */}
              {data?.peer_reference &&
                (offer.cash_annual_wan == null || (offer.monthly_wan == null && offer.months == null)) && (
                  <div className="enr-peer-card">
                    <div className="enr-card-head">
                      <span className="enr-card-title">{data.peer_reference.scope_label}</span>
                      <span className="enr-source-pill">同背景行情参照</span>
                    </div>
                    <div className="enr-peer-grid">
                      <div>
                        <span>25分位</span>
                        <strong className="num">{data.peer_reference.stats.p25} 万</strong>
                      </div>
                      <div className="is-mid">
                        <span>中位数</span>
                        <strong className="num">{data.peer_reference.stats.median} 万</strong>
                      </div>
                      <div>
                        <span>75分位</span>
                        <strong className="num">{data.peer_reference.stats.p75} 万</strong>
                      </div>
                    </div>
                  </div>
                )}

              {/* Candidate background */}
              <div className="card card-pad">
                <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>候选人背景与岗位</h4>
                <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13.5 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <GraduationCap size={15} color="var(--accent)" />
                    <strong>{offer.school}</strong>
                    <TierBadge tier={offer.school_tier} />
                  </span>
                  <span className="badge badge-accent">{offer.major_group}</span>
                  <span className="badge badge-neutral">{offer.degree}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={14} color="var(--ink-muted)" /> {offer.city}
                  </span>
                  {offer.year && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Calendar size={14} color="var(--ink-muted)" /> {offer.year}届
                    </span>
                  )}
                </div>
              </div>

              {/* Full original transcript */}
              <div className="card card-pad">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h4 style={{ margin: 0, fontSize: 14 }}>原始 Offer 案例全文</h4>
                  {offer.file_name && (
                    <span style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>来源：{offer.file_name}</span>
                  )}
                </div>
                <div
                  style={{
                    whiteSpace: 'pre-wrap',
                    fontSize: 13.5,
                    lineHeight: 1.75,
                    color: 'var(--ink)',
                    background: 'var(--surface-subtle)',
                    padding: '14px 16px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                  }}
                >
                  {offer.content}
                </div>
              </div>

              {/* Similar offers */}
              {data && data.similar.length > 0 && (
                <div className="card card-pad">
                  <h4 style={{ margin: '0 0 10px', fontSize: 14 }}>
                    同专业同层次参考 Offer（{offer.major_group} · {offer.degree}）
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {data.similar.map((s) => (
                      <button
                        key={s.chunk_id}
                        type="button"
                        onClick={() => onSelectOffer(s.chunk_id)}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          padding: '9px 12px',
                          borderRadius: 9,
                          border: '1px solid var(--border)',
                          background: 'var(--surface-subtle)',
                          textAlign: 'left',
                          width: '100%',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 13.5 }}>{s.company}</strong>
                          <span style={{ marginLeft: 8, fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                            {s.role || s.major_group}
                          </span>
                          <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                            {s.school}（{s.school_tier}）· {s.city}
                          </div>
                        </div>
                        <span className="pay-cell" style={{ fontSize: 15 }}>
                          {s.cash_annual_wan != null ? `${s.cash_annual_wan}万` : '—'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
