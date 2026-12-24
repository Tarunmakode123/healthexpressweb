# Health Express Platform

Full-stack healthcare diagnostics, home care, telemedicine, and patient coordination platform (`healthexpress.care`).

For a detailed breakdown of **Frontend, Backend/API, Database, AI, Mobile, and CI/CD**, see **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**.

## Quick Stack Overview

| Layer | Technology | Location |
|---|---|---|
| **Frontend Web** | React 19, Vite, Tailwind CSS v4, React Router | `src/` |
| **Backend / API** | Supabase Edge Functions (Deno) + Node handlers | `supabase/functions/`, `api/`, `src/server/` |
| **Database** | PostgreSQL (Supabase) + RLS + SQL migrations | `supabase/schema.sql`, `supabase/migrations/` |
| **AI Assistant** | Health Express AI Chat & Voice | `src/components/chat/`, `supabase/functions/ai-chat/`, `ai-voice/` |
| **Mobile App** | Capacitor Android | `android/`, `capacitor.config.*` |
| **SEO & Deployment** | Static Route Prerendering + GitHub Actions → Hostinger | `scripts/prerender-seo.js`, `.github/workflows/` |

## Common Commands

```bash
npm run dev       # Start local Vite dev server
npm run lint      # Run oxlint across src/
npm run build     # Build production dist/ + prerender 4,400+ SEO HTML routes + sitemap.xml
npm run cap:sync  # Build web bundle and sync Capacitor Android project
```
