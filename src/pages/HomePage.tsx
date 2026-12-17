import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  Check,
  Flame,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  api,
  type ApplicationInput,
  type FlagshipEmployerItem,
  type Job2027Record,
  type JobsCalendarResponse,
  type OverviewResponse,
  type TrackedApplication,
  type TrackerListResponse,
  type UserProfile,
} from '../api/client';
import { CompanyLogo } from '../components/CompanyMonogram';
import { EmployerAtlasBento } from '../components/EmployerAtlasBento';
import type { NavTab } from '../components/Header';
import { CountUp, MagneticButton } from '../components/MotionPrimitives';
import { OfferWorkbenchCard } from '../components/OfferWorkbenchCard';
import { useScrollReveal } from '../components/SpotlightCard';
import { WaterwoodGrowthBackdrop } from '../components/WaterwoodGrowthBackdrop';

type TrackId = 'all' | 'tech' | 'chip' | 'soe' | 'finance';
type DegreeKey = 'ug' | 'ms' | 'phd';

interface DegreeBand {
  p25: number;
  median: number;
  p75: number;
}

interface CareerTrack {
  id: TrackId;
  label: string;
  shortLabel: string;
  majorMatch: string;
  jobsView: string;
  employers: string[];
  bands: Record<DegreeKey, DegreeBand>;
}

const DEGREE_LABEL: Record<DegreeKey, string> = {
  ug: '本科',
  ms: '硕士',
  phd: '博士',
};

const TRACKS: CareerTrack[] = [
  {
    id: 'all',
    label: '全行业精选',
    shortLabel: '全行业',
    majorMatch: '计算机',
    jobsView: '即将截止',
    employers: ['华为', '字节跳动', '腾讯', '中芯国际', '比亚迪', '国家电网'],
    bands: {
      ug: { p25: 18.0, median: 26.8, p75: 37.5 },
      ms: { p25: 25.0, median: 35.6, p75: 49.0 },
      phd: { p25: 40.0, median: 54.0, p75: 76.0 },
    },
  },
  {
    id: 'tech',
    label: 'AI 与互联网',
    shortLabel: 'AI互联',
    majorMatch: '计算机',
    jobsView: '最新发布',
    employers: ['字节跳动', '腾讯', '阿里巴巴', '美团', '小红书', '米哈游'],
    bands: {
      ug: { p25: 24.0, median: 34.2, p75: 46.5 },
      ms: { p25: 30.0, median: 41.4, p75: 57.7 },
      phd: { p25: 48.0, median: 65.0, p75: 90.0 },
    },
  },
  {
    id: 'chip',
    label: '芯片与硬科技',
    shortLabel: '硬科技',
    majorMatch: '电子',
    jobsView: '全部岗位',
    employers: ['华为海思', '中芯国际', '大疆', '比亚迪', '宁德时代', '英伟达'],
    bands: {
      ug: { p25: 19.5, median: 26.5, p75: 35.0 },
      ms: { p25: 26.0, median: 34.5, p75: 46.8 },
      phd: { p25: 42.0, median: 58.0, p75: 80.0 },
    },
  },
  {
    id: 'soe',
    label: '央国企与电网',
    shortLabel: '央国企',
    majorMatch: '电气',
    jobsView: '央国企',
    employers: ['国家电网', '南方电网', '中国移动', '中电科14所', '中国石油', '中国中车'],
    bands: {
      ug: { p25: 14.0, median: 18.8, p75: 25.0 },
      ms: { p25: 17.5, median: 23.2, p75: 31.0 },
      phd: { p25: 28.0, median: 36.5, p75: 48.0 },
    },
  },
  {
    id: 'finance',
    label: '银行与金融',
    shortLabel: '金融',
    majorMatch: '金融',
    jobsView: '银行金融',
    employers: ['招商银行', '中国工商银行', '中国银行', '中信证券', '中金公司', '蚂蚁集团'],
    bands: {
      ug: { p25: 15.0, median: 21.0, p75: 29.5 },
      ms: { p25: 19.0, median: 26.8, p75: 38.0 },
      phd: { p25: 32.0, median: 44.0, p75: 60.0 },
    },
  },
];

function formatLocalToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return {
    year: y,
    monthNum: now.getMonth() + 1,
    monthKey: `${y}-${m}`,
    todayIso: `${y}-${m}-${d}`,
    todayDay: now.getDate(),
  };
}

const FEED_VIEWS = [
  { key: '最新发布', label: '最新发布' },
  { key: '即将截止', label: '即将截止' },
  { key: '央国企', label: '央国企' },
  { key: '实习岗位', label: '实习提前批' },
] as const;

function buildHomeJobPayload(job: Job2027Record): ApplicationInput {
  return {
    job_unique_key: job.unique_key,
    company_name: job.company_name,
    matched_employer: job.pay_hint?.employer_name || job.matched_employer || '',
    matched_master_id: job.pay_hint?.master_id ?? job.matched_master_id ?? null,
    ownership: job.ownership,
    position: (job.positions || '').slice(0, 120),
    city: (job.locations || '').slice(0, 60),
    batch: (job.batch_tags || []).join(' / ') || job.job_type,
    cohort: job.cohort || '2027届',
    stage: 'wishlist',
    priority: 'target',
    apply_url: job.apply_url,
    source_url: job.source_url,
    deadline_date: job.deadline_date,
    deadline_text: job.deadline_text,
  };
}

const ROLE_BUCKETS: Array<[RegExp, string]> = [
  [/大模型|AI|人工智能|算法|机器学习|深度学习|NLP|视觉/, 'AI算法'],
  [/芯片|IC|半导体|微电子|集成电路|模拟|数字前端|数字后端|验证/, '芯片IC'],
  [/嵌入式|固件|驱动|FPGA|单片机/, '嵌入式'],
  [/硬件|电路|射频|天线|PCB|电源|结构/, '硬件工程'],
  [/软件|开发|后端|前端|全栈|Java|C\+\+|Python|云|架构|系统/, '软件研发'],
  [/测试|测开|质量|品质|QA/, '质量测开'],
  [/通信|网络|5G|信号|协议/, '通信网络'],
  [/电气|电力|电网|自动化|控制|plc|能源|储能|电池|光伏/, '电气能源'],
  [/机械|车辆|汽车|智能驾驶|智驾|底盘|热管理|制造|工艺/, '机械制造'],
  [/产品|PM|交互|设计|UI|UX/, '产品设计'],
  [/数据|分析|商业分析|BI/, '数据分析'],
  [/金融|投研|投资|风控|银行|证券|管培|财富|精算/, '金融投研'],
  [/医药|临床|生物|化学|材料|药学/, '医药材料'],
  [/供应链|采购|物流|计划/, '供应链'],
  [/研发|技术|工程/, '技术研发'],
  [/市场|营销|销售|FAE|解决方案|售前/, '市场方案'],
  [/运营|电商|内容/, '运营'],
  [/管培/, '管培生'],
  [/职能|人力|财务|法务|行政/, '职能支持'],
];

function extractCleanRoleSummary(positionsRaw: string, fallbackType: string): string {
  const src = (positionsRaw || '').trim();
  if (!src) return fallbackType || '多方向校招';

  const matched: string[] = [];
  for (const [re, label] of ROLE_BUCKETS) {
    if (re.test(src) && !matched.includes(label)) {
      matched.push(label);
      if (matched.length >= 3) break;
    }
  }
  if (matched.length > 0) {
    return matched.join(' · ');
  }

  // Fallback: take up to 2 clean short tokens without bracketed noise
  const cleaned = src
    .replace(/[（(][^）)]*[）)]/g, '')
    .split(/[、,，/；;\s]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 10);
  if (cleaned.length > 0) {
    return cleaned.slice(0, 2).join(' · ');
  }
  return src.slice(0, 14);
}

function extractCleanCities(locationsRaw: string): string {
  if (!locationsRaw) return '';
  const skip = new Set(['全国', '其他', '海外', '多地', '不限', '待定', '面议']);
  const cities = locationsRaw
    .split(/[、,，/\s]+/)
    .map((s) => s.trim().replace(/市$/, ''))
    .filter((s) => s && s.length <= 5 && !skip.has(s));
  const unique = Array.from(new Set(cities));
  if (unique.length === 0) return locationsRaw.includes('全国') ? '全国多地' : '';
  return unique.slice(0, 2).join('/');
}

function formatUrgentSignal(job: Job2027Record): string | null {
  if (typeof job.days_left === 'number' && job.days_left >= 0 && job.days_left <= 7) {
    return job.days_left === 0 ? '今日截止' : `${job.days_left}天内截`;
  }
  return null;
}

function formatCleanPaySignal(job: Job2027Record): string | null {
  const raw = job.pay_hint?.pay_badge || '';
  if (raw) {
    // Strip any prefix/suffix noise ("往届Offer中位", "公开行情", "N条Offer"), keep pure numeral
    const clean = raw
      .split(/[·|]/)[0]
      .replace(/^(往届(?:Offer|硕|本)?中位|公开行情|参考行情|中位)\s*/i, '')
      .trim();
    if (clean) return clean;
  }
  if (job.pay_hint?.median_wan) {
    return `${job.pay_hint.median_wan}万`;
  }
  return null;
}

export function HomePage({
  profile,
  trackedByJobKey,
  onTrackJob,
  onNavigate,
  onSelectEmployer,
  onOpenCommandPalette,
  onOpenRegionIndustry,
  onOpenOffersByMajor,
  onOpenJobsView,
  onOpenTrackerCalendar,
  onOpenProfileModal,
}: {
  profile: UserProfile | null;
  trackerData: TrackerListResponse | null;
  trackedByJobKey: Map<string, TrackedApplication>;
  onTrackJob: (payload: ApplicationInput) => Promise<void>;
  onNavigate: (tab: NavTab) => void;
  onSelectEmployer: (name: string) => void;
  onOpenCommandPalette: () => void;
  onOpenRegionIndustry: (region: string, industry: string, mode: 'table' | 'chain') => void;
  onOpenOffersByMajor: (majorGroup: string) => void;
  onOpenJobsView: (view: string) => void;
  onOpenTrackerCalendar: () => void;
  onOpenProfileModal: () => void;
}) {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [flagshipList, setFlagshipList] = useState<FlagshipEmployerItem[]>([]);
  const [todayMonthCal, setTodayMonthCal] = useState<JobsCalendarResponse | null>(null);

  const [feedView, setFeedView] = useState<string>('最新发布');
  const [feedJobs, setFeedJobs] = useState<Job2027Record[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [savingFeedKey, setSavingFeedKey] = useState<string | null>(null);

  const [trackId, setTrackId] = useState<TrackId>('all');
  const [degreeKey, setDegreeKey] = useState<DegreeKey>('ms');
  const [trackPulse, setTrackPulse] = useState(0);
  const [apiError, setApiError] = useState('');

  const revealRef = useScrollReveal();
  const todayInfo = useMemo(() => formatLocalToday(), []);

  useEffect(() => {
    api
      .overview()
      .then((res) => {
        setOverview(res);
        setApiError('');
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : '数据接口连接失败'));

    api
      .employersCatalog()
      .then((res) => setFlagshipList(res.flagship || []))
      .catch(() => {});

    api
      .jobsCalendar(todayInfo.monthKey)
      .then(setTodayMonthCal)
      .catch(() => {});
  }, [todayInfo.monthKey]);

  // Fetch real live 2027 jobs for Module 01: Live Recruitment Feed (curated for real logos & flagship diversity)
  useEffect(() => {
    let alive = true;
    setFeedLoading(true);
    api
      .jobsSearch({
        view: feedView,
        hide_expired: true,
        sort: feedView === '即将截止' ? 'urgent' : 'latest',
        page: 1,
        page_size: 24,
      })
      .then((res) => {
        if (!alive) return;
        const raw = res.items || [];
        const scored = [...raw].sort((a, b) => {
          const score = (j: Job2027Record) =>
            (j.has_flagship ? 6 : 0) +
            (j.logo_url ? 4 : 0) +
            (j.pay_hint ? 3 : 0) +
            (j.apply_url && /^https?:\/\//i.test(j.apply_url) ? 1 : 0);
          return score(b) - score(a);
        });
        const curated: Job2027Record[] = [];
        const seenCo = new Set<string>();
        for (const item of scored) {
          const key = (item.matched_employer || item.company_name).slice(0, 4);
          if (seenCo.has(key)) continue;
          seenCo.add(key);
          curated.push(item);
          if (curated.length >= 6) break;
        }
        setFeedJobs(curated.length ? curated : raw.slice(0, 6));
      })
      .catch(() => {
        if (alive) setFeedJobs([]);
      })
      .finally(() => {
        if (alive) setFeedLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [feedView]);

  async function handleFeedTrackClick(job: Job2027Record) {
    if (savingFeedKey === job.unique_key) return;
    setSavingFeedKey(job.unique_key);
    try {
      await onTrackJob(buildHomeJobPayload(job));
    } finally {
      setSavingFeedKey(null);
    }
  }

  const flagshipByName = useMemo(() => {
    const m = new Map<string, FlagshipEmployerItem>();
    for (const item of flagshipList) {
      m.set(item.company, item);
      for (const al of item.aliases || []) {
        if (!m.has(al)) m.set(al, item);
      }
    }
    return m;
  }, [flagshipList]);

  const activeTrack = TRACKS.find((t) => t.id === trackId) || TRACKS[0];

  const trackSalary = useMemo(() => {
    const chart = overview?.major_salary_chart || [];
    const found = chart.find((m) => m.major_group.includes(activeTrack.majorMatch));
    const fallback = activeTrack.bands[degreeKey];
    if (found && degreeKey === 'ms' && found.ms_median) {
      const med = found.ms_median;
      const p25 = found.p25 && found.p25 < med ? found.p25 : +(med * 0.74).toFixed(1);
      const p75 = found.p75 && found.p75 > med ? found.p75 : +(med * 1.32).toFixed(1);
      return { majorGroup: found.major_group, p25, median: med, p75 };
    }
    if (found && degreeKey === 'ug' && found.ug_median) {
      const med = found.ug_median;
      return {
        majorGroup: found.major_group,
        p25: +(med * 0.72).toFixed(1),
        median: med,
        p75: +(med * 1.32).toFixed(1),
      };
    }
    return {
      majorGroup: found?.major_group || activeTrack.majorMatch,
      ...fallback,
    };
  }, [overview, activeTrack, degreeKey]);

  const scaleMax = degreeKey === 'phd' ? 100 : 70;
  const degreeIndex = degreeKey === 'ug' ? 0 : degreeKey === 'ms' ? 1 : 2;
  const todayClosingCount = todayMonthCal?.days?.[todayInfo.todayIso]?.count || 0;

  function handleSelectTrack(id: TrackId) {
    setTrackId(id);
    setTrackPulse((n) => n + 1);
  }

  function handleSelectDegree(deg: DegreeKey) {
    if (deg === degreeKey) return;
    setDegreeKey(deg);
    setTrackPulse((n) => n + 1);
  }

  const secondaryHotspot = useMemo(() => {
    const kpis = overview?.kpis;
    if (trackId === 'chip') {
      const cnt = kpis?.jobs_2027_intern || 0;
      return {
        view: '实习岗位',
        label: '实习提前批',
        countText: cnt > 0 ? cnt.toLocaleString() : '',
        unit: cnt > 0 ? '条' : '',
      };
    }
    if (trackId === 'soe') {
      const cnt = kpis?.jobs_2027_soe || 0;
      return {
        view: '央国企',
        label: '央国企专场',
        countText: cnt > 0 ? cnt.toLocaleString() : '',
        unit: cnt > 0 ? '条' : '',
      };
    }
    if (trackId === 'finance') {
      return {
        view: '银行金融',
        label: '银行金融专场',
        countText: '',
        unit: '',
      };
    }
    const latestCnt = kpis?.jobs_2027_latest || 0;
    return {
      view: '最新发布',
      label: '最新发布',
      countText: latestCnt > 0 ? latestCnt.toLocaleString() : '',
      unit: latestCnt > 0 ? '家' : '',
    };
  }, [overview, trackId]);

  return (
    <div ref={revealRef}>
      {apiError && (
        <div
          style={{
            maxWidth: 1220,
            margin: '12px auto 0',
            padding: '10px 16px',
            borderRadius: 10,
            background: 'var(--warn-soft)',
            border: '1px solid var(--accent-border)',
            color: 'var(--warn)',
            fontSize: 13,
          }}
        >
          本地数据接口加载异常：{apiError}
        </div>
      )}

      {/* =========================================================
          ACT I · DEEP VELVET PLUM HERO × THEME 1 WATERWOOD GROWTH SCULPTURE
         ========================================================= */}
      <section className="hero-velvet">
        <WaterwoodGrowthBackdrop
          trackId={trackId}
          pulseSeq={trackPulse}
          swipeIdx={degreeIndex}
        />

        <div className="hero-velvet-inner">
          <div className="hero-velvet-head">
            <div className="hero-kicker-frame">
              <span className="velvet-hairline velvet-hairline-left" aria-hidden="true" />
              <div className="velvet-kicker">
                <span className="velvet-kicker-dot" />
                <span>水木观畴 OFFER · 2027 校招实证与个人网申台</span>
              </div>
              <span className="velvet-hairline velvet-hairline-right" aria-hidden="true" />
            </div>

            <h1 className="velvet-display">
              <span className="mask-line">
                <span className="mask-line-inner" style={{ animationDelay: '60ms' }}>
                  看清真实去向，
                </span>
              </span>
              <span className="mask-line">
                <span className="mask-line-inner" style={{ animationDelay: '180ms' }}>
                  从容投出每一份 <span className="velvet-gold-em">校招</span>。
                </span>
              </span>
            </h1>

            <p className="velvet-sub velvet-sub-desktop hero-fade-enter">
              以统一首年税前现金口径核验往届真实 Offer，串联 2027 届在招岗位、提醒月历与 Offer 含金量对比，让每一份校招决策有据可依。
            </p>
            <p className="velvet-sub velvet-sub-mobile hero-fade-enter">
              统一税前现金口径 · 2027 在招、提醒月历与 Offer 对比
            </p>

            <div className="hero-cta-row hero-fade-enter" style={{ animationDelay: '280ms' }}>
              <MagneticButton
                type="button"
                className="btn-velvet-gold"
                onClick={() => onNavigate('jobs')}
              >
                <span className="cta-label-desktop">探索 2027 校招广场</span>
                <span className="cta-label-mobile">2027 校招广场</span>
                <ArrowRight size={15} />
              </MagneticButton>
              <button
                type="button"
                className="btn-velvet-glass"
                onClick={onOpenCommandPalette}
              >
                <Search size={14} color="var(--gold-bright)" />
                <span className="cta-label-desktop">搜企业岗薪、往届 Offer 或工具</span>
                <span className="cta-label-mobile">搜企业与岗薪</span>
                <kbd>⌘K</kbd>
              </button>
            </div>
          </div>

          {/* Interactive Track Selector: triggers Eclipse dial calibration & color morph + refreshes 3 Folio cards */}
          <div className="track-bar-wrap" role="tablist" aria-label="选择关注校招赛道">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`track-pill ${trackId === t.id ? 'active' : ''}`}
                onClick={() => handleSelectTrack(t.id)}
              >
                <span className="track-label-desktop">{t.label}</span>
                <span className="track-label-mobile">{t.shortLabel}</span>
              </button>
            ))}
          </div>

          {/* FRAMELESS FLOATING OBSERVATORY INSTRUMENT + REAL-LOGO BRAND ORBIT */}
          <div className="eclipse-hud">
            {/* 1. Transparent Floating Salary Readout & Live Degree Switcher */}
            <div className="hud-gauge-zone">
              <div className="hud-gauge-top">
                <button
                  type="button"
                  className="hud-track-caption"
                  onClick={() => onOpenOffersByMajor(trackSalary.majorGroup)}
                >
                  <Sparkles size={12} color="var(--gold-bright)" />
                  <span>{activeTrack.label} · 往届首年税前现金</span>
                  <ArrowUpRight size={12} />
                </button>

                <div className="hud-degree-switch" role="tablist" aria-label="切换学历口径">
                  {(
                    [
                      ['ug', '本科'],
                      ['ms', '硕士'],
                      ['phd', '博士'],
                    ] as const
                  ).map(([degKey, degLabel]) => (
                    <button
                      key={degKey}
                      type="button"
                      className={`hud-degree-btn ${degreeKey === degKey ? 'active' : ''}`}
                      onClick={() => handleSelectDegree(degKey)}
                    >
                      {degLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div
                key={`readout_${trackId}_${degreeKey}`}
                className="hud-readout-row live-swap-fade"
              >
                <div className="hud-percentile hud-percentile-left num">
                  <small>P25 分位</small>
                  <strong>{trackSalary.p25}万</strong>
                </div>

                <div className="hud-median-core">
                  <strong className="hud-median-num num">
                    <CountUp
                      key={`cnt_${trackId}_${degreeKey}`}
                      value={trackSalary.median}
                      decimals={1}
                      suffix=" 万/年"
                      duration={520}
                    />
                  </strong>
                  <span className="hud-median-caption">
                    {DEGREE_LABEL[degreeKey]}实证中位数 · 剔除签字费与股票
                  </span>
                </div>

                <div className="hud-percentile hud-percentile-right num">
                  <small>P75 分位</small>
                  <strong>{trackSalary.p75}万</strong>
                </div>
              </div>

              {/* Luminous Precision Optical Scale Ruler */}
              <div className="hud-optical-scale">
                <div className="hud-scale-track">
                  <span
                    key={`band_${trackId}_${degreeKey}`}
                    className="hud-scale-band bar-grow"
                    style={{
                      left: `${Math.min(78, (trackSalary.p25 / scaleMax) * 100)}%`,
                      width: `${Math.max(10, ((trackSalary.p75 - trackSalary.p25) / scaleMax) * 100)}%`,
                    }}
                  />
                  <span
                    className="hud-scale-pin"
                    style={{ left: `${Math.min(95, (trackSalary.median / scaleMax) * 100)}%` }}
                  />
                </div>
                <div className="hud-scale-ticks num">
                  <span>0</span>
                  <span>{Math.round(scaleMax * 0.25)}万</span>
                  <span>{Math.round(scaleMax * 0.5)}万</span>
                  <span>{Math.round(scaleMax * 0.75)}万</span>
                  <span>{scaleMax}万</span>
                </div>
              </div>
            </div>

            {/* 2. Floating Iconic Employer Logo Orbit (Real Logos + Live Degree Salary!) */}
            <div
              key={`orbit_${trackId}_${degreeKey}`}
              className="hud-brand-orbit live-swap-fade"
            >
              {activeTrack.employers.map((name) => {
                const emp = flagshipByName.get(name);
                const degRange =
                  degreeKey === 'ug'
                    ? emp?.ug_range
                    : degreeKey === 'phd'
                    ? emp?.phd_range
                    : emp?.ms_range;
                return (
                  <button
                    key={name}
                    type="button"
                    className="hud-brand-pill"
                    onClick={() => onSelectEmployer(name)}
                    title={`查看 ${name} 完整岗薪与 2027 在招`}
                  >
                    <CompanyLogo
                      name={name}
                      logoUrl={emp?.logo_url || overview?.logo_map?.[name]}
                      logoDomain={emp?.logo_domain}
                      officialSite={emp?.official_site}
                      ownership={emp?.ownership}
                      industry={emp?.industry}
                      size="sm"
                      variant="velvet"
                    />
                    <span className="hud-brand-text">
                      <strong>{name}</strong>
                      {degRange && <small className="num">{degRange}</small>}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 3. Ultra-Sleek Bottom Status Ribbon (2027 Dual Recruitment Hotspots + Desktop Calendar) */}
            <div className="hud-status-ribbon">
              <button
                type="button"
                className="hud-ribbon-item"
                onClick={() => onOpenJobsView('即将截止')}
              >
                <span className="hud-live-dot" />
                <span>
                  2027 校招 ·{' '}
                  {todayClosingCount > 0 ? (
                    <>
                      今日截止 <strong className="num">{todayClosingCount}</strong> 家
                    </>
                  ) : overview?.kpis.jobs_2027_urgent ? (
                    <>
                      即将截止 <strong className="num">{overview.kpis.jobs_2027_urgent}</strong> 家
                    </>
                  ) : (
                    '即将截止直达'
                  )}
                </span>
                <ArrowUpRight size={12} color="var(--gold-bright)" />
              </button>

              <span className="hud-ribbon-sep" aria-hidden="true" />

              <button
                key={`hot_${trackId}`}
                type="button"
                className="hud-ribbon-item live-swap-fade"
                onClick={() => onOpenJobsView(secondaryHotspot.view)}
              >
                <Flame size={11} color="var(--gold-bright)" />
                <span>
                  {secondaryHotspot.label}
                  {secondaryHotspot.countText ? (
                    <>
                      {' '}
                      <strong className="num" style={{ color: 'var(--gold-bright)' }}>
                        {secondaryHotspot.countText}
                      </strong>{' '}
                      {secondaryHotspot.unit}
                    </>
                  ) : null}
                </span>
                <ArrowUpRight size={12} color="var(--gold-bright)" />
              </button>

              <span className="hud-ribbon-sep hud-ribbon-desktop-only" aria-hidden="true" />

              <button
                type="button"
                className="hud-ribbon-item hud-ribbon-desktop-only"
                onClick={onOpenTrackerCalendar}
              >
                <Calendar size={12} color="var(--gold-bright)" />
                <span>提醒月历</span>
                <ArrowUpRight size={12} />
              </button>

              <button
                type="button"
                className="hud-ribbon-profile hud-ribbon-desktop-only"
                onClick={onOpenProfileModal}
              >
                {profile?.configured
                  ? `${profile.school_tier || ''} · ${profile.major_group || ''}`
                  : '设定求职画像'}
              </button>
            </div>
          </div>
        </div>

        {/* Sculptural Curved Horizon Transitioning Velvet Hero -> Crisp White Canvas */}
        <div className="hero-velvet-horizon" aria-hidden="true" />
      </section>

      {/* =========================================================
          ACT II · 3-PILLAR DIRECT-ACTION BENTO WORKBENCH
          01 Live 2027 Feed · 02 Employer Pay × Region Map · 03 Offer Ledger & PK
         ========================================================= */}
      <div className="act-container home-bento-canvas">
        {/* Module 01: Editorial Index List — 2027 Live Campus Recruitment */}
        <section className="bento-section ed-feed-section" data-reveal>
          <div className="ed-feed-header">
            <div className="ed-feed-title-wrap">
              <div className="chapter-eyebrow" style={{ marginBottom: 6 }}>
                01 · 2027 CAMPUS RECRUITMENT INDEX
              </div>
              <h2 className="bento-title">2027 校招实时直投</h2>
            </div>

            <div className="ed-feed-nav-bar">
              <div className="ed-underline-tabs" role="tablist" aria-label="切换在招岗位视图">
                {FEED_VIEWS.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    role="tab"
                    aria-selected={feedView === v.key}
                    className={`ed-tab-item ${feedView === v.key ? 'active' : ''}`}
                    onClick={() => setFeedView(v.key)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="ed-all-link"
                onClick={() => onOpenJobsView(feedView)}
              >
                <span>全部</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div
            key={feedView}
            className={`ed-index-list live-swap-fade ${feedLoading ? 'is-loading' : ''}`}
          >
            {feedJobs.map((job, idx) => {
              const tracked = trackedByJobKey.get(job.unique_key);
              const isSaving = savingFeedKey === job.unique_key;
              const urgentText = formatUrgentSignal(job);
              const payText = formatCleanPaySignal(job);
              const cleanRoles = extractCleanRoleSummary(job.positions, job.job_type);
              const cleanCity = extractCleanCities(job.locations);
              const employerTarget = job.matched_employer || job.company_name;

              return (
                <div
                  key={job.unique_key}
                  className={`ed-index-row ${idx >= 5 ? 'is-mobile-extra' : ''}`}
                >
                  <button
                    type="button"
                    className="ed-index-main"
                    onClick={() => onSelectEmployer(employerTarget)}
                    title={`查看 ${employerTarget} 岗薪档案与 2027 直投入口`}
                  >
                    <span className="ed-index-num num">{String(idx + 1).padStart(2, '0')}</span>

                    <CompanyLogo
                      name={job.company_name}
                      logoUrl={job.logo_url}
                      logoDomain={job.logo_domain}
                      officialSite={job.official_site}
                      ownership={job.ownership}
                      size="sm"
                    />

                    <div className="ed-index-identity">
                      <strong className="ed-index-company">{job.company_name}</strong>
                      <span className="ed-index-meta">
                        {cleanCity ? `${cleanCity} · ` : ''}
                        {cleanRoles}
                      </span>
                    </div>

                    <div className="ed-index-signal">
                      {urgentText ? (
                        <span className="ed-signal-urgent num">
                          <i className="ed-urgent-pulse" aria-hidden="true" />
                          {urgentText}
                        </span>
                      ) : payText ? (
                        <span className="ed-signal-pay num">{payText}</span>
                      ) : (
                        <span className="ed-signal-muted">
                          {job.ownership || job.cohort || '2027 校招'}
                        </span>
                      )}
                      {urgentText && payText && (
                        <span className="ed-signal-subpay num">{payText}</span>
                      )}
                    </div>
                  </button>

                  {tracked ? (
                    <button
                      type="button"
                      className="ed-circle-action is-tracked"
                      onClick={() => onNavigate('tracker')}
                      aria-label={`${job.company_name} 已加入待投，点击查看投递台`}
                      title="已加入待投清单，点击管理"
                    >
                      <Check size={14} strokeWidth={2.4} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ed-circle-action"
                      disabled={isSaving}
                      onClick={() => handleFeedTrackClick(job)}
                      aria-label={`一键将 ${job.company_name} 加入待投清单`}
                      title="一键加入待投"
                    >
                      <Plus size={15} strokeWidth={2.2} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ed-index-foot">
            <span className="ed-foot-caption">
              点击企业查阅本硕博岗薪与官网直投 · 右侧 <strong style={{ color: 'var(--brand-ink)' }}>+</strong> 一键入待投看板
            </span>
            <button
              type="button"
              className="ed-foot-more"
              onClick={() => onOpenJobsView(feedView)}
            >
              浏览全部 {(overview?.kpis.jobs_2027_total ?? 12800).toLocaleString()}+ 岗位{' '}
              <ArrowUpRight size={13} />
            </button>
          </div>
        </section>

        {/* Module 02: Employer UG/MS/PhD Pay Spectrum × 3D Interactive China Industry Map */}
        <EmployerAtlasBento
          flagshipList={flagshipList}
          logoMap={overview?.logo_map}
          onSelectEmployer={onSelectEmployer}
          onOpenRegionIndustry={onOpenRegionIndustry}
          onNavigate={onNavigate}
        />

        {/* Module 03: Minimalist Ceramic Offer Calculator ⇄ Dual Offer PK */}
        <OfferWorkbenchCard onOpenCompare={() => onNavigate('compare')} />

        {/* Ultra-Clean Ceramic Pure-White Hairline Closing Signature */}
        <section className="closing-minimal" data-reveal>
          <div className="closing-minimal-rule" aria-hidden="true" />
          <span className="closing-minimal-kicker">WATER-WOOD CAREER ATLAS · 水木观畴 OFFER</span>
          <p className="closing-minimal-motto serif">每一份 Offer，都值得被认真对照。</p>
          <div className="closing-minimal-links">
            <button type="button" onClick={() => onNavigate('jobs')}>
              2027 校招广场 <ArrowRight size={12} />
            </button>
            <i aria-hidden="true" />
            <button type="button" onClick={() => onNavigate('employers')}>
              查企查薪名录 <ArrowRight size={12} />
            </button>
            <i aria-hidden="true" />
            <button type="button" onClick={() => onNavigate('tracker')}>
              我的投递工作台 <ArrowRight size={12} />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
