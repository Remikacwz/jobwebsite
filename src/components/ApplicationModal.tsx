import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  api,
  type ApplicationInput,
  type ApplicationPriority,
  type ApplicationStage,
  type EmployerSuggestItem,
  type TrackedApplication,
} from '../api/client';

export const STAGE_OPTIONS: Array<{ value: ApplicationStage; label: string }> = [
  { value: 'wishlist', label: '待投递 / 收藏' },
  { value: 'applied', label: '已网申' },
  { value: 'written', label: '笔试 / 测评' },
  { value: 'interview', label: '面试中' },
  { value: 'offer', label: '已拿 Offer' },
  { value: 'rejected', label: '流程结束' },
  { value: 'archived', label: '暂缓 / 放弃' },
];

export const PRIORITY_OPTIONS: Array<{ value: ApplicationPriority; label: string }> = [
  { value: 'reach', label: '冲刺' },
  { value: 'target', label: '主投' },
  { value: 'safe', label: '保底' },
];

export function ApplicationModal({
  open,
  editing,
  prefill,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  editing: TrackedApplication | null;
  prefill?: Partial<ApplicationInput> | null;
  onClose: () => void;
  onSave: (payload: ApplicationInput, editingId?: number) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}) {
  const [companyName, setCompanyName] = useState('');
  const [position, setPosition] = useState('');
  const [city, setCity] = useState('');
  const [ownership, setOwnership] = useState('');
  const [batch, setBatch] = useState('秋招');
  const [cohort, setCohort] = useState('2027届');
  const [stage, setStage] = useState<ApplicationStage>('wishlist');
  const [priority, setPriority] = useState<ApplicationPriority>('target');
  const [applyUrl, setApplyUrl] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [appliedDate, setAppliedDate] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');
  const [nextStepDate, setNextStepDate] = useState('');
  const [nextStepNote, setNextStepNote] = useState('');
  const [interviewRound, setInterviewRound] = useState('');
  const [offerPayWan, setOfferPayWan] = useState('');
  const [notes, setNotes] = useState('');

  const [suggests, setSuggests] = useState<EmployerSuggestItem[]>([]);
  const [showSuggest, setShowSuggest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    const src = editing || prefill || {};
    setCompanyName(src.company_name || '');
    setPosition(src.position || '');
    setCity(src.city || '');
    setOwnership(src.ownership || '');
    setBatch(src.batch || '秋招');
    setCohort(src.cohort || '2027届');
    setStage((src.stage as ApplicationStage) || 'wishlist');
    setPriority((src.priority as ApplicationPriority) || 'target');
    setApplyUrl(src.apply_url || '');
    setSourceUrl(src.source_url || '');
    setReferralCode(src.referral_code || '');
    setAppliedDate(src.applied_date || '');
    setDeadlineDate(src.deadline_date || '');
    setNextStepDate(src.next_step_date || '');
    setNextStepNote(src.next_step_note || '');
    setInterviewRound(src.interview_round || '');
    setOfferPayWan(
      src.offer_pay_wan !== undefined && src.offer_pay_wan !== null ? String(src.offer_pay_wan) : ''
    );
    setNotes(src.notes || '');
    setErr('');
    setShowSuggest(false);
  }, [open, editing, prefill]);

  useEffect(() => {
    if (!open || !showSuggest || !companyName.trim()) {
      setSuggests([]);
      return;
    }
    const t = setTimeout(() => {
      api
        .employersSuggest(companyName.trim(), 6)
        .then((res) => setSuggests(res.items))
        .catch(() => {});
    }, 120);
    return () => clearTimeout(t);
  }, [open, showSuggest, companyName]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!companyName.trim()) {
      setErr('请填写单位名称');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      await onSave(
        {
          job_unique_key: editing?.job_unique_key || prefill?.job_unique_key || '',
          company_name: companyName.trim(),
          position: position.trim(),
          city: city.trim(),
          ownership: ownership.trim(),
          batch: batch.trim(),
          cohort: cohort.trim(),
          stage,
          priority,
          apply_url: applyUrl.trim(),
          source_url: sourceUrl.trim(),
          referral_code: referralCode.trim(),
          applied_date: appliedDate.trim(),
          deadline_date: deadlineDate.trim(),
          next_step_date: nextStepDate.trim(),
          next_step_note: nextStepNote.trim(),
          interview_round: interviewRound.trim(),
          offer_pay_wan: offerPayWan.trim() ? Number(offerPayWan) : null,
          notes: notes.trim(),
        },
        editing?.id
      );
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel" style={{ width: 'min(660px, 94vw)' }}>
        <div className="drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
              {editing ? `编辑投递 · ${editing.company_name}` : '添加个人投递记录'}
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              记录进度、网申链接、内推码、截止与笔面试日程，数据持久化保存在本地 SQLite。
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <form className="drawer-body" onSubmit={handleSubmit}>
          {err && (
            <div className="badge badge-warn" style={{ padding: '8px 12px', borderRadius: 8 }}>
              {err}
            </div>
          )}

          <div className="form-grid-2">
            <div className="form-field" style={{ position: 'relative' }}>
              <label>单位名称 *</label>
              <input
                className="input-control"
                required
                value={companyName}
                placeholder="例如：华为、比亚迪、中电科14所"
                onFocus={() => setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 180)}
                onChange={(e) => {
                  setCompanyName(e.target.value);
                  setShowSuggest(true);
                }}
              />
              {showSuggest && suggests.length > 0 && (
                <div className="suggest-dropdown">
                  {suggests.map((s) => (
                    <button
                      key={`${s.name}_${s.master_id || ''}`}
                      type="button"
                      className="suggest-item"
                      onMouseDown={() => {
                        setCompanyName(s.name);
                        if (!ownership && s.ownership) setOwnership(s.ownership);
                        if (!city && s.hq_city) setCity(s.hq_city);
                        if (!applyUrl && s.official_site) setApplyUrl(s.official_site);
                        setShowSuggest(false);
                      }}
                    >
                      <span className="suggest-item-main">
                        <strong>{s.name}</strong>
                        <small>{[s.ownership, s.industry, s.hq_city].filter(Boolean).join(' · ')}</small>
                      </span>
                      {s.offer_count > 0 && (
                        <span className="badge badge-accent">{s.offer_count} Offer</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="form-field">
              <label>投递岗位</label>
              <input
                className="input-control"
                value={position}
                placeholder="例如：控制算法工程师 / 硬件研发"
                onChange={(e) => setPosition(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label>当前进度</label>
              <select
                className="select-control"
                value={stage}
                onChange={(e) => setStage(e.target.value as ApplicationStage)}
              >
                {STAGE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>冲稳保优先级</label>
              <select
                className="select-control"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ApplicationPriority)}
              >
                {PRIORITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label>单位性质</label>
              <select
                className="select-control"
                value={ownership}
                onChange={(e) => setOwnership(e.target.value)}
              >
                <option value="">未标注</option>
                <option value="央国企">央国企</option>
                <option value="民企">民企</option>
                <option value="外企及合资">外企及合资</option>
                <option value="银行">银行 / 金融</option>
                <option value="事业单位">事业单位 / 院所</option>
              </select>
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label>意向 Base 城市</label>
              <input
                className="input-control"
                value={city}
                placeholder="例如：上海、深圳"
                onChange={(e) => setCity(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>招聘批次</label>
              <input
                className="input-control"
                value={batch}
                placeholder="例如：秋招提前批 / 暑期实习"
                onChange={(e) => setBatch(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>届别</label>
              <input
                className="input-control"
                value={cohort}
                placeholder="2027届"
                onChange={(e) => setCohort(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label>投递日期</label>
              <input
                type="date"
                className="input-control"
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>网申截止日期 (DDL)</label>
              <input
                type="date"
                className="input-control"
                value={deadlineDate}
                onChange={(e) => setDeadlineDate(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>下步笔面试日期</label>
              <input
                type="date"
                className="input-control"
                value={nextStepDate}
                onChange={(e) => setNextStepDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label>下步日程说明</label>
              <input
                className="input-control"
                value={nextStepNote}
                placeholder="例如：19:00 在线机考 / 腾讯会议技术一面"
                onChange={(e) => setNextStepNote(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>当前面试轮次 / Offer 年薪（万）</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input-control"
                  style={{ flex: 1 }}
                  value={interviewRound}
                  placeholder="如：技术二面 / HR面"
                  onChange={(e) => setInterviewRound(e.target.value)}
                />
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="300"
                  className="input-control"
                  style={{ width: 112 }}
                  value={offerPayWan}
                  placeholder="Offer 万/年"
                  onChange={(e) => setOfferPayWan(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label>网申链接 / 投递邮箱</label>
              <input
                className="input-control"
                value={applyUrl}
                placeholder="https://... 或 hr@company.com"
                onChange={(e) => setApplyUrl(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label>内推码 / 内推人</label>
              <input
                className="input-control"
                value={referralCode}
                placeholder="例如：NTAxxxx（学长内推）"
                onChange={(e) => setReferralCode(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label>个人备注（账号密码提示 / 笔面试复盘 / 岗位对比心得）</label>
            <textarea
              className="textarea-control"
              rows={4}
              value={notes}
              placeholder="记录投递所用邮箱、岗位 JD 重点、一面问了哪些题目、薪资沟通情况..."
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 10,
              borderTop: '1px solid var(--border)',
            }}
          >
            {editing && onDelete ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{ color: 'var(--warn)', borderColor: '#efc4b8' }}
                onClick={async () => {
                  await onDelete(editing.id);
                  onClose();
                }}
              >
                <Trash2 size={13} /> 删除该条记录
              </button>
            ) : (
              <span />
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? '保存中…' : editing ? '保存修改' : '加入投递清单'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
