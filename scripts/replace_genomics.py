"""Replace Genomics (genetics) services in src/data/services.js and generate Supabase SQL batches from Genomics_TestList.xlsx + 8 Word docs."""

import json
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
EXCEL_PATH = ROOT / "Genomics_TestList.xlsx"
SERVICES_JS_PATH = ROOT / "src" / "data" / "services.js"
MIGRATION_PATH = ROOT / "supabase" / "migrations" / "20261211_replace_genomics_catalog.sql"
BATCH_DIR = ROOT / "supabase" / "migrations" / "genomics_batches"

DOC_MAP = {
    "HEGEN001": ROOT / "GeneMap360.docx",
    "HEGEN003": ROOT / "BiomeMap360.docx",
    "HEGEN005": ROOT / "PharmaWise360.docx",
    "HEGEN007": ROOT / "EpiAge360.docx",
    "HEGEN008": ROOT / "Healthspan360.docx",
    "HEGEN009": ROOT / "MitoVital360.docx",
    "HEGEN010": ROOT / "ExomeInsight360.docx",
    "HEGEN011": ROOT / "Genome360.docx",
}


def extract_docx_sections(docx_path: Path) -> dict:
    """Extract the 4 clinical sections from a Genomics Word doc."""
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    with zipfile.ZipFile(docx_path) as z:
        root = ET.fromstring(z.read("word/document.xml"))
    paras = [
        "".join(t.text or "" for t in p.findall(".//w:t", ns)).strip()
        for p in root.findall(".//w:p", ns)
    ]
    paras = [p for p in paras if p]

    sections = {"what_is": [], "what_checks": [], "why_rec": [], "what_results": []}
    current = None

    for p in paras:
        low = p.lower()
        if re.match(r"^(1\.\s+)?what does (this test|the test|this assessment) mean\??$", low):
            current = "what_is"
            continue
        if re.match(r"^(2\.\s+)?what does (it|genome 360) (check|assess)\??$", low):
            current = "what_checks"
            continue
        if re.match(r"^(3\.\s+)?why (might|is) (it|this test|whole genome sequencing|someone consider this assessment) (be )?(recommended|consider this assessment)\??$", low) or low.startswith("why might someone consider this assessment"):
            current = "why_rec"
            continue
        if re.match(r"^(4\.\s+)?what (do|can) the results tell you\??$", low):
            current = "what_results"
            continue
        if re.match(r"^(5\.\s+)?frequently asked questions", low) or low.startswith("important information before booking") or low.startswith("medical disclaimer") or low.startswith("seo "):
            current = None
            continue

        if current:
            sections[current].append(p)

    return {k: "\n\n".join(v) if v else None for k, v in sections.items()}


def slugify(text: str) -> str:
    text = str(text).lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    return text.strip("-")


def clean_str(val):
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() == "none" or "refer word doc" in s.lower():
        return None
    return s


def clean_num(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        return round(float(val), 2)
    s = str(val).strip()
    try:
        return round(float(s), 2)
    except ValueError:
        return None


def clean_code(val):
    if val is None:
        return None
    if isinstance(val, float) and val.is_integer():
        return str(int(val))
    s = str(val).strip()
    if s.endswith(".0") and s[:-2].isdigit():
        return s[:-2]
    return s or None


def sql_quote(val):
    if val is None:
        return "NULL"
    if isinstance(val, bool):
        return "TRUE" if val else "FALSE"
    if isinstance(val, (int, float)):
        return str(val)
    if isinstance(val, (list, dict)):
        escaped = json.dumps(val).replace("'", "''")
        return f"'{escaped}'::jsonb"
    escaped = str(val).replace("'", "''")
    return f"'{escaped}'"


def load_existing_services():
    content = SERVICES_JS_PATH.read_text(encoding="utf-8")
    cat_match = re.search(r"export const CATEGORIES = (\[.*?\]);", content, re.S)
    srv_match = re.search(r"export const ALL_SERVICES = (\[.*\]);", content, re.S)
    if not cat_match or not srv_match:
        raise RuntimeError("Could not parse CATEGORIES or ALL_SERVICES from src/data/services.js")
    return json.loads(cat_match.group(1)), json.loads(srv_match.group(1))


def parse_genomics(existing_slugs: set):
    doc_cache = {ucode: extract_docx_sections(path) for ucode, path in DOC_MAP.items() if path.exists()}

    wb = openpyxl.load_workbook(EXCEL_PATH, read_only=True, data_only=True)
    ws = wb["FINAL_ToBeUploaded"]
    rows = list(ws.iter_rows(values_only=True))

    public_items = []
    db_items = []
    slug_set = set(existing_slugs)

    for r in rows[2:]:
        ucode = clean_str(r[0])           # Yellow Col 1: Universal Service Code
        provider = clean_str(r[1]) or "Health Express"
        item_type = clean_str(r[3]) or "Genomics"
        code = clean_code(r[4])           # Yellow Col 5: Service Code
        name = clean_str(r[5])            # Col 6: Exact Panel / Test Name
        if not name:
            continue

        assigned_cat = clean_str(r[6]) or "Genomics"
        ux_placement = clean_str(r[7])    # Yellow Col 8: UX/UI Placement (backend instruction)
        card_badge = clean_str(r[8])      # Col 9: Card Badge
        sample = clean_str(r[9])          # Col 10: Sample Type
        tat = clean_str(r[10])            # Col 11: Turnaround Time (TAT)
        raw_slug = clean_str(r[11])       # Col 12: SEO URL Slug
        seo_meta = clean_str(r[12])       # Yellow Col 13: SEO Meta Description (backend only)
        card_summary = clean_str(r[13])   # Col 14: Patient-Friendly Card Summary
        mrp = clean_num(r[14]) or 0.0     # Col 15: List Price
        hc_note = clean_str(r[15])        # Col 16: Home Collection
        prep = clean_str(r[16])           # Col 17: Patient Preparation*

        doc_data = doc_cache.get(ucode, {})
        what_is = doc_data.get("what_is") or clean_str(r[17]) or card_summary
        what_checks = doc_data.get("what_checks") or clean_str(r[18])
        why_rec = doc_data.get("why_rec") or clean_str(r[19])
        what_results = doc_data.get("what_results") or clean_str(r[20])

        b2b_price = clean_num(r[21])      # Yellow Col 22: Lab to Lab Price (admin only)
        disc_price = clean_num(r[22])     # Col 23: Discounted Price
        important_info = clean_str(r[23]) # Col 24: Important Information Before Booking

        selling_price = disc_price if disc_price is not None else mrp
        disc_pct = None
        if mrp and selling_price and mrp > selling_price:
            pct = round(((mrp - selling_price) / mrp) * 100)
            if pct > 0:
                disc_pct = f"{pct}%"

        hc_lower = (hc_note or "").lower()
        home_collection = hc_lower.startswith("yes") or hc_lower.startswith("possible")

        base_slug = slugify(raw_slug or f"{name}-{provider}-{code or ucode or ''}")
        slug = base_slug
        idx = 1
        while slug in slug_set:
            slug = f"{base_slug}-{idx}"
            idx += 1
        slug_set.add(slug)

        overview_parts = [p for p in [what_is, what_checks] if p]
        overview = "\n\n".join(overview_parts) if overview_parts else card_summary

        # Public object: EXCLUDES all 5 yellow/backend-only columns
        public_obj = {
            "id": slug,
            "slug": slug,
            "name": name,
            "category_id": "genetics",
            "category_name": "Genomics",
            "subcategory": assigned_cat,
            "item_type": item_type,
            "provider": provider,
            "card_badge": card_badge or item_type,
            "card_summary": card_summary,
            "description": what_is,
            "overview": overview,
            "what_does_it_check": what_checks,
            "why_it_is_done": why_rec,
            "what_results_tell": what_results,
            "mrp": mrp,
            "price": mrp,
            "selling_price": selling_price,
            "discount_price": selling_price,
            "discount_percentage": disc_pct,
            "turnaround_time": tat or "Contact for TAT",
            "patient_preparation": prep,
            "preparation": prep,
            "specimen_type": sample,
            "sample_type": sample or "Blood / Saliva",
            "home_collection_available": home_collection,
            "home_collection_note": hc_note,
            "centre_visit_required": False,
            "service_type": "genetics",
            "source": "Genomics_TestList",
        }
        public_items.append(public_obj)

        # DB object: includes backend/admin-only yellow fields + important_info
        db_obj = dict(public_obj)
        db_obj["universal_service_code"] = ucode
        db_obj["service_code"] = code
        db_obj["ux_placement"] = ux_placement
        db_obj["seo_meta_description"] = seo_meta
        db_obj["b2b_price"] = b2b_price
        db_obj["important_info"] = important_info
        db_items.append(db_obj)

    return public_items, db_items


def build_batch_insert_sql(batch: list[dict]) -> str:
    cols = (
        "slug, service_code, universal_service_code, service_name,\n"
        "  category_id, category_name, subcategory, provider, card_badge, ux_placement, seo_meta_description,\n"
        "  description, overview, what_does_it_check, why_it_is_done, what_results_tell,\n"
        "  mrp, selling_price, b2b_price, discount_percentage,\n"
        "  turnaround_time, patient_preparation, specimen_type, home_collection_available, home_collection_note,\n"
        "  centre_visit_required, parameters, parameters_count, service_type, source, active"
    )
    value_rows = []
    for s in batch:
        row_sql = (
            f"  ({sql_quote(s['slug'])}, {sql_quote(s['service_code'])}, {sql_quote(s['universal_service_code'])}, {sql_quote(s['name'])}, "
            f"{sql_quote(s['category_id'])}, {sql_quote(s['category_name'])}, {sql_quote(s['subcategory'])}, {sql_quote(s['provider'])}, {sql_quote(s['card_badge'])}, {sql_quote(s['ux_placement'])}, {sql_quote(s['seo_meta_description'])}, "
            f"{sql_quote(s['description'])}, {sql_quote(s['overview'])}, {sql_quote(s['what_does_it_check'])}, {sql_quote(s['why_it_is_done'])}, {sql_quote(s['what_results_tell'])}, "
            f"{sql_quote(s['mrp'])}, {sql_quote(s['selling_price'])}, {sql_quote(s['b2b_price'])}, {sql_quote(s['discount_percentage'])}, "
            f"{sql_quote(s['turnaround_time'])}, {sql_quote(s['patient_preparation'])}, {sql_quote(s['specimen_type'])}, {sql_quote(s['home_collection_available'])}, {sql_quote(s['home_collection_note'])}, "
            f"{sql_quote(s['centre_visit_required'])}, '[]'::jsonb, 0, {sql_quote(s['service_type'])}, {sql_quote(s['source'])}, TRUE)"
        )
        value_rows.append(row_sql)

    return (
        f"INSERT INTO public.services (\n  {cols}\n) VALUES\n"
        + ",\n".join(value_rows)
        + """
ON CONFLICT (slug) DO UPDATE SET
  service_code = EXCLUDED.service_code,
  universal_service_code = EXCLUDED.universal_service_code,
  service_name = EXCLUDED.service_name,
  subcategory = EXCLUDED.subcategory,
  provider = EXCLUDED.provider,
  card_badge = EXCLUDED.card_badge,
  ux_placement = EXCLUDED.ux_placement,
  seo_meta_description = EXCLUDED.seo_meta_description,
  description = EXCLUDED.description,
  overview = EXCLUDED.overview,
  what_does_it_check = EXCLUDED.what_does_it_check,
  why_it_is_done = EXCLUDED.why_it_is_done,
  what_results_tell = EXCLUDED.what_results_tell,
  mrp = EXCLUDED.mrp,
  selling_price = EXCLUDED.selling_price,
  b2b_price = EXCLUDED.b2b_price,
  discount_percentage = EXCLUDED.discount_percentage,
  turnaround_time = EXCLUDED.turnaround_time,
  patient_preparation = EXCLUDED.patient_preparation,
  specimen_type = EXCLUDED.specimen_type,
  home_collection_available = EXCLUDED.home_collection_available,
  home_collection_note = EXCLUDED.home_collection_note,
  active = TRUE,
  updated_at = now();"""
    )


def main():
    categories, existing_services = load_existing_services()
    non_genetics = [s for s in existing_services if s.get("category_id") != "genetics"]
    existing_slugs = {s["slug"] for s in non_genetics if s.get("slug")}

    public_gen, db_gen = parse_genomics(existing_slugs)
    combined_public = non_genetics + public_gen

    counts = {}
    providers = set()
    for s in combined_public:
        cid = s.get("category_id")
        counts[cid] = counts.get(cid, 0) + 1
        if s.get("provider"):
            providers.add(s["provider"])

    for cat in categories:
        cat["count"] = counts.get(cat["id"], 0)
    providers_list = sorted(providers)

    js_content = (
        f"// Normalized Health Express Service Catalog ({len(combined_public)} Services)\n"
        f"// Lab Tests, Radiology & Genomics ({len(public_gen)}) updated; yellow admin-only columns excluded from public bundle.\n\n"
        f"export const CATEGORIES = {json.dumps(categories, indent=2)};\n\n"
        f"export const PROVIDERS = {json.dumps(providers_list, indent=2)};\n\n"
        f"export const ALL_SERVICES = {json.dumps(combined_public, indent=2)};\n"
    )
    SERVICES_JS_PATH.write_text(js_content, encoding="utf-8")
    print(f"Updated {SERVICES_JS_PATH}: {len(public_gen)} genomics + {len(non_genetics)} other = {len(combined_public)} total")

    schema_delete_sql = """-- ============================================================
-- HEALTH EXPRESS — REPLACE GENOMICS (GENETICS) CATALOG
-- Replaces existing genetics rows with 181 new records from Genomics_TestList.xlsx + 8 Word docs
-- ============================================================

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS card_badge TEXT NULL,
  ADD COLUMN IF NOT EXISTS ux_placement TEXT NULL,
  ADD COLUMN IF NOT EXISTS seo_meta_description TEXT NULL;

DELETE FROM public.services WHERE category_id = 'genetics';
"""

    batch_size = 95
    batch_sqls = [build_batch_insert_sql(db_gen[i : i + batch_size]) for i in range(0, len(db_gen), batch_size)]
    shared_info = next((s["important_info"] for s in db_gen if s.get("important_info")), None)
    info_sql = (
        f"UPDATE public.services SET important_info = {sql_quote(shared_info)}, updated_at = now() WHERE category_id = 'genetics';\n"
        if shared_info
        else ""
    )

    MIGRATION_PATH.write_text(schema_delete_sql + "\n" + "\n\n".join(batch_sqls) + "\n\n" + info_sql, encoding="utf-8")
    print(f"Written migration to {MIGRATION_PATH} ({len(db_gen)} inserts)")

    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    for old_file in BATCH_DIR.glob("*.sql"):
        old_file.unlink()

    (BATCH_DIR / "batch_00_delete_genomics.sql").write_text(schema_delete_sql, encoding="utf-8")
    for idx, sql_text in enumerate(batch_sqls, 1):
        (BATCH_DIR / f"batch_{idx:02d}_genomics.sql").write_text(sql_text + "\n", encoding="utf-8")
    if info_sql:
        (BATCH_DIR / f"batch_{len(batch_sqls) + 1:02d}_genomics_important_info.sql").write_text(info_sql, encoding="utf-8")
    print(f"Written batched SQL files to {BATCH_DIR}")


if __name__ == "__main__":
    main()
