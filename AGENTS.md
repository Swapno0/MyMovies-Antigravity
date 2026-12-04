# AGENTS.md — Coding Agent Governance for MyMovies

## Project Overview

**MyMovies** is a full-stack movie rating, discovery, and administration web application built with:

- **Runtime:** Node.js 22 (ES Modules, `"type": "module"`)
- **Web Framework:** Express 5 (`express`, `express-session`, `cookie-parser`, `helmet`, `express-rate-limit`)
- **Templating & Frontend:** Server-rendered EJS templates (`src/views/`) with vanilla CSS (`public/css/`) and vanilla JS (`public/script/`)
- **Database:** Supabase PostgreSQL via `pg` (`pg.Pool`) isolated inside a dedicated PostgreSQL schema (`DB_SCHEMA`, defaulting to `mymovies`), with sessions stored via `connect-pg-simple` in `mymovies.session`
- **Media Storage:** Cloudinary (`cloudinary`) for movie posters, cover photos, celebrity avatars, and user avatars

---

## Source of Truth

Before making any changes, read the files in `.agents/`:

- [`.agents/specs.md`](.agents/specs.md) — Full technical, database, security, and auto-ingestion specification
- [`.agents/plan.md`](.agents/plan.md) — Phased 8-milestone execution roadmap
- [`.agents/progress.md`](.agents/progress.md) — Live milestone tracker and verification log
- [`.agents/security-audit.md`](.agents/security-audit.md) — Security findings and remediation mapping

---

## Strict One-Milestone-at-a-Time Workflow

You **must** execute work strictly one milestone at a time:

1. Read `.agents/progress.md` to identify the next `Pending` milestone in `.agents/plan.md`.
2. Implement **only** that single milestone—do not jump ahead to future milestones.
3. Run every verification step specified for that milestone and confirm all checks pass.
4. Update `.agents/progress.md` with the completed milestone status, date, modified/created files, and observed verification results.
5. **STOP** and report what was completed and verified so the user can review and push to GitHub. Wait for the user to instruct `"continue"` before starting the next milestone.

---

## Core Architectural Invariants

1. **PostgreSQL Schema Isolation (`mymovies`):**
   - All tables, sequences, indexes, triggers, functions, and session storage **must** reside inside `DB_SCHEMA` (default `mymovies`).
   - Never create tables, triggers, or sessions in the `public` schema. Multiple projects share the same Supabase PostgreSQL database via separate schemas.
2. **Parameterized Queries Only:**
   - Every SQL statement **must** use `$1, $2, ...` bind parameters through `SQLexecuter(sql, params)` or `withTransaction(fn)`.
   - Never interpolate `req.body`, `req.query`, `req.params`, or `req.session` values into SQL strings.
3. **Uppercase Row-Key Compatibility:**
   - `SQLexecuter` normalizes returned PostgreSQL row keys to `UPPERCASE` (and parses `NUMERIC` fields such as `AVGRATING` and `RATING` into numbers) so existing EJS templates and client-side scripts keep working without brittle mass renames.
4. **UI, Routes & Core Logic Preservation:**
   - Preserve the existing dark/red UI look-and-feel, route paths (`/`, `/home`, `/movie`, `/celeb`, `/profile`, `/searchShow`, `/advancedSearch`, `/admin`), and core behaviors.
5. **Session-Derived User Identity:**
   - Never trust client-supplied `userName` or `userID` in request bodies for mutations (watchlist, watch history, reviews). Always derive the acting user from `req.session.userId` / `req.session.userid`.
   - Protect all authenticated routes with `requireAuth` and all admin routes/endpoints with `requireAdmin`.
6. **Secrets & Environment Hygiene:**
   - Never commit `.env` or real credentials/keys.
   - Update `.env.example` whenever adding or changing environment variables.

---

## Key Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start development server with `nodemon` |
| `npm start` | Start production server (`node src/index.js`) |
| `npm run db:setup` | Idempotently create `mymovies` schema, tables, triggers, and seed `MYMOVIES.sql` + admin |
| `npm run ingest` | Run CLI automated movie/celebrity folder ingestion |
| `npm test` | Run automated test suite (`node --test tests/*.test.js`) |
