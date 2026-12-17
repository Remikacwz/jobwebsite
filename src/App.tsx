import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import {
  api,
  type ApplicationInput,
  type CompareOfferItem,
  type TrackedApplication,
  type TrackerListResponse,
  type UserProfile,
} from './api/client';
import { Header, type NavTab } from './components/Header';
import { MobileTabBar } from './components/MobileTabBar';
import { GlassToast, type ToastNotice } from './components/MotionPrimitives';
import { HomePage } from './pages/HomePage';
import { DEMO_OFFERS } from './utils/offerCalc';
import {
  parseHashRoute,
  patchCurrentHashParams,
  pushHashRoute,
  type TrackerBoardView,
} from './utils/urlState';

// Route-level code splitting for non-home pages & global drawers/modals
const JobsPage = lazy(() => import('./pages/JobsPage').then((m) => ({ default: m.JobsPage })));
const TrackerPage = lazy(() =>
  import('./pages/TrackerPage').then((m) => ({ default: m.TrackerPage }))
);
const OfferComparePage = lazy(() =>
  import('./pages/OfferComparePage').then((m) => ({ default: m.OfferComparePage }))
);
const EmployersPage = lazy(() =>
  import('./pages/EmployersPage').then((m) => ({ default: m.EmployersPage }))
);
const RegionIndustryPage = lazy(() =>
  import('./pages/RegionIndustryPage').then((m) => ({ default: m.RegionIndustryPage }))
);
const OffersPage = lazy(() =>
  import('./pages/OffersPage').then((m) => ({ default: m.OffersPage }))
);
const EmployerDrawer = lazy(() =>
  import('./components/EmployerDrawer').then((m) => ({ default: m.EmployerDrawer }))
);
const OfferDrawer = lazy(() =>
  import('./components/OfferDrawer').then((m) => ({ default: m.OfferDrawer }))
);
const ProfileModal = lazy(() =>
  import('./components/ProfileModal').then((m) => ({ default: m.ProfileModal }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

function readInitialRoute() {
  const parsed = parseHashRoute();
  const tv = parsed.params.get('view');
  const trackerView: TrackerBoardView =
    tv === 'table' || tv === 'calendar' || tv === 'schedule' ? tv : 'kanban';
  const riMode = parsed.params.get('mode') === 'chain' ? 'chain' : 'table';
  return {
    tab: parsed.tab,
    jobsView: parsed.tab === 'jobs' ? parsed.params.get('view') || '全部岗位' : '全部岗位',
    trackerView,
    riPreset: {
      region: parsed.tab === 'regionIndustry' ? parsed.params.get('region') || '上海' : '上海',
      industry:
        parsed.tab === 'regionIndustry'
          ? parsed.params.get('industry') || 'semiconductor'
          : 'semiconductor',
      mode: riMode as 'table' | 'chain',
    },
    offerMajor: parsed.tab === 'offers' ? parsed.params.get('major') || '' : '',
    drawerEmployer: parsed.employerName
      ? { name: parsed.employerName, id: parsed.employerId }
      : null,
    drawerOfferId: parsed.offerId,
  };
}

export function App() {
  const init = useMemo(() => readInitialRoute(), []);
  const [activeTab, setActiveTab] = useState<NavTab>(init.tab);

  // Shared personalized profile & SQLite application tracker state
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [trackerData, setTrackerData] = useState<TrackerListResponse | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Cross-page deep-link state (hydrated from URL hash)
  const [jobsViewPreset, setJobsViewPreset] = useState(init.jobsView);
  const [jobsQueryPreset, setJobsQueryPreset] = useState('');
  const [jobsQuerySeq, setJobsQuerySeq] = useState(0);
  const [trackerInitialView, setTrackerInitialView] = useState<TrackerBoardView>(init.trackerView);
  const [jobsProfileSeq, setJobsProfileSeq] = useState(0);
  const [offersProfileSeq, setOffersProfileSeq] = useState(0);
  const [compareRefreshKey, setCompareRefreshKey] = useState(0);
  const [showBackTop, setShowBackTop] = useState(false);
  const [riPreset, setRiPreset] = useState<{
    region: string;
    industry: string;
    mode: 'table' | 'chain';
  }>(init.riPreset);
  const [offerMajorPreset, setOfferMajorPreset] = useState(init.offerMajor);

  // Global slide-over drawers, ⌘K Command Palette & tactile Toast feedback
  const [drawerEmployer, setDrawerEmployer] = useState<{ name: string; id?: number } | null>(
    init.drawerEmployer
  );
  const [drawerOfferId, setDrawerOfferId] = useState<number | null>(init.drawerOfferId);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [badgePulseKey, setBadgePulseKey] = useState(0);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    const id = Date.now();
    setToast({ id, ...notice });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3400);
  }, []);

  // Listen to browser Back/Forward & direct URL hash changes
  useEffect(() => {
    const syncFromHash = () => {
      const next = readInitialRoute();
      setActiveTab(next.tab);
      if (next.tab === 'jobs') setJobsViewPreset(next.jobsView);
      if (next.tab === 'tracker') setTrackerInitialView(next.trackerView);
      if (next.tab === 'regionIndustry') setRiPreset(next.riPreset);
      if (next.tab === 'offers') setOfferMajorPreset(next.offerMajor);
      setDrawerEmployer(next.drawerEmployer);
      setDrawerOfferId(next.drawerOfferId);
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdkOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowBackTop(window.scrollY > 520);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const refreshTracker = useCallback(async () => {
    try {
      const [p, apps] = await Promise.all([api.getProfile(), api.listApplications()]);
      setProfile(p);
      setTrackerData(apps);
    } catch {
      // ignore initial boot error
    }
  }, []);

  useEffect(() => {
    refreshTracker();
  }, [refreshTracker]);

  const trackedByJobKey = useMemo(() => {
    const m = new Map<string, TrackedApplication>();
    for (const item of trackerData?.items || []) {
      if (item.job_unique_key) m.set(item.job_unique_key, item);
    }
    return m;
  }, [trackerData]);

  async function handleSaveProfile(payload: Partial<UserProfile>) {
    const saved = await api.saveProfile(payload);
    setProfile(saved);
  }

  async function handleCreateApplication(payload: ApplicationInput) {
    await api.createApplication(payload);
    const apps = await api.listApplications();
    setTrackerData(apps);
    setBadgePulseKey((k) => k + 1);
    const stageText = payload.stage === 'applied' ? '已记录为「已网申」' : '已加入「待投递」清单';
    showToast({
      title: stageText,
      detail: `${payload.company_name}${payload.position ? ` · ${payload.position.slice(0, 18)}` : ''}`,
      actionLabel: '查看投递台',
      onAction: () => {
        navigateTab('tracker');
      },
    });
  }

  async function handleUpdateApplication(id: number, patch: Partial<ApplicationInput>) {
    await api.updateApplication(id, patch);
    const apps = await api.listApplications();
    setTrackerData(apps);
    if (patch.stage) {
      setBadgePulseKey((k) => k + 1);
      const labelMap: Record<string, string> = {
        wishlist: '待投递',
        applied: '已网申',
        written: '笔试中',
        interview: '面试中',
        offer: '已拿 Offer',
        rejected: '流程结束',
        archived: '已暂缓',
      };
      showToast({
        title: `进度已更新 → ${labelMap[patch.stage] || patch.stage}`,
        detail: patch.company_name || '已自动保存至本地投递台',
      });
    }
  }

  async function handleDeleteApplication(id: number) {
    await api.deleteApplication(id);
    const apps = await api.listApplications();
    setTrackerData(apps);
  }

  async function handleImportApplications(items: ApplicationInput[]) {
    const res = await api.importApplications(items);
    setTrackerData(res);
    return res.imported;
  }

  async function handleAddEmployerToCompare(item: CompareOfferItem) {
    try {
      const current = await api.getCompareState().catch(() => ({ preset: 'balanced' as const, offers: [] }));
      const base = current.offers && current.offers.length >= 2 ? current.offers : DEMO_OFFERS;
      const existingIdx = base.findIndex(
        (o) => o.company_name.trim().toLowerCase() === item.company_name.trim().toLowerCase()
      );
      const activeCount = base.filter((o, idx) => o.active ?? idx < 4).length;
      let nextOffers: CompareOfferItem[];
      if (existingIdx >= 0) {
        nextOffers = base.map((o, idx) =>
          idx === existingIdx ? { ...item, id: o.id, active: true } : o
        );
      } else if (base.length < 16) {
        nextOffers = [
          ...base,
          { ...item, active: activeCount < 4 },
        ];
      } else {
        nextOffers = [...base.slice(0, 15), { ...item, active: activeCount < 4 }];
      }
      await api.saveCompareState({ preset: current.preset || 'balanced', offers: nextOffers });
      setCompareRefreshKey((k) => k + 1);
      const estAnnual = Math.round((item.monthly_k * item.months) / 10);
      showToast({
        title: '已加入 Offer 对比器',
        detail: `${item.company_name} · 预填约 ${estAnnual}万/年 (${item.city})`,
        actionLabel: '打开 Offer 对比',
        onAction: () => {
          closeEmployer();
          navigateTab('compare');
        },
      });
    } catch {
      showToast({
        title: '加入对比失败',
        detail: '请稍后重试或直接前往 Offer 对比页手动添加',
      });
    }
  }

  function openEmployer(name: string, id?: number) {
    setDrawerEmployer({ name, id });
    patchCurrentHashParams({ employer: name, employerId: id, offer: undefined }, false);
  }

  function closeEmployer() {
    setDrawerEmployer(null);
    patchCurrentHashParams({ employer: undefined, employerId: undefined }, true);
  }

  function openOffer(chunkId: number) {
    setDrawerOfferId(chunkId);
    patchCurrentHashParams({ offer: chunkId }, false);
  }

  function closeOffer() {
    setDrawerOfferId(null);
    patchCurrentHashParams({ offer: undefined }, true);
  }

  function navigateTab(
    tab: NavTab,
    params: Record<string, string | number | boolean | undefined | null> = {}
  ) {
    setActiveTab(tab);
    setDrawerEmployer(null);
    setDrawerOfferId(null);
    pushHashRoute(tab, params, false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  return (
    <>
      <Header
        activeTab={activeTab}
        trackerCount={trackerData?.active_count ?? 0}
        badgePulseKey={badgePulseKey}
        onTabChange={(tab) => navigateTab(tab)}
        onOpenCommandPalette={() => setCmdkOpen(true)}
      />

      <main className={activeTab === 'home' ? 'app-main-home' : 'app-main'}>
        {activeTab === 'home' && (
          <HomePage
            profile={profile}
            trackerData={trackerData}
            trackedByJobKey={trackedByJobKey}
            onTrackJob={handleCreateApplication}
            onNavigate={(tab) => navigateTab(tab)}
            onSelectEmployer={(name) => openEmployer(name)}
            onOpenCommandPalette={() => setCmdkOpen(true)}
            onOpenRegionIndustry={(region, industry, mode) => {
              setRiPreset({ region, industry, mode });
              navigateTab('regionIndustry', { region, industry, mode });
            }}
            onOpenOffersByMajor={(majorGroup) => {
              setOfferMajorPreset(majorGroup);
              navigateTab('offers', { major: majorGroup });
            }}
            onOpenJobsView={(view) => {
              setJobsViewPreset(view);
              navigateTab('jobs', { view: view === '全部岗位' ? undefined : view });
            }}
            onOpenTrackerCalendar={() => {
              setTrackerInitialView('calendar');
              navigateTab('tracker', { view: 'calendar' });
            }}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}

        <Suspense fallback={<div className="loading-state">正在加载页面模块…</div>}>
          {activeTab === 'jobs' && (
            <JobsPage
              initialView={jobsViewPreset}
              initialQuery={jobsQueryPreset}
              initialQuerySeq={jobsQuerySeq}
              autoApplyProfileSeq={jobsProfileSeq}
              profile={profile}
              trackedByJobKey={trackedByJobKey}
              totalTrackedCount={trackerData?.total ?? 0}
              onTrackJob={handleCreateApplication}
              onUpdateApplication={handleUpdateApplication}
              onOpenProfileModal={() => setProfileModalOpen(true)}
              onGoTracker={() => navigateTab('tracker')}
              onSelectEmployer={(name, id) => openEmployer(name, id)}
            />
          )}

          {activeTab === 'tracker' && (
            <TrackerPage
              key={trackerInitialView}
              initialView={trackerInitialView}
              profile={profile}
              trackerData={trackerData}
              trackedByJobKey={trackedByJobKey}
              onOpenProfileModal={() => setProfileModalOpen(true)}
              onCreateApplication={handleCreateApplication}
              onUpdateApplication={handleUpdateApplication}
              onDeleteApplication={handleDeleteApplication}
              onImportApplications={handleImportApplications}
              onSelectEmployer={(name, id) => openEmployer(name, id)}
              onGoJobsWithProfile={() => {
                navigateTab('jobs');
                setJobsProfileSeq((s) => s + 1);
              }}
              onGoOffersWithProfile={() => {
                navigateTab('offers');
                setOffersProfileSeq((s) => s + 1);
              }}
              onGoJobsAll={() => {
                setJobsViewPreset('全部岗位');
                navigateTab('jobs');
              }}
              onGoCompare={() => navigateTab('compare')}
            />
          )}

          {activeTab === 'compare' && (
            <OfferComparePage
              key={compareRefreshKey}
              trackedApplications={trackerData?.items || []}
              onSelectEmployer={(name) => openEmployer(name)}
            />
          )}

          {activeTab === 'employers' && (
            <EmployersPage onSelectEmployer={(name, id) => openEmployer(name, id)} />
          )}

          {activeTab === 'regionIndustry' && (
            <RegionIndustryPage
              initialRegion={riPreset.region}
              initialIndustry={riPreset.industry}
              initialMode={riPreset.mode}
              onSelectEmployer={(name) => openEmployer(name)}
            />
          )}

          {activeTab === 'offers' && (
            <OffersPage
              initialMajorGroup={offerMajorPreset}
              autoApplyProfileSeq={offersProfileSeq}
              profile={profile}
              onOpenProfileModal={() => setProfileModalOpen(true)}
              onSelectOffer={(id) => openOffer(id)}
              onSelectEmployer={(name) => openEmployer(name)}
            />
          )}
        </Suspense>
      </main>

      <footer className="app-footer">
        <div className="app-footer-brand">
          <img src="/logo-square.png" alt="水木观畴 Offer" />
          <span>水木观畴 Offer · 2027 校招实证档案与个人网申工作台</span>
        </div>
        <span>薪资口径统一为首年税前现金年薪（剔除一次性签字费与股票）· 本地隐私存储</span>
      </footer>

      <Suspense fallback={null}>
        {drawerEmployer && (
          <EmployerDrawer
            employerName={drawerEmployer.name}
            employerId={drawerEmployer.id || null}
            trackedByJobKey={trackedByJobKey}
            onTrackApplication={handleCreateApplication}
            onAddToCompare={handleAddEmployerToCompare}
            onClose={closeEmployer}
            onSelectEmployer={(name) => openEmployer(name)}
            onSelectOffer={(id) => openOffer(id)}
          />
        )}

        {drawerOfferId !== null && (
          <OfferDrawer
            chunkId={drawerOfferId}
            onClose={closeOffer}
            onSelectEmployer={(name) => openEmployer(name)}
            onSelectOffer={(id) => openOffer(id)}
          />
        )}

        {profileModalOpen && (
          <ProfileModal
            open={profileModalOpen}
            profile={profile}
            onClose={() => setProfileModalOpen(false)}
            onSave={handleSaveProfile}
          />
        )}

        {cmdkOpen && (
          <CommandPalette
            open={cmdkOpen}
            onClose={() => setCmdkOpen(false)}
            onSelectEmployer={(name, id) => openEmployer(name, id)}
            onNavigate={(tab) => navigateTab(tab)}
            onOpenJobsView={(view) => {
              setJobsViewPreset(view);
              navigateTab('jobs', { view: view === '全部岗位' ? undefined : view });
            }}
            onSearchJobs={(q) => {
              setJobsViewPreset('全部岗位');
              setJobsQueryPreset(q);
              setJobsQuerySeq((s) => s + 1);
              navigateTab('jobs', { q });
            }}
            onOpenTrackerCalendar={() => {
              setTrackerInitialView('calendar');
              navigateTab('tracker', { view: 'calendar' });
            }}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}
      </Suspense>

      {showBackTop && !drawerEmployer && drawerOfferId === null && !cmdkOpen && !profileModalOpen && (
        <button
          type="button"
          className="back-to-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="返回顶部"
          title="返回顶部"
        >
          <ArrowUp size={16} />
        </button>
      )}

      <GlassToast notice={toast} onDismiss={() => setToast(null)} />

      <MobileTabBar
        activeTab={activeTab}
        trackerCount={trackerData?.active_count ?? 0}
        badgePulseKey={badgePulseKey}
        onTabChange={(tab) => navigateTab(tab)}
      />
    </>
  );
}

export default App;
