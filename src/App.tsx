import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  api,
  type ApplicationInput,
  type TrackedApplication,
  type TrackerListResponse,
  type UserProfile,
} from './api/client';
import { CommandPalette } from './components/CommandPalette';
import { EmployerDrawer } from './components/EmployerDrawer';
import { Header, type NavTab } from './components/Header';
import { MobileTabBar } from './components/MobileTabBar';
import { GlassToast, type ToastNotice } from './components/MotionPrimitives';
import { OfferDrawer } from './components/OfferDrawer';
import { ProfileModal } from './components/ProfileModal';
import { EmployersPage } from './pages/EmployersPage';
import { HomePage } from './pages/HomePage';
import { JobsPage } from './pages/JobsPage';
import { OfferComparePage } from './pages/OfferComparePage';
import { OffersPage } from './pages/OffersPage';
import { RegionIndustryPage } from './pages/RegionIndustryPage';
import { TrackerPage } from './pages/TrackerPage';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  // Shared personalized profile & SQLite application tracker state
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [trackerData, setTrackerData] = useState<TrackerListResponse | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Cross-page deep-link state
  const [jobsViewPreset, setJobsViewPreset] = useState('全部岗位');
  const [trackerInitialView, setTrackerInitialView] = useState<'kanban' | 'table' | 'calendar' | 'schedule'>('kanban');
  const [jobsProfileSeq, setJobsProfileSeq] = useState(0);
  const [offersProfileSeq, setOffersProfileSeq] = useState(0);
  const [riPreset, setRiPreset] = useState<{
    region: string;
    industry: string;
    mode: 'table' | 'chain';
  }>({ region: '上海', industry: 'semiconductor', mode: 'table' });
  const [offerMajorPreset, setOfferMajorPreset] = useState('');

  // Global slide-over drawers, ⌘K Command Palette & tactile Toast feedback
  const [drawerEmployer, setDrawerEmployer] = useState<{ name: string; id?: number } | null>(null);
  const [drawerOfferId, setDrawerOfferId] = useState<number | null>(null);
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
        setActiveTab('tracker');
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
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

  function openEmployer(name: string, id?: number) {
    setDrawerEmployer({ name, id });
  }

  function navigateTab(tab: NavTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  return (
    <>
      <Header
        activeTab={activeTab}
        trackerCount={trackerData?.active_count ?? 0}
        badgePulseKey={badgePulseKey}
        onTabChange={navigateTab}
        onOpenCommandPalette={() => setCmdkOpen(true)}
      />

      <main className={activeTab === 'home' ? 'app-main-home' : 'app-main'}>
        {activeTab === 'home' && (
          <HomePage
            profile={profile}
            trackerData={trackerData}
            onNavigate={navigateTab}
            onSelectEmployer={(name) => openEmployer(name)}
            onOpenCommandPalette={() => setCmdkOpen(true)}
            onOpenRegionIndustry={(region, industry, mode) => {
              setRiPreset({ region, industry, mode });
              navigateTab('regionIndustry');
            }}
            onOpenOffersByMajor={(majorGroup) => {
              setOfferMajorPreset(majorGroup);
              navigateTab('offers');
            }}
            onOpenJobsView={(view) => {
              setJobsViewPreset(view);
              navigateTab('jobs');
            }}
            onOpenTrackerCalendar={() => {
              setTrackerInitialView('calendar');
              navigateTab('tracker');
            }}
            onOpenProfileModal={() => setProfileModalOpen(true)}
          />
        )}

        {activeTab === 'jobs' && (
          <JobsPage
            initialView={jobsViewPreset}
            autoApplyProfileSeq={jobsProfileSeq}
            profile={profile}
            trackedByJobKey={trackedByJobKey}
            totalTrackedCount={trackerData?.total ?? 0}
            onTrackJob={handleCreateApplication}
            onUpdateApplication={handleUpdateApplication}
            onOpenProfileModal={() => setProfileModalOpen(true)}
            onGoTracker={() => setActiveTab('tracker')}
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
              setActiveTab('jobs');
              setJobsProfileSeq((s) => s + 1);
            }}
            onGoOffersWithProfile={() => {
              setActiveTab('offers');
              setOffersProfileSeq((s) => s + 1);
            }}
            onGoJobsAll={() => {
              setJobsViewPreset('全部岗位');
              setActiveTab('jobs');
            }}
            onGoCompare={() => setActiveTab('compare')}
          />
        )}

        {activeTab === 'compare' && (
          <OfferComparePage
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
            onSelectOffer={(id) => setDrawerOfferId(id)}
            onSelectEmployer={(name) => openEmployer(name)}
          />
        )}
      </main>

      <footer className="app-footer">
        <div className="app-footer-brand">
          <img src="/logo-square.png" alt="水木观畴 Offer" />
          <span>水木观畴 Offer · 2027 校招实证档案与个人网申工作台</span>
        </div>
        <span>薪资口径统一为首年税前现金年薪（剔除一次性签字费与股票）· 本地隐私存储</span>
      </footer>

      <EmployerDrawer
        employerName={drawerEmployer?.name || null}
        employerId={drawerEmployer?.id || null}
        trackedByJobKey={trackedByJobKey}
        onTrackApplication={handleCreateApplication}
        onClose={() => setDrawerEmployer(null)}
        onSelectEmployer={(name) => openEmployer(name)}
        onSelectOffer={(id) => setDrawerOfferId(id)}
      />

      <OfferDrawer
        chunkId={drawerOfferId}
        onClose={() => setDrawerOfferId(null)}
        onSelectEmployer={(name) => openEmployer(name)}
        onSelectOffer={(id) => setDrawerOfferId(id)}
      />

      <ProfileModal
        open={profileModalOpen}
        profile={profile}
        onClose={() => setProfileModalOpen(false)}
        onSave={handleSaveProfile}
      />

      <CommandPalette
        open={cmdkOpen}
        onClose={() => setCmdkOpen(false)}
        onSelectEmployer={(name, id) => openEmployer(name, id)}
        onNavigate={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
        onOpenJobsView={(view) => {
          setJobsViewPreset(view);
          setActiveTab('jobs');
        }}
        onOpenTrackerCalendar={() => {
          setTrackerInitialView('calendar');
          setActiveTab('tracker');
        }}
        onOpenProfileModal={() => setProfileModalOpen(true)}
      />

      <GlassToast notice={toast} onDismiss={() => setToast(null)} />

      <MobileTabBar
        activeTab={activeTab}
        trackerCount={trackerData?.active_count ?? 0}
        badgePulseKey={badgePulseKey}
        onTabChange={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    </>
  );
}

export default App;
