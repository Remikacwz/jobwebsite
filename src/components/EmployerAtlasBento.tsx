import { useMemo, useState } from 'react';
import { ArrowUpRight, ExternalLink } from 'lucide-react';
import type { FlagshipEmployerItem } from '../api/client';
import { ChinaIndustryMap3D } from './ChinaIndustryMap3D';
import { CompanyLogo } from './CompanyMonogram';
import type { NavTab } from './Header';

type EmpCategory = 'featured' | 'tech' | 'chip' | 'soe' | 'finance';
type FocusDegree = 'ug' | 'ms' | 'phd';

const EMP_TABS: Array<{ id: EmpCategory; label: string }> = [
  { id: 'featured', label: '精选' },
  { id: 'tech', label: 'AI互联' },
  { id: 'chip', label: '硬科技' },
  { id: 'soe', label: '央国企' },
  { id: 'finance', label: '金融' },
];

const DEG_META: Record<FocusDegree, { short: string; label: string }> = {
  ug: { short: '本', label: '本科' },
  ms: { short: '硕', label: '硕士' },
  phd: { short: '博', label: '博士' },
};

const FEATURED_ORDER = [
  '华为',
  '字节跳动',
  '腾讯',
  '中芯国际',
  '国家电网',
  '比亚迪',
  '大疆',
  '招商银行',
];

function formatPayRange(raw: string): string {
  const s = (raw || '').trim();
  if (!s || s === '-' || s === '—') return '面议';
  return s.replace(/\/年$/, '');
}

function parseRangeWan(raw: string): [number, number] | null {
  if (!raw) return null;
  const nums = raw.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;
  const a = Number(nums[0]);
  const b = nums.length >= 2 ? Number(nums[1]) : a;
  if (!Number.isFinite(a) || a <= 0) return null;
  return [Math.min(a, b), Math.max(a, b)];
}

function isHttpUrl(str?: string): boolean {
  return Boolean(str && /^https?:\/\//i.test(str.trim()));
}

export function EmployerAtlasBento({
  flagshipList,
  logoMap,
  onSelectEmployer,
  onOpenRegionIndustry,
  onNavigate,
}: {
  flagshipList: FlagshipEmployerItem[];
  logoMap?: Record<string, string>;
  onSelectEmployer: (name: string) => void;
  onOpenRegionIndustry: (region: string, industry: string, mode: 'table' | 'chain') => void;
  onNavigate: (tab: NavTab) => void;
}) {
  const [cat, setCat] = useState<EmpCategory>('featured');
  const [focusDeg, setFocusDeg] = useState<FocusDegree>('ms');

  const curatedEmployers = useMemo(() => {
    if (!flagshipList.length) return [];

    let list: FlagshipEmployerItem[] = [];
    if (cat === 'featured') {
      const byName = new Map<string, FlagshipEmployerItem>();
      for (const e of flagshipList) {
        byName.set(e.company, e);
        for (const al of e.aliases || []) {
          if (!byName.has(al)) byName.set(al, e);
        }
      }
      const seen = new Set<string>();
      for (const name of FEATURED_ORDER) {
        const hit = byName.get(name);
        if (hit && !seen.has(hit.company)) {
          seen.add(hit.company);
          list.push(hit);
        }
      }
      list = list.slice(0, 6);
    } else {
      const filtered = flagshipList.filter((e) => {
        const ind = e.industry || '';
        const own = e.ownership || '';
        if (cat === 'tech') return /互联网|软件|人工智能|通信/.test(ind);
        if (cat === 'chip')
          return /芯片|半导体|消费电子|新能源汽车|机器人|智能硬件|自动化/.test(ind);
        if (cat === 'soe') return /央企|国企|国有|科研院所/.test(own);
        if (cat === 'finance') return /金融|银行/.test(ind) || /银行|金融/.test(own);
        return true;
      });
      list = [...filtered]
        .sort((a, b) => {
          const score = (x: FlagshipEmployerItem) =>
            (x.logo_url ? 4 : 0) +
            (x.ms_range ? 3 : 0) +
            (x.ug_range ? 2 : 0) +
            (x.phd_range ? 1 : 0) +
            Math.min(5, x.track_count || 0);
          return score(b) - score(a);
        })
        .slice(0, 6);
    }

    // Re-sort smoothly by selected degree median when user slices by UG/MS/PhD
    if (cat !== 'featured' || focusDeg !== 'ms') {
      const getMid = (emp: FlagshipEmployerItem) => {
        const raw =
          focusDeg === 'ug' ? emp.ug_range : focusDeg === 'phd' ? emp.phd_range : emp.ms_range;
        const r = parseRangeWan(raw);
        return r ? (r[0] + r[1]) / 2 : 0;
      };
      list = [...list].sort((a, b) => getMid(b) - getMid(a));
    }

    return list;
  }, [flagshipList, cat, focusDeg]);

  // Calibrate true-to-scale horizontal axis max across currently displayed companies
  const rulerMax = useMemo(() => {
    let highest = 60;
    for (const emp of curatedEmployers) {
      for (const raw of [emp.ug_range, emp.ms_range, emp.phd_range]) {
        const parsed = parseRangeWan(raw);
        if (parsed && parsed[1] > highest) highest = parsed[1];
      }
    }
    return Math.ceil(highest / 10) * 10;
  }, [curatedEmployers]);

  return (
    <section
      className="bento-section ed-atlas-section"
      data-reveal
      aria-label="名企本硕博实证薪资与三维中国产业链地图"
    >
      <div className="bento-head" style={{ marginBottom: 18 }}>
        <div>
          <div className="chapter-eyebrow" style={{ marginBottom: 6 }}>
            02 · EMPLOYER PAY &amp; 3D CHINA INDUSTRY MAP
          </div>
          <h2 className="bento-title">名企本硕博实证薪资 × 三维产业链地图</h2>
        </div>
      </div>

      {/* Asymmetric Split: Left Frameless Visual Salary Spectrum | Right 3D Interactive China Map */}
      <div className="eatlas-split">
        {/* LEFT: Frameless Ceramic-White List + Refined 2-Axis Filter (Industry × Degree) */}
        <div className="eatlas-frameless-pane">
          {/* Refined Filter Toolbar: Compact 5-Track Dock + Live UG/MS/PhD Focus Switch */}
          <div className="eatlas-filter-toolbar">
            <div className="eatlas-cat-dock" role="tablist" aria-label="按行业筛选名企薪资">
              {EMP_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={cat === t.id}
                  className={`eatlas-cat-pill ${cat === t.id ? 'active' : ''}`}
                  onClick={() => setCat(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="eatlas-deg-dock" role="tablist" aria-label="高亮对比学历口径">
              {(['ug', 'ms', 'phd'] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  role="tab"
                  aria-selected={focusDeg === deg}
                  className={`eatlas-deg-pill ${focusDeg === deg ? 'active' : ''}`}
                  onClick={() => setFocusDeg(deg)}
                >
                  {DEG_META[deg].label}
                </button>
              ))}
            </div>
          </div>

          {/* Whisper-subtle scale legend */}
          <div className="eatlas-scale-legend">
            <div className="eatlas-legend-keys">
              <span>
                <i className="eatlas-dot-span" /> 全学历跨度
              </span>
              <span>
                <i className="eatlas-dot-ms" /> {DEG_META[focusDeg].label}核心带
              </span>
            </div>
            <div className="eatlas-legend-ticks num">
              <span>0</span>
              <span>{Math.round(rulerMax * 0.5)}万</span>
              <span>{rulerMax}万</span>
            </div>
          </div>

          <div key={`${cat}_${focusDeg}`} className="eatlas-spectrum-list live-swap-fade">
            {curatedEmployers.map((emp, idx) => {
              const ug = parseRangeWan(emp.ug_range);
              const ms = parseRangeWan(emp.ms_range);
              const phd = parseRangeWan(emp.phd_range);
              const activeRange = focusDeg === 'ug' ? ug : focusDeg === 'phd' ? phd : ms;
              const activeRaw =
                focusDeg === 'ug'
                  ? emp.ug_range
                  : focusDeg === 'phd'
                  ? emp.phd_range
                  : emp.ms_range;

              const lows = [ug?.[0], ms?.[0], phd?.[0]].filter((v): v is number => v != null);
              const highs = [ug?.[1], ms?.[1], phd?.[1]].filter((v): v is number => v != null);
              const spanStart = lows.length ? Math.min(...lows) : 0;
              const spanEnd = highs.length ? Math.max(...highs) : 0;

              const spanLeftPct = Math.max(0, Math.min(92, (spanStart / rulerMax) * 100));
              const spanWidthPct = Math.max(
                6,
                Math.min(100 - spanLeftPct, ((spanEnd - spanStart) / rulerMax) * 100)
              );

              const focusLeftPct = activeRange
                ? Math.max(0, Math.min(90, (activeRange[0] / rulerMax) * 100))
                : 0;
              const focusWidthPct = activeRange
                ? Math.max(
                    6,
                    Math.min(100 - focusLeftPct, ((activeRange[1] - activeRange[0]) / rulerMax) * 100)
                  )
                : 0;

              return (
                <div
                  key={emp.company}
                  className={`eatlas-spec-row ${idx >= 5 ? 'is-mobile-extra' : ''}`}
                >
                  <button
                    type="button"
                    className="eatlas-spec-main"
                    onClick={() => onSelectEmployer(emp.company)}
                    title={`展开 ${emp.company} 完整岗薪档案与 2027 在招`}
                  >
                    <div className="eatlas-spec-top">
                      <div className="eatlas-co-cell">
                        <CompanyLogo
                          name={emp.company}
                          logoUrl={emp.logo_url || logoMap?.[emp.company]}
                          logoDomain={emp.logo_domain}
                          officialSite={emp.official_site}
                          ownership={emp.ownership}
                          industry={emp.industry}
                          size="sm"
                        />
                        <div className="eatlas-co-text">
                          <strong>{emp.company}</strong>
                          <span>
                            {emp.ownership || '重点企业'}
                            {emp.hq_city ? ` · ${emp.hq_city}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="eatlas-ms-headline num">
                        <small>{DEG_META[focusDeg].short}</small>
                        <strong>{formatPayRange(activeRaw)}</strong>
                      </div>
                    </div>

                    {/* Visual Plum-Gold Scale Bar (Dynamically highlights selected UG/MS/PhD band!) */}
                    <div className="eatlas-ruler-track" aria-hidden="true">
                      {spanEnd > 0 && (
                        <span
                          className="eatlas-ruler-span"
                          style={{ left: `${spanLeftPct}%`, width: `${spanWidthPct}%` }}
                        />
                      )}
                      {activeRange && (
                        <span
                          className="eatlas-ruler-ms"
                          style={{ left: `${focusLeftPct}%`, width: `${focusWidthPct}%` }}
                        />
                      )}
                      {phd && (
                        <span
                          className="eatlas-ruler-cap"
                          style={{ left: `${Math.min(99, (phd[1] / rulerMax) * 100)}%` }}
                        />
                      )}
                    </div>

                    {/* Clean Frameless Tabular Micro-Row: UG / MS / PhD */}
                    <div className="eatlas-deg-line num">
                      <span className={focusDeg === 'ug' ? 'is-ms' : ''}>
                        <em>本</em> {formatPayRange(emp.ug_range)}
                      </span>
                      <span className={focusDeg === 'ms' ? 'is-ms' : ''}>
                        <em>硕</em> {formatPayRange(emp.ms_range)}
                      </span>
                      <span className={focusDeg === 'phd' ? 'is-ms' : ''}>
                        <em>博</em> {formatPayRange(emp.phd_range)}
                      </span>
                    </div>
                  </button>

                  {isHttpUrl(emp.official_site) ? (
                    <a
                      href={emp.official_site}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="eatlas-site-ghost"
                      title={`访问 ${emp.company} 校招官网`}
                      aria-label={`访问 ${emp.company} 校招官网`}
                    >
                      <ExternalLink size={13} />
                    </a>
                  ) : (
                    <button
                      type="button"
                      className="eatlas-site-ghost"
                      onClick={() => onSelectEmployer(emp.company)}
                      title={`查看 ${emp.company} 档案`}
                      aria-label={`查看 ${emp.company} 档案`}
                    >
                      <ArrowUpRight size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="ed-index-foot">
            <span className="ed-foot-caption">
              统一首年税前现金 · 覆盖 4,000+ 企业名录与 122 家深度档案
            </span>
            <button
              type="button"
              className="ed-foot-more"
              onClick={() => onNavigate('employers')}
            >
              查企查薪全库 <ArrowUpRight size={13} />
            </button>
          </div>
        </div>

        {/* RIGHT: 3D Interactive China Industry Chain Hotspot Map */}
        <ChinaIndustryMap3D
          onSelectEmployer={onSelectEmployer}
          onOpenRegionIndustry={onOpenRegionIndustry}
        />
      </div>
    </section>
  );
}
