import { useEffect, useState } from 'react';
import {
  ArrowRight,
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
import {
  api,
  type ApplicationInput,
  type ApplicationStage,
  type Job2027Record,
  type JobsFacetsResponse,
  type JobsSearchResponse,
  type TrackedApplication,
  type UserProfile,
} from '../api/client';
import { OwnershipBadge } from '../components/Badge';
import { CompanyLogo } from '../components/CompanyMonogram';
import { parseHashRoute, patchCurrentHashParams } from '../utils/urlState';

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

function buildJobPayload(job: Job2027Record, stage: ApplicationStage): ApplicationInput {
  return {
    job_unique_key: job.unique_key,
    company_name: job.company_name,
    matched_employer: job.pay_hint?.employer_name || job.matched_employer || '',
    matched_master_id: job.pay_hint?.master_id ?? job.matched_master_id ?? null,
    ownership: job.ownership,
    position: job.positions.slice(0, 120),
    city: job.locations.slice(0, 60),
    batch: job.batch_tags.join(' / ') || job.job_type,
    cohort: job.cohort || '2027届',
    stage,
    priority: 'target',
    apply_url: job.apply_url,
    source_url: job.source_url,
    deadline_date: job.deadline_date,
    deadline_text: job.deadline_text,
  };
}

export function JobsPage({
  initialView = '全部岗位',
  autoApplyProfileSeq = 0,
  profile,
  trackedByJobKey,
  totalTrackedCount,
  onTrackJob,
  onUpdateApplication,
  onOpenProfileModal,
  onGoTracker,
  onSelectEmployer,
}: {
  initialView?: string;
  autoApplyProfileSeq?: number;
  profile: UserProfile | null;
  trackedByJobKey: Map<string, TrackedApplication>;
  totalTrackedCount: number;
  onTrackJob: (payload: ApplicationInput) => Promise<void>;
  onUpdateApplication: (id: number, patch: Partial<ApplicationInput>) => Promise<void>;
  onOpenProfileModal: () => void;
  onGoTracker: () => void;
  onSelectEmployer: (name: string, id?: number) => void;
}) {
  const [facets, setFacets] = useState<JobsFacetsResponse | null>(null);
  const initialHashParams = parseHashRoute().params;
  const [view, setView] = useState(() => initialHashParams.get('view') || initialView);

  const [q, setQ] = useState(() => initialHashParams.get('q') || '');
  const [city, setCity] = useState(() => initialHashParams.get('city') || '');
  const [degree, setDegree] = useState(() => initialHashParams.get('degree') || '');
  const [batch, setBatch] = useState(() => initialHashParams.get('batch') || '');
  const [cohort, setCohort] = useState(() => initialHashParams.get('cohort') || '');
  const [hasDeadline, setHasDeadline] = useState(() => initialHashParams.get('has_deadline') === '1');
  const [hasPay, setHasPay] = useState(() => initialHashParams.get('has_pay') === '1');
  const [hideExpired, setHideExpired] = useState(() => initialHashParams.get('hide_expired') === '1');
  const [sort, setSort] = useState(
    () => initialHashParams.get('sort') || (initialView === '即将截止' ? 'urgent' : 'latest')
  );
  const [page, setPage] = useState(1);
  const [profileApplied, setProfileApplied] = useState(false);

  const [data, setData] = useState<JobsSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [copiedEmailKey, setCopiedEmailKey] = useState('');
  const [busyKey, setBusyKey] = useState('');

  useEffect(() => {
    setView(initialView);
    setPage(1);
    setProfileApplied(false);
    if (initialView === '即将截止') setSort('urgent');
    else setSort('latest');
  }, [initialView]);

  // Keep active filters synced in URL hash so refresh & share links preserve state
  useEffect(() => {
    patchCurrentHashParams(
      {
        view: view === '全部岗位' ? undefined : view,
        q: q.trim() || undefined,
        city: city || undefined,
        degree: degree || undefined,
        batch: batch || undefined,
        cohort: cohort || undefined,
        has_deadline: hasDeadline ? 1 : undefined,
        has_pay: hasPay ? 1 : undefined,
        hide_expired: hideExpired ? 1 : undefined,
        sort: sort === 'latest' ? undefined : sort,
      },
      true
    );
  }, [view, q, city, degree, batch, cohort, hasDeadline, hasPay, hideExpired, sort]);

  function applyMyProfile() {
    if (!profile?.configured) {
      onOpenProfileModal();
      return;
    }
    const targetView = profile.preferred_ownership || '全部岗位';
    setView(targetView);
    // Support ALL target cities from user profile via comma-separated OR matching
    const citiesJoined = (profile.target_cities || []).filter(Boolean).join(',');
    setCity(citiesJoined);
    setCohort(profile.cohort || '');
    // Convert multi-role strings (e.g. "后端、算法/C++") into OR query groups ("后端|算法|C++")
    const rawRoles = profile.target_roles.trim();
    const roleTerms = rawRoles
      ? rawRoles
          .split(/[、,，/；;\s]+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 2)
          .slice(0, 4)
      : [];
    const keyword =
      roleTerms.length > 0
        ? roleTerms.join('|')
        : profile.major_name.trim() ||
          (profile.major_group && profile.major_group !== '其他' ? profile.major_group.slice(0, 2) : '');
    setQ(keyword);
    setHideExpired(true);
    setSort('pay_first');
    setPage(1);
    setProfileApplied(true);
  }

  useEffect(() => {
    if (autoApplyProfileSeq > 0 && profile?.configured) {
      applyMyProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoApplyProfileSeq]);

  useEffect(() => {
    api
      .jobsFacets()
      .then((res) => {
        setFacets(res);
        setApiError('');
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : '岗位维度加载失败'));
  }, []);

  useEffect(() => {
    setLoading(true);
    setApiError('');
    const t = setTimeout(() => {
      api
        .jobsSearch({
          view,
          q: q.trim(),
          city,
          degree,
          batch,
          cohort,
          has_deadline: hasDeadline,
          has_pay: hasPay,
          hide_expired: hideExpired,
          sort,
          page,
          page_size: 20,
        })
        .then(setData)
        .catch((e) => setApiError(e instanceof Error ? e.message : '岗位列表加载失败'))
        .finally(() => setLoading(false));
    }, 100);
    return () => clearTimeout(t);
  }, [view, q, city, degree, batch, cohort, hasDeadline, hasPay, hideExpired, sort, page]);

  function resetFilters() {
    setQ('');
    setCity('');
    setDegree('');
    setBatch('');
    setCohort('');
    setHasDeadline(false);
    setHasPay(false);
    setHideExpired(false);
    setProfileApplied(false);
    setSort(view === '即将截止' ? 'urgent' : 'latest');
    setPage(1);
  }

  function copyApply(job: Job2027Record) {
    navigator.clipboard?.writeText(job.apply_url || job.source_url).then(() => {
      setCopiedKey(job.unique_key);
      setTimeout(() => setCopiedKey(''), 1600);
    });
  }

  function copyEmail(job: Job2027Record) {
    if (!job.apply_email) return;
    navigator.clipboard?.writeText(job.apply_email).then(() => {
      setCopiedEmailKey(job.unique_key);
      setTimeout(() => setCopiedEmailKey(''), 1600);
    });
  }

  const selectedCities = city
    ? city
        .split(/[,，、]/)
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  function removeSelectedCity(target: string) {
    const rest = selectedCities.filter((c) => c !== target);
    setCity(rest.join(','));
    setPage(1);
  }

  async function handleQuickTrack(job: Job2027Record, stage: ApplicationStage) {
    setBusyKey(job.unique_key);
    try {
      const existing = trackedByJobKey.get(job.unique_key);
      if (existing) {
        await onUpdateApplication(existing.id, { stage });
      } else {
        await onTrackJob(buildJobPayload(job, stage));
      }
    } finally {
      setBusyKey('');
    }
  }

  const hasFilters = Boolean(q || city || degree || batch || cohort || hasDeadline || hasPay || hideExpired);

  return (
    <div>
      <div className="page-banner">
        <div>
          <p className="eyebrow">2027 CAMPUS RECRUITMENT · 2027 届校园招聘与实习广场</p>
          <h1 className="page-title">2027 届校招岗位 &amp; 网申投递广场</h1>
          <p className="page-subtitle">
            实时更新 2027 届在招与实习网申批次（最新更新至 {facets?.latest_publish_date || '2026-12-14'}），重点企业直连往届 Offer 薪资参考，支持按个人画像一键筛岗并同步至「我的投递」进度中心。
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${profileApplied ? 'btn-primary' : ''}`}
            onClick={applyMyProfile}
          >
            <Sparkles size={14} />
            {profile?.configured ? '按我的画像一键筛岗' : '设置画像智能筛岗'}
          </button>
          <button type="button" className="btn" onClick={onGoTracker}>
            <ClipboardCheck size={14} />
            我的投递管理 ({totalTrackedCount}) <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* 10 Original Views Strip */}
      <div className="job-views-bar" role="tablist" aria-label="岗位分视图">
        {(facets?.views || []).map((v) => {
          const isActive = view === v.value;
          const isUrgentTab = v.value === '即将截止';
          const isLatestTab = v.value === '最新发布';
          return (
            <button
              key={v.value}
              type="button"
              className={`job-view-pill ${isActive ? 'active' : ''} ${
                isUrgentTab && !isActive ? 'urgent-pill' : ''
              }`}
              onClick={() => {
                setView(v.value);
                setSort(isUrgentTab ? 'urgent' : 'latest');
                setPage(1);
              }}
            >
              {isUrgentTab && <Clock size={12} />}
              {isLatestTab && <Flame size={12} />}
              <span>{v.value}</span>
              <small className="num">{v.count.toLocaleString()}</small>
            </button>
          );
        })}
      </div>

      {/* Multi-Filter Bar */}
      <div className="filter-bar">
        <div className="filter-row" style={{ alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 300px', maxWidth: 460 }}>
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
              placeholder="搜单位、岗位、专业要求或城市（空格支持多词，如：自动化 上海 / 算法 提前批）"
              onChange={(e) => {
                setQ(e.target.value);
                setProfileApplied(false);
                setPage(1);
              }}
            />
          </div>

          <select
            className="select-control"
            value={selectedCities.length === 1 ? selectedCities[0] : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                setCity('');
              } else if (selectedCities.length > 0 && !selectedCities.includes(val)) {
                setCity([...selectedCities, val].join(','));
              } else {
                setCity(val);
              }
              setPage(1);
            }}
            aria-label="按城市筛选"
          >
            <option value="">
              {selectedCities.length > 1
                ? `已选 ${selectedCities.length} 个意向城市（可继续追加）`
                : '全部工作城市'}
            </option>
            <optgroup label="热门城市群">
              <option value="长三角">长三角地区</option>
              <option value="珠三角">珠三角地区</option>
              <option value="京津冀">京津冀地区</option>
              <option value="川渝">川渝地区</option>
            </optgroup>
            <optgroup label="高频城市">
              {(facets?.cities || []).map((c) => (
                <option key={c.value} value={c.value}>
                  {c.value} ({c.count})
                </option>
              ))}
            </optgroup>
          </select>

          <select
            className="select-control"
            value={degree}
            onChange={(e) => {
              setDegree(e.target.value);
              setPage(1);
            }}
            aria-label="按学历筛选"
          >
            <option value="">全部学历要求</option>
            {(facets?.degrees || []).map((d) => (
              <option key={d.value} value={d.value}>
                {d.value} ({d.count})
              </option>
            ))}
          </select>

          <select
            className="select-control"
            value={batch}
            onChange={(e) => {
              setBatch(e.target.value);
              setPage(1);
            }}
            aria-label="按招聘批次筛选"
          >
            <option value="">全部招聘类型</option>
            {(facets?.batches || []).map((b) => (
              <option key={b.value} value={b.value}>
                {b.value} ({b.count})
              </option>
            ))}
          </select>

          <select
            className="select-control"
            value={cohort}
            onChange={(e) => {
              setCohort(e.target.value);
              setPage(1);
            }}
            aria-label="按届别筛选"
          >
            <option value="">全部届别</option>
            {(facets?.cohorts || []).map((c) => (
              <option key={c.value} value={c.value}>
                {c.value} ({c.count})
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
            <option value="latest">按最新发布排序</option>
            <option value="urgent">按即将截止优先</option>
            <option value="pay_first">按含往届薪资优先</option>
          </select>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            paddingTop: 6,
            borderTop: '1px solid #f0eee7',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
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
                checked={hasPay}
                onChange={(e) => {
                  setHasPay(e.target.checked);
                  setPage(1);
                }}
              />
              仅看含往届薪资/Offer 实证 ({facets?.with_pay_hint ?? 847})
            </label>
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
                checked={hasDeadline}
                onChange={(e) => {
                  setHasDeadline(e.target.checked);
                  setPage(1);
                }}
              />
              仅看标注明确截止日期 ({facets?.with_deadline ?? 524})
            </label>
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
                checked={hideExpired || view === '即将截止'}
                disabled={view === '即将截止'}
                onChange={(e) => {
                  setHideExpired(e.target.checked);
                  setPage(1);
                }}
              />
              隐藏已截网岗位 {facets?.expired_count ? `(${facets.expired_count})` : ''}
            </label>
            {selectedCities.length > 0 && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                {selectedCities.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="badge badge-accent"
                    style={{ cursor: 'pointer' }}
                    onClick={() => removeSelectedCity(c)}
                    title="点击移除该城市筛选"
                  >
                    {c} <X size={11} />
                  </button>
                ))}
              </div>
            )}
            {hasFilters && (
              <button type="button" className="btn btn-sm" onClick={resetFilters}>
                清空筛选
              </button>
            )}
          </div>

          {data && (
            <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              视图：{view} · 命中{' '}
              <strong className="num" style={{ color: 'var(--ink)' }}>
                {data.total.toLocaleString()}
              </strong>{' '}
              条
              {data.slice_stats.with_pay_count > 0 && (
                <span>
                  {' '}
                  · 含往届薪资{' '}
                  <strong className="num" style={{ color: 'var(--pay)' }}>
                    {data.slice_stats.with_pay_count}
                  </strong>{' '}
                  条
                </span>
              )}
              {data.slice_stats.urgent_count > 0 && (
                <span>
                  {' '}
                  · 即将截止{' '}
                  <strong className="num" style={{ color: 'var(--warn)' }}>
                    {data.slice_stats.urgent_count}
                  </strong>{' '}
                  条
                </span>
              )}
            </div>
          )}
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

      {/* Job Cards */}
      {loading && !data ? (
        <div className="loading-state">正在检索 2027 届校园招聘岗位库…</div>
      ) : data && data.items.length > 0 ? (
        <>
          <div className="job-list">
            {data.items.map((job, idx) => {
              const tracked = trackedByJobKey.get(job.unique_key);
              const applyIsUrl = isHttpUrl(job.apply_url);
              const sourceIsUrl = isHttpUrl(job.source_url);
              const hasDistinctSource = sourceIsUrl && job.source_url !== job.apply_url;
              const linkEmployerName = job.pay_hint?.employer_name || job.matched_employer || '';
              const isBusy = busyKey === job.unique_key;

              return (
                <article
                  key={job.unique_key}
                  className={`job-card stagger-item ${job.is_urgent ? 'job-card-urgent' : ''} ${
                    job.is_expired ? 'job-card-expired' : ''
                  }`}
                  style={{ animationDelay: `${Math.min(idx, 9) * 22}ms` }}
                >
                  <div className="job-card-main">
                    <div className="job-card-head">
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
                        size="sm"
                      />
                      {linkEmployerName ? (
                        <button
                          type="button"
                          className="link-btn job-company-name"
                          onClick={() =>
                            onSelectEmployer(linkEmployerName, job.matched_master_id || undefined)
                          }
                          title="点击查看该企业往届岗位薪资与真实 Offer 档案"
                        >
                          {job.company_name}
                        </button>
                      ) : (
                        <span className="job-company-name">{job.company_name}</span>
                      )}

                      <OwnershipBadge ownership={job.ownership} />
                      {job.finance_tag && <span className="badge badge-neutral">金融行业</span>}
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
                      {job.apply_channel && (
                        <span className="badge badge-channel">{job.apply_channel}</span>
                      )}
                      {job.is_latest && (
                        <span className="badge badge-accent">
                          <Flame size={11} /> 最新发布
                        </span>
                      )}
                      {tracked && (
                        <button
                          type="button"
                          className="badge badge-accent"
                          style={{ cursor: 'pointer' }}
                          onClick={onGoTracker}
                          title="已在你的投递管理清单中，点击前往管理"
                        >
                          <ClipboardCheck size={11} /> 已在清单：{STAGE_LABEL[tracked.stage]}
                        </button>
                      )}
                      {job.pay_hint && (
                        <button
                          type="button"
                          className="badge badge-pay job-pay-link"
                          onClick={() =>
                            onSelectEmployer(
                              job.pay_hint!.employer_name,
                              job.pay_hint!.master_id || undefined
                            )
                          }
                          title="点击查看完整往届薪资与 Offer 实证"
                        >
                          <Sparkles size={11} /> {job.pay_hint.pay_badge} ↗
                        </button>
                      )}
                    </div>

                    <div className="job-positions">
                      <Briefcase size={14} color="var(--accent)" style={{ flexShrink: 0, marginTop: 3 }} />
                      <span>{job.positions || '详见官方校招公告'}</span>
                    </div>

                    {job.majors && (
                      <div className="job-majors">
                        <strong>专业要求：</strong>
                        {job.majors}
                      </div>
                    )}

                    <div className="job-meta-row">
                      {job.locations && (
                        <span className="job-meta-item" title={job.locations}>
                          <MapPin size={13} color="var(--ink-muted)" />
                          {job.locations.length > 34
                            ? `${job.locations.slice(0, 34)}…`
                            : job.locations}
                        </span>
                      )}
                      <span className="job-meta-item">
                        <GraduationCap size={13} color="var(--ink-muted)" />
                        {job.degree_raw || job.degree_norm}
                      </span>
                      {job.cohort && <span className="badge badge-neutral">{job.cohort}</span>}
                      {job.batch_tags.slice(0, 3).map((bt) => (
                        <span key={bt} className="badge badge-neutral">
                          {bt}
                        </span>
                      ))}
                      {job.publish_date && (
                        <span className="job-meta-item num">
                          <Calendar size={12} color="var(--ink-muted)" /> 发布 {job.publish_date}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Action Panel */}
                  <div className="job-card-side">
                    <div className="job-deadline-box">
                      <span className="job-deadline-label">截止时间</span>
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
                      {job.is_expired ? (
                        <span className="job-ddl-sub expired">已过截止日</span>
                      ) : job.days_left === 0 ? (
                        <span className="job-ddl-sub urgent">今日闭网</span>
                      ) : job.days_left != null && job.days_left > 0 && job.days_left <= 7 ? (
                        <span className="job-ddl-sub urgent">距截止剩 {job.days_left} 天</span>
                      ) : null}
                    </div>

                    <div className="job-actions">
                      {job.apply_email && !applyIsUrl ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                          onClick={() => copyEmail(job)}
                          title={`点击复制投递邮箱：${job.apply_email}`}
                        >
                          {copiedEmailKey === job.unique_key ? (
                            <>
                              <Check size={12} /> 已复制邮箱
                            </>
                          ) : (
                            <>
                              <Mail size={12} /> 复制投递邮箱
                            </>
                          )}
                        </button>
                      ) : applyIsUrl ? (
                        <a
                          href={job.apply_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                        >
                          {job.apply_channel === '公众号'
                            ? '查看公众号'
                            : job.apply_channel === '北森系统' || job.apply_channel === 'Moka系统'
                              ? `${job.apply_channel.replace('系统', '')}直达`
                              : '网申直达'}{' '}
                          <ExternalLink size={12} />
                        </a>
                      ) : job.apply_url ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                          onClick={() => copyApply(job)}
                          title={job.apply_url}
                        >
                          {copiedKey === job.unique_key ? (
                            <>
                              <Check size={12} /> 已复制投递方式
                            </>
                          ) : (
                            <>
                              <Copy size={12} /> 复制投递方式
                            </>
                          )}
                        </button>
                      ) : sourceIsUrl ? (
                        <a
                          href={job.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm"
                          style={{ width: '100%' }}
                        >
                          查看公告 <ExternalLink size={12} />
                        </a>
                      ) : null}

                      {job.apply_email && applyIsUrl && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ width: '100%' }}
                          onClick={() => copyEmail(job)}
                          title={`复制邮箱：${job.apply_email}`}
                        >
                          {copiedEmailKey === job.unique_key ? (
                            <>
                              <Check size={12} /> 已复制邮箱
                            </>
                          ) : (
                            <>
                              <Mail size={12} /> 复制邮箱
                            </>
                          )}
                        </button>
                      )}

                      <div style={{ display: 'flex', gap: 6, width: '100%' }}>
                        {!tracked ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1 }}
                              disabled={isBusy}
                              onClick={() => handleQuickTrack(job, 'wishlist')}
                              title="加入「我的投递」待投递清单"
                            >
                              <Plus size={12} /> 待投递
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              disabled={isBusy}
                              onClick={() => handleQuickTrack(job, 'applied')}
                              title="直接记录为已网申（自动记今日投递）"
                            >
                              已投
                            </button>
                          </>
                        ) : tracked.stage === 'wishlist' ? (
                          <button
                            type="button"
                            className="btn btn-sm track-active"
                            style={{ flex: 1 }}
                            disabled={isBusy}
                            onClick={() => handleQuickTrack(job, 'applied')}
                            title="推进为「已网申」"
                          >
                            <Bookmark size={12} /> 标为已投 →
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm track-active"
                            style={{ flex: 1 }}
                            onClick={onGoTracker}
                          >
                            <Check size={12} /> {STAGE_LABEL[tracked.stage]}
                          </button>
                        )}

                        {hasDistinctSource && (
                          <a
                            href={job.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm"
                            title="查看原始招聘公告"
                          >
                            公告
                          </a>
                        )}

                        {linkEmployerName && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="查看企业往届薪资与真实 Offer"
                            onClick={() =>
                              onSelectEmployer(linkEmployerName, job.matched_master_id || undefined)
                            }
                          >
                            <Building2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="pagination">
            <span>
              共 <strong className="num">{data.total.toLocaleString()}</strong> 条岗位 · 第{' '}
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
          <p style={{ margin: '0 0 12px' }}>当前筛选条件下未命中 2027 届岗位记录。</p>
          <button type="button" className="btn btn-primary" onClick={resetFilters}>
            清空筛选条件
          </button>
        </div>
      )}
    </div>
  );
}
