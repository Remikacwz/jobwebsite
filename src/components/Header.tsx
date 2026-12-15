import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';

export type NavTab =
  | 'home'
  | 'jobs'
  | 'tracker'
  | 'compare'
  | 'employers'
  | 'regionIndustry'
  | 'offers';

export function Header({
  activeTab,
  trackerCount,
  badgePulseKey = 0,
  onTabChange,
  onOpenCommandPalette,
}: {
  activeTab: NavTab;
  trackerCount: number;
  badgePulseKey?: number;
  onTabChange: (tab: NavTab) => void;
  onOpenCommandPalette: () => void;
}) {
  const [scrollY, setScrollY] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const btnRefs = useRef<Partial<Record<NavTab, HTMLButtonElement | null>>>({});
  const [slider, setSlider] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const syncSlider = useCallback(() => {
    const nav = navRef.current;
    const btn = btnRefs.current[activeTab];
    if (!nav || !btn) return;
    setSlider({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
      ready: true,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    syncSlider();
  }, [syncSlider, trackerCount]);

  useEffect(() => {
    window.addEventListener('resize', syncSlider);
    return () => window.removeEventListener('resize', syncSlider);
  }, [syncSlider]);

  // Adaptive dark velvet glass while perched over the Deep Velvet Plum Hero; smoothly turns light once scrolled
  const isOverDarkHero = activeTab === 'home' && scrollY < 620;
  const isScrolled = scrollY > 12;

  return (
    <header
      className={`app-header ${isOverDarkHero ? 'is-hero-dark' : ''} ${
        isScrolled ? 'is-scrolled' : ''
      }`}
    >
      <div className="header-inner">
        <button
          type="button"
          className={`brand ${isOverDarkHero ? 'brand-on-dark' : ''}`}
          onClick={() => onTabChange('home')}
          aria-label="水木观畴 Offer 首页"
        >
          <img
            src="/logo-horizontal.png"
            alt="Offer 水木观畴"
            className="brand-logo-img"
          />
        </button>

        {/* Desktop & Tablet Frameless Editorial Nav (hidden on Mobile where MobileTabBar takes over) */}
        <nav ref={navRef} className="slim-nav" aria-label="主导航">
          {slider.ready && (
            <span
              className="slim-nav-slider"
              aria-hidden="true"
              style={{
                transform: `translate3d(${slider.left}px, 0, 0)`,
                width: `${slider.width}px`,
              }}
            />
          )}

          {(
            [
              ['home', '概览'],
              ['jobs', '2027 校招'],
              ['employers', '查企查薪'],
              ['regionIndustry', '地区产业链'],
              ['offers', 'Offer 库'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              ref={(el) => {
                btnRefs.current[id] = el;
              }}
              type="button"
              className={`slim-nav-link ${activeTab === id ? 'active' : ''}`}
              onClick={() => onTabChange(id)}
            >
              {label}
            </button>
          ))}

          <span className="slim-nav-sep" aria-hidden="true" />

          <button
            ref={(el) => {
              btnRefs.current.tracker = el;
            }}
            type="button"
            className={`slim-nav-link slim-nav-personal ${activeTab === 'tracker' ? 'active' : ''}`}
            onClick={() => onTabChange('tracker')}
          >
            我的投递
            {trackerCount > 0 && (
              <span
                key={`badge_${badgePulseKey}`}
                className={`slim-nav-count ${badgePulseKey > 0 ? 'badge-pop' : ''}`}
              >
                {trackerCount}
              </span>
            )}
          </button>
          <button
            ref={(el) => {
              btnRefs.current.compare = el;
            }}
            type="button"
            className={`slim-nav-link slim-nav-personal ${activeTab === 'compare' ? 'active' : ''}`}
            onClick={() => onTabChange('compare')}
          >
            Offer 对比
          </button>
        </nav>

        {/* Right ⌘K Command Trigger (Compact Search Icon on Mobile, Pill on Desktop/Tablet) */}
        <button
          type="button"
          className="cmdk-trigger"
          onClick={onOpenCommandPalette}
          title="全局检索企业岗薪与快捷工作台 (⌘K)"
        >
          <Search size={14} />
          <span className="cmdk-trigger-label">检索企业与岗位</span>
          <kbd className="cmdk-trigger-kbd">⌘K</kbd>
        </button>
      </div>
    </header>
  );
}
