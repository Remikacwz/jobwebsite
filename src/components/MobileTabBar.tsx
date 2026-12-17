import { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ClipboardCheck,
  Compass,
  Database,
  FileSpreadsheet,
  Scale,
  X,
} from 'lucide-react';
import type { NavTab } from './Header';

/**
 * Native App-grade Frosted Bottom Tab Bar shown exclusively on Mobile (< 768px).
 * Gives single-thumb access to all 7 app views without bloating the top header.
 */
export function MobileTabBar({
  activeTab,
  trackerCount,
  badgePulseKey = 0,
  onTabChange,
}: {
  activeTab: NavTab;
  trackerCount: number;
  badgePulseKey?: number;
  onTabChange: (tab: NavTab) => void;
}) {
  const [lookupSheetOpen, setLookupSheetOpen] = useState(false);

  useEffect(() => {
    if (!lookupSheetOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [lookupSheetOpen]);

  const isLookupActive =
    activeTab === 'employers' || activeTab === 'regionIndustry' || activeTab === 'offers';

  function pickTab(tab: NavTab) {
    setLookupSheetOpen(false);
    onTabChange(tab);
  }

  return (
    <>
      {lookupSheetOpen && (
        <div
          className="mobile-sheet-backdrop"
          onClick={() => setLookupSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="查薪与行业图谱"
        >
          <div className="mobile-mini-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-sheet-handle" />
            <div className="mobile-sheet-head">
              <strong>数据查询与薪资图谱</strong>
              <button
                type="button"
                className="mobile-sheet-close"
                onClick={() => setLookupSheetOpen(false)}
                aria-label="关闭"
              >
                <X size={16} />
              </button>
            </div>
            <div className="mobile-sheet-list">
              <button
                type="button"
                className={`mobile-sheet-row ${activeTab === 'employers' ? 'active' : ''}`}
                onClick={() => pickTab('employers')}
              >
                <Building2 size={18} color="var(--accent)" />
                <div>
                  <strong>查企查薪 &amp; 核验行情库</strong>
                  <small>122 重点雇主 · 833 核验行情 · 4,001 企业档案</small>
                </div>
              </button>
              <button
                type="button"
                className={`mobile-sheet-row ${activeTab === 'regionIndustry' ? 'active' : ''}`}
                onClick={() => pickTab('regionIndustry')}
              >
                <Database size={18} color="var(--accent)" />
                <div>
                  <strong>地区 × 行业产业链全景</strong>
                  <small>34 省 × 24 大行业待遇对比表与产业链名录</small>
                </div>
              </button>
              <button
                type="button"
                className={`mobile-sheet-row ${activeTab === 'offers' ? 'active' : ''}`}
                onClick={() => pickTab('offers')}
              >
                <FileSpreadsheet size={18} color="var(--pay)" />
                <div>
                  <strong>往届真实校招 Offer 库</strong>
                  <small>统一首年税前现金口径，按专业与城市筛选</small>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="mobile-tab-bar" aria-label="移动端主导航">
        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => pickTab('home')}
        >
          <Compass size={19} />
          <span>概览</span>
        </button>

        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'jobs' ? 'active' : ''}`}
          onClick={() => pickTab('jobs')}
        >
          <Briefcase size={19} />
          <span>校招</span>
        </button>

        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'tracker' ? 'active' : ''}`}
          onClick={() => pickTab('tracker')}
        >
          <span className="mobile-tab-icon-wrap">
            <ClipboardCheck size={19} />
            {trackerCount > 0 && (
              <span
                key={`mbadge_${badgePulseKey}`}
                className={`mobile-tab-badge ${badgePulseKey > 0 ? 'badge-pop' : ''}`}
              >
                {trackerCount > 99 ? '99+' : trackerCount}
              </span>
            )}
          </span>
          <span>投递</span>
        </button>

        <button
          type="button"
          className={`mobile-tab-btn ${activeTab === 'compare' ? 'active' : ''}`}
          onClick={() => pickTab('compare')}
        >
          <Scale size={19} />
          <span>Offer对比</span>
        </button>

        <button
          type="button"
          className={`mobile-tab-btn ${isLookupActive || lookupSheetOpen ? 'active' : ''}`}
          onClick={() => setLookupSheetOpen((v) => !v)}
        >
          <Building2 size={19} />
          <span>查薪库</span>
        </button>
      </nav>
    </>
  );
}
