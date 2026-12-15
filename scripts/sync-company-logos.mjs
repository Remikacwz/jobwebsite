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

const args = process.argv.slice(2);
const priorityOnly = args.includes('--priority-only');
const fastOnly = args.includes('--fast');
const directOnly = args.includes('--direct-only');
const concIdx = args.indexOf('--concurrency');
const CONCURRENCY = concIdx >= 0 ? Math.max(4, Number(args[concIdx + 1]) || 24) : 24;

const domainConfig = JSON.parse(fs.readFileSync(DOMAINS_JSON, 'utf8'));
const blockedSet = new Set(domainConfig.blockedHosts || []);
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

function cleanRootDomain(raw, { allowBlocked = false, allowEduGov = false } = {}) {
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
    if (!/^[a-z0-9.-]+$/.test(host)) return '';
    const parts = host.split('.');
    const last2 = parts.slice(-2).join('.');
    let root = last2;
    if (MULTI_TLDS.has(last2) && parts.length >= 3) {
      root = parts.slice(-3).join('.');
    }
    if (!allowBlocked && (blockedSet.has(host) || blockedSet.has(root))) return '';
    if (!allowEduGov && (root.endsWith('.edu.cn') || root.endsWith('.gov.cn'))) return '';
    if (['qq.com', 'weixin.qq.com', 'wjx.cn'].includes(root)) return '';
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
    // Reject extremely wide banners (aspect ratio > 4:1)
    if (w / h > 4 || h / w > 4) return null;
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
  const headStr = buf.subarray(0, 500).toString('utf8').trim();
  if (headStr.includes('<svg') && !headStr.toLowerCase().includes('<html')) {
    // Reject tiny auto-generated single-letter SVG placeholders from favicon.im (<450 bytes with <text>)
    if (buf.length < 450 && headStr.includes('<text')) return null;
    return { ext: 'svg', width: 128, height: 128, quality: 5 };
  }
  return null;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function fetchBuf(url, timeoutMs = 5000) {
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
    if (ab.byteLength > 1024 * 600 || ab.byteLength < 48) return null;
    return { buf: Buffer.from(ab), ct: res.headers.get('content-type') || '', finalUrl: res.url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDirectSiteIcons(domain, includeHeaderLogo = false) {
  const urlsToTry = [`https://www.${domain}/`, `https://${domain}/`, `http://www.${domain}/`];
  const candidates = [];
  for (const pageUrl of urlsToTry) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    try {
      const res = await fetch(pageUrl, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*' },
      });
      if (!res.ok) continue;
      const html = (await res.text()).slice(0, 48000);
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
      if (includeHeaderLogo && candidates.length === 0) {
        const imgRegex = /<img\b[^>]*>/gi;
        while ((m = imgRegex.exec(html))) {
          const tag = m[0];
          const srcMatch = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
          if (!srcMatch) continue;
          const src = srcMatch[1].trim();
          if (!src || src.startsWith('data:')) continue;
          if (/logo|brand|emblem|icon/i.test(tag) && /\.(png|svg|webp|jpg|jpeg)(\?|$)/i.test(src)) {
            try {
              const abs = new URL(src, baseUrl).toString();
              candidates.push({ url: abs, score: 5 });
            } catch {
              // ignore
            }
          }
        }
      }
      if (candidates.length > 0) break;
    } catch {
      // ignore timeout
    } finally {
      clearTimeout(timer);
    }
  }
  candidates.push({ url: `https://www.${domain}/favicon.ico`, score: 3 });
  candidates.push({ url: `https://${domain}/favicon.ico`, score: 2 });
  candidates.push({ url: `http://www.${domain}/favicon.ico`, score: 1 });

  const dedup = [];
  const seen = new Set();
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (!seen.has(c.url)) {
      seen.add(c.url);
      dedup.push(c.url);
    }
  }
  return dedup.slice(0, 5);
}

// Collect target domains in priority order
const prioritySet = new Set();
const secondarySet = new Set();

for (const d of Object.values(domainConfig.exact || {})) {
  const clean = cleanRootDomain(d, { allowBlocked: true, allowEduGov: true });
  if (clean) prioritySet.add(clean);
}
for (const [, d] of domainConfig.prefix || []) {
  const clean = cleanRootDomain(d, { allowBlocked: true, allowEduGov: true });
  if (clean) prioritySet.add(clean);
}

if (!priorityOnly) {
  if (fs.existsSync(INDEX_DB)) {
    const idb = new DatabaseSync(INDEX_DB);
    const rows = idb
      .prepare(
        `SELECT official_site FROM company_master
         WHERE official_site IS NOT NULL AND LENGTH(TRIM(official_site)) > 0`
      )
      .all();
    for (const r of rows) {
      const d = cleanRootDomain(r.official_site, { allowBlocked: false, allowEduGov: true });
      if (d && !prioritySet.has(d)) secondarySet.add(d);
    }
    idb.close();
  }

  if (fs.existsSync(JOBS_DB)) {
    const jdb = new DatabaseSync(JOBS_DB);
    const rows = jdb
      .prepare(`SELECT apply_url, source_url FROM jobs_2027`)
      .all();
    for (const r of rows) {
      const d1 = cleanRootDomain(r.apply_url, { allowBlocked: false, allowEduGov: false });
      if (d1 && !prioritySet.has(d1)) secondarySet.add(d1);
      const d2 = cleanRootDomain(r.source_url, { allowBlocked: false, allowEduGov: false });
      if (d2 && !prioritySet.has(d2)) secondarySet.add(d2);
    }
    jdb.close();
  }
}

const domains = [...prioritySet, ...secondarySet];
console.log(
  `Target domains to sync: ${domains.length} (priority curated: ${prioritySet.size}, master+jobs: ${secondarySet.size}, concurrency: ${CONCURRENCY})`
);

// Fingerprint generic placeholder hashes from all providers
const placeholderHashes = new Set();
async function probePlaceholders() {
  const bogusDomains = [
    'nonexistent-domain-xyz-99999.invalid',
    'definitely-not-real-abc-88888.example',
  ];
  const probes = bogusDomains.flatMap((bogus) => [
    `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://www.${bogus}&size=128`,
    `https://www.google.com/s2/favicons?domain=${bogus}&sz=128`,
    `https://www.google.com/s2/favicons?domain=${bogus}&sz=64`,
    `https://favicon.yandex.net/favicon/v2/https://www.${bogus}?size=120&stub=1`,
    `https://icons.duckduckgo.com/ip3/${bogus}.ico`,
    `https://favicon.im/${bogus}?larger=true`,
  ]);
  await Promise.all(
    probes.map(async (url) => {
      const res = await fetchBuf(url, 4500);
      if (res?.buf) {
        placeholderHashes.add(sha256(res.buf));
      }
    })
  );
  console.log(`Recorded ${placeholderHashes.size} provider placeholder hashes.`);
}

function findExistingOnDisk(domain) {
  for (const ext of ['svg', 'png', 'webp', 'ico', 'jpg', 'gif']) {
    const existing = path.join(LOGOS_DIR, `${domain}.${ext}`);
    if (fs.existsSync(existing) && fs.statSync(existing).size > 60) {
      return `/logos/${domain}.${ext}`;
    }
  }
  return null;
}

function saveLogo(domain, item) {
  const fileName = `${domain}.${item.ext}`;
  fs.writeFileSync(path.join(LOGOS_DIR, fileName), item.buf);
  return `/logos/${fileName}`;
}

function consider(best, res) {
  if (!res?.buf) return best;
  if (placeholderHashes.has(sha256(res.buf))) return best;
  const info = detectImage(res.buf, res.ct);
  if (!info) return best;
  if (!best || info.quality > best.quality || (info.quality === best.quality && info.width > best.width)) {
    return { buf: res.buf, ...info };
  }
  return best;
}

async function resolveDomainLogo(domain, isPriority) {
  const existing = findExistingOnDisk(domain);
  if (existing) return existing;

  let best = null;

  if (directOnly) {
    const directUrls = await fetchDirectSiteIcons(domain, true);
    for (const u of directUrls) {
      const res = await fetchBuf(u, 4500);
      best = consider(best, res);
      if (best && best.quality >= 4) return saveLogo(domain, best);
    }
    return best ? saveLogo(domain, best) : null;
  }

  // 1. Google gstatic faviconV2 (highest hit rate & fastest)
  const gs1 = await fetchBuf(
    `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://www.${encodeURIComponent(domain)}&size=128`,
    4500
  );
  best = consider(best, gs1);
  if (best && best.width >= 48) return saveLogo(domain, best);

  if (!best) {
    const gs2 = await fetchBuf(
      `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${encodeURIComponent(domain)}&size=128`,
      4000
    );
    best = consider(best, gs2);
    if (best && best.width >= 48) return saveLogo(domain, best);
  }

  // 2. Yandex favicon v2 (excellent coverage for Chinese .cn / SOE portals)
  const yx = await fetchBuf(
    `https://favicon.yandex.net/favicon/v2/https://www.${encodeURIComponent(domain)}?size=120&stub=1`,
    4500
  );
  best = consider(best, yx);
  if (best && best.width >= 48) return saveLogo(domain, best);

  // 3. Google S2 128px fallback
  if (!best || best.width < 32) {
    const g128 = await fetchBuf(
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
      4000
    );
    best = consider(best, g128);
    if (best && best.width >= 48) return saveLogo(domain, best);
  }

  // 4. DuckDuckGo IP3 icon
  if (!best || best.width < 32) {
    const ddg = await fetchBuf(
      `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
      4000
    );
    best = consider(best, ddg);
    if (best && best.width >= 32) return saveLogo(domain, best);
  }

  // 5. Direct corporate site HTML icons (crucial for domestic .cn sites not indexed by Google/Yandex)
  if ((!best || best.width < 32) && (!fastOnly || isPriority)) {
    const directUrls = await fetchDirectSiteIcons(domain, isPriority);
    for (const u of directUrls) {
      const res = await fetchBuf(u, 4000);
      best = consider(best, res);
      if (best && best.quality >= 4) return saveLogo(domain, best);
    }
  }

  if (best) {
    return saveLogo(domain, best);
  }
  return null;
}

function writeManifest(manifest) {
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort((a, b) => a[0].localeCompare(b[0]))
  );
  fs.writeFileSync(MANIFEST_JSON, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  return Object.keys(sorted).length;
}

async function run() {
  const manifest = fs.existsSync(MANIFEST_JSON)
    ? JSON.parse(fs.readFileSync(MANIFEST_JSON, 'utf8'))
    : {};

  // Clean out any previously cached blocked ATS/portal domains that aren't explicitly curated
  let cleaned = 0;
  for (const dom of Object.keys(manifest)) {
    if (blockedSet.has(dom) && !prioritySet.has(dom)) {
      const rel = manifest[dom];
      const full = path.join(ROOT, 'public', rel.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
      delete manifest[dom];
      cleaned++;
    }
  }
  if (cleaned > 0) {
    console.log(`Cleaned ${cleaned} polluted ATS/portal logos from public/logos/ & logoManifest.json.`);
    writeManifest(manifest);
  }

  if (!directOnly) {
    await probePlaceholders();
  }

  let done = 0;
  let hits = 0;
  let newlyAdded = 0;
  let misses = 0;
  let idx = 0;

  async function worker() {
    while (idx < domains.length) {
      const domain = domains[idx++];
      const existedBefore = Boolean(manifest[domain] && findExistingOnDisk(domain));
      const res = await resolveDomainLogo(domain, prioritySet.has(domain));
      done++;
      if (res) {
        manifest[domain] = res;
        hits++;
        if (!existedBefore) newlyAdded++;
      } else {
        misses++;
      }
      if (done % 100 === 0 || done === domains.length) {
        const totalInManifest = writeManifest(manifest);
        console.log(
          `Progress: ${done}/${domains.length} (hits: ${hits}, new: +${newlyAdded}, missed: ${misses}, total manifest: ${totalInManifest})`
        );
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const finalCount = writeManifest(manifest);
  console.log(`Done! Saved ${finalCount} verified company logos into public/logos/.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
