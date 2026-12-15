#!/usr/bin/env python3
"""Import 2027 campus recruitment workbook (.xlsx) into career-web/data/jobs_2027.db.

Usage:
  python3 scripts/import-jobs-xlsx.py /path/to/2027届招聘岗位总表_分视图.xlsx
  python3 scripts/import-jobs-xlsx.py --from-json /path/to/parsed.json
"""
import argparse
import datetime
import json
import re
import sqlite3
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUT_DB = DATA_DIR / "jobs_2027.db"
INDEX_DB = DATA_DIR / "index.db"
SEED_JSON = DATA_DIR / "employer_positions_seed.json"
BENCH_JSON = DATA_DIR / "web_offer_benchmarks.json"

VIEW_ORDER = [
    "全部岗位",
    "最新发布",
    "即将截止",
    "央国企",
    "民企",
    "外企及合资",
    "银行金融",
    "事业单位及社会机构",
    "实习岗位",
    "其他岗位",
]

SUFFIX_RE = re.compile(r"(股份有限公司|有限责任公司|集团有限公司|有限公司|集团|总公司|控股|股份)$")


def norm_company(name: str) -> str:
    if not name:
        return ""
    s = re.sub(r"[\s（）()【】\[\]·•\-—_,，、.。]", "", str(name).strip().lower())
    for _ in range(3):
        nxt = SUFFIX_RE.sub("", s)
        if nxt == s:
            break
        s = nxt
    return s


def excel_serial_to_iso(val) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if not s:
        return ""
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        return s
    try:
        n = int(float(s))
        if 40000 < n < 60000:
            return (datetime.date(1899, 12, 30) + datetime.timedelta(days=n)).isoformat()
    except Exception:
        pass
    return ""


def clean_cities(raw: str) -> str:
    if not raw:
        return ""
    tokens = re.split(r"[、,，/；;\s]+", str(raw).strip())
    seen = set()
    cleaned = []
    for tok in tokens:
        t = tok.strip()
        if not t:
            continue
        short = re.sub(r"(市|省|自治区|特别行政区)$", "", t) if len(t) > 2 else t
        if not short:
            short = t
        if short not in seen:
            seen.add(short)
            cleaned.append(short)
    return "、".join(cleaned)


def normalize_degree(raw: str) -> str:
    s = str(raw or "").strip()
    if not s:
        return "不限/见公告"
    if "博士" in s:
        return "博士"
    if "硕士" in s:
        return "硕士及以上"
    if "本科" in s:
        return "本科及以上"
    if "专" in s:
        return "专科及以上"
    if "不限" in s:
        return "不限学历"
    return s


def classify_batch_tags(raw_type: str) -> list:
    s = str(raw_type or "")
    tags = []
    if "提前批" in s:
        tags.append("提前批")
    if "秋招" in s:
        tags.append("秋招")
    if "春招" in s:
        tags.append("春招")
    if "暑期实习" in s:
        tags.append("暑期实习")
    elif "日常实习" in s:
        tags.append("日常实习")
    elif "实习" in s:
        tags.append("实习")
    if "管培" in s:
        tags.append("管培生")
    if "补录" in s:
        tags.append("补录")
    if not tags and s.strip():
        tags.append(s.strip()[:12])
    return tags


def col_letters_to_idx(col_str: str) -> int:
    idx = 0
    for ch in col_str:
        if "A" <= ch <= "Z":
            idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def parse_xlsx_to_sheets(xlsx_path: str) -> dict:
    ns_main = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    ns_rel = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
    out = {"sheets": {}}
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        names = set(zf.namelist())
        shared = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall(f"{ns_main}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{ns_main}t")))

        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rid_to_target = {rel.attrib.get("Id"): rel.attrib.get("Target", "") for rel in rels}

        for sh in wb.findall(f".//{ns_main}sheet"):
            name = sh.attrib.get("name")
            rid = sh.attrib.get(f"{ns_rel}id")
            raw_target = rid_to_target.get(rid, "").lstrip("/")
            target = raw_target if raw_target.startswith("xl/") else f"xl/{raw_target}"
            if target not in names:
                continue

            rel_path = target.replace("xl/worksheets/", "xl/worksheets/_rels/") + ".rels"
            hlinks_map = {}
            if rel_path in names:
                srels = ET.fromstring(zf.read(rel_path))
                for rel in srels:
                    if "hyperlink" in rel.attrib.get("Type", ""):
                        hlinks_map[rel.attrib.get("Id")] = rel.attrib.get("Target", "")

            root = ET.fromstring(zf.read(target))
            cell_links = {}
            for hl in root.findall(f".//{ns_main}hyperlink"):
                ref = hl.attrib.get("ref")
                rid_h = hl.attrib.get(f"{ns_rel}id")
                if ref and rid_h in hlinks_map:
                    cell_links[ref] = hlinks_map[rid_h]

            rows = []
            row_links = []
            for row_el in root.findall(f".//{ns_main}sheetData/{ns_main}row"):
                row_dict = {}
                link_dict = {}
                max_c = -1
                for c in row_el.findall(f"{ns_main}c"):
                    ref = c.attrib.get("r", "")
                    col_str = "".join(ch for ch in ref if ch.isalpha())
                    cidx = col_letters_to_idx(col_str) if col_str else max_c + 1
                    max_c = max(max_c, cidx)
                    ctype = c.attrib.get("t", "")
                    val = ""
                    if ctype == "s":
                        v = c.find(f"{ns_main}v")
                        if v is not None and v.text is not None:
                            val = shared[int(v.text)]
                    elif ctype == "inlineStr":
                        val = "".join(t.text or "" for t in c.iter(f"{ns_main}t"))
                    else:
                        v = c.find(f"{ns_main}v")
                        if v is not None and v.text is not None:
                            val = v.text
                    row_dict[cidx] = val.strip() if isinstance(val, str) else val
                    if ref in cell_links:
                        link_dict[cidx] = cell_links[ref]
                if max_c >= 0:
                    arr = [row_dict.get(i, "") for i in range(max_c + 1)]
                    if any(str(x).strip() for x in arr):
                        rows.append(arr)
                        row_links.append(link_dict)

            hdr_idx = 0
            for idx, r in enumerate(rows[:6]):
                if sum(1 for x in r if str(x).strip()) >= 4:
                    hdr_idx = idx
                    break
            headers = rows[hdr_idx] if rows else []
            records = []
            for r, lnk in zip(rows[hdr_idx + 1:], row_links[hdr_idx + 1:]):
                rec = {}
                for ci, h in enumerate(headers):
                    if not h:
                        continue
                    rec[h] = r[ci] if ci < len(r) else ""
                    if ci in lnk:
                        rec[f"{h}__url"] = lnk[ci]
                records.append(rec)
            out["sheets"][name] = {"headers": headers, "count": len(records), "rows": records}
    return out


def build_employer_matcher():
    """Load career-web company_master + flagship seed + benchmarks to pre-link 2027 jobs."""
    norm_to_match = {}

    # 1. Seed 122 flagship employers (highest priority)
    if SEED_JSON.exists():
        for emp in json.loads(SEED_JSON.read_text(encoding="utf-8")):
            entry = {"employer_name": emp["company"], "has_flagship": 1, "master_id": None}
            for alias in [emp["company"], *(emp.get("aliases") or [])]:
                n = norm_company(alias)
                if len(n) >= 2 and n not in norm_to_match:
                    norm_to_match[n] = entry

    # 2. SQLite company_master + company_alias
    if INDEX_DB.exists():
        con = sqlite3.connect(INDEX_DB)
        id_to_row = {}
        for cid, cname, sname in con.execute("SELECT id, canonical_name, short_name FROM company_master"):
            id_to_row[cid] = (cname, sname)
            disp = sname or cname
            for nm in (cname, sname):
                n = norm_company(nm)
                if len(n) >= 2:
                    if n in norm_to_match:
                        if norm_to_match[n]["master_id"] is None:
                            norm_to_match[n]["master_id"] = cid
                    else:
                        norm_to_match[n] = {"employer_name": disp, "has_flagship": 0, "master_id": cid}
        for alias, cid in con.execute("SELECT alias, company_id FROM company_alias"):
            if cid not in id_to_row:
                continue
            cname, sname = id_to_row[cid]
            disp = sname or cname
            n = norm_company(alias)
            if len(n) >= 2 and n not in norm_to_match:
                norm_to_match[n] = {"employer_name": disp, "has_flagship": 0, "master_id": cid}
        con.close()

    # 3. Benchmark companies
    if BENCH_JSON.exists():
        for b in json.loads(BENCH_JSON.read_text(encoding="utf-8")):
            c = b.get("company")
            n = norm_company(c)
            if len(n) >= 2 and n not in norm_to_match:
                norm_to_match[n] = {"employer_name": c, "has_flagship": 0, "master_id": None}

    return norm_to_match


def import_data(parsed: dict):
    sheets = parsed["sheets"]
    all_rows = sheets["全部岗位"]["rows"]

    # Map unique_key -> list of view names
    key_views = {}
    view_counts = {}
    for vname in VIEW_ORDER:
        if vname not in sheets:
            continue
        rows = sheets[vname]["rows"]
        view_counts[vname] = len(rows)
        if vname == "全部岗位":
            continue
        for r in rows:
            uk = r.get("唯一键", "")
            if uk:
                key_views.setdefault(uk, []).append(vname)

    matcher = build_employer_matcher()

    OUT_DB.parent.mkdir(parents=True, exist_ok=True)
    if OUT_DB.exists():
        OUT_DB.unlink()

    con = sqlite3.connect(OUT_DB)
    con.executescript("""
    PRAGMA journal_mode=OFF;
    PRAGMA synchronous=OFF;

    CREATE TABLE jobs_2027 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      unique_key TEXT UNIQUE NOT NULL,
      company_name TEXT NOT NULL,
      company_norm TEXT NOT NULL,
      matched_employer TEXT DEFAULT '',
      matched_master_id INTEGER,
      has_flagship INTEGER DEFAULT 0,
      ownership TEXT DEFAULT '',
      finance_tag TEXT DEFAULT '',
      positions TEXT DEFAULT '',
      majors TEXT DEFAULT '',
      degree_raw TEXT DEFAULT '',
      degree_norm TEXT DEFAULT '',
      job_type TEXT DEFAULT '',
      batch_tags TEXT DEFAULT '[]',
      locations_raw TEXT DEFAULT '',
      locations TEXT DEFAULT '',
      cohort TEXT DEFAULT '',
      publish_date TEXT DEFAULT '',
      start_date TEXT DEFAULT '',
      deadline_text TEXT DEFAULT '',
      deadline_date TEXT DEFAULT '',
      source_url TEXT DEFAULT '',
      apply_url TEXT DEFAULT '',
      updated_date TEXT DEFAULT '',
      record_status TEXT DEFAULT '',
      link_audit TEXT DEFAULT '',
      views TEXT DEFAULT '[]',
      is_latest INTEGER DEFAULT 0,
      is_urgent INTEGER DEFAULT 0,
      is_intern INTEGER DEFAULT 0,
      search_text TEXT DEFAULT ''
    );

    CREATE TABLE jobs_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX idx_jobs_pub ON jobs_2027(publish_date DESC);
    CREATE INDEX idx_jobs_ddl ON jobs_2027(deadline_date);
    CREATE INDEX idx_jobs_own ON jobs_2027(ownership);
    CREATE INDEX idx_jobs_deg ON jobs_2027(degree_norm);
    CREATE INDEX idx_jobs_norm ON jobs_2027(company_norm);
    CREATE INDEX idx_jobs_matched ON jobs_2027(matched_employer);
    CREATE INDEX idx_jobs_flags ON jobs_2027(is_latest, is_urgent, is_intern);
    """)

    insert_sql = """
    INSERT OR REPLACE INTO jobs_2027 (
      unique_key, company_name, company_norm, matched_employer, matched_master_id, has_flagship,
      ownership, finance_tag, positions, majors, degree_raw, degree_norm, job_type, batch_tags,
      locations_raw, locations, cohort, publish_date, start_date, deadline_text, deadline_date,
      source_url, apply_url, updated_date, record_status, link_audit, views,
      is_latest, is_urgent, is_intern, search_text
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    """

    matched_cnt = 0
    flagship_cnt = 0
    batch = []

    for r in all_rows:
        uk = str(r.get("唯一键", "")).strip()
        if not uk:
            continue
        company = str(r.get("单位名称", "")).strip()
        cnorm = norm_company(company)
        m = matcher.get(cnorm)
        if m:
            matched_cnt += 1
            if m["has_flagship"]:
                flagship_cnt += 1

        pub_date = excel_serial_to_iso(r.get("发布日期（筛选用）") or r.get("发布时间"))
        start_date = excel_serial_to_iso(r.get("开始日期"))
        ddl_date = excel_serial_to_iso(r.get("截止日期（筛选用）") or r.get("截止日期"))
        ddl_raw = str(r.get("截止日期", "")).strip()
        ddl_text = ddl_date if (ddl_date and re.match(r"^\d+(\.0)?$", ddl_raw)) else ddl_raw
        upd_date = excel_serial_to_iso(r.get("最后更新时间"))

        loc_raw = str(r.get("工作地址", "")).strip()
        loc_clean = clean_cities(loc_raw)
        deg_raw = str(r.get("学历要求", "")).strip()
        deg_norm = normalize_degree(deg_raw)
        jtype = str(r.get("类型", "")).strip()
        btags = classify_batch_tags(jtype)

        source_url = str(r.get("信息来源__url") or r.get("信息来源") or "").strip()
        apply_url = str(r.get("网申链接or邮箱__url") or r.get("网申链接or邮箱") or "").strip()

        views = key_views.get(uk, [])
        is_latest = 1 if "最新发布" in views else 0
        is_urgent = 1 if "即将截止" in views else 0
        is_intern = 1 if "实习岗位" in views else 0

        positions = str(r.get("岗位", "")).strip()
        majors = str(r.get("专业要求", "")).strip()
        ownership = str(r.get("性质", "")).strip()
        finance_tag = str(r.get("金融行业标签", "")).strip()
        cohort = str(r.get("招聘人数 | 应届生", "")).strip()
        rec_status = str(r.get("记录状态", "")).strip()
        link_audit = str(r.get("链接审核结论", "")).strip()

        search_text = f"{company} {m['employer_name'] if m else ''} {positions} {majors} {loc_clean} {ownership} {jtype} {cohort}".lower()

        batch.append((
            uk, company, cnorm, m["employer_name"] if m else "", m["master_id"] if m else None,
            m["has_flagship"] if m else 0, ownership, finance_tag, positions, majors,
            deg_raw, deg_norm, jtype, json.dumps(btags, ensure_ascii=False),
            loc_raw, loc_clean, cohort, pub_date, start_date, ddl_text, ddl_date,
            source_url, apply_url, upd_date, rec_status, link_audit,
            json.dumps(views, ensure_ascii=False), is_latest, is_urgent, is_intern, search_text
        ))

    con.executemany(insert_sql, batch)
    con.execute("INSERT OR REPLACE INTO jobs_meta(key, value) VALUES (?, ?)", ("view_counts", json.dumps(view_counts, ensure_ascii=False)))
    con.execute("INSERT OR REPLACE INTO jobs_meta(key, value) VALUES (?, ?)", ("view_order", json.dumps(VIEW_ORDER, ensure_ascii=False)))
    con.execute("INSERT OR REPLACE INTO jobs_meta(key, value) VALUES (?, ?)", ("updated_at", datetime.datetime.now().isoformat(timespec="seconds")))
    con.commit()
    con.close()

    print(f"Built {OUT_DB} ({OUT_DB.stat().st_size:,} bytes)")
    print(f"Total jobs: {len(batch):,}")
    print(f"Linked to existing career-web employers: {matched_cnt:,} rows (flagship 122: {flagship_cnt:,} rows)")
    print("View counts:", view_counts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("xlsx", nargs="?", help="Path to 2027 recruitment .xlsx file")
    ap.add_argument("--from-json", dest="from_json", help="Path to pre-parsed JSON")
    args = ap.parse_args()

    if args.from_json:
        parsed = json.loads(Path(args.from_json).read_text(encoding="utf-8"))
    elif args.xlsx:
        parsed = parse_xlsx_to_sheets(args.xlsx)
    else:
        raise SystemExit("Provide an .xlsx path or --from-json path")

    import_data(parsed)


if __name__ == "__main__":
    main()
