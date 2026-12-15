import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { UserProfile } from '../api/client';

const MAJOR_GROUPS = [
  '计算机',
  '电子通信',
  '控制自动化',
  '机械',
  '电气',
  '材料化工',
  '能源动力与船海',
  '光学仪器',
  '航空航天与力学',
  '经管金融商科',
  '土木建筑',
  '生化食农环安矿',
  '数理人文社科',
  '医药护理',
];

const CITY_OPTIONS = [
  '上海',
  '北京',
  '深圳',
  '杭州',
  '苏州',
  '南京',
  '武汉',
  '成都',
  '西安',
  '广州',
  '合肥',
  '重庆',
  '长三角',
  '珠三角',
];

export function ProfileModal({
  open,
  profile,
  onClose,
  onSave,
}: {
  open: boolean;
  profile: UserProfile | null;
  onClose: () => void;
  onSave: (payload: Partial<UserProfile>) => Promise<void>;
}) {
  const [school, setSchool] = useState('');
  const [schoolTier, setSchoolTier] = useState('');
  const [majorGroup, setMajorGroup] = useState('');
  const [majorName, setMajorName] = useState('');
  const [degree, setDegree] = useState('硕士');
  const [cohort, setCohort] = useState('2027届');
  const [targetCities, setTargetCities] = useState<string[]>([]);
  const [preferredOwnership, setPreferredOwnership] = useState('');
  const [targetRoles, setTargetRoles] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSchool(profile?.school || '');
    setSchoolTier(profile?.school_tier || '');
    setMajorGroup(profile?.major_group || '');
    setMajorName(profile?.major_name || '');
    setDegree(profile?.degree || '硕士');
    setCohort(profile?.cohort || '2027届');
    setTargetCities(profile?.target_cities || []);
    setPreferredOwnership(profile?.preferred_ownership || '');
    setTargetRoles(profile?.target_roles || '');
  }, [open, profile]);

  if (!open) return null;

  function toggleCity(c: string) {
    setTargetCities((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : prev.length < 6 ? [...prev, c] : prev
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        school,
        school_tier: schoolTier,
        major_group: majorGroup,
        major_name: majorName,
        degree,
        cohort,
        target_cities: targetCities,
        preferred_ownership: preferredOwnership,
        target_roles: targetRoles,
      });
      onClose();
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
      <div className="drawer-panel" style={{ width: 'min(600px, 94vw)' }}>
        <div className="drawer-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Sparkles size={17} color="var(--accent)" /> 配置我的求职画像
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
              保存后可在「2027 校招岗位」一键筛岗、在「真实 Offer 库」一键看同背景前辈去向。
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="关闭">
            <X size={16} />
          </button>
        </div>

        <form className="drawer-body" onSubmit={handleSubmit}>
          <div className="form-grid-2">
            <div className="form-field">
              <label>院校层次</label>
              <select
                className="select-control"
                value={schoolTier}
                onChange={(e) => setSchoolTier(e.target.value)}
              >
                <option value="">不限 / 暂不填写</option>
                <option value="985">985 院校</option>
                <option value="211">211 院校</option>
                <option value="强双非">强双非 / 行业强校</option>
                <option value="双非">普通双非 / 民办</option>
              </select>
            </div>
            <div className="form-field">
              <label>毕业院校（选填）</label>
              <input
                className="input-control"
                value={school}
                placeholder="例如：华中科技大学"
                onChange={(e) => setSchool(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label>专业大类（用于匹配 Offer 与岗位）</label>
              <select
                className="select-control"
                value={majorGroup}
                onChange={(e) => setMajorGroup(e.target.value)}
              >
                <option value="">请选择专业大类</option>
                {MAJOR_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>具体专业名称</label>
              <input
                className="input-control"
                value={majorName}
                placeholder="例如：控制工程 / 软件工程 / 电气"
                onChange={(e) => setMajorName(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-3">
            <div className="form-field">
              <label>学历</label>
              <select
                className="select-control"
                value={degree}
                onChange={(e) => setDegree(e.target.value)}
              >
                <option value="本科">本科</option>
                <option value="硕士">硕士</option>
                <option value="博士">博士</option>
                <option value="专科">专科</option>
              </select>
            </div>

            <div className="form-field">
              <label>目标届别</label>
              <select
                className="select-control"
                value={cohort}
                onChange={(e) => setCohort(e.target.value)}
              >
                <option value="2027届">2027届</option>
                <option value="2026届">2026届</option>
                <option value="2028届">2028届（实习）</option>
              </select>
            </div>

            <div className="form-field">
              <label>偏好单位性质</label>
              <select
                className="select-control"
                value={preferredOwnership}
                onChange={(e) => setPreferredOwnership(e.target.value)}
              >
                <option value="">不限性质</option>
                <option value="央国企">优先央国企</option>
                <option value="民企">优先民企/大厂</option>
                <option value="外企及合资">优先外企及合资</option>
                <option value="银行金融">优先银行金融</option>
                <option value="事业单位及社会机构">优先事业单位</option>
              </select>
            </div>
          </div>

          <div className="form-field">
            <label>意向城市 / 城市群（最多选 6 个）</label>
            <div className="chip-group">
              {CITY_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`chip ${targetCities.includes(c) ? 'active' : ''}`}
                  onClick={() => toggleCity(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>目标岗位关键词（用于 2027 岗位一键搜索，选填）</label>
            <input
              className="input-control"
              value={targetRoles}
              placeholder="例如：算法 / 嵌入式 / 硬件 / 管培生"
              onChange={(e) => setTargetRoles(e.target.value)}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 12,
              borderTop: '1px solid var(--border)',
            }}
          >
            <button type="button" className="btn" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? '保存中…' : '保存个人画像'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
