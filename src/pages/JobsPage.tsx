import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Briefcase,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  Search,
  SlidersHorizontal,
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
import { CompanyLogo } from '../components/CompanyMonogram';
import { JobDetailContent, JobDetailDrawer } from '../components/JobDetailDrawer';
import { JobFilterSheet } from '../components/JobFilterSheet';
import {
  formatCompactCities,
  formatCompactMajorLine,
  formatHeroPayBadge,
  parseJobRoles,
} from '../utils/jobFormat';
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

const PRIMARY_VIEWS: Array<{ value: string; label: string }> = [
  { value: '全部岗位', label: '全部' },
  { value: '最新发布', label: '最新' },
  { value: '即将截止', label: '即将截止' },
  { value: '实习岗位', label: '实习' },
];

const OWNERSHIP_VIEWS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部性质' },
  { value: '央国企', label: '央国企' },
  { value: '民企', label: '民企' },
  { value: '外企及合资', label: '外企' },
  { value: '银行金融', label: '金融' },
  { value: '事业单位及社会机构', label: '事业编' },
  { value: '其他岗位', label: '其他' },
];

const PRIMARY_VIEW_SET = new Set(PRIMARY_VIEWS.map((v) => v.value));
const OWNERSHIP_VIEW_SET = new Set(OWNERSHIP_VIEWS.filter((v) => v.value).map((v) => v.value));

function splitInitialView(rawView: string, rawOwnership: string): { view: string; ownership: string } {
  if (OWNERSHIP_VIEW_SET.has(rawView)) {
    return { view: '全部岗位', ownership: rawOwnership || rawView };
  }
  return {
    view: PRIMARY_VIEW_SET.has(rawView) ? rawView : '全部岗位',
    ownership: rawOwnership || '',
  };
}

const SORT_CYCLE: Array<{ value: string; short: string }> = [
  { value: 'latest', short: '最新' },
  { value: 'pay_first', short: '含薪优先' },
  { value: 'urgent', short: '截止优先' },
];

const HOT_JOB_KEYWORDS = ['AI大模型', '芯片', '量化', '机器人', '银行', '央国企', '算法'];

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
  initialQuery = '',
  initialQuerySeq = 0,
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
  initialQuery?: string;
  initialQuerySeq?: number;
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
  const initSplit = splitInitialView(
    initialHashParams.get('view') || initialView,
    initialHashParams.get('ownership') || ''
  );
  const [view, setView] = useState(() => initSplit.view);
  const [ownership, setOwnership] = useState(() => initSplit.ownership);
  const [ownMenuOpen, setOwnMenuOpen] = useState(false);
  const ownMenuRef = useRef<HTMLDivElement>(null);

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
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  // Desktop master-detail selected key + Mobile/Tablet slide-over drawer record
  const [selectedJobKey, setSelectedJobKey] = useState('');
  const [mobileDrawerJob, setMobileDrawerJob] = useState<Job2027Record | null>(null);

  // Porcelain mist canvas tint (#f6f4f9) so borderless pure-white cards lift organically
  useEffect(() => {
    document.body.classList.add('page-jobs-mist');
    return () => {
      document.body.classList.remove('page-jobs-mist');
    };
  }, []);

  useEffect(() => {
    const next = splitInitialView(initialView, '');
    setView(next.view);
    if (next.ownership) setOwnership(next.ownership);
    setPage(1);
    setProfileApplied(false);
    if (next.view === '即将截止') setSort('urgent');
    else setSort('latest');
  }, [initialView]);

  // Dismiss ownership popover on outside click / Escape
  useEffect(() => {
    if (!ownMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (ownMenuRef.current && !ownMenuRef.current.contains(e.target as Node)) {
        setOwnMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOwnMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ownMenuOpen]);

  const lastQuerySeqRef = useRef(initialQuerySeq);
  useEffect(() => {
    if (initialQuerySeq !== lastQuerySeqRef.current) {
      lastQuerySeqRef.current = initialQuerySeq;
      setQ(initialQuery);
      setPage(1);
      setProfileApplied(false);
    }
  }, [initialQuery, initialQuerySeq]);

  // Keep active filters synced in URL hash
  useEffect(() => {
    patchCurrentHashParams(
      {
        view: view === '全部岗位' ? undefined : view,
        ownership: ownership || undefined,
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
  }, [view, ownership, q, city, degree, batch, cohort, hasDeadline, hasPay, hideExpired, sort]);

  // Keep desktop split pane synced with first loaded job whenever list refreshes
  useEffect(() => {
    const list = data?.items || [];
    if (list.length === 0) {
      setSelectedJobKey('');
      return;
    }
    if (!list.some((item) => item.unique_key === selectedJobKey)) {
      setSelectedJobKey(list[0].unique_key);
    }
  }, [data, selectedJobKey]);

  const activeDesktopJob = useMemo(() => {
    const list = data?.items || [];
    return list.find((j) => j.unique_key === selectedJobKey) || list[0] || null;
  }, [data, selectedJobKey]);

  function applyMyProfile() {
    if (!profile?.configured) {
      onOpenProfileModal();
      return;
    }
    const targetSplit = splitInitialView(profile.preferred_ownership || '全部岗位', '');
    setView(targetSplit.view);
    setOwnership(targetSplit.ownership);
    const citiesJoined = (profile.target_cities || []).filter(Boolean).join(',');
    setCity(citiesJoined);
    setCohort(profile.cohort || '');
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
          ownership,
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
  }, [view, ownership, q, city, degree, batch, cohort, hasDeadline, hasPay, hideExpired, sort, page]);

  function resetFilters() {
    setOwnership('');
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

  function toggleCity(target: string) {
    if (selectedCities.includes(target)) {
      setCity(selectedCities.filter((c) => c !== target).join(','));
    } else {
      setCity([...selectedCities, target].join(','));
    }
    setPage(1);
  }

  function cycleSort() {
    const idx = SORT_CYCLE.findIndex((s) => s.value === sort);
    const next = SORT_CYCLE[(idx + 1) % SORT_CYCLE.length];
    setSort(next.value);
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

  function handleSelectCard(job: Job2027Record) {
    setSelectedJobKey(job.unique_key);
    if (window.innerWidth < 1024) {
      setMobileDrawerJob(job);
    }
  }

  const hasFilters = Boolean(ownership || q || city || degree || batch || cohort || hasDeadline || hasPay || hideExpired);
  const sheetFilterCount =
    (ownership ? 1 : 0) +
    selectedCities.length +
    (degree ? 1 : 0) +
    (batch ? 1 : 0) +
    (cohort ? 1 : 0) +
    (hasPay ? 1 : 0) +
    (hasDeadline ? 1 : 0) +
    (hideExpired ? 1 : 0);

  const currentSortShort = SORT_CYCLE.find((s) => s.value === sort)?.short || '最新';
  const currentOwnershipShort =
    OWNERSHIP_VIEWS.find((o) => o.value === ownership)?.label || '性质';

  return (
    <div className="jobs-redesign">
      {/* 2-Row Minimal Velvet-Plum Search Console */}
      <section className="jobs-velvet-console" aria-label="2027 校招检索台">
        <div className="jvc-bg-layer" aria-hidden="true" />

        <div className="jvc-top-row">
          <div className="jvc-title-stack">
            <span className="jvc-eyebrow num">CAMPUS 2027</span>
            <h1>校招广场</h1>
          </div>

          <div className="jvc-top-actions">
            <button
              type="button"
              className={`jvc-glass-btn ${profileApplied ? 'is-gold' : ''}`}
              onClick={applyMyProfile}
            >
              <Sparkles size={12} />
              <span>{profile?.configured ? '画像筛岗' : '设置画像'}</span>
            </button>
            <button type="button" className="jvc-glass-btn" onClick={onGoTracker}>
              <ClipboardCheck size={12} />
              <span>
                投递台 <em className="num">{totalTrackedCount}</em>
              </span>
            </button>
          </div>
        </div>

        {/* Row 2: Pure White Search Input + Explicit Filter Trigger + Focus Hot Popover */}
        <div className="jvc-search-row">
          <div className="jvc-search-box search-input-clearable">
            <Search size={15} className="search-input-icon" />
            <input
              value={q}
              placeholder="搜公司、岗位、专业或城市…"
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              onChange={(e) => {
                setQ(e.target.value);
                setProfileApplied(false);
                setPage(1);
              }}
            />
            {q && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => {
                  setQ('');
                  setProfileApplied(false);
                  setPage(1);
                }}
                aria-label="清空搜索"
              >
                <X size={13} />
              </button>
            )}

            {/* Clean Focus-Only Hot Keyword Popover */}
            {searchFocused && !q && (
              <div
                className="jvc-hot-popover"
                onMouseDown={(e) => e.preventDefault()}
              >
                <span className="jvc-hot-popover-label">热门直达</span>
                <div className="jvc-hot-popover-chips">
                  {HOT_JOB_KEYWORDS.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      className="jvc-hot-pop-chip"
                      onClick={() => {
                        setQ(kw);
                        setSearchFocused(false);
                        setPage(1);
                      }}
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`jvc-filter-btn ${sheetFilterCount > 0 ? 'is-active' : ''}`}
            onClick={() => setFilterSheetOpen(true)}
          >
            <SlidersHorizontal size={13} />
            <span>筛选</span>
            {sheetFilterCount > 0 && <em className="num">{sheetFilterCount}</em>}
          </button>
        </div>
      </section>

      {/* Scheme A: Zero-Scroll 4-Segment Primary Control + Ownership Popover & Quiet Bar */}
      <div className="jobs-toolbar-unified">
        <nav className="jobs-primary-seg" role="tablist" aria-label="校招主视图">
          {PRIMARY_VIEWS.map((pv) => {
            const isActive = view === pv.value;
            return (
              <button
                key={pv.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`jobs-seg-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  setView(pv.value);
                  setSort(pv.value === '即将截止' ? 'urgent' : 'latest');
                  setPage(1);
                }}
              >
                {pv.label}
              </button>
            );
          })}
        </nav>

        <div className="jobs-quiet-bar">
          <div className="jobs-quiet-left">
            {/* Ownership Dropdown Pill */}
            <div className="jobs-own-wrap" ref={ownMenuRef}>
              <button
                type="button"
                className={`jobs-qpill ${ownership ? 'is-plum' : ''}`}
                aria-expanded={ownMenuOpen}
                onClick={() => setOwnMenuOpen((v) => !v)}
              >
                <span>{ownership ? currentOwnershipShort : '性质'}</span>
                <ChevronDown
                  size={12}
                  style={{
                    transform: ownMenuOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.16s ease',
                  }}
                />
              </button>

              {ownMenuOpen && (
                <div className="jobs-own-popover" role="menu" aria-label="按单位性质筛选">
                  {OWNERSHIP_VIEWS.map((opt) => {
                    const active = ownership === opt.value;
                    return (
                      <button
                        key={opt.value || 'all'}
                        type="button"
                        role="menuitem"
                        className={`jobs-own-item ${active ? 'is-active' : ''}`}
                        onClick={() => {
                          setOwnership(opt.value);
                          setOwnMenuOpen(false);
                          setPage(1);
                        }}
                      >
                        <span>{opt.label}</span>
                        {active && <Check size={12} />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`jobs-qpill ${sort !== 'latest' ? 'is-plum' : ''}`}
              onClick={cycleSort}
              title="点击切换排序方式"
            >
              <ArrowUpDown size={11} />
              <span>{currentSortShort}</span>
            </button>

            <button
              type="button"
              className={`jobs-qpill ${hasPay ? 'is-gold' : ''}`}
              onClick={() => {
                setHasPay((v) => !v);
                setPage(1);
              }}
            >
              <Sparkles size={11} />
              <span>含薪资</span>
            </button>

            {selectedCities.map((c) => (
              <button
                key={c}
                type="button"
                className="jobs-qpill is-plum"
                onClick={() => toggleCity(c)}
                title="点击移除"
              >
                <span>{c}</span>
                <X size={10} />
              </button>
            ))}

            {degree && (
              <button
                type="button"
                className="jobs-qpill is-plum"
                onClick={() => {
                  setDegree('');
                  setPage(1);
                }}
              >
                <span>{degree}</span>
                <X size={10} />
              </button>
            )}

            {batch && (
              <button
                type="button"
                className="jobs-qpill is-plum"
                onClick={() => {
                  setBatch('');
                  setPage(1);
                }}
              >
                <span>{batch}</span>
                <X size={10} />
              </button>
            )}

            {cohort && (
              <button
                type="button"
                className="jobs-qpill is-plum"
                onClick={() => {
                  setCohort('');
                  setPage(1);
                }}
              >
                <span>{cohort}</span>
                <X size={10} />
              </button>
            )}

            {hasFilters && (
              <button type="button" className="jobs-reset-link" onClick={resetFilters}>
                清空
              </button>
            )}
          </div>

          {data && (
            <span className="jobs-quiet-total num">
              {data.total.toLocaleString()} 岗
            </span>
          )}
        </div>
      </div>

      {apiError && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            background: 'var(--warn-soft)',
            borderColor: '#efc4b8',
            color: 'var(--warn)',
            fontSize: 13,
          }}
        >
          本地数据接口加载异常：{apiError}
        </div>
      )}

      {/* Main Content: Master-Detail Split Workspace on Desktop, Single Feed + Drawer on Mobile */}
      {loading && !data ? (
        <div className="jobs-split-workspace">
          <div className="jobs-split-list">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="skeleton-card" style={{ height: 146 }} />
            ))}
          </div>
          <div className="jobs-split-detail">
            <div className="skeleton-card" style={{ height: 520 }} />
          </div>
        </div>
      ) : data && data.items.length > 0 ? (
        <div className="jobs-split-workspace">
          {/* Left Feed: Borderless Calm Ceramic Cards (Zero Left Color Stripe) */}
          <div className="jobs-split-list-col">
            <div
              className="jobs-split-list"
              style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.16s ease' }}
            >
              {data.items.map((job, idx) => {
                const tracked = trackedByJobKey.get(job.unique_key);
                const applyIsUrl = isHttpUrl(job.apply_url);
                const sourceIsUrl = isHttpUrl(job.source_url);
                const linkEmployerName = job.pay_hint?.employer_name || job.matched_employer || '';
                const isBusy = busyKey === job.unique_key;
                const isSelected = activeDesktopJob?.unique_key === job.unique_key;
                const parsedRoles = parseJobRoles(job.positions, job.job_type);
                const compactCities = formatCompactCities(job.locations, 2);
                const compactMajor = formatCompactMajorLine(job.majors);
                const heroPay = job.pay_hint ? formatHeroPayBadge(job.pay_hint.pay_badge) : null;

                // Unified calm subtitle chain (replaces mixed gray/purple/plain badges)
                const subTokens = [job.ownership, job.batch_tags[0]].filter(Boolean);

                return (
                  <article
                    key={job.unique_key}
                    className={`jcard stagger-item ${isSelected ? 'is-selected' : ''} ${
                      job.is_expired ? 'is-expired' : ''
                    }`}
                    style={{ animationDelay: `${Math.min(idx, 8) * 18}ms` }}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectCard(job)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectCard(job);
                      }
                    }}
                    aria-label={`查看 ${job.company_name} 校招详情`}
                  >
                    {/* Tier 1: Company Identity (Left) + Hero Matte-Gold Salary / Urgent Signal (Right) */}
                    <div className="jcard-top">
                      <div className="jcard-company-col">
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
                        <div className="jcard-company-text">
                          <h3 className="jcard-name" title={job.company_name}>
                            {job.company_name}
                          </h3>
                          <div className="jcard-subchain">
                            <span>{subTokens.join(' · ') || '校招单位'}</span>
                            {job.is_latest && (
                              <span className="jcard-new-dot-label">
                                <i aria-hidden="true" />
                                新发布
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="jcard-hero-right">
                        {heroPay && job.pay_hint ? (
                          <button
                            type="button"
                            className="jcard-pay-hero"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectEmployer(
                                job.pay_hint!.employer_name,
                                job.pay_hint!.master_id || undefined
                              );
                            }}
                            title="点击查看完整往届薪资与真实 Offer"
                          >
                            <strong className="num">
                              {heroPay.value}
                              {heroPay.hasAnnualUnit && <small className="jcard-pay-unit">/年</small>}
                            </strong>
                            <span>{heroPay.label} ↗</span>
                          </button>
                        ) : job.is_expired ? (
                          <span className="jcard-ddl-pill is-expired">已截网</span>
                        ) : job.is_urgent ? (
                          <span className="jcard-ddl-pill is-urgent num">
                            {job.days_left === 0
                              ? '今日截止'
                              : job.days_left != null
                                ? `剩 ${job.days_left} 天`
                                : '即将截止'}
                          </span>
                        ) : job.deadline_date ? (
                          <span className="jcard-ddl-pill num">{job.deadline_date.slice(5)} 止</span>
                        ) : null}
                      </div>
                    </div>

                    {/* Tier 2: Bounded Roles Preview + Single-Line Meta */}
                    <div className="jcard-mid">
                      {parsedRoles.isList ? (
                        <div className="jcard-roles-row">
                          {parsedRoles.roles.slice(0, 2).map((role) => (
                            <span key={role} className="jcard-role-pill" title={role}>
                              {role.length > 11 ? `${role.slice(0, 11)}…` : role}
                            </span>
                          ))}
                          {parsedRoles.roles.length > 2 && (
                            <span className="jcard-role-more num">
                              +{parsedRoles.roles.length - 2}岗
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="jcard-roles-clamp">
                          <Briefcase size={12} color="var(--accent)" style={{ flexShrink: 0, marginTop: 3 }} />
                          <span>{parsedRoles.fallbackText}</span>
                        </p>
                      )}

                      <div className="jcard-meta-line">
                        {compactCities.display && (
                          <span className="jcard-meta-item" title={job.locations}>
                            <MapPin size={11} />
                            {compactCities.display}
                          </span>
                        )}
                        <span className="jcard-meta-item">
                          <GraduationCap size={11} />
                          {job.degree_norm || job.degree_raw}
                        </span>
                        {compactMajor && (
                          <span className="jcard-meta-major" title={job.majors}>
                            · {compactMajor}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Tier 3: Quiet Deadline + 2 Minimal Actions (No Redundant 详情› Text) */}
                    <div className="jcard-foot">
                      <span
                        className={`jcard-foot-ddl num ${
                          job.is_expired ? 'is-expired' : job.is_urgent ? 'is-urgent' : ''
                        }`}
                      >
                        <Clock size={11} />
                        {job.is_expired
                          ? '已截网'
                          : job.deadline_date || job.deadline_text || '招满即止'}
                      </span>

                      <div
                        className="jcard-foot-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!tracked ? (
                          <button
                            type="button"
                            className="jcard-btn-ghost"
                            disabled={isBusy}
                            onClick={() => handleQuickTrack(job, 'wishlist')}
                            title="收藏至「我的投递」待投递清单"
                          >
                            <Bookmark size={12} />
                            <span>待投递</span>
                          </button>
                        ) : tracked.stage === 'wishlist' ? (
                          <button
                            type="button"
                            className="jcard-btn-ghost is-tracked"
                            disabled={isBusy}
                            onClick={() => handleQuickTrack(job, 'applied')}
                            title="点击推进为「已网申」"
                          >
                            <Check size={12} />
                            <span>标为已投</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="jcard-btn-ghost is-tracked"
                            onClick={onGoTracker}
                            title="查看我的投递进度"
                          >
                            <Check size={12} />
                            <span>{STAGE_LABEL[tracked.stage]}</span>
                          </button>
                        )}

                        {job.apply_email && !applyIsUrl ? (
                          <button
                            type="button"
                            className="jcard-btn-plum"
                            onClick={() => copyEmail(job)}
                            title={`复制投递邮箱：${job.apply_email}`}
                          >
                            {copiedEmailKey === job.unique_key ? (
                              <>
                                <Check size={12} /> 已复制
                              </>
                            ) : (
                              <>
                                <Mail size={12} /> 邮箱
                              </>
                            )}
                          </button>
                        ) : applyIsUrl ? (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="jcard-btn-plum"
                          >
                            {job.apply_channel === '北森系统' || job.apply_channel === 'Moka系统'
                              ? `${job.apply_channel.replace('系统', '')}直达`
                              : '网申直达'}
                            <ExternalLink size={11} />
                          </a>
                        ) : job.apply_url ? (
                          <button
                            type="button"
                            className="jcard-btn-plum"
                            onClick={() => copyApply(job)}
                            title={job.apply_url}
                          >
                            {copiedKey === job.unique_key ? (
                              <>
                                <Check size={12} /> 已复制
                              </>
                            ) : (
                              <>
                                <Copy size={12} /> 投递方式
                              </>
                            )}
                          </button>
                        ) : sourceIsUrl ? (
                          <a
                            href={job.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="jcard-btn-plum"
                          >
                            看公告 <ExternalLink size={11} />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="pagination jobs-pagination">
              <span>
                共 <strong className="num">{data.total.toLocaleString()}</strong> 条 · 第{' '}
                <strong className="num">{data.page}</strong>/{data.total_pages} 页
              </span>
              <div className="pagination-btns">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={data.page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  上一页
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={data.page >= data.total_pages}
                  onClick={() => {
                    setPage((p) => Math.min(data.total_pages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  下一页
                </button>
              </div>
            </div>
          </div>

          {/* Right Sticky Split Pane (Desktop >= 1024px Only) */}
          <aside className="jobs-split-detail" aria-label="岗位详情面板">
            <JobDetailContent
              mode="panel"
              job={activeDesktopJob}
              tracked={activeDesktopJob ? trackedByJobKey.get(activeDesktopJob.unique_key) : undefined}
              busy={activeDesktopJob ? busyKey === activeDesktopJob.unique_key : false}
              onQuickTrack={handleQuickTrack}
              onGoTracker={onGoTracker}
              onSelectEmployer={onSelectEmployer}
            />
          </aside>
        </div>
      ) : (
        <div className="empty-state">
          <p style={{ margin: '0 0 12px' }}>当前筛选条件下未命中 2027 届岗位记录。</p>
          <button type="button" className="btn btn-primary" onClick={resetFilters}>
            清空筛选条件
          </button>
        </div>
      )}

      {/* All-Capsule Advanced Filter Sheet */}
      <JobFilterSheet
        open={filterSheetOpen}
        facets={facets}
        view={view}
        ownership={ownership}
        selectedCities={selectedCities}
        degree={degree}
        batch={batch}
        cohort={cohort}
        sort={sort}
        hasPay={hasPay}
        hasDeadline={hasDeadline}
        hideExpired={hideExpired}
        totalMatched={data?.total}
        onChangeOwnership={(v) => {
          setOwnership(v);
          setPage(1);
        }}
        onToggleCity={toggleCity}
        onClearCities={() => {
          setCity('');
          setPage(1);
        }}
        onChangeDegree={(v) => {
          setDegree(v);
          setPage(1);
        }}
        onChangeBatch={(v) => {
          setBatch(v);
          setPage(1);
        }}
        onChangeCohort={(v) => {
          setCohort(v);
          setPage(1);
        }}
        onChangeSort={(v) => {
          setSort(v);
          setPage(1);
        }}
        onToggleHasPay={() => {
          setHasPay((v) => !v);
          setPage(1);
        }}
        onToggleHasDeadline={() => {
          setHasDeadline((v) => !v);
          setPage(1);
        }}
        onToggleHideExpired={() => {
          setHideExpired((v) => !v);
          setPage(1);
        }}
        onResetAll={resetFilters}
        onClose={() => setFilterSheetOpen(false)}
      />

      {/* Mobile & Tablet Slide-Over Detail Drawer (< 1024px) */}
      <JobDetailDrawer
        job={mobileDrawerJob}
        tracked={mobileDrawerJob ? trackedByJobKey.get(mobileDrawerJob.unique_key) : undefined}
        busy={mobileDrawerJob ? busyKey === mobileDrawerJob.unique_key : false}
        onClose={() => setMobileDrawerJob(null)}
        onQuickTrack={handleQuickTrack}
        onGoTracker={onGoTracker}
        onSelectEmployer={onSelectEmployer}
      />
    </div>
  );
}
