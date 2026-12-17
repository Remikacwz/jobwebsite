import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  companyById,
  companyByNorm,
  DATA_DIR,
  getParentInfo,
  normalizeCompanyName,
  safeJsonParse,
} from './db.mjs';
import { getPayHintForCompany } from './jobs.mjs';
import { resolveEntityLogo } from './logos.mjs';

const TRACKER_DB_PATH = path.join(DATA_DIR, 'user_tracker.db');
const trackerDb = new DatabaseSync(TRACKER_DB_PATH);

trackerDb.exec(`
  CREATE TABLE IF NOT EXISTS user_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    school TEXT DEFAULT '',
    school_tier TEXT DEFAULT '',
    major_group TEXT DEFAULT '',
    major_name TEXT DEFAULT '',
    degree TEXT DEFAULT '硕士',
    cohort TEXT DEFAULT '2027届',
    target_cities TEXT DEFAULT '[]',
    preferred_ownership TEXT DEFAULT '',
    target_roles TEXT DEFAULT '',
    updated_at TEXT DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_unique_key TEXT DEFAULT '',
    company_name TEXT NOT NULL,
    matched_employer TEXT DEFAULT '',
    matched_master_id INTEGER,
    ownership TEXT DEFAULT '',
    position TEXT DEFAULT '',
    city TEXT DEFAULT '',
    batch TEXT DEFAULT '',
    cohort TEXT DEFAULT '2027届',
    stage TEXT NOT NULL DEFAULT 'wishlist',
    priority TEXT NOT NULL DEFAULT 'target',
    apply_url TEXT DEFAULT '',
    source_url TEXT DEFAULT '',
    referral_code TEXT DEFAULT '',
    applied_date TEXT DEFAULT '',
    deadline_date TEXT DEFAULT '',
    deadline_text TEXT DEFAULT '',
    next_step_date TEXT DEFAULT '',
    next_step_note TEXT DEFAULT '',
    interview_round TEXT DEFAULT '',
    offer_pay_wan REAL,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_app_stage ON applications(stage);
  CREATE INDEX IF NOT EXISTS idx_app_job_key ON applications(job_unique_key);
  CREATE INDEX IF NOT EXISTS idx_app_deadline ON applications(deadline_date);

  CREATE TABLE IF NOT EXISTS offer_compare_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    preset TEXT DEFAULT 'balanced',
    offers_json TEXT DEFAULT '[]',
    updated_at TEXT DEFAULT ''
  );
`);

export const VALID_STAGES = new Set([
  'wishlist',
  'applied',
  'written',
  'interview',
  'offer',
  'rejected',
  'archived',
]);

export const VALID_PRIORITIES = new Set(['reach', 'target', 'safe']);

const STAGE_LABELS = {
  wishlist: '待投递',
  applied: '已网申',
  written: '笔试/测评',
  interview: '面试中',
  offer: '已拿 Offer',
  rejected: '流程结束',
  archived: '暂缓/放弃',
};

const PRIORITY_LABELS = {
  reach: '冲刺',
  target: '主投',
  safe: '保底',
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function nowIso() {
  return new Date().toISOString();
}

function daysUntil(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = dateStr.split('-').map(Number);
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

function enrichApplication(row) {
  const hint = getPayHintForCompany(row.matched_employer || row.company_name);
  const masterId = hint?.master_id ?? row.matched_master_id ?? null;
  const master =
    (masterId ? companyById.get(masterId) : null) ||
    companyByNorm.get(normalizeCompanyName(row.matched_employer || row.company_name)) ||
    null;
  const deadlineDays = daysUntil(row.deadline_date);
  const nextStepDays = daysUntil(row.next_step_date);
  const parentInfo = getParentInfo(master);
  const matchedEmployer = hint?.employer_name || row.matched_employer || '';
  const officialSite = master?.official_site || '';
  const logoInfo = resolveEntityLogo({
    name: row.company_name,
    matchedEmployer,
    officialSite,
    parentCompany: parentInfo.parent_company,
    parentOfficialSite: parentInfo.parent_official_site,
    applyUrl: row.apply_url || '',
    sourceUrl: row.source_url || '',
  });
  return {
    id: row.id,
    job_unique_key: row.job_unique_key || '',
    company_name: row.company_name,
    matched_employer: matchedEmployer,
    matched_master_id: masterId,
    official_site: officialSite,
    ...parentInfo,
    ...logoInfo,
    ownership: row.ownership || '',
    position: row.position || '',
    city: row.city || '',
    batch: row.batch || '',
    cohort: row.cohort || '2027届',
    stage: row.stage || 'wishlist',
    priority: row.priority || 'target',
    apply_url: row.apply_url || '',
    source_url: row.source_url || '',
    referral_code: row.referral_code || '',
    applied_date: row.applied_date || '',
    deadline_date: row.deadline_date || '',
    deadline_text: row.deadline_text || '',
    deadline_days: deadlineDays,
    next_step_date: row.next_step_date || '',
    next_step_note: row.next_step_note || '',
    next_step_days: nextStepDays,
    interview_round: row.interview_round || '',
    offer_pay_wan: row.offer_pay_wan != null ? Number(row.offer_pay_wan) : null,
    notes: row.notes || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
    pay_hint: hint,
  };
}

export function getUserProfile() {
  const row = trackerDb.prepare('SELECT * FROM user_profile WHERE id = 1').get();
  if (!row) {
    return {
      configured: false,
      school: '',
      school_tier: '',
      major_group: '',
      major_name: '',
      degree: '硕士',
      cohort: '2027届',
      target_cities: [],
      preferred_ownership: '',
      target_roles: '',
      updated_at: '',
    };
  }
  const cities = safeJsonParse(row.target_cities, []);
  const configured = Boolean(
    row.school ||
      row.school_tier ||
      row.major_group ||
      row.major_name ||
      cities.length ||
      row.target_roles
  );
  return {
    configured,
    school: row.school || '',
    school_tier: row.school_tier || '',
    major_group: row.major_group || '',
    major_name: row.major_name || '',
    degree: row.degree || '硕士',
    cohort: row.cohort || '2027届',
    target_cities: Array.isArray(cities) ? cities : [],
    preferred_ownership: row.preferred_ownership || '',
    target_roles: row.target_roles || '',
    updated_at: row.updated_at || '',
  };
}

export function saveUserProfile(payload = {}) {
  const cities = Array.isArray(payload.target_cities)
    ? payload.target_cities.map((c) => String(c).trim()).filter(Boolean).slice(0, 8)
    : [];
  const now = nowIso();
  trackerDb
    .prepare(
      `INSERT INTO user_profile (
        id, school, school_tier, major_group, major_name, degree, cohort,
        target_cities, preferred_ownership, target_roles, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        school = excluded.school,
        school_tier = excluded.school_tier,
        major_group = excluded.major_group,
        major_name = excluded.major_name,
        degree = excluded.degree,
        cohort = excluded.cohort,
        target_cities = excluded.target_cities,
        preferred_ownership = excluded.preferred_ownership,
        target_roles = excluded.target_roles,
        updated_at = excluded.updated_at`
    )
    .run(
      String(payload.school || '').trim().slice(0, 80),
      String(payload.school_tier || '').trim().slice(0, 20),
      String(payload.major_group || '').trim().slice(0, 40),
      String(payload.major_name || '').trim().slice(0, 60),
      String(payload.degree || '硕士').trim().slice(0, 20),
      String(payload.cohort || '2027届').trim().slice(0, 20),
      JSON.stringify(cities),
      String(payload.preferred_ownership || '').trim().slice(0, 30),
      String(payload.target_roles || '').trim().slice(0, 120),
      now
    );
  return getUserProfile();
}

export function listApplications() {
  const rows = trackerDb
    .prepare('SELECT * FROM applications ORDER BY updated_at DESC, id DESC')
    .all();
  const items = rows.map(enrichApplication);

  const stageCounts = {
    wishlist: 0,
    applied: 0,
    written: 0,
    interview: 0,
    offer: 0,
    rejected: 0,
    archived: 0,
  };
  const priorityCounts = { reach: 0, target: 0, safe: 0 };
  let urgentCount = 0;
  let upcomingScheduleCount = 0;

  for (const item of items) {
    if (stageCounts[item.stage] !== undefined) stageCounts[item.stage]++;
    if (priorityCounts[item.priority] !== undefined) priorityCounts[item.priority]++;
    if (
      item.stage === 'wishlist' &&
      item.deadline_days !== null &&
      item.deadline_days >= 0 &&
      item.deadline_days <= 7
    ) {
      urgentCount++;
    }
    if (
      !['rejected', 'archived'].includes(item.stage) &&
      item.next_step_days !== null &&
      item.next_step_days >= 0 &&
      item.next_step_days <= 7
    ) {
      upcomingScheduleCount++;
    }
  }

  const submittedTotal =
    stageCounts.applied +
    stageCounts.written +
    stageCounts.interview +
    stageCounts.offer +
    stageCounts.rejected;

  return {
    total: items.length,
    active_count:
      stageCounts.wishlist +
      stageCounts.applied +
      stageCounts.written +
      stageCounts.interview +
      stageCounts.offer,
    submitted_total: submittedTotal,
    stage_counts: stageCounts,
    priority_counts: priorityCounts,
    urgent_deadlines_7d: urgentCount,
    upcoming_steps_7d: upcomingScheduleCount,
    items,
  };
}

export function upsertApplication(payload = {}) {
  const companyName = String(payload.company_name || '').trim();
  if (!companyName) {
    throw new Error('请填写单位名称');
  }

  const jobKey = String(payload.job_unique_key || '').trim();
  const stage = VALID_STAGES.has(payload.stage) ? payload.stage : 'wishlist';
  const priority = VALID_PRIORITIES.has(payload.priority) ? payload.priority : 'target';
  const now = nowIso();

  // If job_unique_key already tracked, update stage/fields rather than duplicating
  if (jobKey) {
    const existing = trackerDb
      .prepare('SELECT * FROM applications WHERE job_unique_key = ?')
      .get(jobKey);
    if (existing) {
      return updateApplication(existing.id, {
        ...payload,
        stage: payload.stage || existing.stage,
      });
    }
  }

  const norm = normalizeCompanyName(companyName);
  const master = companyByNorm.get(norm);
  const hint = getPayHintForCompany(payload.matched_employer || companyName);

  const appliedDate =
    String(payload.applied_date || '').trim() ||
    (['applied', 'written', 'interview', 'offer'].includes(stage) ? todayIso() : '');

  const offerPay =
    payload.offer_pay_wan !== undefined && payload.offer_pay_wan !== null && payload.offer_pay_wan !== ''
      ? Number(payload.offer_pay_wan)
      : null;

  const res = trackerDb
    .prepare(
      `INSERT INTO applications (
        job_unique_key, company_name, matched_employer, matched_master_id,
        ownership, position, city, batch, cohort, stage, priority,
        apply_url, source_url, referral_code, applied_date,
        deadline_date, deadline_text, next_step_date, next_step_note,
        interview_round, offer_pay_wan, notes, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    )
    .run(
      jobKey,
      companyName.slice(0, 120),
      String(payload.matched_employer || hint?.employer_name || master?.short_name || '').trim().slice(0, 120),
      payload.matched_master_id ?? hint?.master_id ?? master?.id ?? null,
      String(payload.ownership || master?.ownership || '').trim().slice(0, 40),
      String(payload.position || '').trim().slice(0, 300),
      String(payload.city || '').trim().slice(0, 120),
      String(payload.batch || '').trim().slice(0, 80),
      String(payload.cohort || '2027届').trim().slice(0, 40),
      stage,
      priority,
      String(payload.apply_url || master?.official_site || '').trim().slice(0, 500),
      String(payload.source_url || '').trim().slice(0, 500),
      String(payload.referral_code || '').trim().slice(0, 120),
      appliedDate,
      String(payload.deadline_date || '').trim().slice(0, 20),
      String(payload.deadline_text || '').trim().slice(0, 60),
      String(payload.next_step_date || '').trim().slice(0, 20),
      String(payload.next_step_note || '').trim().slice(0, 200),
      String(payload.interview_round || '').trim().slice(0, 60),
      Number.isFinite(offerPay) ? offerPay : null,
      String(payload.notes || '').trim().slice(0, 2000),
      now,
      now
    );

  const created = trackerDb
    .prepare('SELECT * FROM applications WHERE id = ?')
    .get(Number(res.lastInsertRowid));
  return enrichApplication(created);
}

export function updateApplication(id, patch = {}) {
  const existing = trackerDb.prepare('SELECT * FROM applications WHERE id = ?').get(Number(id));
  if (!existing) return null;

  const nextStage =
    patch.stage !== undefined && VALID_STAGES.has(patch.stage) ? patch.stage : existing.stage;
  const nextPriority =
    patch.priority !== undefined && VALID_PRIORITIES.has(patch.priority)
      ? patch.priority
      : existing.priority;

  let appliedDate =
    patch.applied_date !== undefined ? String(patch.applied_date || '').trim() : existing.applied_date;
  if (!appliedDate && ['applied', 'written', 'interview', 'offer'].includes(nextStage)) {
    appliedDate = todayIso();
  }

  let offerPay = existing.offer_pay_wan;
  if (patch.offer_pay_wan !== undefined) {
    if (patch.offer_pay_wan === null || patch.offer_pay_wan === '') {
      offerPay = null;
    } else {
      const n = Number(patch.offer_pay_wan);
      offerPay = Number.isFinite(n) ? n : null;
    }
  }

  const pick = (field, maxLen = 300) =>
    patch[field] !== undefined ? String(patch[field] || '').trim().slice(0, maxLen) : existing[field];

  trackerDb
    .prepare(
      `UPDATE applications SET
        company_name = ?, ownership = ?, position = ?, city = ?, batch = ?, cohort = ?,
        stage = ?, priority = ?, apply_url = ?, source_url = ?, referral_code = ?,
        applied_date = ?, deadline_date = ?, deadline_text = ?,
        next_step_date = ?, next_step_note = ?, interview_round = ?,
        offer_pay_wan = ?, notes = ?, updated_at = ?
      WHERE id = ?`
    )
    .run(
      pick('company_name', 120) || existing.company_name,
      pick('ownership', 40),
      pick('position', 300),
      pick('city', 120),
      pick('batch', 80),
      pick('cohort', 40),
      nextStage,
      nextPriority,
      pick('apply_url', 500),
      pick('source_url', 500),
      pick('referral_code', 120),
      appliedDate,
      pick('deadline_date', 20),
      pick('deadline_text', 60),
      pick('next_step_date', 20),
      pick('next_step_note', 200),
      pick('interview_round', 60),
      offerPay,
      pick('notes', 2000),
      nowIso(),
      Number(id)
    );

  const updated = trackerDb.prepare('SELECT * FROM applications WHERE id = ?').get(Number(id));
  return enrichApplication(updated);
}

export function deleteApplication(id) {
  const res = trackerDb.prepare('DELETE FROM applications WHERE id = ?').run(Number(id));
  return res.changes > 0;
}

export function exportApplicationsCsv() {
  const { items } = listApplications();
  const headers = [
    '单位名称',
    '投递岗位',
    '当前进度',
    '优先级',
    '工作城市',
    '单位性质',
    '招聘批次',
    '届别',
    '投递日期',
    '截止日期',
    '下步日程日期',
    '下步日程/笔面试安排',
    '当前面试轮次',
    '内推码/内推人',
    '往届薪资参考',
    'Offer年薪(万)',
    '网申链接',
    '备注与复盘',
  ];

  const esc = (v) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };

  const lines = [headers.map(esc).join(',')];
  for (const it of items) {
    lines.push(
      [
        it.company_name,
        it.position,
        STAGE_LABELS[it.stage] || it.stage,
        PRIORITY_LABELS[it.priority] || it.priority,
        it.city,
        it.ownership,
        it.batch,
        it.cohort,
        it.applied_date,
        it.deadline_date || it.deadline_text,
        it.next_step_date,
        it.next_step_note,
        it.interview_round,
        it.referral_code,
        it.pay_hint?.pay_badge || '',
        it.offer_pay_wan ?? '',
        it.apply_url,
        it.notes,
      ]
        .map(esc)
        .join(',')
    );
  }
  // Prepend UTF-8 BOM for clean Excel opening on Windows & macOS
  return '\uFEFF' + lines.join('\r\n');
}

export function getCompareState() {
  const row = trackerDb.prepare('SELECT preset, offers_json, updated_at FROM offer_compare_state WHERE id = 1').get();
  if (!row) {
    return { preset: 'balanced', offers: [], updated_at: '' };
  }
  const offers = safeJsonParse(row.offers_json, []);
  return {
    preset: row.preset || 'balanced',
    offers: Array.isArray(offers) ? offers : [],
    updated_at: row.updated_at || '',
  };
}

export function saveCompareState(payload = {}) {
  const preset = ['money', 'wlb', 'growth', 'balanced'].includes(payload.preset)
    ? payload.preset
    : 'balanced';
  const offers = Array.isArray(payload.offers) ? payload.offers.slice(0, 16) : [];
  const now = nowIso();
  trackerDb
    .prepare(
      `INSERT INTO offer_compare_state (id, preset, offers_json, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         preset = excluded.preset,
         offers_json = excluded.offers_json,
         updated_at = excluded.updated_at`
    )
    .run(preset, JSON.stringify(offers), now);
  return getCompareState();
}

function icsEscape(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function addOneDayCompact(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function exportApplicationsIcs() {
  const { items } = listApplications();
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CareerAtlas//CampusRecruitmentCalendar//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:校招投递与笔面试提醒',
    'X-WR-TIMEZONE:Asia/Shanghai',
  ];

  for (const it of items) {
    if (it.stage === 'rejected' || it.stage === 'archived') continue;

    if (it.next_step_date && /^\d{4}-\d{2}-\d{2}$/.test(it.next_step_date)) {
      const start = it.next_step_date.replace(/-/g, '');
      const end = addOneDayCompact(it.next_step_date);
      const summary = `[笔面试] ${it.company_name} · ${it.next_step_note || it.interview_round || STAGE_LABELS[it.stage]}`;
      const desc = [
        it.position ? `岗位：${it.position}` : '',
        it.city ? `城市：${it.city}` : '',
        it.referral_code ? `内推：${it.referral_code}` : '',
        it.apply_url ? `链接：${it.apply_url}` : '',
        it.notes ? `备注：${it.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      lines.push(
        'BEGIN:VEVENT',
        `UID:step-${it.id}@career-atlas.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${icsEscape(summary)}`,
        `DESCRIPTION:${icsEscape(desc)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT12H',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsEscape(summary)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }

    if (it.stage === 'wishlist' && it.deadline_date && /^\d{4}-\d{2}-\d{2}$/.test(it.deadline_date)) {
      const start = it.deadline_date.replace(/-/g, '');
      const end = addOneDayCompact(it.deadline_date);
      const summary = `[网申截止DDL] ${it.company_name} · ${it.position || '校招'}`;
      const desc = [
        it.apply_url ? `网申直达：${it.apply_url}` : '',
        it.city ? `城市：${it.city}` : '',
        it.notes ? `备注：${it.notes}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      lines.push(
        'BEGIN:VEVENT',
        `UID:ddl-${it.id}@career-atlas.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${start}`,
        `DTEND;VALUE=DATE:${end}`,
        `SUMMARY:${icsEscape(summary)}`,
        `DESCRIPTION:${icsEscape(desc)}`,
        'BEGIN:VALARM',
        'TRIGGER:-P1D',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsEscape(summary)}`,
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
