"""Replace lab tests in src/data/services.js and generate Supabase SQL migrations from LabTest_Detailed_Upload.xlsx."""

import json
import re
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent.parent
EXCEL_PATH = ROOT / "LabTest_Detailed_Upload.xlsx"
SERVICES_JS_PATH = ROOT / "src" / "data" / "services.js"
MIGRATION_PATH = ROOT / "supabase" / "migrations" / "20261211_replace_lab_tests_catalog.sql"
BATCH_DIR = ROOT / "supabase" / "migrations" / "lab_test_batches"

YELLOW_FIELDS = {"b2b_price", "universal_service_code", "internal_lab_label"}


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
    categories = json.loads(cat_match.group(1))
    all_services = json.loads(srv_match.group(1))
    return categories, all_services


def parse_new_lab_tests(existing_slugs: set):
    wb = openpyxl.load_workbook(EXCEL_PATH, read_only=True, data_only=True)
    ws = wb["LabSpring_AHM_LabTest"]
    rows = list(ws.iter_rows(values_only=True))

    public_labs = []
    db_labs = []
    slug_set = set(existing_slugs)

    for r in rows[1:]:
        ucode = clean_str(r[0])           # Yellow Col 1: Universal Service Code
        provider = clean_str(r[1]) or "LabSpring"
        internal_label = clean_str(r[2])  # Yellow Col 3: Lab to Lab Price (label: 'Lab Test')
        code = clean_code(r[3])           # Col 4: Service Code
        name = clean_str(r[4])            # Col 5: Service Name
        if not name:
            continue

        mrp = clean_num(r[5])             # Col 6: List Price
        sample = clean_str(r[6])          # Col 7: Specimen / Sample Type*
        hc_note = clean_str(r[7])         # Col 8: Home Collection
        prep = clean_str(r[8])            # Col 9: Patient Preparation*
        tat = clean_str(r[9])             # Col 10: Turnaround Time
        what_is = clean_str(r[10])        # Col 11: What is this test?
        what_checks = clean_str(r[11])    # Col 12: What does it check?
        why_rec = clean_str(r[12])        # Col 13: Why might it be recommended?
        what_results = clean_str(r[13])   # Col 14: What can the results tell you?
        b2b_price = clean_num(r[14])      # Yellow Col 15: Lab to Lab Price (numeric)
        disc_price = clean_num(r[15])     # Col 16: Discounted Price
        important_info = clean_str(r[16]) # Col 17: Important Information Before Booking

        selling_price = disc_price if disc_price is not None else (mrp if mrp is not None else 0.0)
        if mrp is None:
            mrp = selling_price

        hc_lower = (hc_note or "").lower()
        home_collection = hc_lower.startswith("yes") or hc_lower.startswith("possible")

        disc_pct = None
        if mrp and selling_price and mrp > selling_price:
            pct = round(((mrp - selling_price) / mrp) * 100)
            if pct > 0:
                disc_pct = f"{pct}%"

        base_slug = slugify(f"{name}-{provider}-{code or ucode or ''}")
        slug = base_slug
        idx = 1
        while slug in slug_set:
            slug = f"{base_slug}-{idx}"
            idx += 1
        slug_set.add(slug)

        overview_parts = [p for p in [what_is, what_checks] if p]
        overview = " ".join(overview_parts) if overview_parts else None

        # Public object (STRICTLY EXCLUDES the 3 yellow columns)
        public_obj = {
            "id": slug,
            "slug": slug,
            "service_code": code,
            "name": name,
            "category_id": "lab-tests",
            "category_name": "Lab Tests",
            "subcategory": "Lab Test",
            "provider": provider,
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
            "sample_type": sample or "Standard Specimen",
            "home_collection_available": home_collection,
            "home_collection_note": hc_note,
            "centre_visit_required": False,
            "service_type": "lab",
            "source": "LabSpring_AHM_LabTest",
        }
        public_labs.append(public_obj)

        # DB object (includes the 3 yellow columns for backend/admin panel + important_info)
        db_obj = dict(public_obj)
        db_obj["important_info"] = important_info
        db_obj["universal_service_code"] = ucode
        db_obj["internal_lab_label"] = internal_label
        db_obj["b2b_price"] = b2b_price
        db_labs.append(db_obj)

    return public_labs, db_labs


def build_batch_insert_sql(batch: list[dict]) -> str:
    cols = (
        "slug, service_code, universal_service_code, internal_lab_label, service_name,\n"
        "  category_id, category_name, subcategory, provider,\n"
        "  description, overview, what_does_it_check, why_it_is_done, what_results_tell,\n"
        "  mrp, selling_price, b2b_price, discount_percentage,\n"
        "  turnaround_time, patient_preparation, specimen_type, home_collection_available, home_collection_note,\n"
        "  centre_visit_required, parameters, parameters_count, service_type, source, active"
    )
    value_rows = []
    for s in batch:
        row_sql = (
            f"  ({sql_quote(s['slug'])}, {sql_quote(s['service_code'])}, {sql_quote(s['universal_service_code'])}, {sql_quote(s['internal_lab_label'])}, {sql_quote(s['name'])}, "
            f"{sql_quote(s['category_id'])}, {sql_quote(s['category_name'])}, {sql_quote(s['subcategory'])}, {sql_quote(s['provider'])}, "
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
  internal_lab_label = EXCLUDED.internal_lab_label,
  service_name = EXCLUDED.service_name,
  provider = EXCLUDED.provider,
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

    # Keep all non-lab-test services and strip any internal yellow fields from public JS
    non_lab_services = []
    for svc in existing_services:
        if svc.get("category_id") == "lab-tests":
            continue
        cleaned = {k: v for k, v in svc.items() if k not in YELLOW_FIELDS}
        non_lab_services.append(cleaned)

    existing_slugs = {s["slug"] for s in non_lab_services if s.get("slug")}
    public_labs, db_labs = parse_new_lab_tests(existing_slugs)

    combined_public = public_labs + non_lab_services

    # Recalculate category counts & providers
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
        f"// Lab Tests ({len(public_labs)}) updated from LabTest_Detailed_Upload.xlsx; yellow internal columns excluded from public bundle.\n\n"
        f"export const CATEGORIES = {json.dumps(categories, indent=2)};\n\n"
        f"export const PROVIDERS = {json.dumps(providers_list, indent=2)};\n\n"
        f"export const ALL_SERVICES = {json.dumps(combined_public, indent=2)};\n"
    )
    SERVICES_JS_PATH.write_text(js_content, encoding="utf-8")
    print(f"Updated {SERVICES_JS_PATH}: {len(public_labs)} lab tests + {len(non_lab_services)} other services = {len(combined_public)} total")

    # Build SQL migration
    schema_header = """-- ============================================================
-- HEALTH EXPRESS — REPLACE LAB TESTS CATALOG MIGRATION
-- Replaces existing lab-tests records with 3,469 new records from LabTest_Detailed_Upload.xlsx
-- Adds admin-only columns: universal_service_code, internal_lab_label (plus existing b2b_price)
-- ============================================================

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS universal_service_code TEXT NULL,
  ADD COLUMN IF NOT EXISTS internal_lab_label TEXT NULL,
  ADD COLUMN IF NOT EXISTS what_does_it_check TEXT NULL,
  ADD COLUMN IF NOT EXISTS why_it_is_done TEXT NULL,
  ADD COLUMN IF NOT EXISTS what_results_tell TEXT NULL,
  ADD COLUMN IF NOT EXISTS important_info TEXT NULL,
  ADD COLUMN IF NOT EXISTS home_collection_note TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_services_universal_code ON public.services(universal_service_code);

-- Remove all existing lab-tests records before uploading the new catalog
DELETE FROM public.services WHERE category_id = 'lab-tests';
"""

    batch_size = 250
    batch_sqls = [build_batch_insert_sql(db_labs[i : i + batch_size]) for i in range(0, len(db_labs), batch_size)]
    shared_important_info = next((s["important_info"] for s in db_labs if s.get("important_info")), None)
    important_info_sql = (
        f"UPDATE public.services SET important_info = {sql_quote(shared_important_info)}, updated_at = now() WHERE category_id = 'lab-tests';\n"
        if shared_important_info
        else ""
    )

    MIGRATION_PATH.write_text(
        schema_header + "\n" + "\n\n".join(batch_sqls) + "\n\n" + important_info_sql,
        encoding="utf-8",
    )
    print(f"Written full migration to {MIGRATION_PATH} ({len(db_labs)} inserts)")

    # Also write compact 500-row batches for easy SQL Editor execution
    BATCH_DIR.mkdir(parents=True, exist_ok=True)
    for old_file in BATCH_DIR.glob("*.sql"):
        old_file.unlink()

    (BATCH_DIR / "batch_00_schema_and_delete.sql").write_text(schema_header, encoding="utf-8")
    for idx, sql_text in enumerate(batch_sqls, 1):
        batch_file = BATCH_DIR / f"batch_{idx:02d}_lab_tests.sql"
        batch_file.write_text(sql_text + "\n", encoding="utf-8")
    if important_info_sql:
        (BATCH_DIR / f"batch_{len(batch_sqls) + 1:02d}_important_info.sql").write_text(important_info_sql, encoding="utf-8")
    print(f"Written batched SQL files to {BATCH_DIR}")


if __name__ == "__main__":
    main()
