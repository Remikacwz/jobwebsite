import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const JOBS_DB = path.join(ROOT, 'data', 'jobs_2027.db');
const OUT_DIR = path.join(ROOT, 'public', 'logos', 'beisen');
const OUT_MANIFEST = path.join(ROOT, 'src', 'data', 'atsLogoManifest.json');

fs.mkdirSync(OUT_DIR, { recursive: true });

const CONCURRENCY = 32;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SKIP_SUBS = new Set(['www', 'm', 'campus', 'app', 'portal-oss', 'stcms', 'jobs', 'hr']);

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function getJpegDimensions(buf) {
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const h = buf.readUInt16BE(i + 5);
      const w = buf.readUInt16BE(i + 7);
      return { w, h };
    }
    if (len < 2) break;
    i += 2 + len;
  }
  return null;
}

function detectImage(buf, ct = '') {
  if (!buf || buf.length < 80 || buf.length > 550 * 1024) return null;
  if (String(ct).toLowerCase().includes('text/html')) return null;

  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf.length >= 24) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w < 16 || h < 16 || w > 2400 || h > 2400) return null;
    if (w / h > 5.5 || h / w > 5.5) return null;
    return { ext: 'png', w, h };
  }
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    const dims = getJpegDimensions(buf);
    if (dims) {
      if (dims.w < 16 || dims.h < 16 || dims.w > 2400 || dims.h > 2400) return null;
      if (dims.w / dims.h > 5.5 || dims.h / dims.w > 5.5) return null;
      return { ext: 'jpg', w: dims.w, h: dims.h };
    }
    return { ext: 'jpg', w: 64, h: 64 };
  }
  // WEBP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', w: 64, h: 64 };
  }
  // ICO
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00 && buf.length >= 64) {
    return { ext: 'ico', w: 32, h: 32 };
  }
  // SVG
  const head = buf.subarray(0, 500).toString('utf8').trim();
  if (head.includes('<svg') && !head.toLowerCase().includes('<html')) {
    return { ext: 'svg', w: 128, h: 128 };
  }
  return null;
}

function normalizeUrl(raw, host) {
  if (!raw) return '';
  let u = raw.replace(/\\\//g, '/').trim();
  if (!u || u.startsWith('data:')) return '';
  if (u.startsWith('//')) u = 'https:' + u;
  else if (u.startsWith('/')) u = `https://${host}${u}`;
  if (!/^https?:\/\//i.test(u)) return '';
  return u;
}

function isPlatformDefaultUrl(url) {
  const l = url.toLowerCase();
  return (
    l.includes('italent.ico') ||
    l.includes('default-img') ||
    l.includes('ux-recruitment-portal') ||
    l.includes('yuanxing') ||
    l.includes('favicon_beisen') ||
    l.includes('beisen_logo') ||
    l.includes('qrcode') ||
    l.includes('qr_code') ||
    l.includes('/ewm')
  );
}

function extractCandidates(html, host) {
  const candidates = [];
  const seen = new Set();
  const push = (raw, score) => {
    const u = normalizeUrl(raw, host);
    if (!u || seen.has(u) || isPlatformDefaultUrl(u)) return;
    if (!/\.(png|jpg|jpeg|webp|svg|ico)(\?|$)/i.test(u)) return;
    seen.add(u);
    candidates.push({ url: u, score });
  };

  // 1. Custom shortcut icon uploaded by enterprise (square favicon — highest visual fit)
  const linkRegex = /<link\b[^>]*>/gi;
  let m;
  while ((m = linkRegex.exec(html))) {
    const tag = m[0];
    const rel = tag.match(/\brel\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
    const href = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1] || '';
    if (rel.includes('icon') && href) {
      push(href, 100);
    }
  }

  // 2. Explicit JSON Logo / LogoUrl fields from Beisen portal config
  const jsonLogoRegex = /"(?:LogoUrl|logoUrl|Logo|logo|SiteLogo|siteLogo|BrandLogo)"\s*:\s*"([^"]+)"/g;
  while ((m = jsonLogoRegex.exec(html))) {
    const val = m[1];
    if (/stcms\.beisen\.com|portal-oss\.zhiye\.com|bsimg/i.test(val)) {
      push(val, 80);
    }
  }

  // 3. Fallback: strip query signature if a signed URL expired
  const extra = [];
  for (const c of candidates) {
    if (c.url.includes('?')) {
      const bare = c.url.split('?')[0];
      if (!seen.has(bare)) {
        seen.add(bare);
        extra.push({ url: bare, score: c.score - 5 });
      }
    }
  }
  candidates.push(...extra);

  return candidates.sort((a, b) => b.score - a.score).slice(0, 6);
}

function findExisting(sub) {
  for (const ext of ['svg', 'png', 'webp', 'jpg', 'ico']) {
    const f = path.join(OUT_DIR, `${sub}.${ext}`);
    if (fs.existsSync(f) && fs.statSync(f).size >= 80) {
      return `/logos/beisen/${sub}.${ext}`;
    }
  }
  return null;
}

function cleanCompanyKey(raw) {
  return String(raw || '')
    .trim()
    .replace(/[(（].*?[)）]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

async function fetchTextWithTimeout(url, timeoutMs = 5500) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: '*/*' },
    });
    if (!res.ok) return null;
    const text = await res.text();
    return text.slice(0, 120000);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchBufWithTimeout(url, timeoutMs = 5000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: { 'User-Agent': UA, Accept: '*/*' },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return { buf, ct: res.headers.get('content-type') || '' };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function syncBeisenSubdomain(sub) {
  const existing = findExisting(sub);
  if (existing) return existing;

  const host = `${sub}.zhiye.com`;
  const html = await fetchTextWithTimeout(`https://${host}/`, 5500);
  if (!html) return null;

  const cands = extractCandidates(html, host);
  for (const c of cands) {
    const imgRes = await fetchBufWithTimeout(c.url, 5000);
    if (!imgRes) continue;
    const info = detectImage(imgRes.buf, imgRes.ct);
    if (!info) continue;
    const fileName = `${sub}.${info.ext}`;
    fs.writeFileSync(path.join(OUT_DIR, fileName), imgRes.buf);
    return `/logos/beisen/${fileName}`;
  }
  return null;
}

async function run() {
  const jdb = new DatabaseSync(JOBS_DB);
  const rows = jdb.prepare('SELECT company_name, apply_url, source_url FROM jobs_2027').all();
  jdb.close();

  const subMap = new Map(); // sub -> Set<company_name>
  for (const r of rows) {
    for (const raw of [r.apply_url, r.source_url]) {
      if (!raw || !/^https?:\/\//i.test(raw)) continue;
      try {
        const u = new URL(raw);
        const h = u.hostname.toLowerCase();
        if (!h.endsWith('.zhiye.com')) continue;
        const sub = h.slice(0, -'.zhiye.com'.length);
        if (!sub || sub.includes('.') || SKIP_SUBS.has(sub)) continue;
        if (!subMap.has(sub)) subMap.set(sub, new Set());
        if (r.company_name) subMap.get(sub).add(r.company_name.trim());
      } catch {
        // ignore invalid url
      }
    }
  }

  const subs = Array.from(subMap.keys()).sort();
  console.log(`Found ${subs.length} unique Beisen corporate subdomains to sync (concurrency: ${CONCURRENCY})...`);

  const byBeisen = {};
  let done = 0;
  let hits = 0;
  let misses = 0;
  let idx = 0;

  async function worker() {
    while (idx < subs.length) {
      const sub = subs[idx++];
      const asset = await syncBeisenSubdomain(sub);
      done++;
      if (asset) {
        byBeisen[sub] = asset;
        hits++;
      } else {
        misses++;
      }
      if (done % 100 === 0 || done === subs.length) {
        console.log(`Beisen progress: ${done}/${subs.length} (hits: ${hits}, missed: ${misses})`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Quality gate: detect and purge any Beisen platform default template hashes shared by >= 4 subdomains
  const byHash = new Map();
  for (const [sub, rel] of Object.entries(byBeisen)) {
    const full = path.join(ROOT, 'public', rel.replace(/^\//, ''));
    if (!fs.existsSync(full)) continue;
    const h = sha256(fs.readFileSync(full));
    if (!byHash.has(h)) byHash.set(h, []);
    byHash.get(h).push({ sub, full });
  }

  let purged = 0;
  for (const [h, list] of byHash.entries()) {
    if (list.length >= 4) {
      // Check if they look like genuinely unrelated tenants (not same brand prefix)
      const first3 = new Set(list.map((x) => x.sub.slice(0, 3)));
      if (first3.size >= 3) {
        console.log(
          `Purging suspected Beisen default template (${list.length}x, hash ${h.slice(0, 10)}): ${list.slice(0, 6).map((x) => x.sub).join(', ')}`
        );
        for (const item of list) {
          if (fs.existsSync(item.full)) fs.unlinkSync(item.full);
          delete byBeisen[item.sub];
          purged++;
        }
      }
    }
  }

  // Build byCompany index ONLY for single-enterprise portals (1–3 closely related company strings)
  const byCompany = {};
  for (const [sub, rel] of Object.entries(byBeisen)) {
    const comps = Array.from(subMap.get(sub) || []);
    const cleanKeys = Array.from(new Set(comps.map(cleanCompanyKey).filter((k) => k.length >= 2)));
    if (cleanKeys.length >= 1 && cleanKeys.length <= 3) {
      for (const ck of cleanKeys) {
        if (!byCompany[ck]) byCompany[ck] = rel;
      }
    }
  }

  const out = {
    byBeisen: Object.fromEntries(Object.entries(byBeisen).sort((a, b) => a[0].localeCompare(b[0]))),
    byCompany: Object.fromEntries(Object.entries(byCompany).sort((a, b) => a[0].localeCompare(b[0]))),
  };
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(out, null, 2) + '\n', 'utf8');
  console.log(
    `Beisen sync complete! Saved ${Object.keys(out.byBeisen).length} native portal logos (purged ${purged} template dups), indexed ${Object.keys(out.byCompany).length} company keys.`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
