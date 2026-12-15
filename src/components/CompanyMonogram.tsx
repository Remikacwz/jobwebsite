import { useEffect, useMemo, useState } from 'react';
import companyDomains from '../data/companyDomains.json';
import logoManifest from '../data/logoManifest.json';

export type MonogramTone = 'plum' | 'gold' | 'obsidian';
export type LogoSize = 'xs' | 'sm' | 'md' | 'lg';

const EXACT_MAP: Record<string, string> = {};
for (const [k, v] of Object.entries(companyDomains.exact || {})) {
  EXACT_MAP[k.trim().toLowerCase()] = v;
}

const PREFIX_LIST: Array<[string, string]> = (companyDomains.prefix || []) as Array<[string, string]>;
const BLOCKED_HOSTS = new Set<string>(companyDomains.blockedHosts || []);
const MANIFEST: Record<string, string> = logoManifest as Record<string, string>;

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

// Session-level caches so scrolling/tab switching never flickers or re-requests dead URLs
const verifiedRemoteCache = new Map<string, string>();
const exhaustedDomainCache = new Set<string>();

export function resolveCompanyTone(ownership?: string, industry?: string, name = ''): MonogramTone {
  const o = (ownership || '').toLowerCase();
  const ind = (industry || '').toLowerCase();
  const n = name.toLowerCase();

  if (
    ind.includes('银行') ||
    ind.includes('金融') ||
    ind.includes('证券') ||
    n.includes('银行') ||
    n.includes('证券') ||
    n.includes('基金')
  ) {
    return 'gold';
  }
  if (o.includes('央企') || o.includes('国企') || o.includes('事业') || o.includes('科研')) {
    return 'plum';
  }
  if (
    ind.includes('互联网') ||
    ind.includes('ai') ||
    ind.includes('软件') ||
    n.includes('腾讯') ||
    n.includes('字节') ||
    n.includes('阿里') ||
    n.includes('华为') ||
    n.includes('大疆')
  ) {
    return 'obsidian';
  }
  return 'plum';
}

function extractInitial(name: string): string {
  const cleaned = name
    .trim()
    .replace(/^(中国|国家|北京|上海|深圳|广东|浙江|江苏|福建|安徽|南京|杭州|成都|武汉)/, '')
    .trim();
  const source = cleaned.length > 0 ? cleaned : name.trim();
  if (!source) return '企';
  const ch = source[0];
  return /[a-zA-Z]/.test(ch) ? ch.toUpperCase() : ch;
}

function extractRootDomain(raw?: string, allowBlocked = false): string {
  if (!raw) return '';
  let s = raw.trim();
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
    return root;
  } catch {
    return '';
  }
}

export function resolveCompanyDomain({
  name,
  matchedEmployer,
  officialSite,
  applyUrl,
  sourceUrl,
}: {
  name: string;
  matchedEmployer?: string;
  officialSite?: string;
  applyUrl?: string;
  sourceUrl?: string;
}): string {
  const namesToCheck = [matchedEmployer, name]
    .filter((x): x is string => Boolean(x && x.trim()))
    .flatMap((raw) => {
      const t = raw.trim();
      const noParen = t.replace(/[(（].*?[)）]/g, '').trim();
      return noParen && noParen !== t ? [t, noParen] : [t];
    });

  // 1. Exact curated brand match
  for (const cand of namesToCheck) {
    const hit = EXACT_MAP[cand.toLowerCase()];
    if (hit) return hit;
  }

  // 2. Prefix / parent-group brand match (e.g. 华为技术有限公司 -> huawei.com, 中国电科27所 -> cetc.com.cn)
  for (const cand of namesToCheck) {
    for (const [prefix, domain] of PREFIX_LIST) {
      if (cand.includes(prefix)) {
        return domain;
      }
    }
  }

  // 3. Official corporate website from index.db (allow known brand sites even if in blocked social list)
  const fromOfficial = extractRootDomain(officialSite, true);
  if (fromOfficial && !['qq.com', 'weixin.qq.com', 'wjx.cn'].includes(fromOfficial)) {
    return fromOfficial;
  }

  // 4. Corporate apply_url / source_url (strictly excludes ATS / WeChat / survey platforms)
  const fromApply = extractRootDomain(applyUrl, false);
  if (fromApply) return fromApply;

  const fromSource = extractRootDomain(sourceUrl, false);
  if (fromSource) return fromSource;

  return '';
}

function buildCandidates(domain: string): string[] {
  if (!domain) return [];
  const localAsset = MANIFEST[domain];
  if (localAsset) {
    return [localAsset];
  }
  const cached = verifiedRemoteCache.get(domain);
  if (cached) {
    return [cached];
  }
  if (exhaustedDomainCache.has(domain)) {
    return [];
  }
  return [
    `https://favicon.im/${encodeURIComponent(domain)}?larger=true`,
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    `https://${domain}/favicon.ico`,
  ];
}

export interface CompanyLogoProps {
  name: string;
  matchedEmployer?: string;
  officialSite?: string;
  applyUrl?: string;
  sourceUrl?: string;
  ownership?: string;
  industry?: string;
  size?: LogoSize;
  variant?: 'light' | 'velvet';
}

export function CompanyLogo({
  name,
  matchedEmployer,
  officialSite,
  applyUrl,
  sourceUrl,
  ownership,
  industry,
  size = 'md',
  variant = 'light',
}: CompanyLogoProps) {
  const domain = useMemo(
    () =>
      resolveCompanyDomain({
        name,
        matchedEmployer,
        officialSite,
        applyUrl,
        sourceUrl,
      }),
    [name, matchedEmployer, officialSite, applyUrl, sourceUrl]
  );

  const candidates = useMemo(() => buildCandidates(domain), [domain]);
  const [candIdx, setCandIdx] = useState(0);
  const [imgReady, setImgReady] = useState(false);

  useEffect(() => {
    setCandIdx(0);
    setImgReady(false);
  }, [domain]);

  const tone = resolveCompanyTone(ownership, industry, matchedEmployer || name);
  const initial = extractInitial(matchedEmployer || name);
  const activeSrc = candIdx < candidates.length ? candidates[candIdx] : '';
  const isLocal = activeSrc.startsWith('/logos/');

  function advanceSource() {
    setImgReady(false);
    if (candIdx + 1 < candidates.length) {
      setCandIdx((i) => i + 1);
    } else {
      if (domain && !MANIFEST[domain]) {
        exhaustedDomainCache.add(domain);
      }
      setCandIdx(candidates.length);
    }
  }

  return (
    <span
      className={`company-monogram monogram-${size} ${
        imgReady ? `company-logo-frame variant-${variant}` : `monogram-${tone}`
      }`}
      aria-hidden="true"
    >
      {!imgReady && <span className="monogram-letter">{initial}</span>}
      {activeSrc && (
        <img
          key={activeSrc}
          src={activeSrc}
          alt=""
          className={`company-logo-img ${imgReady ? 'is-loaded' : ''}`}
          loading={isLocal ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const img = e.currentTarget;
            // Reject Google S2's 16x16 generic grey globe placeholder or broken 0x0 responses
            if (
              img.naturalWidth < 16 ||
              img.naturalHeight < 16 ||
              (activeSrc.includes('google.com/s2/favicons') &&
                img.naturalWidth <= 16 &&
                img.naturalHeight <= 16)
            ) {
              advanceSource();
              return;
            }
            if (domain && !isLocal) {
              verifiedRemoteCache.set(domain, activeSrc);
            }
            setImgReady(true);
          }}
          onError={advanceSource}
        />
      )}
    </span>
  );
}

// Backwards-compatible export so existing references automatically render real company logos
export const CompanyMonogram = CompanyLogo;
