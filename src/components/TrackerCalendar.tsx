import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  api,
  type ApplicationInput,
  type Job2027Record,
  type JobsCalendarResponse,
  type TrackedApplication,
} from '../api/client';
import { OwnershipBadge } from './Badge';
import { CompanyLogo } from './CompanyMonogram';
import { formatHeroPayBadge } from '../utils/jobFormat';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthKey(year: number, monthIdx: number): string {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
}

function buildMonthGrid(year: number, monthIdx: number) {
  const firstDay = new Date(year, monthIdx, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const totalCells = startOffset + daysInMonth <= 35 ? 35 : 42;

  const cells: Array<{
    iso: string;
    dayNum: number;
    inMonth: boolean;
  }> = [];

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, monthIdx, 1 - startOffset + i);
    cells.push({
      iso: toLocalIso(dt),
      dayNum: dt.getDate(),
      inMonth: dt.getMonth() === monthIdx,
    });
  }
  return cells;
}

function weekdayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const idx = (dt.getDay() + 6) % 7;
  return `周${WEEKDAYS[idx]}`;
}

interface DayPersonalEvent {
  key: string;
  kind: 'step' | 'deadline' | 'applied';
  title: string;
  sub: string;
  item: TrackedApplication;
}

export function TrackerCalendar({
  items,
  trackedByJobKey,
  onAddOnDate,
  onEditItem,
  onMarkApplied,
  onAddPublicJob,
  onSelectEmployer,
}: {
  items: TrackedApplication[];
  trackedByJobKey: Map<string, TrackedApplication>;
  onAddOnDate: (isoDate: string) => void;
  onEditItem: (item: TrackedApplication) => void;
  onMarkApplied: (id: number) => Promise<void>;
  onAddPublicJob: (payload: ApplicationInput) => Promise<void>;
  onSelectEmployer: (name: string, id?: number) => void;
}) {
  const todayIso = useMemo(() => toLocalIso(new Date()), []);
  const nowDate = useMemo(() => new Date(), []);

  const [year, setYear] = useState(nowDate.getFullYear());
  const [monthIdx, setMonthIdx] = useState(nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [showAppliedLog, setShowAppliedLog] = useState(false);
  const [showPublicDeadlines, setShowPublicDeadlines] = useState(true);
  const [daySearch, setDaySearch] = useState('');
  const [publicCal, setPublicCal] = useState<JobsCalendarResponse | null>(null);
  const [busyJobKey, setBusyJobKey] = useState('');

  const monthKey = formatMonthKey(year, monthIdx);
  const cells = useMemo(() => buildMonthGrid(year, monthIdx), [year, monthIdx]);

  useEffect(() => {
    if (!showPublicDeadlines) return;
    api
      .jobsCalendar(monthKey)
      .then(setPublicCal)
      .catch(() => setPublicCal(null));
  }, [monthKey, showPublicDeadlines]);

  // Index personal events by ISO date
  const personalByDate = useMemo(() => {
    const map = new Map<string, DayPersonalEvent[]>();
    const push = (iso: string, ev: DayPersonalEvent) => {
      if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
      if (!map.has(iso)) map.set(iso, []);
      map.get(iso)!.push(ev);
    };

    for (const it of items) {
      const inactive = it.stage === 'rejected' || it.stage === 'archived';
      if (!inactive && it.next_step_date) {
        push(it.next_step_date, {
          key: `step_${it.id}`,
          kind: 'step',
          title: it.company_name,
          sub: it.next_step_note || it.interview_round || '笔面试日程',
          item: it,
        });
      }
      if (!inactive && it.stage === 'wishlist' && it.deadline_date) {
        push(it.deadline_date, {
          key: `ddl_${it.id}`,
          kind: 'deadline',
          title: it.company_name,
          sub: it.position || '网申截止 DDL',
          item: it,
        });
      }
      if (showAppliedLog && it.applied_date) {
        push(it.applied_date, {
          key: `app_${it.id}`,
          kind: 'applied',
          title: it.company_name,
          sub: it.position || '已网申',
          item: it,
        });
      }
    }
    return map;
  }, [items, showAppliedLog]);

  // Monthly personal summary counts
  const monthPersonalStats = useMemo(() => {
    let steps = 0;
    let ddls = 0;
    for (const [iso, list] of personalByDate.entries()) {
      if (!iso.startsWith(monthKey + '-')) continue;
      for (const ev of list) {
        if (ev.kind === 'step') steps++;
        if (ev.kind === 'deadline') ddls++;
      }
    }
    return { steps, ddls };
  }, [personalByDate, monthKey]);

  function shiftMonth(delta: number) {
    const dt = new Date(year, monthIdx + delta, 1);
    setYear(dt.getFullYear());
    setMonthIdx(dt.getMonth());
    const nextIso = toLocalIso(dt);
    setSelectedDate(nextIso.slice(0, 7) === todayIso.slice(0, 7) ? todayIso : nextIso);
    setDaySearch('');
  }

  function jumpToday() {
    setYear(nowDate.getFullYear());
    setMonthIdx(nowDate.getMonth());
    setSelectedDate(todayIso);
    setDaySearch('');
  }

  const selectedPersonal = personalByDate.get(selectedDate) || [];
  const selectedPublicDay = showPublicDeadlines ? publicCal?.days?.[selectedDate] || null : null;
  const filteredPublicItems = useMemo(() => {
    const list = selectedPublicDay?.items || [];
    const ql = daySearch.trim().toLowerCase();
    if (!ql) return list;
    return list.filter((j) =>
      `${j.company_name} ${j.positions} ${j.locations} ${j.ownership}`.toLowerCase().includes(ql)
    );
  }, [selectedPublicDay, daySearch]);

  async function quickAddPublicJob(job: Job2027Record) {
    setBusyJobKey(job.unique_key);
    try {
      await onAddPublicJob({
        job_unique_key: job.unique_key,
        company_name: job.company_name,
        matched_employer: job.pay_hint?.employer_name || job.matched_employer || '',
        matched_master_id: job.pay_hint?.master_id ?? job.matched_master_id ?? null,
        ownership: job.ownership,
        position: job.positions.slice(0, 120),
        city: job.locations.slice(0, 60),
        batch: job.batch_tags.join(' / ') || job.job_type,
        cohort: job.cohort || '2027届',
        stage: 'wishlist',
        priority: 'target',
        apply_url: job.apply_url,
        source_url: job.source_url,
        deadline_date: job.deadline_date,
        deadline_text: job.deadline_text,
      });
    } finally {
      setBusyJobKey('');
    }
  }

  return (
    <div className="cal-layout">
      {/* Left: Monthly Calendar Grid */}
      <div className="card" style={{ padding: '16px 18px', minWidth: 0 }}>
        {/* Calendar Top Controls */}
        <div className="cal-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="上一个月"
              onClick={() => shiftMonth(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            <strong className="cal-month-title num">
              {year} 年 {monthIdx + 1} 月
            </strong>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="下一个月"
              onClick={() => shiftMonth(1)}
            >
              <ChevronRight size={15} />
            </button>
            <button type="button" className="btn btn-sm" onClick={jumpToday}>
              今天
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="cal-legend-item">
              <i className="cal-dot dot-step" /> 笔面试 ({monthPersonalStats.steps})
            </span>
            <span className="cal-legend-item">
              <i className="cal-dot dot-ddl" /> 我的截止 ({monthPersonalStats.ddls})
            </span>
            <label className="cal-toggle">
              <input
                type="checkbox"
                checked={showAppliedLog}
                onChange={(e) => setShowAppliedLog(e.target.checked)}
              />
              <span>已投记录</span>
            </label>
            <label className="cal-toggle">
              <input
                type="checkbox"
                checked={showPublicDeadlines}
                onChange={(e) => setShowPublicDeadlines(e.target.checked)}
              />
              <span>
                2027 总表截止
                {showPublicDeadlines && publicCal ? ` (${publicCal.total_in_month})` : ''}
              </span>
            </label>
            <a
              href="/api/tracker/calendar.ics"
              download
              className="btn btn-sm"
              title="导出个人笔面试与待投递 DDL 到手机/系统日历 (.ics)"
            >
              <Download size={13} /> 导出 .ics 日历
            </a>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="cal-weekdays">
          {WEEKDAYS.map((w, idx) => (
            <div key={w} className={`cal-weekday ${idx >= 5 ? 'weekend' : ''}`}>
              周{w}
            </div>
          ))}
        </div>

        {/* 7x5 / 7x6 Day Grid */}
        <div className="cal-grid">
          {cells.map((cell) => {
            const pEvents = personalByDate.get(cell.iso) || [];
            const pubDay = showPublicDeadlines ? publicCal?.days?.[cell.iso] : undefined;
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === selectedDate;
            const maxVisible = pubDay ? 2 : 3;
            const overflow = Math.max(0, pEvents.length - maxVisible);

            return (
              <div
                key={cell.iso}
                role="button"
                tabIndex={0}
                className={`cal-cell ${cell.inMonth ? '' : 'out-month'} ${
                  isToday ? 'is-today' : ''
                } ${isSelected ? 'is-selected' : ''}`}
                onClick={() => {
                  setSelectedDate(cell.iso);
                  setDaySearch('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDate(cell.iso);
                  }
                }}
              >
                <div className="cal-cell-head">
                  <span className={`cal-day-num num ${isToday ? 'today-pill' : ''}`}>
                    {cell.dayNum}
                  </span>
                  <button
                    type="button"
                    className="cal-add-btn"
                    title={`在 ${cell.iso} 新增日程或截止提醒`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedDate(cell.iso);
                      onAddOnDate(cell.iso);
                    }}
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="cal-events">
                  {pEvents.slice(0, maxVisible).map((ev) => (
                    <div
                      key={ev.key}
                      className={`cal-pill pill-${ev.kind}`}
                      title={`${ev.title} · ${ev.sub}`}
                    >
                      {ev.kind === 'step' ? '● ' : ev.kind === 'deadline' ? '▲ ' : '✓ '}
                      {ev.title}
                    </div>
                  ))}
                  {overflow > 0 && <div className="cal-more">+{overflow} 项日程</div>}
                  {pubDay && pubDay.count > 0 && (
                    <div className="cal-pill pill-public num">
                      2027截止 {pubDay.count}家
                    </div>
                  )}
                </div>

                {/* Mobile-only compact iOS indicator dots */}
                <div className="cal-mobile-dots" aria-hidden="true">
                  {pEvents.some((ev) => ev.kind === 'step') && <i className="cal-m-dot dot-step" />}
                  {pEvents.some((ev) => ev.kind === 'deadline') && (
                    <i className="cal-m-dot dot-ddl" />
                  )}
                  {pubDay && pubDay.count > 0 && <i className="cal-m-dot dot-pub" />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Selected Day Inspector Panel */}
      <aside className="card cal-side">
        <div className="cal-side-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CalendarIcon size={15} color="var(--accent)" />
              <strong className="num" style={{ fontSize: 16 }}>
                {selectedDate}
              </strong>
              <span className="badge badge-neutral">{weekdayLabel(selectedDate)}</span>
              {selectedDate === todayIso && <span className="badge badge-accent">今天</span>}
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 3 }}>
              个人提醒 {selectedPersonal.length} 项
              {selectedPublicDay ? ` · 2027 总表本日截止 ${selectedPublicDay.count} 家` : ''}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onAddOnDate(selectedDate)}
          >
            <Plus size={13} /> 记一笔
          </button>
        </div>

        {/* Personal Events on Selected Day */}
        <div className="cal-side-section">
          <div className="cal-side-title">我的当日提醒与日程</div>
          {selectedPersonal.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedPersonal.map((ev) => {
                const it = ev.item;
                const hasUrl = /^https?:\/\//i.test(it.apply_url);
                return (
                  <div key={ev.key} className={`cal-day-card card-${ev.kind}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="link-btn"
                        style={{ fontSize: 14 }}
                        onClick={() =>
                          onSelectEmployer(
                            it.matched_employer || it.company_name,
                            it.matched_master_id || undefined
                          )
                        }
                      >
                        {it.company_name}
                      </button>
                      <span
                        className={`badge ${
                          ev.kind === 'step'
                            ? 'badge-accent'
                            : ev.kind === 'deadline'
                            ? 'badge-warn'
                            : 'badge-soe'
                        }`}
                      >
                        {ev.kind === 'step' ? '笔面试日程' : ev.kind === 'deadline' ? '网申 DDL' : '当日已投'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 3 }}>
                      {ev.sub}
                      {it.city ? ` · ${it.city}` : ''}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {ev.kind === 'deadline' && it.stage === 'wishlist' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ height: 26, fontSize: 11.5 }}
                          onClick={() => onMarkApplied(it.id)}
                        >
                          标为已投 →
                        </button>
                      )}
                      {hasUrl && (
                        <a
                          href={it.apply_url}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-sm"
                          style={{ height: 26, fontSize: 11.5 }}
                        >
                          网申 <ExternalLink size={11} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 26, fontSize: 11.5 }}
                        onClick={() => onEditItem(it)}
                      >
                        <Edit3 size={11} /> 编辑
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="cal-side-empty">
              当天暂无个人日程或截止提醒，点右上角「+ 记一笔」可添加笔面试或 DDL。
            </div>
          )}
        </div>

        {/* Public 2027 Jobs Closing on Selected Day */}
        {showPublicDeadlines && (
          <div className="cal-side-section" style={{ flex: 1, minHeight: 0 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <span className="cal-side-title" style={{ margin: 0 }}>
                <Clock size={12} style={{ verticalAlign: -1 }} /> 本日 2027 校招截止（
                {selectedPublicDay?.count || 0}）
              </span>
              {selectedPublicDay && selectedPublicDay.with_pay_count > 0 && (
                <span className="badge badge-pay" style={{ fontSize: 10.5 }}>
                  含往届薪资 {selectedPublicDay.with_pay_count} 家
                </span>
              )}
            </div>

            {selectedPublicDay && selectedPublicDay.count > 5 && (
              <input
                className="input-control"
                style={{ width: '100%', height: 34, fontSize: 12.5, marginBottom: 8 }}
                value={daySearch}
                placeholder="筛选当天截止的单位、岗位或城市..."
                onChange={(e) => setDaySearch(e.target.value)}
              />
            )}

            {filteredPublicItems.length > 0 ? (
              <div className="cal-public-list">
                {filteredPublicItems.map((job) => {
                  const isTracked = trackedByJobKey.has(job.unique_key);
                  const applyIsUrl = /^https?:\/\//i.test(job.apply_url);
                  const linkEmployer = job.pay_hint?.employer_name || job.matched_employer;

                  return (
                    <div key={job.unique_key} className="cal-pub-card">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <CompanyLogo
                          name={job.company_name}
                          logoUrl={job.logo_url}
                          logoDomain={job.logo_domain}
                          matchedEmployer={linkEmployer}
                          officialSite={job.official_site}
                          parentCompany={job.parent_company}
                          parentOfficialSite={job.parent_official_site}
                          applyUrl={job.apply_url}
                          sourceUrl={job.source_url}
                          ownership={job.ownership}
                          size="xs"
                        />
                        {linkEmployer ? (
                          <button
                            type="button"
                            className="link-btn"
                            style={{ fontSize: 13.5 }}
                            onClick={() =>
                              onSelectEmployer(linkEmployer, job.matched_master_id || undefined)
                            }
                          >
                            {job.company_name}
                          </button>
                        ) : (
                          <strong style={{ fontSize: 13.5 }}>{job.company_name}</strong>
                        )}
                        <OwnershipBadge ownership={job.ownership} />
                      </div>

                      {job.pay_hint && (() => {
                        const cleanPay = formatHeroPayBadge(job.pay_hint.pay_badge);
                        return (
                          <div style={{ marginTop: 4 }}>
                            <button
                              type="button"
                              className="badge badge-pay"
                              style={{ cursor: 'pointer', fontSize: 10.5 }}
                              onClick={() =>
                                onSelectEmployer(
                                  job.pay_hint!.employer_name,
                                  job.pay_hint!.master_id || undefined
                                )
                              }
                            >
                              <Sparkles size={10} /> {cleanPay.label} · {cleanPay.value}
                              {cleanPay.hasAnnualUnit ? '/年' : ''}
                            </button>
                          </div>
                        );
                      })()}

                      <div className="cal-pub-pos">
                        {job.positions || '详见官方公告'}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', marginTop: 2 }}>
                        {[job.locations.slice(0, 18), job.degree_raw || job.degree_norm]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>

                      <div style={{ display: 'flex', gap: 6, marginTop: 7 }}>
                        {isTracked ? (
                          <span className="badge badge-accent">
                            <Check size={11} /> 已在清单
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ height: 25, fontSize: 11.5 }}
                            disabled={busyJobKey === job.unique_key}
                            onClick={() => quickAddPublicJob(job)}
                          >
                            <Plus size={11} /> 待投递
                          </button>
                        )}
                        {applyIsUrl && (
                          <a
                            href={job.apply_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary btn-sm"
                            style={{ height: 25, fontSize: 11.5 }}
                          >
                            网申 <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
                {selectedPublicDay && selectedPublicDay.count > filteredPublicItems.length && !daySearch && (
                  <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', textAlign: 'center', padding: '6px 0' }}>
                    已优先展示前 {filteredPublicItems.length} 家（当日共 {selectedPublicDay.count} 家，可去「2027 校招」查看全部）
                  </div>
                )}
              </div>
            ) : (
              <div className="cal-side-empty">
                {selectedPublicDay ? '无匹配筛选词的截止岗位' : '当日无 2027 总表明确截止岗位'}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
