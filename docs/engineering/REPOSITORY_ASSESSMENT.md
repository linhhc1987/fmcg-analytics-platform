# Repository Assessment

**Project:** EA IP / FMCG Analytics Platform  
**Repository:** `fmcg-analytics-platform`  
**Branch inspected:** `main` (clean working tree at audit time)  
**HEAD at audit:** `14d3be4` — Sync full local workspace to GitHub  
**Remote:** `https://github.com/linhhc1987/fmcg-analytics-platform.git`  
**Audit date:** 27 November 2026  
**Method:** Static inspection of the local repository only.

This audit did not modify application code, configuration, the database, or Git history. Dependencies were not installed. The application was not started. No production service, Supabase project, or live URL was contacted. Secret values are not reproduced in this document.

Findings are marked **Verified** (observed in source, config, or Git metadata) or **Assumption** (not executed or not confirmed against a running system).

---

## Technology Stack

### Verified

| Layer | What is in the repository |
| --- | --- |
| Frontend | React 19, TypeScript 5.8 (`strict`), TanStack Start 1.168.32, TanStack Router 1.170.18, TanStack Query 5, Vite 8.1.5 |
| UI | Tailwind CSS 4, shadcn/ui (`components.json`, style `new-york`), Radix UI, Recharts 2.15, Lucide, Sonner, React Hook Form, Zod |
| Spreadsheet preview | `xlsx` 0.18.5, parsed in the browser (`src/lib/parse-spreadsheet.ts`) |
| Analytical reads | `@supabase/supabase-js` 2.112.4. The browser client uses a publishable key (`src/integrations/supabase/client.ts`) |
| Analytical writes (import) | A separate FastAPI application in `main.py` (pandas, psycopg2). The UI calls it from `src/lib/api.ts` at `VITE_API_BASE_URL`, defaulting to `http://127.0.0.1:8000` |
| Database (Supabase) | Three SQL files under `supabase/migrations/`. Generated types in `src/integrations/supabase/types.ts` report PostgREST `14.17`. `supabase/config.toml` contains a Supabase project id |
| Database (FastAPI) | Hardcoded local Postgres connection in `main.py`: database `enterprise_olap_db`, user `postgres`, host `localhost`, port `5432`. A plaintext password is present in that file and is intentionally omitted here |
| Package scripts | `dev` (`vite dev`), `build`, `build:dev`, `preview`, `lint` (`eslint .`), `format` (`prettier --write .`). There is no `test` script |
| Package managers | Both `package-lock.json` and `bun.lock` are present. `bunfig.toml` sets a 24-hour minimum release age. `README.md` instructs developers to use npm |
| Scaffold | `.lovable/project.json` template is `tanstack_start_ts_current`. `vite.config.ts` uses `@lovable.dev/vite-tanstack-config`. A comment in that file states the preset uses Nitro and Cloudflare as the default build target. `nitro` `3.0.260603-beta` is a devDependency |
| Language of the product UI | Vietnamese labels for the four product pages |

Environment variable **names** present in the tracked `.env` file (values not recorded):

- `SUPABASE_PROJECT_ID`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_PROJECT_ID`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

No service-role key name appears in that file. Server code also references `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_CRON_SECRET`, and `LOVABLE_CRON_SECRET_PREVIOUS`, which were not present as names in `.env`.

### Assumptions

- Installed versions of Node.js, Python, Postgres, and the remote Supabase project were not executed, so they are not confirmed.
- Which lockfile is canonical is not declared anywhere in the repository.
- Whether the Lovable live URL in the README is still deployed was not checked.

---

## Current Architecture

### Verified

`AGENTS.md` describes EA IP as a multi-tenant analytics platform. The implemented schema and UI are a single-tenant FMCG executive demo. No `tenant_id` or `company_id` column exists in the SQL migrations.

```text
Browser (TanStack Start, file routes under src/routes)
  ├─ /  → redirect to /dashboard
  ├─ /dashboard, /organization, /root-cause
  │    → Supabase JS client (publishable key)
  │    → public.vw_sales_performance
  │    → public.vw_brand_contribution_ranking
  │    → public.distributors
  │    → public.fn_root_cause_explorer(p_current_period, p_compare_period)
  └─ /data-import
       → in-browser spreadsheet preview (xlsx, 50 MB cap, 50-row preview)
       → POST {API_BASE}/api/v1/import
            → FastAPI (main.py)
            → INSERT into public.raw_sales_import
            → SELECT public.fn_ingest_raw_sales()
```

The import targets (`raw_sales_import`, `fn_ingest_raw_sales`) do not appear in the Supabase migrations. Dashboard and root-cause screens read `monthly_sales` and views built on it. In this repository, file import and the analytical screens are not connected.

Application shell:

- Root layout: `src/routes/__root.tsx` (sidebar, React Query provider, error and 404 views).
- Navigation: `src/components/AppSidebar.tsx` (four links).
- SSR entry: `src/server.ts` (catastrophic SSR error page).
- Start config: `src/start.ts` attaches Supabase auth headers to server functions and enables CSRF middleware for server functions. No product route uses a server function for business data.
- Route conventions are documented in `src/routes/README.md`. `src/routeTree.gen.ts` is generated.

Supabase schema created by migrations:

| Object | Role |
| --- | --- |
| `public.distributors` | id, code, name, region, manager |
| `public.brands` | id, name, category |
| `public.monthly_sales` | period, distributor, brand, revenue, active outlets, orders. Unique on (period, distributor, brand) |
| `kpi.vw_sales_performance` | Period totals and month-on-month growth. `security_invoker = true` |
| `olap.vw_brand_contribution_ranking` | Brand revenue, contribution percent, rank. `security_invoker = true` |
| `public.vw_sales_performance`, `public.vw_brand_contribution_ranking` | Wrappers so the Data API can read the views above |
| `olap.fn_root_cause_explorer` and `public.fn_root_cause_explorer` | Rule-based comparison of two periods. Created `SECURITY DEFINER`, then altered to `SECURITY INVOKER` in `20260828045127_...sql` |
| Seed data | Eight named distributors, five brands, synthetic `monthly_sales` for `2026-06` and `2026-07` |
| Storage policies | `sales_imports_upload` (INSERT) and `sales_imports_read` (SELECT) on `storage.objects` for roles `anon` and `authenticated`, limited to `bucket_id = 'sales_imports'` |

Not present in migrations:

- `CREATE` of the `sales_imports` storage bucket.
- Table `public.raw_sales_import`.
- Function `public.fn_ingest_raw_sales`.
- Any tenant or company table.

Root-cause labels are SQL `CASE` rules (coverage drop, order-frequency drop, average-order drop, stable growth, breakout growth). They are not produced by a language model.

### Assumptions

- Remote Supabase may contain objects that are not represented by the three local migration files. This audit did not query the remote project.
- The FastAPI process and the local database `enterprise_olap_db` may or may not be running on a developer machine. That was not checked.

---

## Feature Inventory

Implemented in source. Behavior was not executed, so “working against a live database” is not verified.

| Feature | Status | Evidence |
| --- | --- | --- |
| Home redirect | Implemented | `src/routes/index.tsx` redirects `/` to `/dashboard` |
| Executive dashboard | Implemented | `src/routes/dashboard.tsx` loads both public views and renders KPI cards, a revenue area chart, and a brand contribution pie |
| Organization map | Implemented | `src/routes/organization.tsx` loads `distributors` and groups them by `region` |
| Root-cause explorer | Implemented | `src/routes/root-cause.tsx` calls `fn_root_cause_explorer`. Default periods are `2026-07` vs `2026-06`. The period list is hardcoded: `2026-07`, `2026-06`, `2026-05`, `2026-04` |
| “AI Executive Summary” | Implemented as a template | Copy is composed in the browser from RPC totals, the worst decline, and the best growth. There is no model API call |
| Data import UI | Implemented | Drag-and-drop, file picker, extension check (`.csv`, `.xls`, `.xlsx`), 50 MB limit, preview table, success and error toasts |
| FastAPI import API | Implemented in `main.py` | `GET /`, `POST /api/v1/import`, `POST /api/v1/data/upload-sales`. Both POST routes share `process_sales_upload` |
| Login, signup, session-gated pages | Not implemented | No route calls `signIn` or `requireSupabaseAuth` |
| Supabase Storage upload | Specified, not implemented | `README.md` says files go to bucket `sales_imports`. `src/routes/data-import.tsx` posts to FastAPI instead |
| Multi-tenant administration | Not implemented | No tenant or company model in schema or UI |
| Ingestion into the tables the dashboard reads | Not implemented in migrations | FastAPI writes `raw_sales_import` and calls `fn_ingest_raw_sales`, which the SQL files do not define |

Generated helpers that exist and are unused by product routes:

- `requireSupabaseAuth` in `src/integrations/supabase/auth-middleware.ts` (defined, never imported by a route).
- `supabaseAdmin` in `src/integrations/supabase/client.server.ts` (service-role client, unused by routes).
- `authenticateCronRequest` in `src/integrations/supabase/cron-auth.ts` (unused by routes).
- `attachSupabaseAuth` is wired in `src/start.ts` for server functions. No product server function was found.

There are no `TODO`, `FIXME`, `HACK`, or `WIP` comments in TypeScript, Python, SQL, or Markdown. Incomplete work shows up as missing schema and unused auth modules.

---

## Existing Tests

### Verified

- No `*.test.*` or `*.spec.*` files.
- `package.json` has no test script and no Vitest, Jest, Playwright, Testing Library, or coverage dependency.
- No `requirements.txt`, `pyproject.toml`, or pytest configuration for `main.py`.
- No `.github/workflows`, Dockerfile, docker-compose file, or coverage configuration.
- The only automated commands declared are lint, format, and Vite build. None of them were run during this audit.

### Coverage indicators

There is no coverage report, coverage threshold, or CI job to indicate current coverage. Effective automated coverage of application behavior is none, based on the absence of tests.

### Checks that exist and were not executed

```sh
npm run lint
npm run build
npm run format
```

---

## Technical Debt

### Verified

1. **Two backends, two data models.** The UI reads Supabase `monthly_sales`. Import writes a staging table that the migrations never create, then calls a function the migrations never create. A successful upload cannot show up on the dashboard through the code in this repository.
2. **Product definition split.** `AGENTS.md` describes multi-tenant EA IP. The README and UI describe a Lovable FMCG executive demo, including the live URL `https://fmcg-ai-navigator.lovable.app` and a Lovable project link. That URL was not opened.
3. **Auth scaffolding is unused.** Middleware, admin client, and cron authentication were generated and are not applied to the four product pages or the upload API.
4. **FastAPI is not a managed part of the JS toolchain.** It has no dependency manifest, no tests, inserts one row per spreadsheet row, and returns exception text to the client (`HTTPException` detail includes `str(e)`). On failure before `commit`, the connection is not explicitly closed.
5. **Hardcoded analysis window.** Root-cause periods and the sidebar footer (“Kỳ dữ liệu: 2026-07”) are fixed in the client. Seed data only covers `2026-06` and `2026-07`, so the extra period options `2026-05` and `2026-04` have no rows in the migrations.
6. **Public read of all analytical data.** Views are granted to `anon` and `authenticated`. Row Level Security is enabled, and every policy uses `USING (true)`.
7. **Dual lockfiles.** npm and Bun lockfiles are both committed, with no stated owner.
8. **Beta build tooling.** `nitro` is pinned to `3.0.260603-beta`. The `xlsx` dependency is a known high-risk parser. No vulnerability scan was run, so no CVE list is claimed here.
9. **README versus implementation.** The README still specifies a Storage upload. The implementation posts to FastAPI.

---

## Security Risks

### Verified

1. **Database password in source.** `main.py` assigns a plaintext Postgres password inside `DB_CONFIG`. The file is tracked on `main`. The password is not copied into this report. Anyone with the repository can read it.
2. **Tracked environment file.** `.env` is tracked by Git (413 bytes at audit time) and is not listed in `.gitignore`. It contains Supabase project id, URL, and publishable key names (and their `VITE_` counterparts). Values were not opened for this report. Publishable keys are designed for browsers, and committing them still publishes the project URL and key to the Git remote history.
3. **Anonymous read of business data.** Migrations grant `SELECT` on distributors, brands, monthly sales, and the KPI views to `anon`, with RLS policies that allow every row. `GRANT EXECUTE` on `fn_root_cause_explorer` includes `anon`. Possession of the publishable key is sufficient for those reads.
4. **Anonymous storage write policy.** `sales_imports_upload` allows `anon` and `authenticated` to insert objects when `bucket_id = 'sales_imports'`. The bucket creation statement is absent locally, so this policy may fail to apply until the bucket exists, or it may apply on a remotely created bucket. That remote state was not checked.
5. **Unauthenticated upload API.** FastAPI sets `allow_origins=["*"]` together with `allow_credentials=True`, and neither import route checks a caller. The upload endpoint trusts spreadsheet column names and writes them into SQL parameters (the values are parameterized; the lack of auth and of schema validation remains).
6. **No tenant boundary.** `AGENTS.md` requires tenant and company isolation. Queries and policies have no tenant predicate. Every caller who can read the tables can read every distributor and every sales row.
7. **Error detail leakage.** Import failures return database or parser exception text to the browser.
8. **Service-role client is present in the tree.** `client.server.ts` documents that the service role bypasses RLS and must not be shipped to the client. It is not imported by route files today. A later top-level import from a route would expose that client to the browser bundle. The warning is already in the file.

The third migration (`20260828045127_...sql`) changes both root-cause functions from `SECURITY DEFINER` to `SECURITY INVOKER`. That reduces one privilege-escalation path. It does not fix anonymous grants.

### Assumptions

- Whether the committed publishable key and URL still authenticate to a live project was not tested.
- Whether GitHub history beyond the current tree still contains older copies of `.env` or the database password was not rewritten or purged. This audit did not change Git history. Current `HEAD` does contain both files.
- Cloud Supabase policies, buckets, and auth settings may differ from these migrations.

---

## AGENTS.md

### Verified

- `AGENTS.md` exists at the repository root.
- This audit session loaded it as an always-applied workspace rule.
- Commit `80df6d4` message is “Update AGENTS.md for EA IP MVP”.
- The file instructs the engineering agent to inspect the repo first, keep changes small, preserve tenant and company isolation, avoid exposing credentials, and stop before production access, destructive migrations, new paid services, or merge and deploy.

### Gap

The file is present and applied. The schema and data-access policies do not yet implement the tenant-isolation rule the file requires.

---

## Recommended Next 5 Engineering Tasks

These are recommendations only. None of them were started in this audit. Tasks 1 and 3 touch credentials or schema and need explicit approval before implementation, consistent with `AGENTS.md`.

1. **Remove secrets from the tree and rotate them.** Stop tracking `.env`, add it to `.gitignore`, remove the plaintext password from `main.py`, and rotate the database password and any Supabase key that has been committed. Do this before feature work. Do not rewrite Git history unless that purge is separately approved.
2. **Make ingestion and analytics one pipeline.** Either add a reviewed migration for `raw_sales_import` and `fn_ingest_raw_sales` that lands rows in `monthly_sales`, or point the import UI at the chosen store and delete the unused FastAPI contract. Until one path owns the write, the dashboard cannot reflect an upload.
3. **Enforce tenant isolation in the schema.** Add a tenant or company key and replace `USING (true)` plus `anon` grants with policies that restrict rows to the caller’s tenant. Keep the publishable client off unrestricted tables.
4. **Add a test runner and minimal CI.** Introduce lint, typecheck, and tests for the root-cause SQL rules and the import client, then run them in a workflow. The repository currently has no safety net.
5. **Require authentication on data routes and the upload API.** Add a real login flow before wiring `requireSupabaseAuth`. Stop returning raw database errors to the client. Review the CORS configuration so credentialed requests are not combined with an allow-all origin.

---

## Audit boundaries

| Action | Done? |
| --- | --- |
| Read repository structure, manifests, routes, SQL, and Git metadata | Yes |
| Install dependencies | No |
| Run lint, build, or tests | No |
| Start the app or call FastAPI / Supabase / the Lovable URL | No |
| Modify application code, configuration, database, or Git history | No |
| Record secret values | No |
