import { useEffect } from 'react';
import { Check, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import type { JobsFacetsResponse } from '../api/client';

const CITY_CLUSTERS = ['长三角', '珠三角', '京津冀', '川渝'];

const OWNERSHIP_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: '全部性质' },
  { value: '央国企', label: '央国企' },
  { value: '民企', label: '民企' },
  { value: '外企及合资', label: '外企' },
  { value: '银行金融', label: '金融' },
  { value: '事业单位及社会机构', label: '事业编' },
  { value: '其他岗位', label: '其他' },
];

const SORT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'latest', label: '最新发布' },
  { value: 'urgent', label: '即将截止优先' },
  { value: 'pay_first', label: '含往届薪资优先' },
];

export function JobFilterSheet({
  open,
  facets,
  view,
  ownership,
  selectedCities,
  degree,
  batch,
  cohort,
  sort,
  hasPay,
  hasDeadline,
  hideExpired,
  totalMatched,
  onChangeOwnership,
  onToggleCity,
  onClearCities,
  onChangeDegree,
  onChangeBatch,
  onChangeCohort,
  onChangeSort,
  onToggleHasPay,
  onToggleHasDeadline,
  onToggleHideExpired,
  onResetAll,
  onClose,
}: {
  open: boolean;
  facets: JobsFacetsResponse | null;
  view: string;
  ownership: string;
  selectedCities: string[];
  degree: string;
  batch: string;
  cohort: string;
  sort: string;
  hasPay: boolean;
  hasDeadline: boolean;
  hideExpired: boolean;
  totalMatched?: number;
  onChangeOwnership: (v: string) => void;
  onToggleCity: (c: string) => void;
  onClearCities: () => void;
  onChangeDegree: (v: string) => void;
  onChangeBatch: (v: string) => void;
  onChangeCohort: (v: string) => void;
  onChangeSort: (v: string) => void;
  onToggleHasPay: () => void;
  onToggleHasDeadline: () => void;
  onToggleHideExpired: () => void;
  onResetAll: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  if (!open) return null;

  const topCities = (facets?.cities || []).slice(0, 18);

  return (
    <div
      className="jfs-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="筛选与排序"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="jfs-sheet">
        <div className="jfs-handle" aria-hidden="true" />

        <div className="jfs-header">
          <div className="jfs-title">
            <SlidersHorizontal size={15} color="var(--accent)" />
            <strong>筛选与排序</strong>
          </div>
          <button
            type="button"
            className="jfs-close"
            onClick={onClose}
            aria-label="关闭筛选"
          >
            <X size={16} />
          </button>
        </div>

        <div className="jfs-body">
          {/* 1. Sort */}
          <section className="jfs-group">
            <div className="jfs-group-label">排序方式</div>
            <div className="jfs-pills">
              {SORT_OPTIONS.map((opt) => {
                const active = sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`jfs-pill ${active ? 'is-active' : ''}`}
                    onClick={() => onChangeSort(opt.value)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Unit Ownership / Sector */}
          <section className="jfs-group">
            <div className="jfs-group-label">单位性质</div>
            <div className="jfs-pills">
              {OWNERSHIP_OPTIONS.map((opt) => (
                <button
                  key={opt.value || 'all'}
                  type="button"
                  className={`jfs-pill ${ownership === opt.value ? 'is-active' : ''}`}
                  onClick={() => onChangeOwnership(ownership === opt.value && opt.value ? '' : opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* 3. Quick Switches */}
          <section className="jfs-group">
            <div className="jfs-group-label">精准条件</div>
            <div className="jfs-pills">
              <button
                type="button"
                className={`jfs-pill ${hasPay ? 'is-gold' : ''}`}
                onClick={onToggleHasPay}
              >
                {hasPay && <Check size={12} />}
                仅看含往届薪资
              </button>
              <button
                type="button"
                className={`jfs-pill ${hasDeadline ? 'is-active' : ''}`}
                onClick={onToggleHasDeadline}
              >
                {hasDeadline && <Check size={12} />}
                仅看明确截止日
              </button>
              <button
                type="button"
                className={`jfs-pill ${hideExpired || view === '即将截止' ? 'is-active' : ''}`}
                disabled={view === '即将截止'}
                onClick={onToggleHideExpired}
              >
                {(hideExpired || view === '即将截止') && <Check size={12} />}
                隐藏已截网
              </button>
            </div>
          </section>

          {/* 3. Cities (Multi-select clusters + hot cities) */}
          <section className="jfs-group">
            <div className="jfs-group-head">
              <span className="jfs-group-label">工作城市（可多选）</span>
              {selectedCities.length > 0 && (
                <button type="button" className="jfs-clear-sub" onClick={onClearCities}>
                  清空已选 ({selectedCities.length})
                </button>
              )}
            </div>
            <div className="jfs-pills">
              <button
                type="button"
                className={`jfs-pill ${selectedCities.length === 0 ? 'is-active' : ''}`}
                onClick={onClearCities}
              >
                全部城市
              </button>
              {CITY_CLUSTERS.map((cl) => {
                const active = selectedCities.includes(cl);
                return (
                  <button
                    key={cl}
                    type="button"
                    className={`jfs-pill ${active ? 'is-active' : ''}`}
                    onClick={() => onToggleCity(cl)}
                  >
                    {cl}
                  </button>
                );
              })}
              {topCities.map((c) => {
                const active = selectedCities.includes(c.value);
                return (
                  <button
                    key={c.value}
                    type="button"
                    className={`jfs-pill ${active ? 'is-active' : ''}`}
                    onClick={() => onToggleCity(c.value)}
                  >
                    {c.value}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Degree */}
          {(facets?.degrees || []).length > 0 && (
            <section className="jfs-group">
              <div className="jfs-group-label">学历要求</div>
              <div className="jfs-pills">
                <button
                  type="button"
                  className={`jfs-pill ${degree === '' ? 'is-active' : ''}`}
                  onClick={() => onChangeDegree('')}
                >
                  不限
                </button>
                {(facets?.degrees || []).map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    className={`jfs-pill ${degree === d.value ? 'is-active' : ''}`}
                    onClick={() => onChangeDegree(degree === d.value ? '' : d.value)}
                  >
                    {d.value}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 5. Batch / Recruitment Type */}
          {(facets?.batches || []).length > 0 && (
            <section className="jfs-group">
              <div className="jfs-group-label">招聘类型</div>
              <div className="jfs-pills">
                <button
                  type="button"
                  className={`jfs-pill ${batch === '' ? 'is-active' : ''}`}
                  onClick={() => onChangeBatch('')}
                >
                  全部
                </button>
                {(facets?.batches || []).map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    className={`jfs-pill ${batch === b.value ? 'is-active' : ''}`}
                    onClick={() => onChangeBatch(batch === b.value ? '' : b.value)}
                  >
                    {b.value}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 6. Cohort */}
          {(facets?.cohorts || []).length > 0 && (
            <section className="jfs-group">
              <div className="jfs-group-label">面向届别</div>
              <div className="jfs-pills">
                <button
                  type="button"
                  className={`jfs-pill ${cohort === '' ? 'is-active' : ''}`}
                  onClick={() => onChangeCohort('')}
                >
                  全部届别
                </button>
                {(facets?.cohorts || []).map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    className={`jfs-pill ${cohort === c.value ? 'is-active' : ''}`}
                    onClick={() => onChangeCohort(cohort === c.value ? '' : c.value)}
                  >
                    {c.value}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="jfs-footer">
          <button type="button" className="jfs-reset-btn" onClick={onResetAll}>
            <RotateCcw size={13} /> 重置
          </button>
          <button type="button" className="jfs-apply-btn" onClick={onClose}>
            查看 {totalMatched != null ? `${totalMatched.toLocaleString()} 条` : ''}匹配岗位
          </button>
        </div>
      </div>
    </div>
  );
}
