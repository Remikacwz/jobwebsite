export interface PayStats {
  count: number;
  min: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  max: number | null;
  avg: number | null;
}

export interface OverviewResponse {
  kpis: {
    total_companies: number;
    companies_with_site: number;
    flagship_employers: number;
    flagship_tracks: number;
    real_offers: number;
    priced_offers: number;
    benchmarks: number;
    industries: number;
    overall_median_wan: number | null;
    jobs_2027_total: number;
    jobs_2027_latest: number;
    jobs_2027_urgent: number;
    jobs_2027_expired?: number;
    jobs_2027_soe: number;
    jobs_2027_intern: number;
    jobs_2027_with_pay: number;
    jobs_2027_latest_date: string;
  };
  major_salary_chart: Array<{
    major_group: string;
    offer_count: number;
    median: number | null;
    p25: number | null;
    p75: number | null;
    ug_median: number | null;
    ms_median: number | null;
  }>;
  featured_employers: string[];
  logo_map?: Record<string, string>;
  featured_combos: Array<{
    region: string;
    industry: string;
    label: string;
    mode: 'table' | 'chain';
  }>;
}

export interface EmployerSuggestItem {
  name: string;
  canonical_name: string;
  master_id?: number;
  ownership: string;
  industry: string;
  hq_city: string;
  official_site: string;
  parent_company?: string;
  parent_official_site?: string;
  logo_url?: string;
  logo_domain?: string;
  has_seed_positions: boolean;
  track_count: number;
  offer_count: number;
  benchmark_count: number;
  pay_range?: string;
}

export interface EnrichedEmployerItem {
  company: string;
  aliases: string[];
  ownership: string;
  industry: string;
  hq_city: string;
  cities: string[];
  official_site: string;
  logo_url?: string;
  logo_domain?: string;
  master_id: number | null;
  pay_structure: string;
  benefits: string[];
  campus_note: string;
  source_label: string;
  verified_year: string;
  pay_range: string;
  min_wan: number | null;
  max_wan: number | null;
  mid_wan: number;
  benchmark_count: number;
  degrees: string[];
}

export interface EnrichedEmployersResponse {
  total: number;
  total_all: number;
  priced_total: number;
  page: number;
  page_size: number;
  total_pages: number;
  facets: {
    industries: FacetItem[];
    ownerships: FacetItem[];
  };
  items: EnrichedEmployerItem[];
}

export interface FlagshipEmployerItem {
  company: string;
  aliases: string[];
  ownership: string;
  industry: string;
  hq_city: string;
  campus_note: string;
  official_site: string;
  logo_url?: string;
  logo_domain?: string;
  master_id: number | null;
  offer_count: number;
  benchmark_count: number;
  ug_range: string;
  ms_range: string;
  phd_range: string;
  bases: string[];
  track_count: number;
}

export interface FacetItem {
  value: string;
  count: number;
}

export interface EmployersCatalogResponse {
  total_master: number;
  total_with_site: number;
  total_flagship: number;
  total_position_tracks: number;
  flagship_industries: FacetItem[];
  flagship_ownerships: FacetItem[];
  flagship: FlagshipEmployerItem[];
  directory_facets: {
    ownerships: FacetItem[];
    industries: FacetItem[];
    sources: FacetItem[];
    cities: FacetItem[];
  };
}

export interface OfferRecord {
  chunk_id: number;
  school: string;
  school_tier: string;
  major_group: string;
  degree: string;
  city: string;
  company: string;
  canonical_company?: string;
  official_site?: string;
  parent_company?: string;
  parent_official_site?: string;
  logo_url?: string;
  logo_domain?: string;
  ownership?: string;
  is_soe?: boolean;
  role: string;
  cash_annual_wan: number | null;
  stated_total_wan: number | null;
  monthly_wan: number | null;
  months: number | null;
  bonus_wan: number | null;
  bonus_months?: number | null;
  allowance_wan: number | null;
  one_off_wan: number | null;
  stock_total_wan: number | null;
  stock_years?: number | null;
  pay_text: string;
  caliber: string;
  flags: string[];
  review_status: string;
  year: string;
  file_name?: string;
  snippet?: string;
  content: string;
  extracted_perks?: string[];
}

export interface JobPayHint {
  employer_name: string;
  master_id: number | null;
  has_flagship: boolean;
  track_count: number;
  offer_count: number;
  median_wan: number | null;
  pay_badge: string;
}

export interface Job2027Record {
  id: number;
  unique_key: string;
  company_name: string;
  matched_employer: string;
  matched_master_id: number | null;
  official_site?: string;
  parent_company?: string;
  parent_official_site?: string;
  logo_url?: string;
  logo_domain?: string;
  apply_channel?: string;
  apply_email?: string;
  has_flagship: boolean;
  ownership: string;
  finance_tag: string;
  positions: string;
  majors: string;
  degree_raw: string;
  degree_norm: string;
  job_type: string;
  batch_tags: string[];
  locations: string;
  cohort: string;
  publish_date: string;
  start_date: string;
  deadline_text: string;
  deadline_date: string;
  days_left?: number | null;
  is_expired?: boolean;
  source_url: string;
  apply_url: string;
  updated_date: string;
  record_status: string;
  link_audit: string;
  views: string[];
  is_latest: boolean;
  is_urgent: boolean;
  is_intern: boolean;
  pay_hint: JobPayHint | null;
}

export interface JobsFacetsResponse {
  total: number;
  latest_count: number;
  urgent_count: number;
  expired_count?: number;
  soe_count: number;
  intern_count: number;
  with_pay_hint: number;
  with_deadline: number;
  latest_publish_date: string;
  views: FacetItem[];
  cities: FacetItem[];
  degrees: FacetItem[];
  batches: FacetItem[];
  ownerships: FacetItem[];
  cohorts: FacetItem[];
}

export interface JobsCalendarDay {
  count: number;
  with_pay_count: number;
  items: Job2027Record[];
}

export interface JobsCalendarResponse {
  month: string;
  total_in_month: number;
  days: Record<string, JobsCalendarDay>;
}

export interface JobsSearchResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  slice_stats: {
    urgent_count: number;
    expired_count?: number;
    with_pay_count: number;
  };
  items: Job2027Record[];
}

export interface EmployerDetailResponse {
  profile: {
    name: string;
    canonical_name: string;
    short_name: string;
    master_id: number | null;
    ownership: string;
    ownership_bucket: string;
    industry: string;
    hq_city: string;
    official_site: string;
    parent_company?: string;
    parent_official_site?: string;
    logo_url?: string;
    logo_domain?: string;
    source: string;
    campus_note: string;
    pay_structure?: string;
    benefits?: string[];
    enrichment_source?: string;
    enrichment_year?: string;
    inherited_from?: string;
    siblings: string[];
    aliases: string[];
    parent_group: { id: number; name: string } | null;
  };
  summary: {
    seed_track_count: number;
    real_offer_count: number;
    benchmark_count: number;
    base_count: number;
    open_jobs_2027_count: number;
    overall_offer_stats: PayStats;
    offer_stats_by_degree: Record<string, PayStats>;
  };
  seed_positions: Array<{
    id: string;
    category: string;
    role: string;
    bases: string[];
    ug_pay: string;
    ms_pay: string;
    phd_pay: string;
    threshold: string;
    note: string;
  }>;
  by_base: Array<{
    base: string;
    track_count: number;
    offer_count: number;
    ug_range: string;
    ms_range: string;
    phd_range: string;
    categories: string[];
  }>;
  benchmarks: Array<{
    id: string;
    company: string;
    major_group: string;
    sub_majors: string[];
    role: string;
    degree: string;
    cities: string[];
    school_tiers: string[];
    low_wan: number;
    high_wan: number;
    pay_range: string;
    year: string;
    source_label: string;
    note: string;
    source_url: string;
  }>;
  peer_reference?: {
    scope_label: string;
    ug_stats: PayStats | null;
    ms_stats: PayStats | null;
  } | null;
  real_offers: OfferRecord[];
  group_units: Array<{
    id: number;
    name: string;
    canonical_name: string;
    hq_city: string;
    industry: string;
    official_site: string;
    offer_count: number;
  }>;
  open_jobs_2027: Job2027Record[];
}

export interface DirectoryResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  items: Array<{
    id: number;
    name: string;
    canonical_name: string;
    short_name: string;
    ownership: string;
    industry: string;
    hq_city: string;
    official_site: string;
    parent_company?: string;
    parent_official_site?: string;
    logo_url?: string;
    logo_domain?: string;
    source: string;
    has_seed_positions: boolean;
    track_count: number;
    offer_count: number;
    benchmark_count: number;
  }>;
}

export interface RegionIndustryCatalogResponse {
  regions: Array<{ id: string; label: string; type: 'all' | 'city' | 'cluster' }>;
  province_groups?: Array<{ group: string; provinces: string[] }>;
  industries: Array<{
    id: string;
    label: string;
    primary_major: string;
    major_groups: string[];
    chain_segment_count: number;
    benchmark_count: number;
  }>;
  city_to_cluster: Record<string, string>;
  cluster_to_cities: Record<string, string[]>;
}

export interface RegionIndustrySalaryResponse {
  region: string;
  industry: { id: string; label: string; primary_major: string };
  parent_cluster: string | null;
  drilldown_cities: string[];
  counts: {
    total: number;
    soe: number;
    private: number;
    with_real_offers: number;
  };
  degree_summary: Record<string, PayStats>;
  rows: Array<{
    company: string;
    canonical_name: string;
    ownership: string;
    is_soe: boolean;
    official_site: string;
    parent_company?: string;
    parent_official_site?: string;
    logo_url?: string;
    logo_domain?: string;
    hq_city: string;
    has_seed_positions: boolean;
    cities: string[];
    roles: string[];
    sources: string[];
    offer_count: number;
    benchmark_count: number;
    ug_range: string;
    ug_median: number | null;
    ms_range: string;
    ms_median: number | null;
    phd_range: string;
    phd_median: number | null;
    voc_range: string;
    voc_median: number | null;
    overall_median: number | null;
    overall_min: number | null;
    overall_max: number | null;
  }>;
}

export interface RegionIndustryChainResponse {
  region: string;
  industry: { id: string; label: string };
  source: string;
  note: string;
  parent_cluster: string | null;
  drilldown_cities: string[];
  total_companies: number;
  priced_companies: number;
  categories: Array<{
    name: string;
    count: number;
    companies: Array<{
      name: string;
      ownership: string;
      is_soe: boolean;
      pay_badge: string;
      offer_count: number;
      has_seed_positions: boolean;
      official_site: string;
      parent_company?: string;
      parent_official_site?: string;
      logo_url?: string;
      logo_domain?: string;
    }>;
  }>;
}

export interface OfferFacetsResponse {
  total: number;
  priced_total: number;
  school_tiers: FacetItem[];
  major_groups: FacetItem[];
  degrees: FacetItem[];
  cities: FacetItem[];
  years: FacetItem[];
}

export interface OfferSearchResponse {
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  stats: {
    pay: PayStats;
    soe_count: number;
    private_count: number;
    histogram: Array<{ label: string; count: number }>;
    degrees: Array<{ name: string; count: number }>;
    top_companies: Array<{ name: string; count: number }>;
    top_cities: Array<{ name: string; count: number }>;
  };
  items: OfferRecord[];
}

export interface OfferDetailResponse {
  offer: OfferRecord;
  similar: OfferRecord[];
  employer_reference?: {
    matched_name: string;
    official_site: string;
    pay_structure: string;
    benefits: string[];
    campus_note: string;
    ug_range: string;
    ms_range: string;
    phd_range: string;
    source_label: string;
    verified_year: string;
  } | null;
  peer_reference?: {
    scope_label: string;
    stats: PayStats;
  } | null;
}

export type ApplicationStage =
  | 'wishlist'
  | 'applied'
  | 'written'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'archived';

export type ApplicationPriority = 'reach' | 'target' | 'safe';

export interface UserProfile {
  configured: boolean;
  school: string;
  school_tier: string;
  major_group: string;
  major_name: string;
  degree: string;
  cohort: string;
  target_cities: string[];
  preferred_ownership: string;
  target_roles: string;
  updated_at: string;
}

export interface TrackedApplication {
  id: number;
  job_unique_key: string;
  company_name: string;
  matched_employer: string;
  matched_master_id: number | null;
  official_site?: string;
  parent_company?: string;
  parent_official_site?: string;
  logo_url?: string;
  logo_domain?: string;
  ownership: string;
  position: string;
  city: string;
  batch: string;
  cohort: string;
  stage: ApplicationStage;
  priority: ApplicationPriority;
  apply_url: string;
  source_url: string;
  referral_code: string;
  applied_date: string;
  deadline_date: string;
  deadline_text: string;
  deadline_days: number | null;
  next_step_date: string;
  next_step_note: string;
  next_step_days: number | null;
  interview_round: string;
  offer_pay_wan: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
  pay_hint: JobPayHint | null;
}

export interface CompareOfferItem {
  id: string;
  company_name: string;
  role: string;
  city: string;
  degree: '本科' | '硕士' | '博士' | '专科';
  ownership: string;
  monthly_k: number; // 千元/月, e.g. 24 = 2.4万/月
  months: number; // 年薪月数, e.g. 15
  extra_bonus_wan: number; // 额外年终/签字外现金奖金 (万/年)
  monthly_allowance_yuan: number; // 经常性现金补贴 (房补/餐补/交补, 元/月)
  housing_rate_pct: number; // 单边公积金比例 %, e.g. 12
  housing_base_ratio: number; // 公积金基数比例 0.3~1.0 (1.0=全额)
  welfare_monthly_yuan: number; // 包吃住/企业年金等隐性福利折现 (元/月)
  sign_on_wan: number; // 一次性签字费/安家费/人才补贴 (万)
  stock_total_wan: number; // 股票/期权总授予额 (万)
  stock_years: number; // 归属年数, 默认 4
  stock_discount_pct: number; // 股票保守折现率 %, 如 70%
  weekly_hours: number; // 实际每周工时, e.g. 42 (965), 50 (995), 58 (大小周), 66 (996)
  monthly_living_yuan: number; // 该城市估算租房+生活开支 (元/月)
  separate_bonus_tax?: boolean; // 年终奖单独计税优惠（默认 true）
  housing_rent_deduction?: boolean; // 旧版兼容字段（已由个人自定义 monthly_tax_deduction_yuan 取代）
  monthly_tax_deduction_yuan?: number; // 个人自定义个税专项附加扣除（元/月，如租房/房贷/赡养等，无则填 0）
  score_wlb: number; // 1-5
  score_growth: number; // 1-5
  score_stability: number; // 1-5
  score_city: number; // 1-5
  note: string;
  active?: boolean; // 是否勾选参与当前 2–4 个 Offer 横向 PK（未设置时默认前 4 个参与）
}

export type ComparePreset = 'balanced' | 'money' | 'wlb' | 'growth';

export interface CompareStateResponse {
  preset: ComparePreset;
  offers: CompareOfferItem[];
  updated_at: string;
}

export interface TrackerListResponse {
  total: number;
  active_count: number;
  submitted_total: number;
  stage_counts: Record<ApplicationStage, number>;
  priority_counts: Record<ApplicationPriority, number>;
  urgent_deadlines_7d: number;
  upcoming_steps_7d: number;
  items: TrackedApplication[];
}

export interface ApplicationInput {
  job_unique_key?: string;
  company_name: string;
  matched_employer?: string;
  matched_master_id?: number | null;
  ownership?: string;
  position?: string;
  city?: string;
  batch?: string;
  cohort?: string;
  stage?: ApplicationStage;
  priority?: ApplicationPriority;
  apply_url?: string;
  source_url?: string;
  referral_code?: string;
  applied_date?: string;
  deadline_date?: string;
  deadline_text?: string;
  next_step_date?: string;
  next_step_note?: string;
  interview_round?: string;
  offer_pay_wan?: number | null;
  notes?: string;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  overview: () => fetchJson<OverviewResponse>('/api/overview'),
  resolveLogo: (params: {
    name: string;
    matched?: string;
    site?: string;
    parent?: string;
    parent_site?: string;
    apply_url?: string;
    source_url?: string;
  }) => fetchJson<{ logo_url: string; logo_domain: string }>(`/api/logos/resolve${buildQuery(params)}`),
  employersCatalog: () => fetchJson<EmployersCatalogResponse>('/api/employers/catalog'),
  employersSuggest: (q: string, limit = 10) =>
    fetchJson<{ items: EmployerSuggestItem[] }>(`/api/employers/suggest${buildQuery({ q, limit })}`),
  employerDetail: (params: { name?: string; id?: number }) =>
    fetchJson<EmployerDetailResponse>(`/api/employers/detail${buildQuery(params)}`),
  companyDirectory: (params: {
    q?: string;
    ownership?: string;
    industry?: string;
    source?: string;
    city?: string;
    has_site?: boolean;
    page?: number;
    page_size?: number;
  }) => fetchJson<DirectoryResponse>(`/api/employers/directory${buildQuery(params)}`),
  enrichedEmployers: (params: {
    q?: string;
    industry?: string;
    ownership?: string;
    city?: string;
    only_priced?: boolean;
    sort?: string;
    page?: number;
    page_size?: number;
  }) => fetchJson<EnrichedEmployersResponse>(`/api/employers/enriched${buildQuery(params)}`),
  regionIndustryCatalog: () =>
    fetchJson<RegionIndustryCatalogResponse>('/api/region-industry/catalog'),
  regionIndustrySalary: (params: {
    region: string;
    industry: string;
    degree?: string;
    ownership?: string;
    sort?: string;
  }) => fetchJson<RegionIndustrySalaryResponse>(`/api/region-industry/salary${buildQuery(params)}`),
  regionIndustryChain: (params: { region: string; industry: string }) =>
    fetchJson<RegionIndustryChainResponse>(`/api/region-industry/chain${buildQuery(params)}`),
  offerFacets: () => fetchJson<OfferFacetsResponse>('/api/offers/facets'),
  offersSearch: (params: {
    q?: string;
    school_tier?: string;
    major_group?: string;
    degree?: string;
    city?: string;
    ownership?: string;
    year?: string;
    min_pay?: string | number;
    max_pay?: string | number;
    priced_only?: boolean;
    sort?: string;
    page?: number;
    page_size?: number;
  }) => fetchJson<OfferSearchResponse>(`/api/offers/search${buildQuery(params)}`),
  offerDetail: (chunkId: number) => fetchJson<OfferDetailResponse>(`/api/offers/${chunkId}`),
  jobsFacets: () => fetchJson<JobsFacetsResponse>('/api/jobs/facets'),
  jobsCalendar: (month: string) =>
    fetchJson<JobsCalendarResponse>(`/api/jobs/calendar${buildQuery({ month })}`),
  jobsSearch: (params: {
    view?: string;
    q?: string;
    city?: string;
    degree?: string;
    batch?: string;
    cohort?: string;
    ownership?: string;
    has_deadline?: boolean;
    has_pay?: boolean;
    hide_expired?: boolean;
    keys?: string;
    sort?: string;
    page?: number;
    page_size?: number;
  }) => fetchJson<JobsSearchResponse>(`/api/jobs/search${buildQuery(params)}`),
  getProfile: () => fetchJson<UserProfile>('/api/tracker/profile'),
  saveProfile: (profile: Partial<UserProfile>) =>
    fetchJson<UserProfile>('/api/tracker/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    }),
  listApplications: () => fetchJson<TrackerListResponse>('/api/tracker/applications'),
  createApplication: (payload: ApplicationInput) =>
    fetchJson<TrackedApplication>('/api/tracker/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  updateApplication: (id: number, patch: Partial<ApplicationInput>) =>
    fetchJson<TrackedApplication>(`/api/tracker/applications/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
  deleteApplication: (id: number) =>
    fetchJson<{ deleted: boolean; id: number }>(`/api/tracker/applications/${id}`, {
      method: 'DELETE',
    }),
  importApplications: (items: ApplicationInput[]) =>
    fetchJson<{ imported: number } & TrackerListResponse>('/api/tracker/applications/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    }),
  getCompareState: () => fetchJson<CompareStateResponse>('/api/tracker/compare'),
  saveCompareState: (payload: { preset: ComparePreset; offers: CompareOfferItem[] }) =>
    fetchJson<CompareStateResponse>('/api/tracker/compare', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
};
