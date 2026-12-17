import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { normalizeCompanyName } from '../server/db.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
const enrichment = JSON.parse(fs.readFileSync(path.join(dataDir, 'employer_enrichment.json'), 'utf8'));
const db = new DatabaseSync(path.join(dataDir, 'index.db'));

const masterRows = db.prepare('SELECT id, canonical_name, short_name, official_site, hq_city, industry FROM company_master').all();
const masterByNorm = new Map();
for (const r of masterRows) {
  const n1 = normalizeCompanyName(r.canonical_name);
  if (n1 && !masterByNorm.has(n1)) masterByNorm.set(n1, r);
  if (r.short_name) {
    const n2 = normalizeCompanyName(r.short_name);
    if (n2 && !masterByNorm.has(n2)) masterByNorm.set(n2, r);
  }
}

const isBlankSite = (s) => !s || !String(s).trim() || String(s).trim() === '/';
const updSite = db.prepare('UPDATE company_master SET official_site = ? WHERE id = ?');
const updHq = db.prepare('UPDATE company_master SET hq_city = ? WHERE id = ?');
const updInd = db.prepare('UPDATE company_master SET industry = ? WHERE id = ?');

let matchedMaster = 0;
let updatedSite = 0;
let updatedHq = 0;
let updatedInd = 0;
let totalBenchmarks = 0;

for (const item of enrichment) {
  totalBenchmarks += (item.benchmarks || []).length;
  const candidates = [item.company, ...(item.aliases || [])];
  const hitIds = new Set();
  for (const name of candidates) {
    const m = masterByNorm.get(normalizeCompanyName(name));
    if (m && !hitIds.has(m.id)) {
      hitIds.add(m.id);
      matchedMaster++;
      if (item.official_site && isBlankSite(m.official_site)) {
        updSite.run(item.official_site, m.id);
        updatedSite++;
      }
      if (item.hq_city && (!m.hq_city || !m.hq_city.trim())) {
        updHq.run(item.hq_city, m.id);
        updatedHq++;
      }
      if (item.industry && (!m.industry || !m.industry.trim())) {
        updInd.run(item.industry, m.id);
        updatedInd++;
      }
    }
  }
}

console.log('=== Enrichment Sync Summary ===', {
  enrichmentEntries: enrichment.length,
  verifiedBenchmarks: totalBenchmarks,
  matchedMasterRows: matchedMaster,
  filledMissingSite: updatedSite,
  filledMissingHq: updatedHq,
  filledMissingIndustry: updatedInd,
});
