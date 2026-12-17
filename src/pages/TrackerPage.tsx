import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  GripVertical,
  MoreHorizontal,
  Plus,
  Scale,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  ApplicationInput,
  ApplicationPriority,
  ApplicationStage,
  TrackedApplication,
  TrackerListResponse,
  UserProfile,
} from '../api/client';
import {
  ApplicationModal,
  PRIORITY_OPTIONS,
  STAGE_OPTIONS,
} from '../components/ApplicationModal';
import { CompanyLogo } from '../components/CompanyMonogram';
import { TrackerCalendar } from '../components/TrackerCalendar';
import { formatHeroPayBadge } from '../utils/jobFormat';
import { patchCurrentHashParams } from '../utils/urlState';

type BoardView = 'kanban' | 'calendar' | 'table' | 'schedule';
type FlowGroupFilter = 'all' | 'wishlist' | 'applied' | 'process' | 'offer' | 'inactive';

const PRIMARY_TABS: Array<{ value: BoardView; label: string }> = [
  { value: 'kanban', label: '进度' },
  { value: 'calendar', label: '月历' },
  { value: 'table', label: '清单' },
  { value: 'schedule', label: '日程' },
];

const KANBAN_COLUMNS: Array<{
  stage: ApplicationStage;
  title: string;
  nextStage?: ApplicationStage;
  nextLabel?: string;
}> = [
  { stage: 'wishlist', title: '待投递', nextStage: 'applied', nextLabel: '标为已投' },
  { stage: 'applied', title: '已网申', nextStage: 'written', nextLabel: '进笔试' },
  { stage: 'written', title: '笔试 / 测评', nextStage: 'interview', nextLabel: '进面试' },
  { stage: 'interview', title: '面试中', nextStage: 'offer', nextLabel: '拿 Offer' },
  { stage: 'offer', title: '已拿 Offer' },
];

const NEXT_STAGE_MAP: Partial<Record<ApplicationStage, { stage: ApplicationStage; label: string }>> = {
  wishlist: { stage: 'applied', label: '标为已投' },
  applied: { stage: 'written', label: '进笔试' },
  written: { stage: 'interview', label: '进面试' },
  interview: { stage: 'offer', label: '拿 Offer' },
};

const STAGE_LABEL_MAP: Record<ApplicationStage, string> = {
  wishlist: '待投递',
  applied: '已网申',
  written: '笔试/测评',
  interview: '面试中',
  offer: '已拿 Offer',
  rejected: '流程结束',
  archived: '已暂缓',
};

const PRIORITY_TEXT: Record<ApplicationPriority, string> = {
  reach: '冲刺',
  target: '主投',
  safe: '保底',
};

function formatDaysBadge(days: number | null, prefix: string) {
  if (days === null) return null;
  if (days < 0) return { text: `${prefix}已过 ${Math.abs(days)} 天`, warn: true };
  if (days === 0) return { text: `${prefix}就是今天`, warn: true };
  if (days <= 3) return { text: `${prefix}剩 ${days} 天`, warn: true };
  if (days <= 7) return { text: `${prefix}剩 ${days} 天`, warn: false };
  return { text: `${prefix} ${days} 天后`, warn: false };
}

export function TrackerPage({
  initialView = 'kanban',
  profile,
  trackerData,
  trackedByJobKey,
  onOpenProfileModal,
  onCreateApplication,
  onUpdateApplication,
  onDeleteApplication,
  onImportApplications,
  onSelectEmployer,
  onGoJobsWithProfile,
  onGoOffersWithProfile,
  onGoJobsAll,
  onGoCompare,
}: {
  initialView?: BoardView;
  profile: UserProfile | null;
  trackerData: TrackerListResponse | null;
  trackedByJobKey: Map<string, TrackedApplication>;
  onOpenProfileModal: () => void;
  onCreateApplication: (payload: ApplicationInput) => Promise<void>;
  onUpdateApplication: (id: number, patch: Partial<ApplicationInput>) => Promise<void>;
  onDeleteApplication: (id: number) => Promise<void>;
  onImportApplications: (items: ApplicationInput[]) => Promise<number>;
  onSelectEmployer: (name: string, id?: number) => void;
  onGoJobsWithProfile: () => void;
  onGoOffersWithProfile: () => void;
  onGoJobsAll: () => void;
  onGoCompare: () => void;
}) {
  const [viewMode, setViewMode] = useState<BoardView>(initialView);
  const [q, setQ] = useState('');
  const [flowFilter, setFlowFilter] = useState<FlowGroupFilter>('all');
  const [stageFilter, setStageFilter] = useState<ApplicationStage | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<ApplicationPriority | ''>('');

  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [prioMenuOpen, setPrioMenuOpen] = useState(false);
  const [showConversion, setShowConversion] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const prioMenuRef = useRef<HTMLDivElement>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TrackedApplication | null>(null);
  const [modalPrefill, setModalPrefill] = useState<Partial<ApplicationInput> | null>(null);
  const [importMsg, setImportMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Desktop Kanban drag-and-drop state
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<ApplicationStage | null>(null);

  // Table batch-selection state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchStage, setBatchStage] = useState<ApplicationStage>('applied');
  const [batchBusy, setBatchBusy] = useState(false);

  // Share the same porcelain mist (#f6f4f9) canvas as 2027 校招广场
  useEffect(() => {
    document.body.classList.add('page-jobs-mist');
    return () => {
      document.body.classList.remove('page-jobs-mist');
    };
  }, []);

  useEffect(() => {
    patchCurrentHashParams({ view: viewMode === 'kanban' ? undefined : viewMode }, true);
  }, [viewMode]);

  // Dismiss popovers on outside click / Escape
  useEffect(() => {
    if (!moreMenuOpen && !prioMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (prioMenuOpen && prioMenuRef.current && !prioMenuRef.current.contains(e.target as Node)) {
        setPrioMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setPrioMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [moreMenuOpen, prioMenuOpen]);

  const items = trackerData?.items || [];
  const counts = trackerData?.stage_counts;
  const processCount = (counts?.written ?? 0) + (counts?.interview ?? 0);

  const expiredWishlistIds = useMemo(
    () =>
      items
        .filter((it) => it.stage === 'wishlist' && it.deadline_days !== null && it.deadline_days < 0)
        .map((it) => it.id),
    [items]
  );

  async function handleDropOnStage(targetStage: ApplicationStage, rawId?: string) {
    const id = rawId ? Number(rawId) : draggingId;
    setDraggingId(null);
    setDragOverStage(null);
    if (!id || !Number.isFinite(id)) return;
    const item = items.find((x) => x.id === id);
    if (!item || item.stage === targetStage) return;
    await onUpdateApplication(id, { stage: targetStage, company_name: item.company_name });
  }

  function toggleSelectRow(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    const visibleIds = tableItems.map((x) => x.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  }

  async function runBatchStageUpdate(ids: number[], stage: ApplicationStage) {
    if (!ids.length) return;
    setBatchBusy(true);
    try {
      for (const id of ids) {
        await onUpdateApplication(id, { stage });
      }
      setSelectedIds(new Set());
    } finally {
      setBatchBusy(false);
    }
  }

  async function runBatchDelete() {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    if (!window.confirm(`确认删除已选中的 ${ids.length} 条投递记录吗？删除后无法恢复。`)) return;
    setBatchBusy(true);
    try {
      for (const id of ids) {
        await onDeleteApplication(id);
      }
      setSelectedIds(new Set());
    } finally {
      setBatchBusy(false);
    }
  }

  // Base search + priority filtered list
  const searchedItems = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (priorityFilter && it.priority !== priorityFilter) return false;
      if (ql) {
        const hay = `${it.company_name} ${it.position} ${it.city} ${it.batch} ${it.referral_code} ${it.notes}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [items, q, priorityFilter]);

  // Mobile stage flow filtered list
  const mobileFlowItems = useMemo(() => {
    return searchedItems.filter((it) => {
      if (flowFilter === 'all') return it.stage !== 'rejected' && it.stage !== 'archived';
      if (flowFilter === 'wishlist') return it.stage === 'wishlist';
      if (flowFilter === 'applied') return it.stage === 'applied';
      if (flowFilter === 'process') return it.stage === 'written' || it.stage === 'interview';
      if (flowFilter === 'offer') return it.stage === 'offer';
      if (flowFilter === 'inactive') return it.stage === 'rejected' || it.stage === 'archived';
      return true;
    });
  }, [searchedItems, flowFilter]);

  // Table filtered list (respects stageFilter or active velvet tile)
  const tableItems = useMemo(() => {
    return searchedItems.filter((it) => {
      if (stageFilter) return it.stage === stageFilter;
      if (flowFilter === 'wishlist') return it.stage === 'wishlist';
      if (flowFilter === 'applied') return it.stage === 'applied';
      if (flowFilter === 'process') return it.stage === 'written' || it.stage === 'interview';
      if (flowFilter === 'offer') return it.stage === 'offer';
      if (flowFilter === 'inactive') return it.stage === 'rejected' || it.stage === 'archived';
      return true;
    });
  }, [searchedItems, stageFilter, flowFilter]);

  const inactiveItems = useMemo(
    () => searchedItems.filter((it) => it.stage === 'rejected' || it.stage === 'archived'),
    [searchedItems]
  );

  // Schedule timeline items
  const scheduleGroups = useMemo(() => {
    type TimelineEntry = {
      key: string;
      kind: 'step' | 'deadline';
      date: string;
      days: number | null;
      label: string;
      item: TrackedApplication;
    };
    const entries: TimelineEntry[] = [];
    const rollingWishlist: TrackedApplication[] = [];

    for (const it of items) {
      if (it.stage === 'rejected' || it.stage === 'archived') continue;
      if (it.next_step_date) {
        entries.push({
          key: `step_${it.id}`,
          kind: 'step',
          date: it.next_step_date,
          days: it.next_step_days,
          label: it.next_step_note || it.interview_round || STAGE_LABEL_MAP[it.stage],
          item: it,
        });
      }
      if (it.stage === 'wishlist') {
        if (it.deadline_date) {
          entries.push({
            key: `ddl_${it.id}`,
            kind: 'deadline',
            date: it.deadline_date,
            days: it.deadline_days,
            label: '网申截止 (DDL)',
            item: it,
          });
        } else {
          rollingWishlist.push(it);
        }
      }
    }

    entries.sort((a, b) => a.date.localeCompare(b.date));

    return {
      urgent: entries.filter((e) => e.days !== null && e.days <= 3),
      week: entries.filter((e) => e.days !== null && e.days > 3 && e.days <= 7),
      later: entries.filter((e) => e.days === null || e.days > 7),
      rollingWishlist,
    };
  }, [items]);

  async function handleModalSave(payload: ApplicationInput, editingId?: number) {
    if (editingId) {
      await onUpdateApplication(editingId, payload);
    } else {
      await onCreateApplication(payload);
    }
  }

  function exportJsonBackup() {
    const blob = new Blob(
      [JSON.stringify({ exported_at: new Date().toISOString(), profile, items }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `我的校招投递备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleJsonImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed?.items;
      if (!Array.isArray(list)) throw new Error('JSON 格式不正确');
      const count = await onImportApplications(list);
      setImportMsg(`已成功导入 ${count} 条投递记录`);
      setTimeout(() => setImportMsg(''), 3000);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : '导入失败');
      setTimeout(() => setImportMsg(''), 3500);
    } finally {
      e.target.value = '';
    }
  }

  function handleFunnelTileClick(target: FlowGroupFilter) {
    setStageFilter('');
    setFlowFilter((prev) => (prev === target ? 'all' : target));
    if (viewMode === 'calendar' || viewMode === 'schedule') {
      setViewMode('kanban');
    }
  }

  function renderHeroPay(it: TrackedApplication) {
    if (it.offer_pay_wan != null) {
      return (
        <span className="tcard-pay-hero is-offer">
          <strong className="num">
            {it.offer_pay_wan}万<small className="jcard-pay-unit">/年</small>
          </strong>
          <span>实得 Offer</span>
        </span>
      );
    }
    if (!it.pay_hint) return null;
    const pay = formatHeroPayBadge(it.pay_hint.pay_badge);
    return (
      <button
        type="button"
        className="tcard-pay-hero"
        onClick={(e) => {
          e.stopPropagation();
          onSelectEmployer(it.pay_hint!.employer_name, it.pay_hint!.master_id || undefined);
        }}
        title="查看企业往届薪资与实证 Offer"
      >
        <strong className="num">
          {pay.value}
          {pay.hasAnnualUnit && <small className="jcard-pay-unit">/年</small>}
        </strong>
        <span>{pay.label} ↗</span>
      </button>
    );
  }

  const submittedTotal = trackerData?.submitted_total ?? 0;
  const reachedWritten = (counts?.written ?? 0) + (counts?.interview ?? 0) + (counts?.offer ?? 0);
  const reachedInterview = (counts?.interview ?? 0) + (counts?.offer ?? 0);
  const gotOffer = counts?.offer ?? 0;
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

  return (
    <div className="tracker-redesign">
      {/* 1. Compact Velvet-Plum Command Console (Unifies Header + Funnel KPIs + More Menu) */}
      <section className="trk-velvet-console" aria-label="我的投递指挥台">
        <div className="jvc-bg-layer" aria-hidden="true" />

        <div className="trk-vc-top">
          <div className="jvc-title-stack">
            <span className="jvc-eyebrow num">TRACKER · 2027</span>
            <h1>我的投递</h1>
          </div>

          <div className="trk-vc-actions">
            <button
              type="button"
              className="jvc-glass-btn is-gold"
              onClick={() => {
                setEditingItem(null);
                setModalPrefill(null);
                setModalOpen(true);
              }}
            >
              <Plus size={13} />
              <span>录入岗位</span>
            </button>

            <div className="trk-more-wrap" ref={moreMenuRef}>
              <button
                type="button"
                className={`trk-more-btn ${moreMenuOpen ? 'is-open' : ''}`}
                aria-label="更多操作与数据备份"
                aria-expanded={moreMenuOpen}
                onClick={() => setMoreMenuOpen((v) => !v)}
              >
                <MoreHorizontal size={16} />
              </button>

              {moreMenuOpen && (
                <div className="trk-more-popover" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onOpenProfileModal();
                    }}
                  >
                    <UserCheck size={14} color="var(--accent)" />
                    <span>我的求职画像</span>
                    <small>{profile?.configured ? '已配置' : '去配置'}</small>
                  </button>

                  {profile?.configured && (
                    <>
                      <button
                        type="button"
                        role="menuitem"
                        className="trk-more-item"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onGoJobsWithProfile();
                        }}
                      >
                        <Sparkles size={14} color="var(--pay)" />
                        <span>按画像筛 2027 岗位</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="trk-more-item"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onGoOffersWithProfile();
                        }}
                      >
                        <ArrowRight size={14} color="var(--ink-muted)" />
                        <span>看同背景前辈 Offer</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onGoCompare();
                    }}
                  >
                    <Scale size={14} color="var(--accent)" />
                    <span>Offer 薪资对比器</span>
                  </button>

                  <div className="trk-more-divider" />

                  <a
                    href="/api/tracker/export.csv"
                    download
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => setMoreMenuOpen(false)}
                  >
                    <Download size={14} color="var(--ink-secondary)" />
                    <span>导出 Excel (CSV)</span>
                  </a>

                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      exportJsonBackup();
                    }}
                  >
                    <Download size={14} color="var(--ink-secondary)" />
                    <span>备份 JSON 文件</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="trk-more-item"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                  >
                    <Upload size={14} color="var(--ink-secondary)" />
                    <span>导入 JSON 备份</span>
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={handleJsonImport}
              />
            </div>
          </div>
        </div>

        {/* Embedded 4-Tile Translucent Funnel Strip */}
        <div className="trk-velvet-stats" role="group" aria-label="投递阶段汇总">
          {[
            { key: 'wishlist' as const, label: '待投递', val: counts?.wishlist ?? 0, gold: false },
            { key: 'applied' as const, label: '已网申', val: counts?.applied ?? 0, gold: false },
            { key: 'process' as const, label: '笔面试', val: processCount, gold: false },
            { key: 'offer' as const, label: 'Offer', val: counts?.offer ?? 0, gold: true },
          ].map((tile) => {
            const active = flowFilter === tile.key;
            return (
              <button
                key={tile.key}
                type="button"
                className={`trk-stat-tile ${active ? 'is-active' : ''} ${
                  tile.gold && tile.val > 0 ? 'is-gold' : ''
                }`}
                onClick={() => handleFunnelTileClick(tile.key)}
              >
                <strong className="num">{tile.val}</strong>
                <span>{tile.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {importMsg && (
        <div className="trk-notice-banner">{importMsg}</div>
      )}

      {/* Optional Quiet Conversion Strip (only when user has submitted >= 1 application) */}
      {submittedTotal > 0 && (
        <div className="trk-conv-bar">
          <button
            type="button"
            className="trk-conv-toggle"
            onClick={() => setShowConversion((v) => !v)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <TrendingUp size={13} color="var(--accent)" />
              <span>投递复盘</span>
              <small className="num">
                已投 {submittedTotal} · 笔试 {pct(reachedWritten, submittedTotal)}% · 进面{' '}
                {pct(reachedInterview, submittedTotal)}% · Offer {pct(gotOffer, submittedTotal)}%
              </small>
            </span>
            <ChevronDown
              size={13}
              style={{
                transform: showConversion ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.16s ease',
              }}
            />
          </button>

          {showConversion && (
            <div className="trk-conv-detail">
              {[
                { label: '笔试推进率', value: pct(reachedWritten, submittedTotal), detail: `${reachedWritten}/${submittedTotal}`, gold: false },
                { label: '进面转化率', value: pct(reachedInterview, submittedTotal), detail: `${reachedInterview}/${submittedTotal}`, gold: false },
                { label: '面试 → Offer', value: pct(gotOffer, reachedInterview), detail: `${gotOffer}/${reachedInterview}`, gold: true },
                { label: '综合 Offer 率', value: pct(gotOffer, submittedTotal), detail: `${gotOffer}/${submittedTotal}`, gold: true },
              ].map((m) => (
                <div key={m.label} className="trk-conv-cell">
                  <div className="trk-conv-cell-head">
                    <span>{m.label}</span>
                    <strong className={`num ${m.gold ? 'is-gold' : ''}`}>
                      {m.value}% <small>({m.detail})</small>
                    </strong>
                  </div>
                  <div className="tracker-conv-track">
                    <div
                      className={`tracker-conv-fill ${m.gold ? 'is-gold' : ''}`}
                      style={{ width: `${Math.max(m.value > 0 ? 6 : 0, m.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. Unified 4-Segment iOS Bar + Quiet Search & Priority Filter */}
      <div className="trk-toolbar-unified">
        <nav className="jobs-primary-seg trk-primary-seg" role="tablist" aria-label="投递管理视图">
          {PRIMARY_TABS.map((t) => {
            const active = viewMode === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                className={`jobs-seg-btn ${active ? 'is-active' : ''}`}
                onClick={() => setViewMode(t.value)}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        {viewMode !== 'calendar' && items.length > 0 && (
          <div className="trk-quiet-tools">
            <div className="trk-search-wrap search-input-clearable">
              <Search size={13} className="search-input-icon" />
              <input
                value={q}
                placeholder="搜单位、岗位、内推码…"
                onChange={(e) => setQ(e.target.value)}
              />
              {q && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setQ('')}
                  aria-label="清空"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="jobs-own-wrap" ref={prioMenuRef}>
              <button
                type="button"
                className={`jobs-qpill ${priorityFilter ? 'is-plum' : ''}`}
                onClick={() => setPrioMenuOpen((v) => !v)}
              >
                <span>{priorityFilter ? PRIORITY_TEXT[priorityFilter] : '优先级'}</span>
                <ChevronDown
                  size={12}
                  style={{
                    transform: prioMenuOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.16s ease',
                  }}
                />
              </button>

              {prioMenuOpen && (
                <div className="trk-prio-popover" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className={`jobs-own-item ${priorityFilter === '' ? 'is-active' : ''}`}
                    onClick={() => {
                      setPriorityFilter('');
                      setPrioMenuOpen(false);
                    }}
                  >
                    <span>全部优先级</span>
                    {priorityFilter === '' && <Check size={12} />}
                  </button>
                  {PRIORITY_OPTIONS.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      role="menuitem"
                      className={`jobs-own-item ${priorityFilter === p.value ? 'is-active' : ''}`}
                      onClick={() => {
                        setPriorityFilter(p.value);
                        setPrioMenuOpen(false);
                      }}
                    >
                      <span>{p.label}</span>
                      {priorityFilter === p.value && <Check size={12} />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(flowFilter !== 'all' || stageFilter || priorityFilter || q) && (
              <button
                type="button"
                className="jobs-reset-link"
                onClick={() => {
                  setFlowFilter('all');
                  setStageFilter('');
                  setPriorityFilter('');
                  setQ('');
                }}
              >
                重置
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3. Main Content Views */}
      {viewMode === 'calendar' ? (
        <TrackerCalendar
          items={items}
          trackedByJobKey={trackedByJobKey}
          onAddOnDate={(isoDate) => {
            setEditingItem(null);
            setModalPrefill({ next_step_date: isoDate, stage: 'interview' });
            setModalOpen(true);
          }}
          onEditItem={(it) => {
            setEditingItem(it);
            setModalPrefill(null);
            setModalOpen(true);
          }}
          onMarkApplied={(id) => onUpdateApplication(id, { stage: 'applied' })}
          onAddPublicJob={onCreateApplication}
          onSelectEmployer={onSelectEmployer}
        />
      ) : items.length === 0 ? (
        <div className="trk-empty-card">
          <span className="trk-empty-icon">
            <Briefcase size={24} color="var(--accent)" />
          </span>
          <h3>开启你的 2027 校招投递管理</h3>
          <p>
            去校招广场一键加入待投清单，或打开提醒月历查看近期闭网日程，也可以直接手动录入站外岗位。
          </p>
          <div className="trk-empty-actions">
            <button type="button" className="jcard-btn-plum" style={{ height: 36, padding: '0 16px' }} onClick={onGoJobsAll}>
              去 2027 校招广场挑岗位 <ArrowRight size={13} />
            </button>
            <button type="button" className="jcard-btn-ghost" style={{ height: 36, padding: '0 14px' }} onClick={() => setViewMode('calendar')}>
              <CalendarDays size={13} /> 提醒月历
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* VIEW 1: DUAL-MODE PROGRESS (Desktop 5-Col Drag Kanban / Mobile Zero-Empty Stage Flow) */}
          {viewMode === 'kanban' && (
            <>
              {/* Expired Wishlist Quick Archive Notice */}
              {expiredWishlistIds.length > 0 && (
                <div className="trk-expired-bar">
                  <span>
                    有 <strong className="num">{expiredWishlistIds.length}</strong> 个待投岗位已过截止日
                  </span>
                  <button
                    type="button"
                    className="jcard-btn-ghost"
                    disabled={batchBusy}
                    onClick={() => runBatchStageUpdate(expiredWishlistIds, 'archived')}
                  >
                    <Archive size={12} /> 一键暂缓
                  </button>
                </div>
              )}

              {/* MOBILE & TABLET (< 1024px): Zero-Empty-Column Stage Pipeline Flow */}
              <div className="trk-mobile-flow">
                {(flowFilter !== 'all' || inactiveItems.length > 0) && (
                  <div className="trk-flow-chips">
                    <button
                      type="button"
                      className={`jobs-qpill ${flowFilter === 'all' ? 'is-plum' : ''}`}
                      onClick={() => setFlowFilter('all')}
                    >
                      <span>全部推进中</span>
                      <small className="num" style={{ opacity: 0.78 }}>
                        {items.filter((x) => x.stage !== 'rejected' && x.stage !== 'archived').length}
                      </small>
                    </button>
                    {flowFilter !== 'all' && flowFilter !== 'inactive' && (
                      <button
                        type="button"
                        className="jobs-qpill is-plum"
                        onClick={() => setFlowFilter('all')}
                      >
                        <span>
                          {flowFilter === 'wishlist'
                            ? '待投递'
                            : flowFilter === 'applied'
                              ? '已网申'
                              : flowFilter === 'process'
                                ? '笔面试'
                                : '已拿 Offer'}
                        </span>
                        <X size={10} />
                      </button>
                    )}
                    {inactiveItems.length > 0 && (
                      <button
                        type="button"
                        className={`jobs-qpill ${flowFilter === 'inactive' ? 'is-plum' : ''}`}
                        onClick={() =>
                          setFlowFilter((prev) => (prev === 'inactive' ? 'all' : 'inactive'))
                        }
                      >
                        <span>已归档</span>
                        <small className="num" style={{ opacity: 0.78 }}>{inactiveItems.length}</small>
                      </button>
                    )}
                  </div>
                )}

                {mobileFlowItems.length > 0 ? (
                  <div className="trk-flow-list">
                    {mobileFlowItems.map((it) => {
                      const nextStep = NEXT_STAGE_MAP[it.stage];
                      const ddlBadge =
                        it.stage === 'wishlist' ? formatDaysBadge(it.deadline_days, '截止') : null;
                      const stepBadge = formatDaysBadge(it.next_step_days, '日程');
                      const hasUrl = /^https?:\/\//i.test(it.apply_url);
                      const subTokens = [
                        STAGE_LABEL_MAP[it.stage],
                        PRIORITY_TEXT[it.priority],
                        it.city ? it.city.split(/[、,，/\s]/)[0] : '',
                      ].filter(Boolean);

                      return (
                        <article
                          key={it.id}
                          className="tcard tcard-mobile"
                          onClick={() => {
                            setEditingItem(it);
                            setModalOpen(true);
                          }}
                        >
                          <div className="tcard-top">
                            <div className="tcard-company-col">
                              <CompanyLogo
                                name={it.company_name}
                                logoUrl={it.logo_url}
                                logoDomain={it.logo_domain}
                                matchedEmployer={it.matched_employer}
                                officialSite={it.official_site}
                                parentCompany={it.parent_company}
                                parentOfficialSite={it.parent_official_site}
                                applyUrl={it.apply_url}
                                sourceUrl={it.source_url}
                                ownership={it.ownership}
                                size="sm"
                              />
                              <div className="tcard-company-text">
                                <button
                                  type="button"
                                  className="tcard-name-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectEmployer(
                                      it.matched_employer || it.company_name,
                                      it.matched_master_id || undefined
                                    );
                                  }}
                                >
                                  {it.company_name}
                                </button>
                                <div className="jcard-subchain">
                                  <span>{subTokens.join(' · ')}</span>
                                  {it.interview_round && (
                                    <span className="jcard-new-dot-label">
                                      <i aria-hidden="true" />
                                      {it.interview_round}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            {renderHeroPay(it)}
                          </div>

                          <div className="tcard-pos">{it.position || '校招综合岗位'}</div>

                          {(it.next_step_date || ddlBadge || it.referral_code) && (
                            <div className="tcard-signals">
                              {it.next_step_date && (
                                <span className={`tcard-signal-pill ${stepBadge?.warn ? 'is-warn' : 'is-plum'}`}>
                                  <Calendar size={11} />
                                  {it.next_step_date} {it.next_step_note || '待办'}
                                </span>
                              )}
                              {ddlBadge && (
                                <span className={`tcard-signal-pill ${ddlBadge.warn ? 'is-warn' : ''}`}>
                                  <Clock size={11} />
                                  {ddlBadge.text}
                                </span>
                              )}
                              {it.referral_code && (
                                <span className="tcard-signal-pill">内推：{it.referral_code}</span>
                              )}
                            </div>
                          )}

                          <div className="tcard-foot" onClick={(e) => e.stopPropagation()}>
                            <div className="tcard-foot-left">
                              <button
                                type="button"
                                className="tcard-icon-btn"
                                title="编辑详情与备注"
                                onClick={() => {
                                  setEditingItem(it);
                                  setModalOpen(true);
                                }}
                              >
                                <Edit3 size={12} />
                                <span>编辑</span>
                              </button>
                              {hasUrl && (
                                <a
                                  href={it.apply_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="tcard-icon-btn"
                                >
                                  <ExternalLink size={12} />
                                  <span>网申</span>
                                </a>
                              )}
                            </div>

                            {nextStep ? (
                              <button
                                type="button"
                                className="jcard-btn-plum"
                                onClick={() =>
                                  onUpdateApplication(it.id, {
                                    stage: nextStep.stage,
                                    company_name: it.company_name,
                                  })
                                }
                              >
                                {nextStep.label} →
                              </button>
                            ) : (
                              <span className="tcard-done-pill">
                                <Check size={12} /> {STAGE_LABEL_MAP[it.stage]}
                              </span>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="trk-stage-empty">
                    <span>当前筛选阶段暂无投递记录</span>
                    <button
                      type="button"
                      className="jobs-reset-link"
                      onClick={() => setFlowFilter('all')}
                    >
                      查看全部推进中
                    </button>
                  </div>
                )}
              </div>

              {/* DESKTOP (>= 1024px): Elevated 5-Column Porcelain Drag Kanban */}
              <div className="trk-kanban-desktop">
                <div className="trk-kanban-board">
                  {KANBAN_COLUMNS.map((col) => {
                    const colItems = searchedItems.filter((it) => it.stage === col.stage);
                    const isOver = dragOverStage === col.stage;
                    const isFocused =
                      (flowFilter === 'wishlist' && col.stage === 'wishlist') ||
                      (flowFilter === 'applied' && col.stage === 'applied') ||
                      (flowFilter === 'process' && (col.stage === 'written' || col.stage === 'interview')) ||
                      (flowFilter === 'offer' && col.stage === 'offer');

                    return (
                      <div
                        key={col.stage}
                        className={`trk-kcol ${isOver ? 'is-drag-over' : ''} ${isFocused ? 'is-focused' : ''}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverStage !== col.stage) setDragOverStage(col.stage);
                        }}
                        onDragLeave={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                            setDragOverStage((curr) => (curr === col.stage ? null : curr));
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnStage(col.stage, e.dataTransfer.getData('text/plain'));
                        }}
                      >
                        <div className="trk-kcol-head">
                          <strong>{col.title}</strong>
                          <span className="trk-kcol-count num">{colItems.length}</span>
                        </div>

                        <div className="trk-kcol-cards">
                          {colItems.map((it) => {
                            const ddlBadge =
                              col.stage === 'wishlist' ? formatDaysBadge(it.deadline_days, '截止') : null;
                            const stepBadge = formatDaysBadge(it.next_step_days, '日程');
                            const hasUrl = /^https?:\/\//i.test(it.apply_url);

                            return (
                              <div
                                key={it.id}
                                draggable
                                className={`tcard tcard-kanban ${draggingId === it.id ? 'is-dragging' : ''}`}
                                onDragStart={(e) => {
                                  setDraggingId(it.id);
                                  e.dataTransfer.setData('text/plain', String(it.id));
                                  e.dataTransfer.effectAllowed = 'move';
                                }}
                                onDragEnd={() => {
                                  setDraggingId(null);
                                  setDragOverStage(null);
                                }}
                              >
                                <div className="tcard-k-top">
                                  <div className="tcard-k-id">
                                    <GripVertical size={12} className="kanban-drag-grip" aria-hidden="true" />
                                    <CompanyLogo
                                      name={it.company_name}
                                      logoUrl={it.logo_url}
                                      logoDomain={it.logo_domain}
                                      matchedEmployer={it.matched_employer}
                                      officialSite={it.official_site}
                                      parentCompany={it.parent_company}
                                      parentOfficialSite={it.parent_official_site}
                                      applyUrl={it.apply_url}
                                      sourceUrl={it.source_url}
                                      ownership={it.ownership}
                                      size="xs"
                                    />
                                    <button
                                      type="button"
                                      className="tcard-name-btn"
                                      onClick={() =>
                                        onSelectEmployer(
                                          it.matched_employer || it.company_name,
                                          it.matched_master_id || undefined
                                        )
                                      }
                                    >
                                      {it.company_name}
                                    </button>
                                  </div>
                                  <span className={`tcard-prio-tag is-${it.priority}`}>
                                    {PRIORITY_TEXT[it.priority]}
                                  </span>
                                </div>

                                <div className="tcard-pos">{it.position || '校招综合岗位'}</div>

                                {(it.city || it.interview_round) && (
                                  <div className="tcard-k-meta">
                                    {it.city && <span>{it.city.split(/[、,，/\s]/)[0]}</span>}
                                    {it.interview_round && (
                                      <span className="tcard-k-round">{it.interview_round}</span>
                                    )}
                                  </div>
                                )}

                                {(it.offer_pay_wan != null || it.pay_hint) && (
                                  <div className="tcard-k-pay">{renderHeroPay(it)}</div>
                                )}

                                {(it.next_step_date || ddlBadge || it.referral_code) && (
                                  <div className="tcard-signals">
                                    {it.next_step_date && (
                                      <span className={`tcard-signal-pill ${stepBadge?.warn ? 'is-warn' : 'is-plum'}`}>
                                        <Calendar size={11} />
                                        {it.next_step_date} {it.next_step_note || '待办'}
                                      </span>
                                    )}
                                    {ddlBadge && (
                                      <span className={`tcard-signal-pill ${ddlBadge.warn ? 'is-warn' : ''}`}>
                                        <Clock size={11} />
                                        {ddlBadge.text}
                                      </span>
                                    )}
                                    {it.referral_code && (
                                      <span className="tcard-signal-pill">内推：{it.referral_code}</span>
                                    )}
                                  </div>
                                )}

                                <div className="tcard-k-actions">
                                  {col.nextStage && (
                                    <button
                                      type="button"
                                      className="jcard-btn-plum"
                                      style={{ flex: 1, justifyContent: 'center', height: 27, fontSize: 11.5 }}
                                      onClick={() =>
                                        onUpdateApplication(it.id, {
                                          stage: col.nextStage,
                                          company_name: it.company_name,
                                        })
                                      }
                                    >
                                      {col.nextLabel} →
                                    </button>
                                  )}
                                  {hasUrl && (
                                    <a
                                      href={it.apply_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="tcard-k-icon"
                                      title="打开网申链接"
                                    >
                                      <ExternalLink size={12} />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    className="tcard-k-icon"
                                    title="编辑详情与备注"
                                    onClick={() => {
                                      setEditingItem(it);
                                      setModalOpen(true);
                                    }}
                                  >
                                    <Edit3 size={12} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          {colItems.length === 0 && (
                            <div className="trk-kcol-empty">拖入或点击推进</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {draggingId !== null && (
                  <div className="kanban-drop-dock">
                    {(
                      [
                        ['rejected', '拖放到此处 → 标记为「流程结束」'],
                        ['archived', '拖放到此处 → 移入「暂缓 / 放弃」'],
                      ] as const
                    ).map(([st, label]) => (
                      <div
                        key={st}
                        className={`kanban-drop-zone ${dragOverStage === st ? 'is-drag-over' : ''}`}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverStage !== st) setDragOverStage(st);
                        }}
                        onDragLeave={() => setDragOverStage((curr) => (curr === st ? null : curr))}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnStage(st, e.dataTransfer.getData('text/plain'));
                        }}
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                )}

                {inactiveItems.length > 0 && (
                  <div className="trk-archived-box">
                    <span className="trk-archived-label">已结束 / 暂缓（{inactiveItems.length}）</span>
                    <div className="chip-group">
                      {inactiveItems.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          className="chip"
                          onClick={() => {
                            setEditingItem(it);
                            setModalOpen(true);
                          }}
                        >
                          {it.company_name} · {it.position || '校招'}
                          <small>{STAGE_LABEL_MAP[it.stage]}</small>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* VIEW 2: MULTI-DIMENSIONAL LIST (Desktop Clean Table / Mobile Batch Touch Cards) */}
          {viewMode === 'table' && (
            <>
              {(selectedIds.size > 0 || expiredWishlistIds.length > 0) && (
                <div className="tracker-batch-bar">
                  {selectedIds.size > 0 ? (
                    <>
                      <span className="tracker-batch-count">
                        已选 <strong className="num">{selectedIds.size}</strong> 条
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                        <select
                          className="select-control"
                          style={{ height: 30, fontSize: 12 }}
                          value={batchStage}
                          onChange={(e) => setBatchStage(e.target.value as ApplicationStage)}
                        >
                          {STAGE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              移至：{s.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="jcard-btn-plum"
                          disabled={batchBusy}
                          onClick={() => runBatchStageUpdate(Array.from(selectedIds), batchStage)}
                        >
                          应用
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ color: 'var(--warn)', borderColor: '#f0cfc6' }}
                          disabled={batchBusy}
                          onClick={runBatchDelete}
                        >
                          <Trash2 size={12} /> 删除
                        </button>
                        <button
                          type="button"
                          className="jobs-reset-link"
                          onClick={() => setSelectedIds(new Set())}
                        >
                          取消
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="tracker-batch-count">
                        <strong className="num">{expiredWishlistIds.length}</strong> 条待投递已过截止日
                      </span>
                      <button
                        type="button"
                        className="jcard-btn-ghost"
                        disabled={batchBusy}
                        onClick={() => runBatchStageUpdate(expiredWishlistIds, 'archived')}
                      >
                        <Archive size={12} /> 一键暂缓
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Mobile Batch Touch Cards (< 768px) */}
              <div className="trk-table-mobile">
                {tableItems.map((it) => {
                  const hasUrl = /^https?:\/\//i.test(it.apply_url);
                  const isChecked = selectedIds.has(it.id);
                  return (
                    <div
                      key={it.id}
                      className={`tcard tcard-list-m ${isChecked ? 'is-checked' : ''}`}
                    >
                      <div className="tcard-top">
                        <div className="tcard-company-col">
                          <input
                            type="checkbox"
                            className="trk-m-check"
                            checked={isChecked}
                            aria-label={`选择 ${it.company_name}`}
                            onChange={() => toggleSelectRow(it.id)}
                          />
                          <CompanyLogo
                            name={it.company_name}
                            logoUrl={it.logo_url}
                            logoDomain={it.logo_domain}
                            matchedEmployer={it.matched_employer}
                            officialSite={it.official_site}
                            parentCompany={it.parent_company}
                            parentOfficialSite={it.parent_official_site}
                            applyUrl={it.apply_url}
                            sourceUrl={it.source_url}
                            ownership={it.ownership}
                            size="sm"
                          />
                          <div className="tcard-company-text">
                            <button
                              type="button"
                              className="tcard-name-btn"
                              onClick={() =>
                                onSelectEmployer(
                                  it.matched_employer || it.company_name,
                                  it.matched_master_id || undefined
                                )
                              }
                            >
                              {it.company_name}
                            </button>
                            <div className="jcard-subchain">
                              <span>{it.position || '校招综合岗位'}</span>
                            </div>
                          </div>
                        </div>
                        {renderHeroPay(it)}
                      </div>

                      <div className="tcard-list-controls">
                        <select
                          className="select-control trk-inline-select"
                          value={it.stage}
                          onChange={(e) =>
                            onUpdateApplication(it.id, {
                              stage: e.target.value as ApplicationStage,
                              company_name: it.company_name,
                            })
                          }
                        >
                          {STAGE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        <select
                          className="select-control trk-inline-select"
                          value={it.priority}
                          onChange={(e) =>
                            onUpdateApplication(it.id, {
                              priority: e.target.value as ApplicationPriority,
                            })
                          }
                        >
                          {PRIORITY_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                          {hasUrl && (
                            <a
                              href={it.apply_url}
                              target="_blank"
                              rel="noreferrer"
                              className="tcard-icon-btn"
                            >
                              网申 ↗
                            </a>
                          )}
                          <button
                            type="button"
                            className="tcard-icon-btn"
                            onClick={() => {
                              setEditingItem(it);
                              setModalOpen(true);
                            }}
                          >
                            编辑
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Multi-Column Table (>= 768px) */}
              <div className="table-wrap trk-table-desktop">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 34, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          aria-label="全选当前列表"
                          checked={
                            tableItems.length > 0 &&
                            tableItems.every((x) => selectedIds.has(x.id))
                          }
                          onChange={toggleSelectAllVisible}
                        />
                      </th>
                      <th>单位 &amp; 岗位</th>
                      <th>优先级</th>
                      <th>当前进度</th>
                      <th>城市 / 批次</th>
                      <th>投递 / 截止 / 日程</th>
                      <th>参考年薪 / Offer</th>
                      <th>内推 / 备注</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableItems.map((it) => {
                      const hasUrl = /^https?:\/\//i.test(it.apply_url);
                      const isChecked = selectedIds.has(it.id);
                      const cleanPay = it.pay_hint ? formatHeroPayBadge(it.pay_hint.pay_badge) : null;
                      return (
                        <tr key={it.id} className={isChecked ? 'row-selected' : ''}>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              aria-label={`选择 ${it.company_name}`}
                              checked={isChecked}
                              onChange={() => toggleSelectRow(it.id)}
                            />
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <CompanyLogo
                                name={it.company_name}
                                logoUrl={it.logo_url}
                                logoDomain={it.logo_domain}
                                matchedEmployer={it.matched_employer}
                                officialSite={it.official_site}
                                parentCompany={it.parent_company}
                                parentOfficialSite={it.parent_official_site}
                                applyUrl={it.apply_url}
                                sourceUrl={it.source_url}
                                ownership={it.ownership}
                                size="sm"
                              />
                              <div style={{ minWidth: 0 }}>
                                <button
                                  type="button"
                                  className="link-btn"
                                  onClick={() =>
                                    onSelectEmployer(
                                      it.matched_employer || it.company_name,
                                      it.matched_master_id || undefined
                                    )
                                  }
                                >
                                  {it.company_name}
                                </button>
                                <div style={{ fontSize: 12, color: 'var(--ink-secondary)', marginTop: 2 }}>
                                  {it.position || '校招综合岗位'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="select-control"
                              style={{ height: 28, fontSize: 12, padding: '0 8px', minWidth: 74 }}
                              value={it.priority}
                              onChange={(e) =>
                                onUpdateApplication(it.id, {
                                  priority: e.target.value as ApplicationPriority,
                                })
                              }
                            >
                              {PRIORITY_OPTIONS.map((p) => (
                                <option key={p.value} value={p.value}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            <select
                              className="select-control"
                              style={{ height: 28, fontSize: 12, padding: '0 8px', minWidth: 104 }}
                              value={it.stage}
                              onChange={(e) =>
                                onUpdateApplication(it.id, {
                                  stage: e.target.value as ApplicationStage,
                                  company_name: it.company_name,
                                })
                              }
                            >
                              {STAGE_OPTIONS.map((s) => (
                                <option key={s.value} value={s.value}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            {it.interview_round && (
                              <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 3 }}>
                                {it.interview_round}
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
                            <div>{it.city || '—'}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                              {[it.batch, it.cohort].filter(Boolean).join(' · ')}
                            </div>
                          </td>
                          <td className="num" style={{ fontSize: 12 }}>
                            {it.applied_date && <div>投递：{it.applied_date}</div>}
                            {(it.deadline_date || it.deadline_text) && (
                              <div
                                style={{
                                  color:
                                    it.deadline_days !== null && it.deadline_days <= 3
                                      ? 'var(--warn)'
                                      : 'var(--ink-secondary)',
                                }}
                              >
                                截止：{it.deadline_date || it.deadline_text}
                              </div>
                            )}
                            {it.next_step_date && (
                              <div style={{ color: 'var(--accent)', fontWeight: 600 }}>
                                日程：{it.next_step_date} {it.next_step_note}
                              </div>
                            )}
                          </td>
                          <td style={{ whiteSpace: 'nowrap' }}>
                            {it.offer_pay_wan != null && (
                              <div className="pay-cell num">实得 {it.offer_pay_wan}万/年</div>
                            )}
                            {cleanPay ? (
                              <div style={{ fontSize: 12, color: 'var(--pay)', fontWeight: 700 }} className="num">
                                {cleanPay.value}
                                {cleanPay.hasAnnualUnit && <small className="jcard-pay-unit">/年</small>}
                                <div style={{ fontSize: 10.5, fontWeight: 500, color: 'var(--ink-muted)' }}>
                                  {cleanPay.label}
                                </div>
                              </div>
                            ) : (
                              !it.offer_pay_wan && <span className="pay-cell-muted">—</span>
                            )}
                          </td>
                          <td style={{ maxWidth: 180, fontSize: 12, color: 'var(--ink-secondary)' }}>
                            {it.referral_code && (
                              <div style={{ color: 'var(--accent)', fontWeight: 600 }}>
                                内推：{it.referral_code}
                              </div>
                            )}
                            <div
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              title={it.notes}
                            >
                              {it.notes || '—'}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 5 }}>
                              {hasUrl && (
                                <a
                                  href={it.apply_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn-sm"
                                >
                                  网申
                                </a>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => {
                                  setEditingItem(it);
                                  setModalOpen(true);
                                }}
                              >
                                编辑
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* VIEW 3: DEADLINE & SCHEDULE TIMELINE (Hides Empty Buckets Cleanly) */}
          {viewMode === 'schedule' && (
            <div className="trk-schedule-stack">
              {scheduleGroups.urgent.length + scheduleGroups.week.length + scheduleGroups.later.length === 0 ? (
                <div className="trk-empty-card" style={{ padding: '36px 20px' }}>
                  <span className="trk-empty-icon">
                    <Calendar size={22} color="var(--accent)" />
                  </span>
                  <h3>暂无已排期的截止日或笔面试日程</h3>
                  <p>
                    可以在编辑任意岗位时填写入网截止日或下步笔面试时间，也可以前往提醒月历一键收藏 2027 公共截止岗位。
                  </p>
                  <button
                    type="button"
                    className="jcard-btn-plum"
                    style={{ height: 34, padding: '0 14px' }}
                    onClick={() => setViewMode('calendar')}
                  >
                    <CalendarDays size={13} /> 打开提醒月历
                  </button>
                </div>
              ) : (
                [
                  { title: '紧急关注（已过期或 3 天内）', list: scheduleGroups.urgent, warn: true },
                  { title: '未来 7 天待办与截止', list: scheduleGroups.week, warn: false },
                  { title: '更晚日程与截止日', list: scheduleGroups.later, warn: false },
                ]
                  .filter((grp) => grp.list.length > 0)
                  .map((grp) => (
                    <section key={grp.title} className="trk-sched-group">
                      <div className="trk-sched-head">
                        <h3 className={grp.warn ? 'is-warn' : ''}>{grp.title}</h3>
                        <span className="num">{grp.list.length} 项</span>
                      </div>
                      <div className="trk-sched-list">
                        {grp.list.map((ev) => (
                          <div key={ev.key} className="trk-sched-item">
                            <div className="trk-sched-main">
                              <strong className={`num ${grp.warn ? 'is-warn' : ''}`}>{ev.date}</strong>
                              <span className={`tcard-signal-pill ${ev.kind === 'step' ? 'is-plum' : 'is-warn'}`}>
                                {ev.kind === 'step' ? '笔面试' : '网申 DDL'}
                              </span>
                              <span className="trk-sched-co">{ev.item.company_name}</span>
                              <span className="trk-sched-sub">
                                {ev.item.position || '校招'} · {ev.label}
                              </span>
                            </div>
                            <div className="trk-sched-actions">
                              {/^https?:\/\//i.test(ev.item.apply_url) && (
                                <a
                                  href={ev.item.apply_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="jcard-btn-plum"
                                >
                                  网申 <ExternalLink size={11} />
                                </a>
                              )}
                              <button
                                type="button"
                                className="jcard-btn-ghost"
                                onClick={() => {
                                  setEditingItem(ev.item);
                                  setModalOpen(true);
                                }}
                              >
                                编辑
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))
              )}

              {scheduleGroups.rollingWishlist.length > 0 && (
                <section className="trk-sched-group">
                  <div className="trk-sched-head">
                    <h3>待投递 · 招满即止（建议尽早网申）</h3>
                    <span className="num">{scheduleGroups.rollingWishlist.length} 家</span>
                  </div>
                  <div className="chip-group">
                    {scheduleGroups.rollingWishlist.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="jobs-qpill"
                        onClick={() => {
                          setEditingItem(it);
                          setModalOpen(true);
                        }}
                      >
                        <strong>{it.company_name}</strong>
                        <span>{it.position ? `· ${it.position.slice(0, 12)}` : ''}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      <ApplicationModal
        open={modalOpen}
        editing={editingItem}
        prefill={modalPrefill}
        onClose={() => {
          setModalOpen(false);
          setModalPrefill(null);
        }}
        onSave={handleModalSave}
        onDelete={onDeleteApplication}
      />
    </div>
  );
}
