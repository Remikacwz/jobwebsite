import type { NavTab } from '../components/Header';

export type TrackerBoardView = 'kanban' | 'table' | 'calendar' | 'schedule';

export interface ParsedRouteState {
  tab: NavTab;
  params: URLSearchParams;
  employerName: string;
  employerId?: number;
  offerId: number | null;
}

const VALID_TABS = new Set<NavTab>([
  'home',
  'jobs',
  'tracker',
  'compare',
  'employers',
  'regionIndustry',
  'offers',
]);

const SLUG_TO_TAB: Record<string, NavTab> = {
  '': 'home',
  home: 'home',
  jobs: 'jobs',
  tracker: 'tracker',
  compare: 'compare',
  employers: 'employers',
  'region-industry': 'regionIndustry',
  regionIndustry: 'regionIndustry',
  offers: 'offers',
};

const TAB_TO_SLUG: Record<NavTab, string> = {
  home: 'home',
  jobs: 'jobs',
  tracker: 'tracker',
  compare: 'compare',
  employers: 'employers',
  regionIndustry: 'region-industry',
  offers: 'offers',
};

export function parseHashRoute(hashStr = window.location.hash): ParsedRouteState {
  const cleaned = hashStr.replace(/^#\/?/, '');
  const qIdx = cleaned.indexOf('?');
  const slug = (qIdx >= 0 ? cleaned.slice(0, qIdx) : cleaned).trim();
  const qs = qIdx >= 0 ? cleaned.slice(qIdx + 1) : '';
  const params = new URLSearchParams(qs);

  const mapped = SLUG_TO_TAB[slug] || (VALID_TABS.has(slug as NavTab) ? (slug as NavTab) : 'home');
  const employerName = (params.get('employer') || '').trim();
  const empIdRaw = params.get('employerId');
  const employerId = empIdRaw && /^\d+$/.test(empIdRaw) ? Number(empIdRaw) : undefined;
  const offerRaw = params.get('offer');
  const offerId = offerRaw && /^\d+$/.test(offerRaw) ? Number(offerRaw) : null;

  return {
    tab: mapped,
    params,
    employerName,
    employerId,
    offerId,
  };
}

export function buildHashUrl(
  tab: NavTab,
  paramsObj: Record<string, string | number | boolean | undefined | null> = {}
): string {
  const slug = TAB_TO_SLUG[tab] || 'home';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(paramsObj)) {
    if (v !== undefined && v !== null && v !== '' && v !== false) {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  if (slug === 'home' && !qs) return '#/';
  return `#/${slug}${qs ? `?${qs}` : ''}`;
}

export function pushHashRoute(
  tab: NavTab,
  paramsObj: Record<string, string | number | boolean | undefined | null> = {},
  replace = false
) {
  const next = buildHashUrl(tab, paramsObj);
  if (window.location.hash === next) return;
  if (replace) {
    window.history.replaceState(null, '', next);
  } else {
    window.history.pushState(null, '', next);
  }
}

export function patchCurrentHashParams(
  patch: Record<string, string | number | boolean | undefined | null>,
  replace = true
) {
  const curr = parseHashRoute();
  const nextParams: Record<string, string> = {};
  curr.params.forEach((val, key) => {
    nextParams[key] = val;
  });
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === null || v === '' || v === false) {
      delete nextParams[k];
    } else {
      nextParams[k] = String(v);
    }
  }
  pushHashRoute(curr.tab, nextParams, replace);
}
