import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  ClipboardCheck,
  Clock,
  Database,
  FileSpreadsheet,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api, type EmployerSuggestItem } from '../api/client';
import { CompanyLogo } from './CompanyMonogram';
import type { NavTab } from './Header';

export function CommandPalette({
  open,
  onClose,
  onSelectEmployer,
  onNavigate,
  onOpenJobsView,
  onSearchJobs,
  onOpenTrackerCalendar,
  onOpenProfileModal,
}: {
  open: boolean;
  onClose: () => void;
  onSelectEmployer: (name: string, id?: number) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenJobsView: (view: string) => void;
  onSearchJobs?: (q: string) => void;
  onOpenTrackerCalendar: () => void;
  onOpenProfileModal: () => void;
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EmployerSuggestItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setActiveIdx(0);
    setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      api
        .employersSuggest(query.trim(), 7)
        .then((res) => {
          setItems(res.items);
          setActiveIdx(0);
        })
        .catch(() => {});
    }, 90);
    return () => clearTimeout(t);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(Math.max(0, items.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && query.trim()) {
        e.preventDefault();
        if (items.length > 0) {
          const picked = items[activeIdx] || items[0];
          if (picked) {
            onSelectEmployer(picked.name, picked.master_id);
            setQuery('');
            onClose();
          }
        } else if (onSearchJobs) {
          onSearchJobs(query.trim());
          setQuery('');
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, items, activeIdx, query, onClose, onSelectEmployer, onSearchJobs]);

  if (!open) return null;

  const quickActions = [
    {
      label: '查看 2027 即将截止网申',
      sub: '按闭网倒计时优先排序',
      icon: Clock,
      run: () => onOpenJobsView('即将截止'),
    },
    {
      label: '打开投递提醒月历',
      sub: '笔面试日程叠加 2027 截止与 .ics 导出',
      icon: Calendar,
      run: () => onOpenTrackerCalendar(),
    },
    {
      label: '启动 Offer 薪资横向对比器',
      sub: '核算税后到手、双边公积金与 3 年净存',
      icon: Scale,
      run: () => onNavigate('compare'),
    },
    {
      label: '进入我的投递进度看板',
      sub: '管理冲/稳/保网申清单与内推码',
      icon: ClipboardCheck,
      run: () => onNavigate('tracker'),
    },
    {
      label: '浏览 2027 校招广场',
      sub: '10 大分视图实时检索在招与实习岗位',
      icon: Briefcase,
      run: () => onNavigate('jobs'),
    },
    {
      label: '查企查薪与核验行情库',
      sub: '122 重点雇主 · 833 核验行情 · 4,001 档案',
      icon: Building2,
      run: () => onNavigate('employers'),
    },
    {
      label: '地区 × 行业产业链全景',
      sub: '34 省 × 24 大行业本硕待遇表与产业链名录',
      icon: Database,
      run: () => onNavigate('regionIndustry'),
    },
    {
      label: '查询往届真实 Offer 库',
      sub: '统一首年税前现金口径实证核验',
      icon: FileSpreadsheet,
      run: () => onNavigate('offers'),
    },
    {
      label: '配置我的求职画像',
      sub: '按院校、专业、学历与意向城市一键筛岗',
      icon: Sparkles,
      run: () => onOpenProfileModal(),
    },
  ];

  return (
    <div
      className="cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="全局检索与命令面板"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmdk-panel">
        <div className="cmdk-input-row">
          <Search size={17} color="var(--accent)" />
          <input
            ref={inputRef}
            value={query}
            placeholder="搜索 4,001 家企业、833 家核验行情或 12,823 条 2027 岗位…"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="cmdk-clear"
              onClick={() => setQuery('')}
              aria-label="清空"
            >
              <X size={14} />
            </button>
          )}
          <kbd className="cmdk-kbd">ESC</kbd>
        </div>

        <div className="cmdk-body">
          {/* Matched Employers */}
          {items.length > 0 && (
            <div className="cmdk-section">
              <div className="cmdk-section-label">
                {query.trim() ? '匹配企业档案' : '高频检索企业'}
              </div>
              {items.map((item, idx) => (
                <button
                  key={`${item.name}_${item.master_id || ''}`}
                  type="button"
                  className={`cmdk-row ${idx === activeIdx && query.trim() ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onSelectEmployer(item.name, item.master_id);
                    setQuery('');
                    onClose();
                  }}
                >
                  <div className="cmdk-row-left">
                    <CompanyLogo
                      name={item.name}
                      logoUrl={item.logo_url}
                      logoDomain={item.logo_domain}
                      officialSite={item.official_site}
                      parentCompany={item.parent_company}
                      parentOfficialSite={item.parent_official_site}
                      ownership={item.ownership}
                      industry={item.industry}
                      size="sm"
                    />
                    <div style={{ minWidth: 0 }}>
                      <strong>{item.name}</strong>
                      <small>
                        {[item.ownership, item.industry, item.hq_city].filter(Boolean).join(' · ') ||
                          item.canonical_name}
                      </small>
                    </div>
                  </div>
                  <div className="cmdk-row-right">
                    {item.pay_range && (
                      <span className="badge badge-pay num">{item.pay_range}</span>
                    )}
                    {!item.pay_range && item.has_seed_positions && (
                      <span className="badge badge-pay">重点岗薪</span>
                    )}
                    {item.offer_count > 0 && (
                      <span className="badge badge-accent">含 Offer</span>
                    )}
                    <ArrowRight size={13} color="var(--ink-muted)" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Direct Cross-Search into 2027 Jobs */}
          {query.trim() && onSearchJobs && (
            <div className="cmdk-section" style={{ paddingTop: items.length > 0 ? 4 : 0 }}>
              <button
                type="button"
                className="cmdk-search-jobs-row"
                onClick={() => {
                  onSearchJobs(query.trim());
                  setQuery('');
                  onClose();
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Briefcase size={14} color="var(--accent)" />
                  <span>
                    在 2027 校招岗位库中全文搜索 <strong>「{query.trim()}」</strong>
                  </span>
                </span>
                <ArrowRight size={13} color="var(--accent)" />
              </button>
            </div>
          )}

          {/* Quick Actions */}
          {!query.trim() && (
            <div className="cmdk-section">
              <div className="cmdk-section-label">快捷工作台与视图</div>
              <div className="cmdk-actions-grid">
                {quickActions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.label}
                      type="button"
                      className="cmdk-action-tile"
                      onClick={() => {
                        act.run();
                        onClose();
                      }}
                    >
                      <span className="cmdk-action-icon">
                        <Icon size={14} />
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <strong>{act.label}</strong>
                        <small>{act.sub}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {query.trim() && items.length === 0 && !onSearchJobs && (
            <div className="cmdk-empty">
              未找到“{query}”对应的企业档案，可前往「2027 校招」或「Offer 库」全文检索。
            </div>
          )}
        </div>

        <div className="cmdk-foot">
          <span>↑↓ 切换 · Enter 打开企业档案</span>
          <span>水木观畴 Offer · 全局命令面板</span>
        </div>
      </div>
    </div>
  );
}
