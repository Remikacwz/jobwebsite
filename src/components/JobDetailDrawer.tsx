import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  GraduationCap,
  Mail,
  MapPin,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ApplicationStage,
  Job2027Record,
  TrackedApplication,
} from '../api/client';
import { OwnershipBadge } from './Badge';
import { CompanyLogo } from './CompanyMonogram';
import {
  formatHeroPayBadge,
  parseJobCities,
  parseJobMajors,
  parseJobRoles,
} from '../utils/jobFormat';

const STAGE_LABEL: Record<ApplicationStage, string> = {
  wishlist: '待投递',
  applied: '已网申',
  written: '笔试中',
  interview: '面试中',
  offer: '已拿 Offer',
  rejected: '流程结束',
  archived: '已暂缓',
};

function isHttpUrl(str: string) {
  return /^https?:\/\//i.test(str.trim());
}

export interface JobDetailCommonProps {
  job: Job2027Record | null;
  tracked?: TrackedApplication;
  busy?: boolean;
  onQuickTrack: (job: Job2027Record, stage: ApplicationStage) => Promise<void>;
  onGoTracker: () => void;
  onSelectEmployer: (name: string, id?: number) => void;
}

/**
 * Shared full Job Detail content rendered BOTH:
 *  - Inline inside the Desktop Sticky Right Split Pane (`mode="panel"`)
 *  - Inside the Mobile/Tablet Slide-Over Sheet (`mode="drawer"`)
 */
export function JobDetailContent({
  job,
  tracked,
  busy,
  mode = 'panel',
  onClose,
  onQuickTrack,
  onGoTracker,
  onSelectEmployer,
}: JobDetailCommonProps & {
  mode?: 'panel' | 'drawer';
  onClose?: () => void;
}) {
  const [roleFilter, setRoleFilter] = useState('');
  const [majorFilter, setMajorFilter] = useState('');
  const [copiedApply, setCopiedApply] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  useEffect(() => {
    setRoleFilter('');
    setMajorFilter('');
    setCopiedApply(false);
    setCopiedEmail(false);
  }, [job?.unique_key]);

  const parsedRoles = useMemo(
    () =>
      job
        ? parseJobRoles(job.positions, job.job_type)
        : { roles: [], isList: false, fallbackText: '' },
    [job]
  );

  const parsedMajors = useMemo(
    () =>
      job
        ? parseJobMajors(job.majors)
        : { entries: [], isStructured: false, tags: [], plain: '' },
    [job]
  );

  const cities = useMemo(() => (job ? parseJobCities(job.locations) : []), [job]);

  const filteredRoles = useMemo(() => {
    const kw = roleFilter.trim().toLowerCase();
    if (!kw) return parsedRoles.roles;
    return parsedRoles.roles.filter((r) => r.toLowerCase().includes(kw));
  }, [parsedRoles.roles, roleFilter]);

  const filteredMajorEntries = useMemo(() => {
    const kw = majorFilter.trim().toLowerCase();
    if (!kw) return parsedMajors.entries;
    return parsedMajors.entries.filter(
      (e) =>
        (e.role && e.role.toLowerCase().includes(kw)) ||
        e.majors.toLowerCase().includes(kw)
    );
  }, [parsedMajors.entries, majorFilter]);

  if (!job) {
    return (
      <div className="jdd-empty-panel">
        <Briefcase size={28} color="var(--accent)" style={{ opacity: 0.45 }} />
        <strong>选择左侧任意校招岗位</strong>
        <p>即可在此免弹窗查看全部招聘岗位、结构化专业要求、工作城市与往届薪资行情。</p>
      </div>
    );
  }

  const applyIsUrl = isHttpUrl(job.apply_url);
  const sourceIsUrl = isHttpUrl(job.source_url);
  const hasDistinctSource = sourceIsUrl && job.source_url !== job.apply_url;
  const linkEmployerName = job.pay_hint?.employer_name || job.matched_employer || '';
  const cleanPay = job.pay_hint ? formatHeroPayBadge(job.pay_hint.pay_badge) : null;

  function copyText(text: string | undefined, type: 'apply' | 'email') {
    if (!text) return;
    navigator.clipboard?.writeText(text).then(() => {
      if (type === 'apply') {
        setCopiedApply(true);
        setTimeout(() => setCopiedApply(false), 1600);
      } else {
        setCopiedEmail(true);
        setTimeout(() => setCopiedEmail(false), 1600);
      }
    });
  }

  return (
    <div className={`jdd-shell ${mode === 'panel' ? 'jdd-mode-panel' : 'jdd-mode-drawer'}`}>
      {/* Header */}
      <div className="jdd-header">
        <div className="jdd-header-lead">
          <CompanyLogo
            name={job.company_name}
            logoUrl={job.logo_url}
            logoDomain={job.logo_domain}
            matchedEmployer={linkEmployerName}
            officialSite={job.official_site}
            parentCompany={job.parent_company}
            parentOfficialSite={job.parent_official_site}
            applyUrl={job.apply_url}
            sourceUrl={job.source_url}
            ownership={job.ownership}
            industry={job.finance_tag ? '金融' : ''}
            size={mode === 'panel' ? 'md' : 'lg'}
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 className="jdd-title">{job.company_name}</h2>
            <div className="jdd-badges">
              <OwnershipBadge ownership={job.ownership} />
              {job.finance_tag && <span className="badge badge-neutral">金融行业</span>}
              {job.cohort && <span className="badge badge-neutral">{job.cohort}</span>}
              {job.is_latest && (
                <span className="badge badge-accent">
                  <Flame size={11} /> 最新发布
                </span>
              )}
              {job.is_expired ? (
                <span className="badge badge-neutral" style={{ opacity: 0.78 }}>
                  已截网
                </span>
              ) : job.is_urgent ? (
                <span className="badge badge-warn">
                  <Clock size={11} />{' '}
                  {job.days_left === 0
                    ? '今日截止'
                    : job.days_left != null
                      ? `剩 ${job.days_left} 天截止`
                      : '即将截止'}
                </span>
              ) : null}
              {job.batch_tags.slice(0, 3).map((bt) => (
                <span key={bt} className="badge badge-neutral">
                  {bt}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="jdd-header-actions">
          {linkEmployerName && (
            <button
              type="button"
              className="btn btn-sm jdd-employer-btn"
              onClick={() => {
                if (mode === 'drawer' && onClose) onClose();
                onSelectEmployer(linkEmployerName, job.matched_master_id || undefined);
              }}
            >
              <Building2 size={13} /> 企业薪资档案 ↗
            </button>
          )}
          {mode === 'drawer' && onClose && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onClose}
              aria-label="关闭详情"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="jdd-body">
        {/* Linked Pay Reference Banner */}
        {job.pay_hint && cleanPay && (
          <button
            type="button"
            className="jdd-pay-banner"
            onClick={() => {
              if (mode === 'drawer' && onClose) onClose();
              onSelectEmployer(job.pay_hint!.employer_name, job.pay_hint!.master_id || undefined);
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <span className="jdd-pay-icon">
                <Sparkles size={14} color="var(--pay)" />
              </span>
              <div style={{ minWidth: 0 }}>
                <strong>
                  {cleanPay.label} ·{' '}
                  <span className="num">
                    {cleanPay.value}
                    {cleanPay.hasAnnualUnit && <small className="jcard-pay-unit">/年</small>}
                  </span>
                </strong>
                <small>查看「{job.pay_hint.employer_name}」完整岗位薪资、Base 矩阵与实证 Offer</small>
              </div>
            </div>
            <span className="jdd-pay-banner-cta">查看档案 ↗</span>
          </button>
        )}

        {/* 4-cell Structured Facts Grid */}
        <div className="jdd-facts-grid">
          <div className="jdd-fact-cell">
            <span>
              <Clock size={12} /> 截止时间
            </span>
            <strong
              className={`num ${
                job.is_expired
                  ? 'deadline-expired'
                  : job.is_urgent || job.deadline_date
                    ? 'deadline-highlight'
                    : ''
              }`}
            >
              {job.deadline_date || job.deadline_text || '尽快投递'}
            </strong>
          </div>
          <div className="jdd-fact-cell">
            <span>
              <GraduationCap size={12} /> 学历要求
            </span>
            <strong>{job.degree_raw || job.degree_norm || '详见公告'}</strong>
          </div>
          <div className="jdd-fact-cell">
            <span>
              <Calendar size={12} /> 发布日期
            </span>
            <strong className="num">{job.publish_date || '近期发布'}</strong>
          </div>
          <div className="jdd-fact-cell">
            <span>
              <ExternalLink size={12} /> 投递渠道
            </span>
            <strong>{job.apply_channel || (job.apply_email ? '邮箱投递' : '官方网申')}</strong>
          </div>
        </div>

        {/* Section 1: All Open Positions */}
        <section className="jdd-section">
          <div className="jdd-section-head">
            <h3>
              <Briefcase size={15} color="var(--accent)" />
              <span>全部招聘岗位</span>
              {parsedRoles.isList && (
                <small className="num">共 {parsedRoles.roles.length} 个</small>
              )}
            </h3>
            {parsedRoles.isList && parsedRoles.roles.length >= 8 && (
              <div className="search-input-clearable jdd-mini-search">
                <Search size={13} className="search-input-icon" />
                <input
                  className="input-control"
                  value={roleFilter}
                  placeholder="筛选岗位关键词…"
                  onChange={(e) => setRoleFilter(e.target.value)}
                />
                {roleFilter && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setRoleFilter('')}
                    aria-label="清空"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            )}
          </div>

          {parsedRoles.isList ? (
            filteredRoles.length > 0 ? (
              <div className="jdd-role-grid">
                {filteredRoles.map((role) => (
                  <span key={role} className="jdd-role-pill">
                    {role}
                  </span>
                ))}
              </div>
            ) : (
              <div className="jdd-empty-inline">未找到包含「{roleFilter}」的岗位名称</div>
            )
          ) : (
            <p className="jdd-prose">{parsedRoles.fallbackText}</p>
          )}
        </section>

        {/* Section 2: All Major Requirements */}
        {job.majors && (
          <section className="jdd-section">
            <div className="jdd-section-head">
              <h3>
                <GraduationCap size={15} color="var(--accent)" />
                <span>专业要求</span>
                {parsedMajors.isStructured && (
                  <small className="num">按 {parsedMajors.entries.length} 组岗位拆分</small>
                )}
              </h3>
              {parsedMajors.isStructured && parsedMajors.entries.length >= 6 && (
                <div className="search-input-clearable jdd-mini-search">
                  <Search size={13} className="search-input-icon" />
                  <input
                    className="input-control"
                    value={majorFilter}
                    placeholder="按专业/岗位检索…"
                    onChange={(e) => setMajorFilter(e.target.value)}
                  />
                  {majorFilter && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setMajorFilter('')}
                      aria-label="清空"
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {parsedMajors.isStructured ? (
              filteredMajorEntries.length > 0 ? (
                <div className="jdd-major-list">
                  {filteredMajorEntries.map((entry, idx) => (
                    <div key={idx} className="jdd-major-row">
                      {entry.role && <strong>{entry.role}</strong>}
                      <span>{entry.majors}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="jdd-empty-inline">未找到匹配「{majorFilter}」的专业说明</div>
              )
            ) : parsedMajors.tags.length > 0 ? (
              <div className="jdd-chip-cloud">
                {parsedMajors.tags.map((tag) => (
                  <span key={tag} className="jdd-soft-tag">
                    {tag}
                  </span>
                ))}
              </div>
            ) : (
              <p className="jdd-prose">{parsedMajors.plain}</p>
            )}
          </section>
        )}

        {/* Section 3: All Locations */}
        {job.locations && (
          <section className="jdd-section">
            <div className="jdd-section-head">
              <h3>
                <MapPin size={15} color="var(--accent)" />
                <span>工作地点</span>
                {cities.length > 1 && <small className="num">覆盖 {cities.length} 地</small>}
              </h3>
            </div>
            {cities.length > 1 ? (
              <div className="jdd-chip-cloud">
                {cities.map((c) => (
                  <span key={c} className="jdd-city-tag">
                    {c}
                  </span>
                ))}
              </div>
            ) : (
              <p className="jdd-prose">{job.locations}</p>
            )}
          </section>
        )}

        {/* Section 4: Direct Apply Info */}
        {(job.apply_email || (job.apply_url && !applyIsUrl) || hasDistinctSource) && (
          <section className="jdd-section">
            <div className="jdd-section-head">
              <h3>
                <ExternalLink size={15} color="var(--accent)" />
                <span>网申入口与官方公告</span>
              </h3>
            </div>
            <div className="jdd-links-box">
              {job.apply_email && (
                <div className="jdd-link-item">
                  <span>投递邮箱</span>
                  <div className="jdd-link-val">
                    <code className="num">{job.apply_email}</code>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyText(job.apply_email, 'email')}
                    >
                      {copiedEmail ? (
                        <>
                          <Check size={12} /> 已复制
                        </>
                      ) : (
                        <>
                          <Copy size={12} /> 复制
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
              {job.apply_url && !applyIsUrl && (
                <div className="jdd-link-item">
                  <span>投递说明</span>
                  <div className="jdd-link-val">
                    <span>{job.apply_url}</span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyText(job.apply_url, 'apply')}
                    >
                      {copiedApply ? (
                        <>
                          <Check size={12} /> 已复制
                        </>
                      ) : (
                        <>
                          <Copy size={12} /> 复制
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
              {hasDistinctSource && (
                <div className="jdd-link-item">
                  <span>原始公告</span>
                  <a
                    href={job.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="jdd-ext-link"
                  >
                    打开官方招聘公告页 <ExternalLink size={12} />
                  </a>
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="jdd-footer">
        <div className="jdd-footer-track">
          {!tracked ? (
            <>
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={() => onQuickTrack(job, 'wishlist')}
              >
                <Plus size={13} /> 加入待投递
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={() => onQuickTrack(job, 'applied')}
              >
                <ClipboardCheck size={13} /> 标为已投
              </button>
            </>
          ) : tracked.stage === 'wishlist' ? (
            <button
              type="button"
              className="btn btn-sm track-active"
              disabled={busy}
              onClick={() => onQuickTrack(job, 'applied')}
            >
              <Bookmark size={13} /> 推进为已投 →
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm track-active"
              onClick={() => {
                if (mode === 'drawer' && onClose) onClose();
                onGoTracker();
              }}
            >
              <Check size={13} /> 已在清单：{STAGE_LABEL[tracked.stage]}
            </button>
          )}
        </div>

        <div className="jdd-footer-apply">
          {job.apply_email && !applyIsUrl ? (
            <button
              type="button"
              className="btn btn-primary btn-sm jdd-cta-plum"
              onClick={() => copyText(job.apply_email, 'email')}
            >
              {copiedEmail ? (
                <>
                  <Check size={13} /> 已复制邮箱
                </>
              ) : (
                <>
                  <Mail size={13} /> 复制投递邮箱
                </>
              )}
            </button>
          ) : applyIsUrl ? (
            <a
              href={job.apply_url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm jdd-cta-plum"
            >
              {job.apply_channel === '公众号'
                ? '查看公众号'
                : job.apply_channel === '北森系统' || job.apply_channel === 'Moka系统'
                  ? `${job.apply_channel.replace('系统', '')}直达`
                  : '网申直达'}{' '}
              <ExternalLink size={13} />
            </a>
          ) : job.apply_url ? (
            <button
              type="button"
              className="btn btn-primary btn-sm jdd-cta-plum"
              onClick={() => copyText(job.apply_url, 'apply')}
            >
              {copiedApply ? (
                <>
                  <Check size={13} /> 已复制方式
                </>
              ) : (
                <>
                  <Copy size={13} /> 复制投递方式
                </>
              )}
            </button>
          ) : sourceIsUrl ? (
            <a
              href={job.source_url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm jdd-cta-plum"
            >
              查看官方公告 <ExternalLink size={13} />
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** Mobile & Tablet Slide-Over Drawer Wrapper */
export function JobDetailDrawer(
  props: JobDetailCommonProps & { onClose: () => void }
) {
  const { job, onClose } = props;

  useEffect(() => {
    if (!job) return;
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
  }, [job, onClose]);

  if (!job) return null;

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${job.company_name} 校招岗位详情`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel job-detail-drawer">
        <JobDetailContent {...props} mode="drawer" />
      </div>
    </div>
  );
}
