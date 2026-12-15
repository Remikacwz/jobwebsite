import type { PayStats } from '../api/client';

export function SalaryBar({
  label,
  stats,
  scaleMax = 80,
  showCount = true,
}: {
  label: string;
  stats: PayStats;
  scaleMax?: number;
  showCount?: boolean;
}) {
  if (!stats || !stats.count || stats.median == null) {
    return null;
  }
  const ceiling = Math.max(scaleMax, stats.max || 0, 50);
  const pct = (v: number | null) =>
    v == null ? 0 : Math.max(0, Math.min(100, (v / ceiling) * 100));

  const left = pct(stats.p25 ?? stats.min);
  const right = pct(stats.p75 ?? stats.max);
  const width = Math.max(4, right - left);
  const medLeft = pct(stats.median);

  return (
    <div className="salary-bar-box">
      <div className="salary-bar-header">
        <span style={{ fontWeight: 700, fontSize: 13 }}>
          {label}
          {showCount && (
            <small style={{ color: 'var(--ink-muted)', fontWeight: 500, marginLeft: 6 }}>
              {stats.count} 条有效样本
            </small>
          )}
        </span>
        <span className="num" style={{ fontWeight: 800, color: 'var(--pay)', fontSize: 15 }}>
          中位数 {stats.median} 万/年
        </span>
      </div>
      <div className="salary-bar-track">
        <div
          className="salary-bar-iqr"
          style={{ left: `${left}%`, width: `${width}%` }}
          title={`P25–P75: ${stats.p25}–${stats.p75}万`}
        />
        <div
          className="salary-bar-med-dot"
          style={{ left: `${medLeft}%` }}
          title={`中位数: ${stats.median}万`}
        />
      </div>
      <div className="salary-bar-ticks">
        <span>最低 {stats.min}万</span>
        <span>
          常见区间(P25–P75) {stats.p25}–{stats.p75}万
        </span>
        <span>最高 {stats.max}万</span>
      </div>
    </div>
  );
}
