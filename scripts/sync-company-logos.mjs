import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DOMAINS_JSON = path.join(ROOT, 'src', 'data', 'companyDomains.json');
const MANIFEST_JSON = path.join(ROOT, 'src', 'data', 'logoManifest.json');
const LOGOS_DIR = path.join(ROOT, 'public', 'logos');
const INDEX_DB = path.join(ROOT, 'data', 'index.db');
const JOBS_DB = path.join(ROOT, 'data', 'jobs_2027.db');

fs.mkdirSync(LOGOS_DIR, { recursive: true });

const domainConfig = JSON.parse(fs.readFileSync(DOMAINS_JSON, 'utf8'));
const blockedSet = new Set(domainConfig.blockedHosts || []);

function cleanRootDomain(raw) {
  if (!raw) return '';
  let s = String(raw).trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!host || !host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return '';
    // Keep second-level .com.cn / .org.cn / .gov.cn / .net.cn / .ac.cn / .edu.cn
    const parts = host.split('.');
    const multiTlds = new Set(['com.cn', 'org.cn', 'gov.cn', 'net.cn', 'ac.cn', 'edu.cn', 'co.jp', 'co.uk', 'com.hk', 'com.tw']);
    const last2 = parts.slice(-2).join('.');
    let root = last2;
    if (multiTlds.has(last2) && parts.length >= 3) {
      root = parts.slice(-3).join('.');
    }
    if (blockedSet.has(host) || blockedSet.has(root)) return '';
    return root;
  } catch {
    return '';
  }
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function detectImage(buf, contentType = '') {
  if (!buf || buf.length < 48) return null;
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('text/html')) return null;

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf.length >= 24) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w < 16 || h < 16 || w > 4096 || h > 4096) return null;
    return { ext: 'png', width: w, height: h, quality: w >= 64 ? 4 : w >= 32 ? 3 : 1 };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', width: 64, height: 64, quality: 3 };
  }
  // WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', width: 64, height: 64, quality: 4 };
  }
  // ICO
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00 && buf.length >= 64) {
    const count = buf.readUInt16LE(4);
    let maxW = 16;
    for (let i = 0; i < Math.min(count, 10); i++) {
      const off = 6 + i * 16;
      if (off + 2 <= buf.length) {
        const w = buf[off] === 0 ? 256 : buf[off];
        if (w > maxW) maxW = w;
      }
    }
    return { ext: 'ico', width: maxW, height: maxW, quality: maxW >= 64 ? 4 : maxW >= 32 ? 3 : 1 };
  }
  // SVG
  const headStr = buf.subarray(0, 400).toString('utf8').trim();
  if (headStr.includes('<svg') && !headStr.toLowerCase().includes('<html')) {
    return { ext: 'svg', width: 128, height: 128, quality: 5 };
  }
  return null;
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchBuf(url, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*,*/*;q=0.8',
      },
    });
    if (!res.ok) return null;
    const ab = await res.arrayBuffer();
    if (ab.byteLength > 1024 * 600) return null; // skip >600KB giant banners
    return { buf: Buffer.from(ab), ct: res.headers.get('content-type') || '', finalUrl: res.url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDirectSiteIcons(domain) {
  const urlsToTry = [`https://www.${domain}/`, `https://${domain}/`];
  const candidates = [];
  for (const pageUrl of urlsToTry) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetch(pageUrl, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 32000);
      const baseUrl = res.url || pageUrl;
      const linkRegex = /<link\b[^>]*>/gi;
      let m;
      while ((m = linkRegex.exec(html))) {
        const tag = m[0];
        const relMatch = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
        const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
        if (!relMatch || !hrefMatch) continue;
        const rel = relMatch[1].toLowerCase();
        if (!rel.includes('icon')) continue;
        const href = hrefMatch[1].trim();
        if (!href || href.startsWith('data:')) continue;
        try {
          const abs = new URL(href, baseUrl).toString();
          const score =
            rel.includes('apple-touch-icon') ? 10 : href.endsWith('.svg') ? 9 : href.endsWith('.png') ? 7 : 4;
          candidates.push({ url: abs, score });
        } catch {
          // ignore bad url
        }
      }
      if (candidates.length > 0) break;
    } catch {
      // ignore timeout
    } finally {
      clearTimeout(timer);
    }
  }
  candidates.push({ url: `https://www.${domain}/apple-touch-icon.png`, score: 6 });
  candidates.push({ url: `https://www.${domain}/favicon.ico`, score: 3 });
  candidates.push({ url: `https://${domain}/favicon.ico`, score: 2 });

  const dedup = [];
  const seen = new Set();
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (!seen.has(c.url)) {
      seen.add(c.url);
      dedup.push(c.url);
    }
  }
  return dedup.slice(0, 6);
}

// Collect target domains
const domainSet = new Set();
for (const d of Object.values(domainConfig.exact || {})) domainSet.add(d);
for (const [, d] of domainConfig.prefix || []) domainSet.add(d);

// Also gather top corporate domains from jobs_2027 latest/urgent & flagship index.db
if (fs.existsSync(JOBS_DB)) {
  const jdb = new DatabaseSync(JOBS_DB);
  const rows = jdb
    .prepare(
      `SELECT apply_url, source_url FROM jobs_2027
       WHERE is_urgent = 1 OR is_latest = 1
       ORDER BY publish_date DESC LIMIT 220`
    )
    .all();
  for (const r of rows) {
    const d1 = cleanRootDomain(r.apply_url);
    if (d1) domainSet.add(d1);
  }
  jdb.close();
}

if (fs.existsSync(INDEX_DB)) {
  const idb = new DatabaseSync(INDEX_DB);
  const rows = idb
    .prepare(
      `SELECT official_site FROM company_master
       WHERE official_site IS NOT NULL AND official_site != ''
       LIMIT 160`
    )
    .all();
  for (const r of rows) {
    const d = cleanRootDomain(r.official_site);
    if (d) domainSet.add(d);
  }
  idb.close();
}

const domains = Array.from(domainSet).filter(Boolean);
console.log(`Target domains to sync: ${domains.length}`);

// Fingerprint generic default globe hashes from providers
const placeholderHashes = new Set();
async function probePlaceholders() {
  const bogus = 'nonexistent-domain-xyz-99999.invalid';
  const probes = [
    `https://www.google.com/s2/favicons?domain=${bogus}&sz=128`,
    `https://www.google.com/s2/favicons?domain=${bogus}&sz=64`,
    `https://icons.duckduckgo.com/ip3/${bogus}.ico`,
    `https://favicon.im/${bogus}?larger=true`,
  ];
  for (const url of probes) {
    const res = await fetchBuf(url, 4000);
    if (res?.buf) {
      placeholderHashes.add(sha256(res.buf));
    }
  }
  console.log(`Recorded ${placeholderHashes.size} provider placeholder hashes.`);
}

async function resolveDomainLogo(domain) {
  // Check existing file on disk first
  for (const ext of ['svg', 'png', 'webp', 'ico', 'jpg']) {
    const existing = path.join(LOGOS_DIR, `${domain}.${ext}`);
    if (fs.existsSync(existing) && fs.statSync(existing).size > 60) {
      return `/logos/${domain}.${ext}`;
    }
  }

  let best = null; // { buf, ext, quality, width }

  // 1. Try Google S2 128px (fastest + very high coverage for both CN & Global)
  const g128 = await fetchBuf(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, 5500);
  if (g128?.buf && !placeholderHashes.has(sha256(g128.buf))) {
    const info = detectImage(g128.buf, g128.ct);
    if (info && info.width >= 32) {
      best = { buf: g128.buf, ...info };
      if (info.width >= 64) {
        return saveLogo(domain, best);
      }
    }
  }

  // 2. Try favicon.im (often returns larger apple-touch-icon)
  const fim = await fetchBuf(`https://favicon.im/${encodeURIComponent(domain)}?larger=true`, 5500);
  if (fim?.buf && !placeholderHashes.has(sha256(fim.buf))) {
    const info = detectImage(fim.buf, fim.ct);
    if (info && (!best || info.width > best.width)) {
      best = { buf: fim.buf, ...info };
      if (info.width >= 64) {
        return saveLogo(domain, best);
      }
    }
  }

  // 3. Try direct corporate site HTML icon tags & /favicon.ico (crucial for .cn / SOE portals!)
  const directUrls = await fetchDirectSiteIcons(domain);
  for (const u of directUrls) {
    const res = await fetchBuf(u, 4500);
    if (!res?.buf) continue;
    const info = detectImage(res.buf, res.ct);
    if (info && (!best || info.quality > best.quality || info.width > best.width)) {
      best = { buf: res.buf, ...info };
      if (info.quality >= 4) {
        return saveLogo(domain, best);
      }
    }
  }

  // 4. Fallback to DuckDuckGo icon
  if (!best) {
    const ddg = await fetchBuf(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`, 4500);
    if (ddg?.buf && !placeholderHashes.has(sha256(ddg.buf))) {
      const info = detectImage(ddg.buf, ddg.ct);
      if (info) best = { buf: ddg.buf, ...info };
    }
  }

  // 5. Fallback to non-placeholder Google 16px+ if nothing bigger found
  if (!best && g128?.buf && !placeholderHashes.has(sha256(g128.buf))) {
    const info = detectImage(g128.buf, g128.ct);
    if (info) best = { buf: g128.buf, ...info };
  }

  if (best) {
    return saveLogo(domain, best);
  }
  return null;
}

function saveLogo(domain, item) {
  const fileName = `${domain}.${item.ext}`;
  fs.writeFileSync(path.join(LOGOS_DIR, fileName), item.buf);
  return `/logos/${fileName}`;
}

async function run() {
  await probePlaceholders();
  const manifest = fs.existsSync(MANIFEST_JSON)
    ? JSON.parse(fs.readFileSync(MANIFEST_JSON, 'utf8'))
    : {};

  let done = 0;
  let hits = 0;
  let misses = 0;
  const concurrency = 14;
  let idx = 0;

  async function worker() {
    while (idx < domains.length) {
      const domain = domains[idx++];
      const res = await resolveDomainLogo(domain);
      done++;
      if (res) {
        manifest[domain] = res;
        hits++;
      } else {
        misses++;
      }
      if (done % 40 === 0 || done === domains.length) {
        console.log(`Progress: ${done}/${domains.length} (saved: ${hits}, missed: ${misses})`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const sorted = Object.fromEntries(Object.entries(manifest).sort((a, b) => a[0].localeCompare(b[0])));
  fs.writeFileSync(MANIFEST_JSON, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  console.log(`Done! Saved ${Object.keys(sorted).length} verified company logos into public/logos/.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
