# MyMovies — Phased Implementation Plan

Execute **strictly one milestone at a time**. After finishing a milestone and its verification, update `.agents/progress.md` and stop so the user can push to GitHub and say `"continue"`.

---

## Milestone 1: Dependencies, Config & Project Scaffolding

- **Objective:** Replace Oracle dependencies with PostgreSQL & security packages, update all dependencies to latest stable versions, document env vars, and scaffold the `ingest/` directory.
- **Files:**
  - `[MODIFY]` `package.json` — Remove `oracledb` and `body-parser`; update `express`, `ejs`, `bcrypt`, `cloudinary`, `cookie-parser`, `dotenv`, `express-session`, `multer`, `nodemon`; add `pg`, `connect-pg-simple`, `helmet`, `express-rate-limit`; add scripts `start`, `dev`, `db:setup`, `ingest`, `test`.
  - `[NEW]` `.env.example` — Document all required and optional environment variables (`PORT`, `DATABASE_URL`, `DB_SCHEMA`, `SESSION_KEY`, `CLOUD_NAME`, `API_KEY`, `API_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `TMDB_API_KEY`, `INGEST_DIR`).
  - `[MODIFY]` `.gitignore` — Ignore `.env`, `node_modules/`, `public/temp/*` (except `.gitkeep`), and `ingest/` media files (keep `.gitkeep`).
  - `[NEW]` `ingest/movies/.gitkeep`, `ingest/celebs/.gitkeep`, `public/temp/.gitkeep`.
- **Verification:**
  - `npm install` completes cleanly without errors.
  - `npm outdated` shows all dependencies at latest compatible versions.
  - `node -e "import('pg'); import('helmet'); import('express-rate-limit'); import('connect-pg-simple'); console.log('OK')"` exits `0`.

---

## Milestone 2: Supabase PostgreSQL Schema, Pool & Oracle Dump Migration

- **Objective:** Build the schema-isolated PostgreSQL layer (`mymovies.*`), quote-aware `MYMOVIES.sql` parser, and idempotent `npm run db:setup` migration/seeding script.
- **Files:**
  - `[NEW]` `src/DB/schema.sql` — Idempotent DDL for `mymovies` schema, 14 app tables, `mymovies.session`, indexes, and `update_movie_avg_rating()` trigger.
  - `[MODIFY]` `src/DB/database.js` — `pg.Pool` with SSL detection, `connectDB()`, `SQLexecuter(sql, params)` with `UPPERCASE` key normalization and numeric rating parsing, `withTransaction(fn)`, and `DB_SCHEMA` helper.
  - `[NEW]` `src/DB/parseOracleDump.js` — Quote-aware parser for `MYMOVIES.sql` handling multi-line strings, `''` escapes, `TO_DATE(...)`, trimmed titles, and `https://` Cloudinary URLs.
  - `[NEW]` `src/DB/setup.js` — Runs `schema.sql`, seeds all 13 tables from `MYMOVIES.sql` (`ON CONFLICT DO NOTHING`), syncs `SERIAL` sequences, and seeds bcrypt-hashed `mymovies.admin`.
  - `[NEW]` `tests/parseOracleDump.test.js` — Unit tests verifying exact row counts for all 13 tables in `MYMOVIES.sql` (32 movies, 147 celebs, 38 users, 52 reviews, etc.) and edge cases.
- **Verification:**
  - `node --test tests/parseOracleDump.test.js` passes 100%.
  - If `DATABASE_URL` is configured in `.env`, run `npm run db:setup` twice to verify idempotency and exact row counts in `mymovies.*` with `public` untouched.

---

## Milestone 3: Security Middleware, Hardened Uploads & Express App Wiring

- **Objective:** Implement authentication/rate-limiting middleware, collision-free image upload validation, safe Cloudinary helpers, and hardened Express 5 app configuration.
- **Files:**
  - `[NEW]` `src/middleware/auth.middleware.js` — `requireAuth`, `requireAdmin`, and `authRateLimiter`.
  - `[MODIFY]` `src/middleware/multer.middleware.js` — UUID filenames in `public/temp/`, image MIME filter, 10 MB limit, and `uploadBatch` for multi-file folder uploads.
  - `[MODIFY]` `src/utils/cloudinary.js` — HTTPS `secure_url`, safe `fs.promises.unlink` cleanup, and `uploaderKeepLocal()` for local folder scans.
  - `[MODIFY]` `src/app.js` — `helmet` with tailored CSP, `connect-pg-simple` session store targeting `mymovies.session`, `httpOnly` / `sameSite: 'lax'` / `secure: 'auto'` cookies, removal/guarding of `/img`, and global error handler.
  - `[MODIFY]` `src/index.js` — Load `dotenv/config` before app/DB imports, clean startup/shutdown handling.
- **Verification:**
  - Syntax & module-load check (`node --check` on all modified files).
  - Verify CSP, session store config, and middleware exports via unit check or test.

---

## Milestone 4: Auth & Core User Flows Migration

- **Objective:** Migrate auth (`user`), home feed (`home`), user profile (`profile`), and global search (`header`) routes/controllers to parameterized `mymovies.*` PostgreSQL queries and fix header/search XSS & path bugs.
- **Files:**
  - `[MODIFY]` `src/routes/user.routes.js`, `src/controller/user.controller.js` — Rate-limited login/register, DB-backed bcrypt admin login (`mymovies.admin`), `req.session.regenerate` on login/signup, clean logout.
  - `[MODIFY]` `src/routes/home.routes.js`, `src/controller/home.controller.js` — `requireAuth` on all routes, remove dead `/home/movie`, `LIMIT` / `NOW()` / `ON CONFLICT` queries, `req.session.userId` enforcement, `Promise.all` parallel loading.
  - `[MODIFY]` `src/routes/profile.routes.js`, `src/controller/profile.controller.js` — `requireAuth`, parameterized queries, `Promise.all`.
  - `[MODIFY]` `src/routes/header.routes.js`, `src/controller/header.controller.js` — `requireAuth`, parameterized queries.
  - `[MODIFY]` `src/views/components/header.ejs` — Fix `src="/images/icons/search.svg"`.
  - `[MODIFY]` `public/script/hamburger.js` — Guard unloaded search data and replace `innerHTML` string interpolation with safe `createElement` + `textContent` DOM nodes.
- **Verification:**
  - `node --check` passes on all modified JS files.
  - Manual/automated verification of signup, login, admin login, logout, home feed sections, watchlist toggle, profile page, and top search bar.

---

## Milestone 5: Movie, Review, Celebrity & Advanced Search Migration

- **Objective:** Migrate movie, celebrity, and advanced search routes/controllers to parameterized PostgreSQL queries and resolve all movie/search UI & logic bugs.
- **Files:**
  - `[MODIFY]` `src/routes/movie.routes.js`, `src/controller/movie.controller.js` — `requireAuth` on all routes, numeric ID validation & 404 handling, auto-log watch history on `GET /movie?ID=...`, `ON CONFLICT` review upsert (relying on DB trigger for `avgrating`), `req.session.userId` enforcement.
  - `[RENAME]` `src/views/addReviewpage.ejs` → `src/views/addReviewPage.ejs` — Fix Linux case-sensitive render crash.
  - `[MODIFY]` `public/script/movie.js` — Fix `dur % 60` duration calculation and safely handle ColorThief errors.
  - `[MODIFY]` `src/routes/celeb.routes.js`, `src/controller/celeb.controller.js` — `requireAuth`, parameterized queries, 404 handling, `Promise.all`.
  - `[MODIFY]` `src/routes/advSearch.routes.js`, `src/controller/advSearch.controller.js` — `requireAuth`, single parameterized multi-genre/language/rating/date/duration query with `avgrating >=` and `ORDER BY avgrating DESC, releasedate DESC`.
  - `[MODIFY]` `public/script/advancedSearchPage.js` — Fix language pill toggle-off bug and replace `innerHTML` string interpolation with safe DOM creation.
- **Verification:**
  - `node --check` passes on all modified JS files.
  - Verify `/movie?ID=...`, watch history auto-logging, review submission + DB trigger `avgrating` update, `/celeb?ID=...`, and `/advancedSearch` filtering & sorting.

---

## Milestone 6: Hardened Admin CRUD Migration

- **Objective:** Migrate all manual Admin movie & celebrity CRUD endpoints to parameterized transactions, fix missing `await`s, auto-upsert languages, and eliminate DOM XSS in admin scripts.
- **Files:**
  - `[MODIFY]` `src/routes/admin.routes.js` — Apply `requireAdmin` at router level so every GET and POST `/admin/*` endpoint is protected.
  - `[MODIFY]` `src/controller/admin.controller.js` — Parameterize all queries, wrap `addMovies`, `updateMovie`, `updateCeleb`, `deleteMovie`, `deleteCeleb` in `withTransaction()`, fix missing `await`s, auto-upsert `mymovies.language` on movie add/update, escape/parameterize search (`ILIKE`).
  - `[MODIFY]` `public/script/addMoviesPage.js`, `public/script/updateMoviesPage.js`, `public/script/updateCelebsPage.js` — Replace unsafe `innerHTML` interpolation with safe DOM construction (`textContent`).
- **Verification:**
  - `node --check` passes on all modified JS files.
  - Verify unauthorized users receive `403` / redirect on `/admin/*`; verify admin add/update/delete for movies and celebs commits cleanly.

---

## Milestone 7: Automated Media Ingestion Engine & Admin Auto-Import UI + CLI

- **Objective:** Build the multi-tier metadata lookup service (`MYMOVIES.sql` → TMDB → Wikipedia/Wikidata), folder/upload ingestion service, CLI tool (`npm run ingest`), and Admin Auto-Import UI (`/admin/autoImportPage`).
- **Files:**
  - `[NEW]` `src/services/metadataLookup.service.js` — Multi-tier metadata enrichment for movies and celebrities.
  - `[NEW]` `src/services/ingest.service.js` — Image pairing (`<Title>` + `<Title> C` with fallback), DB duplicate detection, preview payload builder, and transactional commit (Cloudinary HTTPS upload, language/genre auto-upsert, celeb matching/auto-creation).
  - `[NEW]` `src/scripts/ingest.js` — CLI batch script (`npm run ingest -- [--movies ...] [--celebs ...] [--dry-run]`).
  - `[NEW]` `tests/ingest.test.js` — Unit tests for filename pairing, cover fallback, duplicate filtering, and metadata fallback resolution.
  - `[MODIFY]` `src/views/admin.ejs`, `src/routes/admin.routes.js`, `src/controller/admin.controller.js` — Wire "Auto-Import from Folder" link, `GET /admin/autoImportPage`, `POST /admin/autoImport/scan`, `POST /admin/autoImport/commit`.
  - `[NEW]` `src/views/autoImportPage.ejs`, `public/css/autoImportPage.css`, `public/script/autoImportPage.js` — Matching dark/red UI supporting local folder scan, browser folder upload (`webkitdirectory`), editable preview table with source badges, and commit progress summary.
- **Verification:**
  - `node --test tests/ingest.test.js` passes 100%.
  - Test `npm run ingest -- --dry-run` and Admin Auto-Import scan/commit flow against sample images (including unimported images like `KGF Chapter 1`).

---

## Milestone 8: Security Test Suite, Live Supabase Verification & Final Polish

- **Objective:** Add automated security/auth integration tests, verify the complete live application end-to-end against Supabase, and ensure clean repository state.
- **Files:**
  - `[NEW]` `tests/security.test.js` — Tests verifying `requireAuth`/`requireAdmin` enforcement, invalid ID handling, and SQL injection payload safety across endpoints.
- **Verification:**
  - `npm test` runs all tests (`parseOracleDump`, `ingest`, `security`) and passes 100%.
  - `npm run db:setup` runs idempotently against live Supabase `DATABASE_URL` with exact row counts in `mymovies.*` and `public` untouched.
  - Full live walkthrough of Auth, Home, Movie, Review + trigger, Celeb, Profile, Search, Advanced Search, Admin CRUD, and Auto-Import UI/CLI.
