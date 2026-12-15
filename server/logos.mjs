import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from './db.mjs';

const SRC_DATA_DIR = path.join(ROOT_DIR, 'src', 'data');

function readDataJson(filename, fallback) {
  const full = path.join(SRC_DATA_DIR, filename);
  if (!fs.existsSync(full)) return fallback;
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

const companyDomains = readDataJson('companyDomains.json', { exact: {}, prefix: [], blockedHosts: [] });
const logoManifest = readDataJson('logoManifest.json', {});
const atsLogoManifest = readDataJson('atsLogoManifest.json', { byBeisen: {}, byCompany: {} });

const EXACT_MAP = Object.create(null);
for (const [k, v] of Object.entries(companyDomains.exact || {})) {
  EXACT_MAP[k.trim().toLowerCase()] = v;
}

const PREFIX_LIST = (companyDomains.prefix || []).map(([prefix, domain]) => [
  prefix,
  String(prefix).toLowerCase(),
  domain,
]);

const BLOCKED_HOSTS = new Set(companyDomains.blockedHosts || []);
const ATS_BY_BEISEN = atsLogoManifest.byBeisen || {};
const ATS_BY_COMPANY = atsLogoManifest.byCompany || {};

const MULTI_TLDS = new Set([
  'com.cn',
  'org.cn',
  'gov.cn',
  'net.cn',
  'ac.cn',
  'edu.cn',
  'co.jp',
  'co.uk',
  'com.hk',
  'com.tw',
]);

const SKIP_BEISEN_SUBS = new Set(['www', 'm', 'campus', 'app', 'portal-oss', 'stcms', 'jobs', 'hr']);

function expandNameVariants(raw) {
  if (!raw || !String(raw).trim()) return [];
  const t = String(raw).trim();
  const out = new Set([t]);
  const noParen = t.replace(/[(（].*?[)）]/g, '').trim();
  if (noParen) out.add(noParen);
  const parenRegex = /[(（]([^)）]+)[)）]/g;
  let m;
  while ((m = parenRegex.exec(t))) {
    for (const part of m[1].split(/[\/|｜、,，]/)) {
      const p = part.trim();
      if (p.length >= 2 && p.length <= 24) out.add(p);
    }
  }
  return Array.from(out);
}

function cleanAtsKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/[(（].*?[)）]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function extractRootDomain(raw, allowBlocked = false) {
  if (!raw) return '';
  let s = String(raw).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    if (!s.includes('.') || /\s/.test(s)) return '';
    s = `https://${s}`;
  }
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return '';
    const parts = host.split('.');
    const last2 = parts.slice(-2).join('.');
    const root = MULTI_TLDS.has(last2) && parts.length >= 3 ? parts.slice(-3).join('.') : last2;
    if (!allowBlocked && (BLOCKED_HOSTS.has(host) || BLOCKED_HOSTS.has(root))) {
      return '';
    }
    if (!allowBlocked && (root.endsWith('.edu.cn') || root.endsWith('.gov.cn'))) {
      return '';
    }
    return root;
  } catch {
    return '';
  }
}

function extractBeisenSubdomain(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!/^https?:\/\//i.test(s)) return '';
  try {
    const host = new URL(s).hostname.toLowerCase();
    if (!host.endsWith('.zhiye.com')) return '';
    const sub = host.slice(0, -'.zhiye.com'.length);
    if (!sub || sub.includes('.') || SKIP_BEISEN_SUBS.has(sub)) return '';
    return sub;
  } catch {
    return '';
  }
}

function matchExactDomain(variants) {
  for (const cand of variants) {
    const hit = EXACT_MAP[cand.toLowerCase()];
    if (hit) return hit;
  }
  return '';
}

function matchPrefixDomain(variants) {
  for (const cand of variants) {
    const candLower = cand.toLowerCase();
    for (const [, prefixLower, domain] of PREFIX_LIST) {
      if (candLower.includes(prefixLower)) {
        return domain;
      }
    }
  }
  return '';
}

/**
 * Strict Native-First, Parent-Fallback logo resolution on the server.
 * Returns { logo_url, logo_domain } where logo_url is a verified local `/logos/*` asset if available.
 */
export function resolveEntityLogo({
  name = '',
  matchedEmployer = '',
  officialSite = '',
  parentCompany = '',
  parentOfficialSite = '',
  applyUrl = '',
  sourceUrl = '',
} = {}) {
  const primaryVariants = expandNameVariants(name);
  const matchedVariants =
    matchedEmployer && String(matchedEmployer).trim() !== String(name).trim()
      ? expandNameVariants(matchedEmployer)
      : [];
  const parentVariants = expandNameVariants(parentCompany);

  const exactPrimary = matchExactDomain(primaryVariants);
  const officialDomain = (() => {
    const d = extractRootDomain(officialSite, true);
    return d && !['qq.com', 'weixin.qq.com', 'wjx.cn'].includes(d) ? d : '';
  })();
  const applyDomain = extractRootDomain(applyUrl, false);
  const sourceDomain = extractRootDomain(sourceUrl, false);
  const exactMatched = matchExactDomain(matchedVariants);

  // --- TIER 1: Enterprise's OWN Native Cached Logo ---
  if (exactPrimary && logoManifest[exactPrimary]) {
    return { logo_url: logoManifest[exactPrimary], logo_domain: exactPrimary };
  }
  if (officialDomain && logoManifest[officialDomain]) {
    return { logo_url: logoManifest[officialDomain], logo_domain: officialDomain };
  }
  if (applyDomain && logoManifest[applyDomain]) {
    return { logo_url: logoManifest[applyDomain], logo_domain: applyDomain };
  }
  if (sourceDomain && logoManifest[sourceDomain]) {
    return { logo_url: logoManifest[sourceDomain], logo_domain: sourceDomain };
  }

  const beisenSub = extractBeisenSubdomain(applyUrl) || extractBeisenSubdomain(sourceUrl);
  if (beisenSub && ATS_BY_BEISEN[beisenSub]) {
    return { logo_url: ATS_BY_BEISEN[beisenSub], logo_domain: '' };
  }

  for (const v of primaryVariants) {
    const atsHit = ATS_BY_COMPANY[cleanAtsKey(v)];
    if (atsHit) {
      return { logo_url: atsHit, logo_domain: '' };
    }
  }

  if (exactMatched && logoManifest[exactMatched]) {
    return { logo_url: logoManifest[exactMatched], logo_domain: exactMatched };
  }

  // --- TIER 2: Parent Company Fallback (ONLY when enterprise has no native cached logo) ---
  const prefixPrimary = matchPrefixDomain(primaryVariants);
  if (prefixPrimary && logoManifest[prefixPrimary]) {
    return { logo_url: logoManifest[prefixPrimary], logo_domain: prefixPrimary };
  }
  const prefixMatched = matchPrefixDomain(matchedVariants);
  if (prefixMatched && logoManifest[prefixMatched]) {
    return { logo_url: logoManifest[prefixMatched], logo_domain: prefixMatched };
  }

  const parentSiteDomain = (() => {
    const d = extractRootDomain(parentOfficialSite, true);
    return d && !['qq.com', 'weixin.qq.com', 'wjx.cn'].includes(d) ? d : '';
  })();
  if (parentSiteDomain && logoManifest[parentSiteDomain]) {
    return { logo_url: logoManifest[parentSiteDomain], logo_domain: parentSiteDomain };
  }

  const parentExact = matchExactDomain(parentVariants);
  if (parentExact && logoManifest[parentExact]) {
    return { logo_url: logoManifest[parentExact], logo_domain: parentExact };
  }
  const parentPrefix = matchPrefixDomain(parentVariants);
  if (parentPrefix && logoManifest[parentPrefix]) {
    return { logo_url: logoManifest[parentPrefix], logo_domain: parentPrefix };
  }

  // --- TIER 3: Uncached domain hint (native first, then parent) ---
  const remoteDomain =
    exactPrimary ||
    officialDomain ||
    applyDomain ||
    sourceDomain ||
    exactMatched ||
    prefixPrimary ||
    prefixMatched ||
    parentSiteDomain ||
    parentExact ||
    parentPrefix ||
    '';

  return { logo_url: '', logo_domain: remoteDomain };
}

export function resolveLogoMapForNames(names) {
  const out = {};
  for (const name of names) {
    if (!name) continue;
    const { logo_url } = resolveEntityLogo({ name });
    if (logo_url) out[name] = logo_url;
  }
  return out;
}
