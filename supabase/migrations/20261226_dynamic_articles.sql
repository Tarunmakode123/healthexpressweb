-- ============================================================================
-- HealthExpress — Phase 4 CMS: Dynamic Health Library & Blogs
-- Migration: 20261226_dynamic_articles.sql
--
-- Features:
--   1. `public.articles` table for creating, editing, featuring, and hiding
--      Health Library blog articles from the Admin Panel.
--   2. Strict RLS: Public can view active articles; Admin (`check_is_admin()`)
--      can manage all articles.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NULL,
  category text NOT NULL DEFAULT 'Diagnostics',
  read_time text NOT NULL DEFAULT '4 min read',
  published_date text NOT NULL DEFAULT to_char(now(), 'Month DD, YYYY'),
  author text NOT NULL DEFAULT 'Health Express Editorial Team',
  verified boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  image text NULL,
  related_test text NULL,
  key_takeaways text[] NOT NULL DEFAULT '{}'::text[],
  faqs jsonb NOT NULL DEFAULT '[]'::jsonb,
  content text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_articles_active_category ON public.articles(is_active, category);
CREATE INDEX IF NOT EXISTS idx_articles_slug ON public.articles(slug);

ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active articles" ON public.articles;
CREATE POLICY "Public can view active articles"
  ON public.articles
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Admin can manage articles" ON public.articles;
CREATE POLICY "Admin can manage articles"
  ON public.articles
  FOR ALL
  TO authenticated
  USING (public.check_is_admin() = true)
  WITH CHECK (public.check_is_admin() = true);

GRANT SELECT ON public.articles TO anon, authenticated;
GRANT ALL ON public.articles TO authenticated, service_role;

COMMIT;
