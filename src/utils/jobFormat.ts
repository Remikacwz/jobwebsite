/**
 * Smart parsers for compact job card previews & structured JobDetailDrawer views.
 * Keeps every list card strictly bounded in height while letting users inspect
 * full multi-hundred-role campus recruitment announcements cleanly in detail view.
 */

export interface ParsedRoleSummary {
  /** Individual parsed roles when the announcement is a delimited list */
  roles: string[];
  /** Whether the original string is structured enough to render as role pills */
  isList: boolean;
  /** Short single-line / fallback summary text */
  fallbackText: string;
}

export function parseJobRoles(rawPositions: string, fallbackType = ''): ParsedRoleSummary {
  const cleaned = (rawPositions || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (!cleaned) {
    return {
      roles: [],
      isList: false,
      fallbackText: fallbackType || '详见官方校招公告',
    };
  }

  // Split by common CN/EN list delimiters while preserving parenthetical notes
  const parts = splitPreservingParens(cleaned, /[、，,;；\n|｜]+/)
    .map((s) => s.replace(/^[\d一二三四五六七八九十]+[.、)\s]+/, '').trim())
    .filter((s) => s.length >= 2 && !/^等$|^(详见|更多)/.test(s));

  const unique: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    const key = p.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(p);
  }

  // Treat as taggable list when >= 2 discrete role items and median item length is concise
  const shortCount = unique.filter((r) => r.length <= 24).length;
  const isList = unique.length >= 2 && shortCount / unique.length >= 0.6;

  return {
    roles: unique,
    isList,
    fallbackText: cleaned,
  };
}

export interface ParsedMajorEntry {
  role?: string;
  majors: string;
}

/**
 * Many mega-employer announcements store majors as:
 * "岗位A：专业1/专业2；岗位B：专业3/专业4"
 * Splitting these turns a 3,000-character wall into scannable structured rows.
 */
export function parseJobMajors(rawMajors: string): {
  entries: ParsedMajorEntry[];
  isStructured: boolean;
  tags: string[];
  plain: string;
} {
  const cleaned = (rawMajors || '').replace(/\r\n?/g, '\n').trim();
  if (!cleaned) {
    return { entries: [], isStructured: false, tags: [], plain: '' };
  }

  const semiParts = splitPreservingParens(cleaned, /[；;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const mapped: ParsedMajorEntry[] = [];
  let roleMappedCount = 0;
  for (const seg of semiParts) {
    const m = seg.match(/^([^：:]{2,36})[：:]\s*(.+)$/);
    if (m) {
      roleMappedCount += 1;
      mapped.push({ role: m[1].trim(), majors: m[2].trim() });
    } else {
      mapped.push({ majors: seg });
    }
  }

  if (mapped.length >= 2 && roleMappedCount >= 2) {
    return {
      entries: mapped,
      isStructured: true,
      tags: [],
      plain: cleaned,
    };
  }

  const tags = splitPreservingParens(cleaned, /[、，,;；/\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  const uniqueTags = Array.from(new Set(tags));

  return {
    entries: [],
    isStructured: false,
    tags: uniqueTags.length >= 2 && uniqueTags.every((t) => t.length <= 26) ? uniqueTags : [],
    plain: cleaned,
  };
}

export function parseJobCities(rawLocations: string): string[] {
  const cleaned = (rawLocations || '').trim();
  if (!cleaned) return [];
  const parts = cleaned
    .split(/[、，,;；/\s|｜]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  return Array.from(new Set(parts));
}

export function formatCompactCities(rawLocations: string, maxShow = 3): {
  display: string;
  totalCount: number;
  all: string[];
} {
  const all = parseJobCities(rawLocations);
  if (all.length === 0) {
    return { display: rawLocations || '', totalCount: 0, all: [] };
  }
  if (all.length <= maxShow) {
    return { display: all.join(' · '), totalCount: all.length, all };
  }
  return {
    display: `${all.slice(0, maxShow).join(' · ')} 等${all.length}城`,
    totalCount: all.length,
    all,
  };
}

export function formatCompactMajorLine(rawMajors: string): string {
  const cleaned = (rawMajors || '').trim();
  if (!cleaned) return '';
  const parsed = parseJobMajors(cleaned);
  if (parsed.isStructured) {
    // Extract distinct major keywords across role-mapped clauses
    const majorSet = new Set<string>();
    for (const e of parsed.entries) {
      for (const tok of e.majors.split(/[/、，,]+/)) {
        const t = tok.trim();
        if (t.length >= 2) majorSet.add(t);
        if (majorSet.size >= 5) break;
      }
      if (majorSet.size >= 5) break;
    }
    const list = Array.from(majorSet);
    if (list.length > 0) {
      return `${list.slice(0, 4).join('、')}${parsed.entries.length > 2 ? ' 等多类专业' : ''}`;
    }
  }
  if (parsed.tags.length > 4) {
    return `${parsed.tags.slice(0, 4).join('、')} 等${parsed.tags.length}类`;
  }
  return cleaned.length > 46 ? `${cleaned.slice(0, 46)}…` : cleaned;
}

/**
 * Normalize raw pay_badge strings into unified, publication-grade salary labels:
 *  - "往届硕中位 24.9万 · 6条Offer" -> { value: "24.9万", label: "硕士年薪中位", hasAnnualUnit: true }
 *  - "往届Offer中位 22万 · 3条"     -> { value: "22万",   label: "往届年薪中位", hasAnnualUnit: true }
 *  - "重点岗薪 · 硕 25-45万"        -> { value: "25–45万", label: "硕士参考年薪", hasAnnualUnit: true }
 *  - "重点岗薪 · 本 18-30万"        -> { value: "18–30万", label: "本科参考年薪", hasAnnualUnit: true }
 *  - "公开行情 7-16万"              -> { value: "7–16万",  label: "校招参考年薪", hasAnnualUnit: true }
 */
export function formatHeroPayBadge(rawBadge: string): {
  label: string;
  value: string;
  hasAnnualUnit: boolean;
} {
  const cleaned = (rawBadge || '')
    .replace(/\s*[·•]\s*\d+\s*条\s*(?:Offer|实证)?/gi, '')
    .trim();

  const numMatch = cleaned.match(/([\d.]+(?:\s*[-–~]\s*[\d.]+)?万)/);
  if (!numMatch) {
    return {
      label: '校招参考年薪',
      value: cleaned || '查看档案',
      hasAnnualUnit: false,
    };
  }

  const value = numMatch[1].replace(/\s*[-~]\s*/g, '–');
  const prefix = cleaned.slice(0, numMatch.index || 0).trim();

  let label = '校招参考年薪';
  if (/硕中位/.test(prefix)) {
    label = '硕士年薪中位';
  } else if (/中位/.test(prefix)) {
    label = '往届年薪中位';
  } else if (/重点岗薪.*硕|硕\s*$/.test(prefix)) {
    label = '硕士参考年薪';
  } else if (/重点岗薪.*本|本\s*$/.test(prefix)) {
    label = '本科参考年薪';
  } else {
    label = '校招参考年薪';
  }

  return {
    label,
    value,
    hasAnnualUnit: true,
  };
}

function splitPreservingParens(text: string, sepRe: RegExp): string[] {
  const out: string[] = [];
  let buf = '';
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(' || ch === '（' || ch === '[' || ch === '【') {
      depth += 1;
      buf += ch;
    } else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if (depth === 0 && sepRe.test(ch)) {
      if (buf.trim()) out.push(buf.trim());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}
