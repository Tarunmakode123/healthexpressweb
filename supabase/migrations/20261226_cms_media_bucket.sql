-- ============================================================================
-- HealthExpress — Production Admin CMS Media Bucket
-- Migration: 20261226_cms_media_bucket.sql
--
-- Features:
--   1. Public Storage Bucket `cms-media` (5 MB max, images only) for Doctor
--      portraits, Blog covers, and Homepage banners uploaded from Admin Panel.
--   2. Strict RLS: Public read; Admin-only insert/update/delete via check_is_admin().
-- ============================================================================

BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'cms-media',
  'cms-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];

DROP POLICY IF EXISTS "Public can view cms media" ON storage.objects;
CREATE POLICY "Public can view cms media"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'cms-media');

DROP POLICY IF EXISTS "Admin can upload cms media" ON storage.objects;
CREATE POLICY "Admin can upload cms media"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'cms-media' AND public.check_is_admin() = true);

DROP POLICY IF EXISTS "Admin can update cms media" ON storage.objects;
CREATE POLICY "Admin can update cms media"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'cms-media' AND public.check_is_admin() = true);

DROP POLICY IF EXISTS "Admin can delete cms media" ON storage.objects;
CREATE POLICY "Admin can delete cms media"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'cms-media' AND public.check_is_admin() = true);

COMMIT;
