import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';

export type MonogramTone = 'plum' | 'gold' | 'obsidian';
export type LogoSize = 'xs' | 'sm' | 'md' | 'lg';

// Session-level caches so scrolling/tab switching never flickers or re-requests dead URLs
const verifiedRemoteCache = new Map<string, string>();
const exhaustedDomainCache = new Set<string>();
const loadedSrcCache = new Set<string>();
const resolvedApiCache = new Map<string, { logo_url: string; logo_domain: string }>();
const inflightResolve = new Map<string, Promise<{ logo_url: string; logo_domain: string }>>();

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

function buildCandidates(logoUrl: string, logoDomain: string): string[] {
  if (logoUrl) {
    return [logoUrl, `${logoUrl}?retry=1`];
  }
  if (!logoDomain) return [];
  const cached = verifiedRemoteCache.get(logoDomain);
  if (cached) return [cached];
  if (exhaustedDomainCache.has(logoDomain)) return [];
  return [
    `https://favicon.im/${encodeURIComponent(logoDomain)}?larger=true`,
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(logoDomain)}&sz=128`,
    `https://${logoDomain}/favicon.ico`,
  ];
}

function resolveViaApiOnce(
  lookupKey: string,
  params: {
    name: string;
    matched?: string;
    site?: string;
    parent?: string;
    parent_site?: string;
    apply_url?: string;
    source_url?: string;
  }
): Promise<{ logo_url: string; logo_domain: string }> {
  const cached = resolvedApiCache.get(lookupKey);
  if (cached) return Promise.resolve(cached);
  const existing = inflightResolve.get(lookupKey);
  if (existing) return existing;
  const p = api
    .resolveLogo(params)
    .then((res) => {
      const normalized = { logo_url: res.logo_url || '', logo_domain: res.logo_domain || '' };
      resolvedApiCache.set(lookupKey, normalized);
      return normalized;
    })
    .catch(() => ({ logo_url: '', logo_domain: '' }))
    .finally(() => {
      inflightResolve.delete(lookupKey);
    });
  inflightResolve.set(lookupKey, p);
  return p;
}

export interface CompanyLogoProps {
  name: string;
  logoUrl?: string;
  logoDomain?: string;
  matchedEmployer?: string;
  officialSite?: string;
  parentCompany?: string;
  parentOfficialSite?: string;
  applyUrl?: string;
  sourceUrl?: string;
  ownership?: string;
  industry?: string;
  size?: LogoSize;
  variant?: 'light' | 'velvet';
}

export function CompanyLogo({
  name,
  logoUrl,
  logoDomain,
  matchedEmployer,
  officialSite,
  parentCompany,
  parentOfficialSite,
  applyUrl,
  sourceUrl,
  ownership,
  industry,
  size = 'md',
  variant = 'light',
}: CompanyLogoProps) {
  // Server already resolved when logoUrl or logoDomain was explicitly passed (even as empty string '')
  const serverProvided = logoUrl !== undefined || logoDomain !== undefined;
  const lookupKey = serverProvided
    ? ''
    : `${name.trim()}|${matchedEmployer || ''}|${officialSite || ''}|${parentCompany || ''}|${parentOfficialSite || ''}`;

  const [asyncRes, setAsyncRes] = useState<{
    key: string;
    logo_url: string;
    logo_domain: string;
  } | null>(() => {
    if (!lookupKey) return null;
    const hit = resolvedApiCache.get(lookupKey);
    return hit ? { key: lookupKey, ...hit } : null;
  });

  useEffect(() => {
    if (serverProvided || !name.trim() || !lookupKey) return;
    const cached = resolvedApiCache.get(lookupKey);
    if (cached) {
      setAsyncRes({ key: lookupKey, ...cached });
      return;
    }
    let alive = true;
    resolveViaApiOnce(lookupKey, {
      name: name.trim(),
      matched: matchedEmployer,
      site: officialSite,
      parent: parentCompany,
      parent_site: parentOfficialSite,
      apply_url: applyUrl,
      source_url: sourceUrl,
    }).then((res) => {
      if (alive) setAsyncRes({ key: lookupKey, ...res });
    });
    return () => {
      alive = false;
    };
  }, [
    serverProvided,
    lookupKey,
    name,
    matchedEmployer,
    officialSite,
    parentCompany,
    parentOfficialSite,
    applyUrl,
    sourceUrl,
  ]);

  const effectiveLogoUrl = serverProvided
    ? logoUrl || ''
    : asyncRes?.key === lookupKey
      ? asyncRes.logo_url
      : '';
  const effectiveDomain = serverProvided
    ? logoDomain || ''
    : asyncRes?.key === lookupKey
      ? asyncRes.logo_domain
      : '';

  const cacheKey = effectiveLogoUrl || effectiveDomain;
  const candidates = useMemo(
    () => buildCandidates(effectiveLogoUrl, effectiveDomain),
    [effectiveLogoUrl, effectiveDomain]
  );

  const [state, setState] = useState<{ cacheKey: string; candIdx: number; imgReady: boolean }>(() => {
    const first = candidates[0] || '';
    return {
      cacheKey,
      candIdx: 0,
      imgReady: Boolean(first && loadedSrcCache.has(first)),
    };
  });

  let candIdx = state.candIdx;
  let imgReady = state.imgReady;
  if (state.cacheKey !== cacheKey) {
    const first = candidates[0] || '';
    candIdx = 0;
    imgReady = Boolean(first && loadedSrcCache.has(first));
    setState({ cacheKey, candIdx, imgReady });
  }

  const imgRef = useRef<HTMLImageElement | null>(null);
  const tone = resolveCompanyTone(ownership, industry, matchedEmployer || name);
  const initial = extractInitial(matchedEmployer || name);
  const activeSrc = candIdx < candidates.length ? candidates[candIdx] : '';
  const isLocal = activeSrc.startsWith('/logos/');

  function advanceSource() {
    if (candIdx + 1 < candidates.length) {
      const nextSrc = candidates[candIdx + 1];
      setState({
        cacheKey,
        candIdx: candIdx + 1,
        imgReady: Boolean(nextSrc && loadedSrcCache.has(nextSrc)),
      });
    } else {
      if (effectiveDomain && !effectiveLogoUrl) {
        exhaustedDomainCache.add(effectiveDomain);
      }
      setState({ cacheKey, candIdx: candidates.length, imgReady: false });
    }
  }

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !activeSrc || imgReady) return;
    if (
      img.complete &&
      (isLocal ? img.naturalWidth > 0 : img.naturalWidth >= 16 && img.naturalHeight >= 16)
    ) {
      const isGoogleSmall =
        !isLocal &&
        activeSrc.includes('google.com/s2/favicons') &&
        img.naturalWidth <= 16 &&
        img.naturalHeight <= 16;
      if (!isGoogleSmall) {
        loadedSrcCache.add(activeSrc);
        if (effectiveDomain && !isLocal) {
          verifiedRemoteCache.set(effectiveDomain, activeSrc);
        }
        setState((s) =>
          s.cacheKey === cacheKey && s.candIdx === candIdx ? { ...s, imgReady: true } : s
        );
      }
    }
  }, [activeSrc, cacheKey, candIdx, effectiveDomain, imgReady, isLocal]);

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
          ref={imgRef}
          key={activeSrc}
          src={activeSrc}
          alt=""
          className={`company-logo-img ${imgReady ? 'is-loaded' : ''}`}
          loading={isLocal ? 'eager' : 'lazy'}
          decoding={isLocal ? 'sync' : 'async'}
          referrerPolicy={isLocal ? undefined : 'no-referrer'}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (
              !isLocal &&
              (img.naturalWidth < 16 ||
                img.naturalHeight < 16 ||
                (activeSrc.includes('google.com/s2/favicons') &&
                  img.naturalWidth <= 16 &&
                  img.naturalHeight <= 16))
            ) {
              advanceSource();
              return;
            }
            loadedSrcCache.add(activeSrc);
            if (effectiveDomain && !isLocal) {
              verifiedRemoteCache.set(effectiveDomain, activeSrc);
            }
            setState((s) =>
              s.cacheKey === cacheKey && s.candIdx === candIdx ? { ...s, imgReady: true } : s
            );
          }}
          onError={advanceSource}
        />
      )}
    </span>
  );
}

// Backwards-compatible export so existing references automatically render real company logos
export const CompanyMonogram = CompanyLogo;
