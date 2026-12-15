import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Briefcase,
  Calendar,
  CalendarDays,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  GripVertical,
  Kanban,
  Plus,
  Scale,
  Search,
  Sparkles,
  Table2,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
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
import { OwnershipBadge } from '../components/Badge';
import { CompanyLogo } from '../components/CompanyMonogram';
import { TrackerCalendar } from '../components/TrackerCalendar';
import { patchCurrentHashParams } from '../utils/urlState';

type BoardView = 'kanban' | 'table' | 'calendar' | 'schedule';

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

const STAGE_LABEL_MAP: Record<ApplicationStage, string> = {
  wishlist: '待投递',
  applied: '已网申',
  written: '笔试/测评',
  interview: '面试中',
  offer: '已拿 Offer',
  rejected: '流程结束',
  archived: '暂缓',
};

const PRIORITY_STYLE: Record<ApplicationPriority, { label: string; cls: string }> = {
  reach: { label: '冲刺', cls: 'badge-warn' },
  target: { label: '主投', cls: 'badge-accent' },
  safe: { label: '保底', cls: 'badge-soe' },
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
  const [stageFilter, setStageFilter] = useState<ApplicationStage | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<ApplicationPriority | ''>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TrackedApplication | null>(null);
  const [modalPrefill, setModalPrefill] = useState<Partial<ApplicationInput> | null>(null);
  const [importMsg, setImportMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Kanban drag-and-drop state
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<ApplicationStage | null>(null);

  // Table batch-selection state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [batchStage, setBatchStage] = useState<ApplicationStage>('applied');
  const [batchBusy, setBatchBusy] = useState(false);

  useEffect(() => {
    patchCurrentHashParams({ view: viewMode === 'kanban' ? undefined : viewMode }, true);
  }, [viewMode]);

  const items = trackerData?.items || [];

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
    const visibleIds = filteredItems.map((x) => x.id);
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

  const filteredItems = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (stageFilter && it.stage !== stageFilter) return false;
      if (priorityFilter && it.priority !== priorityFilter) return false;
      if (ql) {
        const hay = `${it.company_name} ${it.position} ${it.city} ${it.batch} ${it.referral_code} ${it.notes}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      return true;
    });
  }, [items, q, stageFilter, priorityFilter]);

  const inactiveItems = useMemo(
    () => filteredItems.filter((it) => it.stage === 'rejected' || it.stage === 'archived'),
    [filteredItems]
  );

  // Schedule timeline items (both upcoming next_step_date & wishlist deadline_date)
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

  const counts = trackerData?.stage_counts;
  const offerRate =
    trackerData && trackerData.submitted_total > 0
      ? Math.round(((counts?.offer || 0) / trackerData.submitted_total) * 100)
      : 0;

  return (
    <div>
      {/* Header */}
      <div className="page-banner">
        <div>
          <p className="eyebrow">PERSONAL APPLICATION WORKSPACE · 个人化网申投递管理</p>
          <h1 className="page-title">我的校招投递进度中心</h1>
          <p className="page-subtitle">
            全流程管理你的冲/稳/保网申清单、内推码、笔面试提醒日历与 Offer 对比，自动联动本站往届薪资档案，本地持久保存。
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditingItem(null);
              setModalPrefill(null);
              setModalOpen(true);
            }}
          >
            <Plus size={15} /> 手动添加岗位
          </button>
          <button type="button" className="btn" onClick={onGoCompare}>
            <Scale size={14} color="var(--accent)" /> Offer 薪资对比器
          </button>
          <a href="/api/tracker/export.csv" className="btn" download>
            <Download size={14} /> 导出 Excel(CSV)
          </a>
          <button type="button" className="btn" onClick={exportJsonBackup}>
            备份 JSON
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> 导入备份
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleJsonImport}
          />
        </div>
      </div>

      {importMsg && (
        <div
          className="card"
          style={{
            padding: '10px 14px',
            marginBottom: 14,
            background: 'var(--ok-soft)',
            borderColor: 'var(--ok-border)',
            color: 'var(--ok)',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {importMsg}
        </div>
      )}

      {/* Personal Profile Card */}
      <section className="profile-banner card">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <UserCheck size={16} color="var(--accent)" />
            <strong style={{ fontSize: 15 }}>我的求职画像</strong>
            {profile?.configured ? (
              <>
                {profile.school_tier && <span className="badge badge-accent">{profile.school_tier}</span>}
                {profile.school && <span className="badge badge-neutral">{profile.school}</span>}
                {(profile.major_group || profile.major_name) && (
                  <span className="badge badge-neutral">
                    {[profile.major_group, profile.major_name].filter(Boolean).join(' · ')}
                  </span>
                )}
                <span className="badge badge-neutral">
                  {profile.degree} · {profile.cohort}
                </span>
                {profile.target_cities.length > 0 && (
                  <span className="badge badge-soe">意向：{profile.target_cities.join(' / ')}</span>
                )}
                {profile.preferred_ownership && (
                  <span className="badge badge-pay">偏好：{profile.preferred_ownership}</span>
                )}
              </>
            ) : (
              <span style={{ fontSize: 13, color: 'var(--ink-secondary)' }}>
                尚未配置——花 10 秒填入学历、专业与意向城市，即可一键智能筛 2027 岗位与同背景 Offer
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexShrink: 0 }}>
          <button type="button" className="btn btn-sm" onClick={onOpenProfileModal}>
            <Sparkles size={13} /> {profile?.configured ? '修改画像' : '配置求职画像'}
          </button>
          {profile?.configured && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onGoJobsWithProfile}
              >
                按画像筛 2027 岗位 <ArrowRight size={13} />
              </button>
              <button type="button" className="btn btn-sm" onClick={onGoOffersWithProfile}>
                看同背景前辈 Offer
              </button>
            </>
          )}
        </div>
      </section>

      {/* Funnel KPI Strip */}
      <section className="funnel-grid">
        {[
          { key: '' as const, label: '全部在管', val: trackerData?.total ?? 0, sub: `有效推进 ${trackerData?.active_count ?? 0}` },
          { key: 'wishlist' as const, label: '待投递', val: counts?.wishlist ?? 0, sub: trackerData?.urgent_deadlines_7d ? `${trackerData.urgent_deadlines_7d} 个 7 天内截止` : '优先按 DDL 投递' },
          { key: 'applied' as const, label: '已网申', val: counts?.applied ?? 0, sub: `累计已投 ${trackerData?.submitted_total ?? 0} 家` },
          { key: 'written' as const, label: '笔试 / 测评', val: counts?.written ?? 0, sub: '待考 / 等结果' },
          { key: 'interview' as const, label: '面试中', val: counts?.interview ?? 0, sub: trackerData?.upcoming_steps_7d ? `${trackerData.upcoming_steps_7d} 场近期日程` : '多轮跟进' },
          { key: 'offer' as const, label: '已拿 Offer', val: counts?.offer ?? 0, sub: trackerData?.submitted_total ? `投递转化率 ${offerRate}%` : '记录谈薪与三方' },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            className={`funnel-card ${stageFilter === card.key && viewMode === 'table' ? 'active' : ''}`}
            onClick={() => {
              setStageFilter(card.key);
              if (card.key !== '') setViewMode('table');
            }}
          >
            <span className="funnel-label">{card.label}</span>
            <strong className="funnel-val num">{card.val}</strong>
            <small className="funnel-sub">{card.sub}</small>
          </button>
        ))}
      </section>

      {/* Personal Funnel Conversion Rate Strip */}
      {(trackerData?.submitted_total ?? 0) > 0 && (() => {
        const submitted = trackerData!.submitted_total;
        const reachedWritten =
          (counts?.written ?? 0) + (counts?.interview ?? 0) + (counts?.offer ?? 0);
        const reachedInterview = (counts?.interview ?? 0) + (counts?.offer ?? 0);
        const gotOffer = counts?.offer ?? 0;
        const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
        const metrics = [
          { label: '笔试推进率', value: pct(reachedWritten, submitted), detail: `${reachedWritten}/${submitted}`, tone: 'plum' },
          { label: '进面转化率', value: pct(reachedInterview, submitted), detail: `${reachedInterview}/${submitted}`, tone: 'plum' },
          { label: '面试 → Offer', value: pct(gotOffer, reachedInterview), detail: `${gotOffer}/${reachedInterview}`, tone: 'gold' },
          { label: '综合 Offer 率', value: pct(gotOffer, submitted), detail: `${gotOffer}/${submitted}`, tone: 'gold' },
        ];
        return (
          <section className="tracker-conversion-strip">
            <div className="tracker-conv-title">
              <TrendingUp size={14} color="var(--accent)" />
              <span>投递漏斗复盘</span>
            </div>
            <div className="tracker-conv-grid">
              {metrics.map((m) => (
                <div key={m.label} className="tracker-conv-item">
                  <div className="tracker-conv-head">
                    <span>{m.label}</span>
                    <strong className={`num ${m.tone === 'gold' ? 'is-gold' : ''}`}>
                      {m.value}% <small>({m.detail})</small>
                    </strong>
                  </div>
                  <div className="tracker-conv-track">
                    <div
                      className={`tracker-conv-fill ${m.tone === 'gold' ? 'is-gold' : ''}`}
                      style={{ width: `${Math.max(m.value > 0 ? 6 : 0, m.value)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Toolbar: View Switch + Filters */}
      <div className="filter-bar" style={{ padding: '12px 16px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div className="segmented">
            <button
              type="button"
              className={viewMode === 'kanban' ? 'active' : ''}
              onClick={() => setViewMode('kanban')}
            >
              <Kanban size={14} /> 流程看板
            </button>
            <button
              type="button"
              className={viewMode === 'calendar' ? 'active' : ''}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarDays size={14} /> 提醒月历
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} /> 多维进度表 ({filteredItems.length})
            </button>
            <button
              type="button"
              className={viewMode === 'schedule' ? 'active' : ''}
              onClick={() => setViewMode('schedule')}
            >
              <Calendar size={14} /> 截止时间轴
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', flex: '1 1 320px', justifyContent: 'flex-end' }}>
            <div style={{ position: 'relative', width: 230 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--ink-muted)',
                }}
              />
              <input
                className="input-control"
                style={{ width: '100%', height: 32, paddingLeft: 30, fontSize: 12.5 }}
                value={q}
                placeholder="搜单位、岗位、内推码、备注..."
                onChange={(e) => setQ(e.target.value)}
              />
            </div>

            <select
              className="select-control"
              style={{ height: 32, fontSize: 12.5 }}
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as ApplicationPriority | '')}
              aria-label="按冲稳保筛选"
            >
              <option value="">全部优先级</option>
              {PRIORITY_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            {viewMode === 'table' && (
              <select
                className="select-control"
                style={{ height: 32, fontSize: 12.5 }}
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as ApplicationStage | '')}
                aria-label="按进度筛选"
              >
                <option value="">全部阶段</option>
                {STAGE_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* Calendar view works even with 0 personal items (shows 2027 public deadline overlay!) */}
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
        <div className="empty-state" style={{ padding: '56px 24px' }}>
          <Briefcase size={34} color="var(--accent)" style={{ marginBottom: 10 }} />
          <h3 style={{ margin: '0 0 8px', fontSize: 18, color: 'var(--ink)' }}>
            还没有投递记录，立即开启你的 2027 校招进度管理
          </h3>
          <p style={{ margin: '0 auto 18px', maxWidth: 520, fontSize: 13.5, color: 'var(--ink-secondary)' }}>
            你可以在「2027 校招岗位广场」浏览 12,829 条岗位并一键加入投递清单，切换到「提醒月历」查看本月 316 条截止日历，或直接手动录入站外岗位。
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onGoJobsAll}>
              去 2027 校招岗位广场挑岗位 <ArrowRight size={14} />
            </button>
            <button type="button" className="btn" onClick={() => setViewMode('calendar')}>
              <CalendarDays size={14} /> 查看 2027 提醒月历
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEditingItem(null);
                setModalPrefill(null);
                setModalOpen(true);
              }}
            >
              <Plus size={14} /> 手动录入第一条岗位
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* VIEW 1: KANBAN BOARD */}
          {viewMode === 'kanban' && (
            <>
              <div className="kanban-drag-hint">
                <span>提示：可直接按住卡片跨列拖拽流转进度，或使用卡片底部快捷按钮推进。</span>
                {expiredWishlistIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={batchBusy}
                    onClick={() => runBatchStageUpdate(expiredWishlistIds, 'archived')}
                  >
                    <Archive size={12} /> 一键暂缓 {expiredWishlistIds.length} 个已过期待投
                  </button>
                )}
              </div>

              <div className="kanban-board">
                {KANBAN_COLUMNS.map((col) => {
                  const colItems = filteredItems.filter((it) => it.stage === col.stage);
                  const isOver = dragOverStage === col.stage;
                  return (
                    <div
                      key={col.stage}
                      className={`kanban-col ${isOver ? 'is-drag-over' : ''}`}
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
                      <div className="kanban-col-head">
                        <strong>{col.title}</strong>
                        <span className="badge badge-neutral num">{colItems.length}</span>
                      </div>
                      <div className="kanban-cards">
                        {colItems.map((it) => {
                          const pInfo = PRIORITY_STYLE[it.priority] || PRIORITY_STYLE.target;
                          const ddlBadge =
                            col.stage === 'wishlist' ? formatDaysBadge(it.deadline_days, '截止') : null;
                          const stepBadge = formatDaysBadge(it.next_step_days, '日程');
                          const hasUrl = /^https?:\/\//i.test(it.apply_url);

                          return (
                            <div
                              key={it.id}
                              draggable
                              className={`kanban-card ${draggingId === it.id ? 'is-dragging' : ''}`}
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
                              <div className="kanban-card-top">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                                  <GripVertical
                                    size={13}
                                    className="kanban-drag-grip"
                                    aria-hidden="true"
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
                                    size="xs"
                                  />
                                  <button
                                    type="button"
                                    className="link-btn"
                                    style={{ fontSize: 14.5 }}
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
                                <span className={`badge ${pInfo.cls}`}>{pInfo.label}</span>
                              </div>

                              <div className="kanban-pos">{it.position || '校招综合岗位'}</div>

                              <div className="kanban-meta">
                                {it.city && <span>{it.city.slice(0, 14)}</span>}
                                {it.interview_round && (
                                  <span className="badge badge-accent">{it.interview_round}</span>
                                )}
                                {it.offer_pay_wan != null && (
                                  <span className="badge badge-pay">Offer {it.offer_pay_wan}万</span>
                                )}
                              </div>

                              {it.pay_hint && (
                                <button
                                  type="button"
                                  className="badge badge-pay"
                                  style={{ alignSelf: 'flex-start', cursor: 'pointer' }}
                                  onClick={() =>
                                    onSelectEmployer(
                                      it.pay_hint!.employer_name,
                                      it.pay_hint!.master_id || undefined
                                    )
                                  }
                                >
                                  {it.pay_hint.pay_badge}
                                </button>
                              )}

                              {it.next_step_date && (
                                <div className={`kanban-alert ${stepBadge?.warn ? 'warn' : ''}`}>
                                  <Calendar size={12} />
                                  <span>
                                    {it.next_step_date} {it.next_step_note || '待办日程'}
                                  </span>
                                </div>
                              )}

                              {ddlBadge && (
                                <div className={`kanban-alert ${ddlBadge.warn ? 'warn' : ''}`}>
                                  <Clock size={12} />
                                  <span>
                                    {ddlBadge.text}（{it.deadline_date}）
                                  </span>
                                </div>
                              )}

                              {it.referral_code && (
                                <div style={{ fontSize: 11.5, color: 'var(--ink-secondary)' }}>
                                  内推：{it.referral_code}
                                </div>
                              )}

                              <div className="kanban-card-actions">
                                {col.nextStage && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    style={{ flex: 1, height: 27, fontSize: 11.5 }}
                                    onClick={() =>
                                      onUpdateApplication(it.id, { stage: col.nextStage })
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
                                    className="btn btn-sm"
                                    style={{ height: 27, fontSize: 11.5 }}
                                    title="打开网申链接"
                                  >
                                    <ExternalLink size={11} />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  style={{ height: 27, fontSize: 11.5 }}
                                  title="编辑详情与备注"
                                  onClick={() => {
                                    setEditingItem(it);
                                    setModalOpen(true);
                                  }}
                                >
                                  <Edit3 size={11} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {colItems.length === 0 && (
                          <div className="kanban-empty">暂无此阶段岗位</div>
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
                <div className="card card-pad" style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 10, color: 'var(--ink-secondary)' }}>
                    流程结束 / 暂缓归档（{inactiveItems.length}）
                  </div>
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
            </>
          )}

          {/* VIEW 2: MULTI-DIMENSIONAL TABLE */}
          {viewMode === 'table' && (
            <>
              {(selectedIds.size > 0 || expiredWishlistIds.length > 0) && (
                <div className="tracker-batch-bar">
                  {selectedIds.size > 0 ? (
                    <>
                      <span className="tracker-batch-count">
                        已选中 <strong className="num">{selectedIds.size}</strong> 条记录
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <select
                          className="select-control"
                          style={{ height: 30, fontSize: 12.5 }}
                          value={batchStage}
                          onChange={(e) => setBatchStage(e.target.value as ApplicationStage)}
                        >
                          {STAGE_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              批量移至：{s.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={batchBusy}
                          onClick={() => runBatchStageUpdate(Array.from(selectedIds), batchStage)}
                        >
                          应用阶段
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ color: 'var(--warn)', borderColor: '#f0cfc6' }}
                          disabled={batchBusy}
                          onClick={runBatchDelete}
                        >
                          <Trash2 size={12} /> 批量删除
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setSelectedIds(new Set())}
                        >
                          取消选择
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="tracker-batch-count">
                        检测到 <strong className="num">{expiredWishlistIds.length}</strong> 条待投递岗位已过截止日
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={batchBusy}
                        onClick={() => runBatchStageUpdate(expiredWishlistIds, 'archived')}
                      >
                        <Archive size={12} /> 一键移入暂缓归档
                      </button>
                    </>
                  )}
                </div>
              )}

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 34, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          aria-label="全选当前列表"
                          checked={
                            filteredItems.length > 0 &&
                            filteredItems.every((x) => selectedIds.has(x.id))
                          }
                          onChange={toggleSelectAllVisible}
                        />
                      </th>
                      <th>单位 &amp; 岗位</th>
                      <th>优先级</th>
                      <th>当前进度</th>
                      <th>城市 / 批次</th>
                      <th>投递 / 截止 / 下步日程</th>
                      <th>往届薪资 / Offer</th>
                      <th>内推 / 备注</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((it) => {
                      const hasUrl = /^https?:\/\//i.test(it.apply_url);
                      const isChecked = selectedIds.has(it.id);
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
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
                            {it.ownership && <OwnershipBadge ownership={it.ownership} />}
                          </div>
                          <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', marginTop: 2 }}>
                            {it.position || '校招综合岗位'}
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
                            style={{ height: 28, fontSize: 12, padding: '0 8px', minWidth: 108 }}
                            value={it.stage}
                            onChange={(e) =>
                              onUpdateApplication(it.id, {
                                stage: e.target.value as ApplicationStage,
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
                            <div style={{ color: it.deadline_days !== null && it.deadline_days <= 3 ? 'var(--warn)' : 'var(--ink-secondary)' }}>
                              截止：{it.deadline_date || it.deadline_text}
                            </div>
                          )}
                          {it.next_step_date && (
                            <div style={{ color: 'var(--accent)', fontWeight: 600 }}>
                              日程：{it.next_step_date} {it.next_step_note}
                            </div>
                          )}
                        </td>
                        <td>
                          {it.offer_pay_wan != null && (
                            <div className="pay-cell">实得 {it.offer_pay_wan}万</div>
                          )}
                          {it.pay_hint ? (
                            <span style={{ fontSize: 11.5, color: 'var(--pay)' }}>
                              {it.pay_hint.pay_badge}
                            </span>
                          ) : (
                            !it.offer_pay_wan && <span className="pay-cell-muted">—</span>
                          )}
                        </td>
                        <td style={{ maxWidth: 200, fontSize: 12, color: 'var(--ink-secondary)' }}>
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
                                title="打开网申"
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

          {/* VIEW 3: DEADLINE & SCHEDULE TIMELINE */}
          {viewMode === 'schedule' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[
                { title: '紧急关注（已过期或 3 天内）', list: scheduleGroups.urgent, warn: true },
                { title: '未来 7 天待办与截止', list: scheduleGroups.week, warn: false },
                { title: '更晚日程与截止日', list: scheduleGroups.later, warn: false },
              ].map((grp) => (
                <div key={grp.title} className="card card-pad">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <h3 style={{ margin: 0, fontSize: 15, color: grp.warn && grp.list.length ? 'var(--warn)' : 'var(--ink)' }}>
                      {grp.title}
                    </h3>
                    <span className="badge badge-neutral num">{grp.list.length} 项</span>
                  </div>
                  {grp.list.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {grp.list.map((ev) => (
                        <div
                          key={ev.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 12,
                            padding: '10px 14px',
                            borderRadius: 10,
                            border: '1px solid var(--border)',
                            background: ev.kind === 'step' ? 'var(--surface-tint)' : 'var(--surface-subtle)',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <strong className="num" style={{ color: grp.warn ? 'var(--warn)' : 'var(--accent)', width: 92 }}>
                              {ev.date}
                            </strong>
                            <span className={`badge ${ev.kind === 'step' ? 'badge-accent' : 'badge-warn'}`}>
                              {ev.kind === 'step' ? '笔面试日程' : '网申 DDL'}
                            </span>
                            <strong>{ev.item.company_name}</strong>
                            <span style={{ color: 'var(--ink-secondary)', fontSize: 13 }}>
                              {ev.item.position || '校招'} · {ev.label}
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            {/^https?:\/\//i.test(ev.item.apply_url) && (
                              <a
                                href={ev.item.apply_url}
                                target="_blank"
                                rel="noreferrer"
                                className="btn btn-primary btn-sm"
                              >
                                网申直达 <ExternalLink size={12} />
                              </a>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setEditingItem(ev.item);
                                setModalOpen(true);
                              }}
                            >
                              编辑日程
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: 'var(--ink-muted)' }}>暂无安排</div>
                  )}
                </div>
              ))}

              {scheduleGroups.rollingWishlist.length > 0 && (
                <div className="card card-pad">
                  <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>
                    待投递 · 招满即止 / 未设明确截止日（{scheduleGroups.rollingWishlist.length} 家，建议尽早投递）
                  </h3>
                  <div className="chip-group">
                    {scheduleGroups.rollingWishlist.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className="chip"
                        onClick={() => {
                          setEditingItem(it);
                          setModalOpen(true);
                        }}
                      >
                        {it.company_name} · {it.position.slice(0, 14) || '校招'}
                      </button>
                    ))}
                  </div>
                </div>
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
