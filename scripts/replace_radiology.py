"""Replace Radiology (imaging) services in src/data/services.js and generate Supabase SQL batches from Cadabams_Radiology_MRP.xlsx."""

import json
import re
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
EXCEL_PATH = ROOT / "Cadabams_Radiology_MRP.xlsx"
SERVICES_JS_PATH = ROOT / "src" / "data" / "services.js"
MIGRATION_PATH = ROOT / "supabase" / "migrations" / "20261211_replace_radiology_catalog.sql"
BATCH_DIR = ROOT / "supabase" / "migrations" / "radiology_batches"


def slugify(text: str) -> str:
    text = str(text).lower().strip()
    text = re.sub(r"[^\w\s-]", "", text)
    text = re.sub(r"[\s_-]+", "-", text)
    return text.strip("-")


def clean_str(val):
    if val is None:
        return None
    s = str(val).strip()
    if not s or s.lower() == "none":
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


def parse_radiology(existing_slugs: set):
    wb = openpyxl.load_workbook(EXCEL_PATH, read_only=True, data_only=True)
    ws = wb["Imaging"]
    rows = list(ws.iter_rows(values_only=True))

    public_items = []
    db_items = []
    slug_set = set(existing_slugs)

    for r in rows[1:]:
        ucode = clean_str(r[0])           # Yellow Col 1: Universal Service Code
        provider = clean_str(r[1]) or "Cadabams"
        cat_label = clean_str(r[2]) or "Radiology"
        code = clean_code(r[3])           # Yellow Col 4: Service Code
        name = clean_str(r[4])            # Col 5: Service Name
        if not name:
            continue

        mrp = clean_num(r[5]) or 0.0      # Col 6: List Price
        what_is = clean_str(r[6])         # Col 7: What is this test?
        what_checks = clean_str(r[7])     # Col 8: What does it check?
        why_rec = clean_str(r[8])         # Col 9: Why might it be recommended?
        what_results = clean_str(r[9])    # Col 10: What can the results tell you?
        important_info = clean_str(r[10]) # Col 11: Important Information Before Booking

        base_slug = slugify(f"{name}-{provider}-{code or ucode or ''}")
        slug = base_slug
        idx = 1
        while slug in slug_set:
            slug = f"{base_slug}-{idx}"
            idx += 1
        slug_set.add(slug)

        overview_parts = [p for p in [what_is, what_checks] if p]
        overview = " ".join(overview_parts) if overview_parts else None

        # Public object: STRICTLY EXCLUDES both yellow columns (universal_service_code & service_code)
        public_obj = {
            "id": slug,
            "slug": slug,
            "name": name,
            "category_id": "imaging",
            "category_name": "Radiology",
            "subcategory": cat_label,
            "provider": provider,
            "description": what_is,
            "overview": overview,
            "what_does_it_check": what_checks,
            "why_it_is_done": why_rec,
            "what_results_tell": what_results,
            "mrp": mrp,
            "price": mrp,
            "selling_price": mrp,
            "discount_price": mrp,
            "discount_percentage": None,
            "turnaround_time": "24–48 Hours",
            "patient_preparation": "Carry doctor's prescription and previous scan/report history if applicable.",
            "preparation": "Carry doctor's prescription and previous scan/report history if applicable.",
            "specimen_type": "Imaging Scan",
            "sample_type": "Imaging Scan",
            "home_collection_available": False,
            "centre_visit_required": True,
            "service_type": "scan",
            "source": "Cadabams_Radiology_MRP",
        }
        public_items.append(public_obj)

        # DB object: includes both yellow columns for Admin Panel + important_info
        db_obj = dict(public_obj)
        db_obj["universal_service_code"] = ucode
        db_obj["service_code"] = code
        db_obj["important_info"] = important_info
        db_items.append(db_obj)

    return public_items, db_items


def build_batch_insert_sql(batch: list[dict]) -> str:
    cols = (
        "slug, service_code, universal_service_code, service_name,\n"
        "  category_id, category_name, subcategory, provider,\n"
        "  description, overview, what_does_it_check, why_it_is_done, what_results_tell,\n"
        "  mrp, selling_price, discount_percentage,\n"
        "  turnaround_time, patient_preparation, specimen_type, home_collection_available,\n"
        "  centre_visit_required, parameters, parameters_count, service_type, source, active"
    )
    value_rows = []
    for s in batch:
        row_sql = (
            f"  ({sql_quote(s['slug'])}, {sql_quote(s['service_code'])}, {sql_quote(s['universal_service_code'])}, {sql_quote(s['name'])}, "
            f"{sql_quote(s['category_id'])}, {sql_quote(s['category_name'])}, {sql_quote(s['subcategory'])}, {sql_quote(s['provider'])}, "
            f"{sql_quote(s['description'])}, {sql_quote(s['overview'])}, {sql_quote(s['what_does_it_check'])}, {sql_quote(s['why_it_is_done'])}, {sql_quote(s['what_results_tell'])}, "
            f"{sql_quote(s['mrp'])}, {sql_quote(s['selling_price'])}, {sql_quote(s['discount_percentage'])}, "
            f"{sql_quote(s['turnaround_time'])}, {sql_quote(s['patient_preparation'])}, {sql_quote(s['specimen_type'])}, {sql_quote(s['home_collection_available'])}, "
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
  provider = EXCLUDED.provider,
  description = EXCLUDED.description,
  overview = EXCLUDED.overview,
  what_does_it_check = EXCLUDED.what_does_it_check,
  why_it_is_done = EXCLUDED.why_it_is_done,
  what_results_tell = EXCLUDED.what_results_tell,
  mrp = EXCLUDED.mrp,
  selling_price = EXCLUDED.selling_price,
  turnaround_time = EXCLUDED.turnaround_time,
  patient_preparation = EXCLUDED.patient_preparation,
  specimen_type = EXCLUDED.specimen_type,
  home_collection_available = EXCLUDED.home_collection_available,
  centre_visit_required = EXCLUDED.centre_visit_required,
  active = TRUE,
  updated_at = now();"""
    )


def main():
    categories, existing_services = load_existing_services()

    # Keep all non-imaging services untouched
    non_imaging = [s for s in existing_services if s.get("category_id") != "imaging"]
    existing_slugs = {s["slug"] for s in non_imaging if s.get("slug")}

    public_rad, db_rad = parse_radiology(existing_slugs)
    combined_public = non_imaging + public_rad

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
        f"// Lab Tests & Radiology ({len(public_rad)}) updated; yellow admin-only columns excluded from public bundle.\n\n"
        f"export const CATEGORIES = {json.dumps(categories, indent=2)};\n\n"
        f"export const PROVIDERS = {json.dumps(providers_list, indent=2)};\n\n"
        f"export const ALL_SERVICES = {json.dumps(combined_public, indent=2)};\n"
    )
    SERVICES_JS_PATH.write_text(js_content, encoding="utf-8")
    print(f"Updated {SERVICES_JS_PATH}: {len(public_rad)} radiology + {len(non_imaging)} other = {len(combined_public)} total")

    delete_sql = """-- ============================================================
-- HEALTH EXPRESS — REPLACE RADIOLOGY (IMAGING) CATALOG
-- Deletes existing imaging rows and inserts 417 new records from Cadabams_Radiology_MRP.xlsx
-- ============================================================

DELETE FROM public.services WHERE category_id = 'imaging';
"""
    batch_size = 140
    batch_sqls = [build_batch_insert_sql(db_rad[i : i + batch_size]) for i in range(0, len(db_rad), batch_size)]
    shared_info = next((s["important_info"] for s in db_rad if s.get("important_info")), None)
    info_sql = (
        f"UPDATE public.services SET important_info = {sql_quote(shared_info)}, updated_at = now() WHERE category_id = 'imaging';\n"
        if shared_info
        else ""
    )

    MIGRATION_PATH.write_text(delete_sql + "\n" + "\n\n".join(batch_sqls) + "\n\n" + info_sql, encoding="utf-8")
    print(f"Written migration to {MIGRATION_PATH} ({len(db_rad)} inserts)")

    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    for old_file in BATCH_DIR.glob("*.sql"):
        old_file.unlink()

    (BATCH_DIR / "batch_00_delete_radiology.sql").write_text(delete_sql, encoding="utf-8")
    for idx, sql_text in enumerate(batch_sqls, 1):
        (BATCH_DIR / f"batch_{idx:02d}_radiology.sql").write_text(sql_text + "\n", encoding="utf-8")
    if info_sql:
        (BATCH_DIR / f"batch_{len(batch_sqls) + 1:02d}_radiology_important_info.sql").write_text(info_sql, encoding="utf-8")
    print(f"Written batched SQL files to {BATCH_DIR}")


if __name__ == "__main__":
    main()
