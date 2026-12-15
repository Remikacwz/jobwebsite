import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Briefcase, Calendar, Search, Sparkles } from 'lucide-react';
import {
  api,
  type Job2027Record,
  type JobsCalendarResponse,
  type OverviewResponse,
  type TrackerListResponse,
  type UserProfile,
} from '../api/client';
import { CompanyLogo } from '../components/CompanyMonogram';
import type { NavTab } from '../components/Header';
import { CountUp, MagneticButton } from '../components/MotionPrimitives';
import { OfferScrollStory } from '../components/OfferScrollStory';
import { SpotlightCard, useScrollReveal } from '../components/SpotlightCard';
import { WaterwoodGrowthBackdrop } from '../components/WaterwoodGrowthBackdrop';

type TrackId = 'all' | 'tech' | 'chip' | 'soe' | 'finance';

interface CareerTrack {
  id: TrackId;
  label: string;
  majorMatch: string;
  jobsView: string;
  employers: string[];
  fallbackP25: number;
  fallbackMed: number;
  fallbackP75: number;
  note: string;
}

const TRACKS: CareerTrack[] = [
  {
    id: 'all',
    label: '全行业精选',
    majorMatch: '计算机',
    jobsView: '即将截止',
    employers: ['华为', '字节跳动', '中芯国际', '国家电网', '比亚迪', '腾讯'],
    fallbackP25: 22.0,
    fallbackMed: 31.5,
    fallbackP75: 44.0,
    note: '综合互联网、芯片硬科技、央国企与头部金融校招中枢水位',
  },
  {
    id: 'tech',
    label: 'AI 与互联网',
    majorMatch: '计算机',
    jobsView: '最新发布',
    employers: ['字节跳动', '腾讯', '阿里巴巴', '美团', '华为', '小红书'],
    fallbackP25: 30.0,
    fallbackMed: 41.4,
    fallbackP75: 57.7,
    note: '算法、基础架构与核心研发首年税前现金年薪分位（不含签字费）',
  },
  {
    id: 'chip',
    label: '芯片与硬科技',
    majorMatch: '电子',
    jobsView: '全部岗位',
    employers: ['华为海思', '中芯国际', '大疆', '比亚迪', '宁德时代', '长鑫存储'],
    fallbackP25: 25.0,
    fallbackMed: 34.5,
    fallbackP75: 46.8,
    note: 'IC 设计、嵌入式、硬件系统、智驾与新能源核心研发岗薪',
  },
  {
    id: 'soe',
    label: '央国企与电网',
    majorMatch: '电气',
    jobsView: '央国企',
    employers: ['国家电网', '南方电网', '中国移动', '中电科14所', '中国航天科技', '中国船舶'],
    fallbackP25: 16.5,
    fallbackMed: 22.8,
    fallbackP75: 30.5,
    note: '电网省公司、军工科研院所、三大运营商及省属核心国企',
  },
  {
    id: 'finance',
    label: '银行与金融',
    majorMatch: '金融',
    jobsView: '银行金融',
    employers: ['招商银行', '工商银行', '中国银行', '中信证券', '中金公司', '蚂蚁集团'],
    fallbackP25: 18.0,
    fallbackMed: 25.6,
    fallbackP75: 36.2,
    note: '六大行总分行、金融科技研发中心与头部券商校招口径',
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

export function HomePage({
  profile,
  trackerData,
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
  const [urgentJobs, setUrgentJobs] = useState<Job2027Record[]>([]);
  const [monthCal, setMonthCal] = useState<JobsCalendarResponse | null>(null);
  const [trackId, setTrackId] = useState<TrackId>('all');
  const [trackPulse, setTrackPulse] = useState(0);
  const [deckDotIdx, setDeckDotIdx] = useState(0);
  const [activeCalIso, setActiveCalIso] = useState('');
  const [hoveredMajorIdx, setHoveredMajorIdx] = useState<number | null>(null);
  const [apiError, setApiError] = useState('');

  const deckScrollRef = useRef<HTMLDivElement>(null);
  const revealRef = useScrollReveal();
  const todayInfo = useMemo(() => formatLocalToday(), []);

  useEffect(() => {
    setActiveCalIso(todayInfo.todayIso);
  }, [todayInfo.todayIso]);

  useEffect(() => {
    api
      .overview()
      .then((res) => {
        setOverview(res);
        setApiError('');
      })
      .catch((e) => setApiError(e instanceof Error ? e.message : '数据接口连接失败'));

    api
      .jobsSearch({ view: '即将截止', sort: 'urgent', page_size: 40 })
      .then((res) => {
        const upcoming = res.items.filter(
          (item) => !item.deadline_date || item.deadline_date >= todayInfo.todayIso
        );
        const pool = upcoming.length >= 6 ? upcoming : res.items;
        const picked = new Map<string, Job2027Record>();
        for (const item of pool) {
          const key = item.company_name
            .trim()
            .replace(/(有限责任|股份有限|有限)公司/g, '')
            .replace(/\s+/g, '');
          const prev = picked.get(key);
          if (!prev) {
            picked.set(key, item);
          } else if (!prev.pay_hint && item.pay_hint) {
            picked.set(key, item);
          } else if (!prev.matched_employer && item.matched_employer) {
            picked.set(key, item);
          }
        }
        setUrgentJobs(Array.from(picked.values()).slice(0, 6));
      })
      .catch(() => {});

    api
      .jobsCalendar(todayInfo.monthKey)
      .then(setMonthCal)
      .catch(() => {});
  }, [todayInfo.monthKey, todayInfo.todayIso]);

  const activeTrack = TRACKS.find((t) => t.id === trackId) || TRACKS[0];

  const trackSalary = useMemo(() => {
    const chart = overview?.major_salary_chart || [];
    const found = chart.find((m) => m.major_group.includes(activeTrack.majorMatch));
    if (found && found.median) {
      return {
        majorGroup: found.major_group,
        p25: found.p25 || activeTrack.fallbackP25,
        median: found.median,
        p75: found.p75 || activeTrack.fallbackP75,
      };
    }
    return {
      majorGroup: activeTrack.majorMatch,
      p25: activeTrack.fallbackP25,
      median: activeTrack.fallbackMed,
      p75: activeTrack.fallbackP75,
    };
  }, [overview, activeTrack]);

  function handleSelectTrack(id: TrackId) {
    setTrackId(id);
    setTrackPulse((n) => n + 1);
  }

  function handleMobileDeckScroll() {
    const el = deckScrollRef.current;
    if (!el) return;
    const cardW = el.clientWidth * 0.85;
    if (cardW <= 0) return;
    const idx = Math.max(0, Math.min(2, Math.round(el.scrollLeft / cardW)));
    setDeckDotIdx(idx);
  }

  function scrollDeckTo(idx: number) {
    const el = deckScrollRef.current;
    if (!el) return;
    const target = el.children[idx] as HTMLElement | undefined;
    if (target) {
      el.scrollTo({ left: target.offsetLeft - 16, behavior: 'smooth' });
      setDeckDotIdx(idx);
    }
  }

  const miniCalDays = useMemo(() => {
    const daysInMonth = new Date(todayInfo.year, todayInfo.monthNum, 0).getDate();
    const list: Array<{ day: number; iso: string; isToday: boolean; count: number }> = [];
    for (let d = 1; d <= Math.min(daysInMonth, 28); d += 1) {
      const iso = `${todayInfo.monthKey}-${String(d).padStart(2, '0')}`;
      list.push({
        day: d,
        iso,
        isToday: d === todayInfo.todayDay,
        count: monthCal?.days?.[iso]?.count || 0,
      });
    }
    return list;
  }, [monthCal, todayInfo]);

  const selectedDayInfo = useMemo(() => {
    const dayObj = monthCal?.days?.[activeCalIso];
    if (dayObj && dayObj.count > 0) {
      const names = Array.from(
        new Set(dayObj.items.slice(0, 6).map((x) => x.company_name.trim()))
      ).slice(0, 3);
      return {
        iso: activeCalIso,
        count: dayObj.count,
        preview: names.join(' · '),
      };
    }
    return {
      iso: activeCalIso || todayInfo.todayIso,
      count: 0,
      preview: '当日暂无集中闭网，可记录个人笔试与面试提醒',
    };
  }, [monthCal, activeCalIso, todayInfo.todayIso]);

  const majorChart = overview?.major_salary_chart || [];
  const maxMedian = Math.max(50, ...majorChart.map((m) => m.p75 || m.median || 0));
  const axisMax = Math.ceil(maxMedian / 10) * 10;
  const hoveredMajorItem =
    hoveredMajorIdx != null && majorChart[hoveredMajorIdx] ? majorChart[hoveredMajorIdx] : null;
  const hoveredMedPct = hoveredMajorItem
    ? Math.max(0, Math.min(100, ((hoveredMajorItem.median || 0) / axisMax) * 100))
    : null;

  const stageCounts = trackerData?.stage_counts;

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
        <WaterwoodGrowthBackdrop pulseSeq={trackPulse} />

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

            <p className="velvet-sub hero-fade-enter">
              以统一首年税前现金口径核验往届真实 Offer，串联 2027 届在招岗位、提醒月历与 Offer 含金量对比，让每一份校招决策有据可依。
            </p>

            <div className="hero-cta-row hero-fade-enter" style={{ animationDelay: '280ms' }}>
              <MagneticButton
                type="button"
                className="btn-velvet-gold"
                onClick={() => onNavigate('jobs')}
              >
                探索 2027 校招广场 <ArrowRight size={15} />
              </MagneticButton>
              <button
                type="button"
                className="btn-velvet-glass"
                onClick={onOpenCommandPalette}
              >
                <Search size={14} color="var(--gold-bright)" />
                <span>搜企业岗薪、往届 Offer 或工具</span>
                <kbd>⌘K</kbd>
              </button>
            </div>
          </div>

          {/* Interactive Track Selector: triggers golden vein surge + refreshes 3 Folio cards */}
          <div className="track-bar-wrap" role="tablist" aria-label="选择关注校招赛道">
            {TRACKS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`track-pill ${trackId === t.id ? 'active' : ''}`}
                onClick={() => handleSelectTrack(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* 3-Card Open Folio Deck: 3-Col Triptych on Desktop, Swipeable Snap Deck on Mobile */}
          <div
            ref={deckScrollRef}
            className="velvet-folio-deck"
            onScroll={handleMobileDeckScroll}
          >
            {/* Card 1: Live Track Salary Empirical Ruler */}
            <div key={`sal_${trackId}`} className="velvet-folio-card live-swap-fade">
              <div className="vf-card-head">
                <span className="vf-eyebrow">
                  <Sparkles size={12} color="var(--gold-bright)" />
                  {activeTrack.label} · 实证薪资标尺
                </span>
                <button
                  type="button"
                  className="vf-link"
                  onClick={() => onOpenOffersByMajor(trackSalary.majorGroup)}
                >
                  看 Offer ↗
                </button>
              </div>

              <div className="vf-salary-hero">
                <span>往届首年税前现金中位数</span>
                <strong>
                  <CountUp key={`med_${trackId}`} value={trackSalary.median} decimals={1} suffix=" 万/年" duration={600} />
                </strong>
              </div>

              <div className="vf-ruler">
                <div className="vf-ruler-track">
                  <span
                    className="vf-ruler-range bar-grow"
                    style={{
                      left: `${Math.min(72, (trackSalary.p25 / 65) * 100)}%`,
                      width: `${Math.max(12, ((trackSalary.p75 - trackSalary.p25) / 65) * 100)}%`,
                    }}
                  />
                  <span
                    className="vf-ruler-pin"
                    style={{ left: `${Math.min(94, (trackSalary.median / 65) * 100)}%` }}
                  />
                </div>
                <div className="vf-ruler-ticks num">
                  <span>P25 · {trackSalary.p25}万</span>
                  <span>P75 · {trackSalary.p75}万</span>
                </div>
              </div>

              <p className="vf-note">{activeTrack.note}</p>
            </div>

            {/* Card 2: Live 2027 Closing Companies Ticker */}
            <div className="velvet-folio-card">
              <div className="vf-card-head">
                <span className="vf-eyebrow">
                  <Briefcase size={12} color="#d99be6" />
                  2027 校招 · 近期闭网直达
                </span>
                <button
                  type="button"
                  className="vf-link"
                  onClick={() => onOpenJobsView(activeTrack.jobsView)}
                >
                  全部 ↗
                </button>
              </div>

              <div className="vf-urgent-list">
                {urgentJobs.slice(0, 3).map((j) => (
                  <button
                    key={j.unique_key}
                    type="button"
                    className="vf-urgent-row"
                    onClick={() =>
                      j.matched_employer
                        ? onSelectEmployer(j.matched_employer)
                        : onOpenJobsView('即将截止')
                    }
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <CompanyLogo
                        name={j.company_name}
                        logoUrl={j.logo_url}
                        logoDomain={j.logo_domain}
                        matchedEmployer={j.matched_employer}
                        officialSite={j.official_site}
                        parentCompany={j.parent_company}
                        parentOfficialSite={j.parent_official_site}
                        applyUrl={j.apply_url}
                        sourceUrl={j.source_url}
                        ownership={j.ownership}
                        size="sm"
                        variant="velvet"
                      />
                      <div style={{ minWidth: 0 }}>
                        <strong>{j.company_name}</strong>
                        <small>
                          {[j.locations.slice(0, 12), j.positions].filter(Boolean).join(' · ')}
                        </small>
                      </div>
                    </div>
                    <span className="vf-ddl-tag">
                      {j.deadline_date === todayInfo.todayIso
                        ? '今日截止'
                        : (j.deadline_date || j.deadline_text || '').replace(/^2026-/, '')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Card 3: Representative Employers + Personal Application Pulse */}
            <div key={`emp_${trackId}`} className="velvet-folio-card live-swap-fade">
              <div className="vf-card-head">
                <span className="vf-eyebrow">
                  <Calendar size={12} color="var(--gold-bright)" />
                  标杆雇主 &amp; 我的投递脉搏
                </span>
                <button
                  type="button"
                  className="vf-link"
                  onClick={onOpenTrackerCalendar}
                >
                  提醒月历 ↗
                </button>
              </div>

              <div className="vf-pulse-strip">
                <button
                  type="button"
                  className="vf-pulse-cell"
                  onClick={() => onNavigate('tracker')}
                >
                  <span>待投递</span>
                  <strong className="num">{stageCounts?.wishlist ?? 0}</strong>
                </button>
                <button
                  type="button"
                  className="vf-pulse-cell"
                  onClick={() => onNavigate('tracker')}
                >
                  <span>笔面试</span>
                  <strong className="num">
                    {(stageCounts?.written ?? 0) + (stageCounts?.interview ?? 0)}
                  </strong>
                </button>
                <button
                  type="button"
                  className="vf-pulse-cell"
                  onClick={() => onNavigate('compare')}
                >
                  <span>已拿 Offer</span>
                  <strong className="num" style={{ color: 'var(--gold-bright)' }}>
                    {stageCounts?.offer ?? 0}
                  </strong>
                </button>
              </div>

              <div className="vf-emp-chips">
                {activeTrack.employers.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="vf-emp-chip"
                    onClick={() => onSelectEmployer(name)}
                  >
                    <CompanyLogo
                      name={name}
                      logoUrl={overview?.logo_map?.[name]}
                      size="xs"
                      variant="velvet"
                    />
                    <span>{name}</span>
                  </button>
                ))}
              </div>

              <div className="vf-profile-foot">
                <span>
                  {profile?.configured
                    ? `画像：${profile.school_tier || ''} · ${profile.major_group || ''}`
                    : '配置画像，2027 校招支持一键精准筛岗'}
                </span>
                <button
                  type="button"
                  className="cockpit-profile-btn"
                  style={{ padding: '3px 9px', fontSize: 11 }}
                  onClick={onOpenProfileModal}
                >
                  {profile?.configured ? '调整' : '设定'}
                </button>
              </div>
            </div>
          </div>

          {/* Mobile-Only Swipe Pagination Dots */}
          <div className="mobile-deck-dots" aria-label="切换卡片页码">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                type="button"
                className={`mobile-deck-dot ${deckDotIdx === i ? 'active' : ''}`}
                aria-label={`查看第 ${i + 1} 张卡片`}
                onClick={() => scrollDeckTo(i)}
              />
            ))}
          </div>
        </div>

        {/* Sculptural Curved Horizon Transitioning Velvet Hero -> Crisp White Canvas */}
        <div className="hero-velvet-horizon" aria-hidden="true" />
      </section>

      {/* =========================================================
          ACT II · CRISP WHITE INTERACTIVE WORKSPACE MODULES
         ========================================================= */}
      <div className="act-container">
        {/* Chapter 01: Interactive 2027 Calendar & Campus Radar */}
        <section className="act-chapter" style={{ borderTop: 0 }} data-reveal>
          <div className="feature-split">
            <div>
              <div className="chapter-eyebrow">01 · CAMPUS RADAR &amp; REMINDER CALENDAR</div>
              <h2 className="chapter-title">
                万余条校招脉络，
                <br />
                收进一张提醒月历。
              </h2>
              <p className="chapter-copy">
                不再在几十个表格与推送间来回切换。按即将截止、央国企、银行金融、实习提前批等 10 大视图精准筛岗，一键加入个人投递清单，并在月历中与笔面试日程同步提醒。
              </p>

              <div className="chapter-pills">
                {[
                  ['即将截止', '即将截止'],
                  ['央国企', '央国企专场'],
                  ['银行金融', '银行与金融'],
                  ['最新发布', '最新发布'],
                  ['实习岗位', '实习与提前批'],
                ].map(([viewKey, label]) => (
                  <button
                    key={viewKey}
                    type="button"
                    className="chapter-pill"
                    onClick={() => onOpenJobsView(viewKey)}
                  >
                    {label} ↗
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <MagneticButton
                  type="button"
                  className="btn-hero-dark"
                  style={{ height: 40, padding: '0 20px', fontSize: 13.5 }}
                  onClick={() => onNavigate('jobs')}
                >
                  进入 2027 校招广场 <ArrowRight size={14} />
                </MagneticButton>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 40, borderRadius: 999, padding: '0 18px' }}
                  onClick={onOpenTrackerCalendar}
                >
                  打开提醒月历
                </button>
              </div>
            </div>

            <SpotlightCard className="feature-visual-deck">
              <div className="deck-floating-panel">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginBottom: 12,
                    paddingBottom: 10,
                    borderBottom: '1px solid #f0ebf5',
                  }}
                >
                  <div>
                    <strong className="serif" style={{ fontSize: 17 }}>
                      {todayInfo.year}年{todayInfo.monthNum}月 · 交互式截止月视图
                    </strong>
                    <div style={{ fontSize: 11, color: 'var(--ink-muted)', marginTop: 2 }}>
                      点击或悬停任意日期，实时预览当日闭网单位
                    </div>
                  </div>
                  <span className="badge badge-accent">导出 .ics</span>
                </div>
                <div className="stage-cal-grid">
                  {['一', '二', '三', '四', '五', '六', '日'].map((w) => (
                    <span key={w} className="stage-cal-wd">
                      {w}
                    </span>
                  ))}
                  {miniCalDays.slice(0, 21).map((c) => {
                    const isPicked = activeCalIso === c.iso;
                    return (
                      <button
                        key={c.iso}
                        type="button"
                        className={`stage-cal-cell stage-cal-interactive ${
                          c.isToday ? 'is-today' : ''
                        } ${isPicked ? 'is-picked' : ''}`}
                        style={{ height: 38 }}
                        onMouseEnter={() => setActiveCalIso(c.iso)}
                        onClick={() => setActiveCalIso(c.iso)}
                      >
                        <span>{c.day}</span>
                        {c.count > 0 && <span className="stage-cal-dot" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="deck-floating-panel"
                style={{
                  marginTop: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '14px 17px',
                  background:
                    'radial-gradient(circle at 95% 10%, rgba(131,53,142,0.34) 0%, transparent 56%), #1b1022',
                  color: '#faf8fc',
                  borderColor: 'rgba(223,188,120,0.3)',
                }}
              >
                <div key={selectedDayInfo.iso} className="live-swap-fade" style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="num" style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold-bright)' }}>
                      {selectedDayInfo.iso}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: '1px 7px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.1)',
                        color: '#faf8fc',
                      }}
                    >
                      {selectedDayInfo.count > 0
                        ? `当日截止 ${selectedDayInfo.count} 家`
                        : '自由安排日程'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: '#c9bcd1',
                      marginTop: 4,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {selectedDayInfo.preview}
                  </div>
                </div>
                <button
                  type="button"
                  className="cockpit-profile-btn"
                  onClick={onOpenTrackerCalendar}
                >
                  打开月历
                </button>
              </div>
            </SpotlightCard>
          </div>
        </section>

        {/* Chapter 02: Dual-Device Interactive Offer Peel Deck */}
        <OfferScrollStory onOpenCompare={() => onNavigate('compare')} />

        {/* =========================================================
            ACT III · 14-MAJOR COMPENSATION SPECTRUM + CLOSING STAGE
           ========================================================= */}
        <section className="act-chapter" data-reveal>
          <div className="act-center-head">
            <div className="chapter-eyebrow" style={{ justifyContent: 'center' }}>
              03 · EMPIRICAL COMPENSATION ATLAS
            </div>
            <h2 className="chapter-title">14 大专业首年现金年薪分布图谱</h2>
            <p className="chapter-copy" style={{ marginBottom: 0 }}>
              统一剔除一次性签字费与股票，水木紫光带展示 P25–P75 常见薪酬区间，哑光金标尺锁定中位数；点击直达往届 Offer 核验。
            </p>
          </div>

          <SpotlightCard className="spectrum-glass-canvas">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
                marginBottom: 16,
              }}
            >
              <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                悬停或点击任意专业查看分位并进入往届 Offer 明细
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                {hoveredMajorItem && (
                  <strong className="num live-swap-fade" style={{ fontSize: 12.5, color: 'var(--pay)' }}>
                    {hoveredMajorItem.major_group} · P25 {hoveredMajorItem.p25}万 / 中位{' '}
                    {hoveredMajorItem.median}万 / P75 {hoveredMajorItem.p75}万
                  </strong>
                )}
                <button
                  type="button"
                  className="console-open-btn"
                  onClick={() => onNavigate('offers')}
                >
                  进入完整 Offer 库 <ArrowUpRight size={13} />
                </button>
              </div>
            </div>

            <div className="spectrum-axis">
              <span />
              <span style={{ fontSize: 10.5, color: 'var(--ink-muted)', fontWeight: 600 }}>专业大类</span>
              <div className="spectrum-axis-ticks">
                <span>0</span>
                <span>{Math.round(axisMax * 0.25)}万</span>
                <span>{Math.round(axisMax * 0.5)}万</span>
                <span>{Math.round(axisMax * 0.75)}万</span>
                <span>{axisMax}万</span>
              </div>
              <span style={{ textAlign: 'right', fontSize: 10.5, color: 'var(--ink-muted)', fontWeight: 600 }}>
                中位 (P25–P75)
              </span>
            </div>

            <div
              className="spectrum-rows-wrap"
              onMouseLeave={() => setHoveredMajorIdx(null)}
            >
              {hoveredMedPct != null && hoveredMajorItem && (
                <div className="spectrum-crosshair-track" aria-hidden="true">
                  <div
                    className="spectrum-crosshair-line"
                    style={{ left: `${hoveredMedPct}%` }}
                  >
                    <span className="spectrum-crosshair-pill num">
                      {hoveredMajorItem.median}万
                    </span>
                  </div>
                </div>
              )}

              <div className={`major-bar-list ${hoveredMajorIdx != null ? 'has-focus' : ''}`}>
                {majorChart.map((item, idx) => {
                  const left = ((item.p25 || 0) / axisMax) * 100;
                  const width = Math.max(
                    3,
                    (((item.p75 || item.median || 0) - (item.p25 || 0)) / axisMax) * 100
                  );
                  const medLeft = ((item.median || 0) / axisMax) * 100;
                  const isFocused = hoveredMajorIdx === idx;
                  return (
                    <button
                      key={item.major_group}
                      type="button"
                      className={`major-bar-row ${isFocused ? 'is-focused' : ''}`}
                      onClick={() => onOpenOffersByMajor(item.major_group)}
                      onMouseEnter={() => setHoveredMajorIdx(idx)}
                    >
                      <span className="major-bar-idx">{String(idx + 1).padStart(2, '0')}</span>
                      <span className="major-bar-name">{item.major_group}</span>
                      <span className="major-bar-track">
                        <span
                          className="major-bar-p2575 reveal-bar-fill"
                          style={{
                            left: `${left}%`,
                            width: `${width}%`,
                            transitionDelay: `${idx * 28}ms`,
                          }}
                        />
                        <span className="major-bar-median" style={{ left: `${medLeft}%` }} />
                      </span>
                      <span className="major-bar-val">
                        {item.median}万
                        <small>
                          ({item.p25}–{item.p75})
                        </small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </SpotlightCard>

          {/* Region × Industry Ribbon (4-col PC, 2-col Tablet, Swipeable Strip on Mobile) */}
          <div className="region-ribbon">
            {(overview?.featured_combos || []).map((c) => (
              <button
                key={`${c.region}_${c.industry}`}
                type="button"
                className="region-ribbon-card"
                onClick={() => onOpenRegionIndustry(c.region, c.industry, c.mode)}
              >
                <strong>{c.label}</strong>
                <div className="combo-card-foot">
                  <span
                    className="combo-pill"
                    style={{
                      background: c.mode === 'chain' ? 'var(--accent-soft)' : 'var(--pay-soft)',
                      color: c.mode === 'chain' ? 'var(--brand-ink)' : 'var(--pay)',
                    }}
                  >
                    {c.mode === 'chain' ? '产业链名录' : '本硕待遇表'}
                  </span>
                  <ArrowUpRight size={14} color="var(--ink-muted)" />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Closing Velvet Plum Stage */}
        <section className="closing-stage" data-reveal>
          <div className="closing-nebula" aria-hidden="true" />
          <div className="closing-flutes" aria-hidden="true" />
          <div style={{ position: 'relative', zIndex: 2 }}>
            <div
              className="chapter-eyebrow"
              style={{ color: 'var(--gold-bright)', justifyContent: 'center', marginBottom: 14 }}
            >
              WATER-WOOD CAREER ATLAS · 水木观畴 OFFER
            </div>
            <h2>每一份 Offer，都值得被认真对照。</h2>
            <p>
              从 2027 校招网申、重点企业岗薪档案、地区产业链全景，到你的个人投递看板、提醒月历与 Offer 横向对比器——现在就开始构建你的校招决策台。
            </p>
            <div className="hero-cta-row">
              <MagneticButton
                type="button"
                className="btn-closing-gold"
                onClick={() => onNavigate('jobs')}
              >
                浏览 2027 校招岗位 <ArrowRight size={15} />
              </MagneticButton>
              <button
                type="button"
                className="btn-closing-ghost"
                onClick={() => onNavigate('tracker')}
              >
                进入我的投递工作台
              </button>
              <button
                type="button"
                className="btn-closing-ghost"
                onClick={() => onNavigate('employers')}
              >
                查企查薪档案
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
