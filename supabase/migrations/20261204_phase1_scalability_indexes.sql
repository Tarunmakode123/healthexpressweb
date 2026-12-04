-- ============================================================================
-- Phase 1 Scalability: Composite & Lookup Database Indexes
-- Safe, idempotent (IF NOT EXISTS) indexes for high-concurrency queries.
-- ============================================================================

-- 1. Collection Jobs (Admin Dispatch pagination + city/status filtering)
CREATE INDEX IF NOT EXISTS idx_collection_jobs_status_created
  ON public.collection_jobs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_collection_jobs_phleb_status_date
  ON public.collection_jobs (phlebotomist_id, status, scheduled_date);

CREATE INDEX IF NOT EXISTS idx_collection_jobs_created_desc
  ON public.collection_jobs (created_at DESC);

-- 2. Orders (Admin Orders, Customer Dashboard, Order Tracking)
CREATE INDEX IF NOT EXISTS idx_orders_user_created_desc
  ON public.orders (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status_created_desc
  ON public.orders (order_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_code
  ON public.orders (order_code);

-- 3. Patients (Fast lookup by phone / email / user_id)
CREATE INDEX IF NOT EXISTS idx_patients_user_id
  ON public.patients (user_id);

CREATE INDEX IF NOT EXISTS idx_patients_phone_e164
  ON public.patients (phone_e164);

CREATE INDEX IF NOT EXISTS idx_patients_email_lower
  ON public.patients (LOWER(email));

-- 4. Phlebotomists (Fast duplicate check & dispatch roster)
CREATE INDEX IF NOT EXISTS idx_phlebotomists_phone
  ON public.phlebotomists (phone);

CREATE INDEX IF NOT EXISTS idx_phlebotomists_email_lower
  ON public.phlebotomists (LOWER(email));

-- 5. Services Catalog (Fast active category & price filtering)
CREATE INDEX IF NOT EXISTS idx_services_active_category
  ON public.services (active, category_id, updated_at DESC);
