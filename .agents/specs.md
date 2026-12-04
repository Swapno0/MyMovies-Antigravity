# MyMovies — Technical & Functional Specification

## 1. Project & Refactoring Scope

**MyMovies** is refactored and modernized **in-place** in this workspace. All existing visual UI styling (`public/css/`), EJS templates (`src/views/`), route URLs, and core user/admin workflows are preserved while replacing Oracle DB with Supabase PostgreSQL, automating admin catalog ingestion, fixing identified bugs, updating dependencies, and hardening application security.

---

## 2. Database & Multi-Project Isolation (Supabase PostgreSQL)

### 2.1 Driver & Connection
- **Driver:** `pg` (`pg.Pool`) connecting via `process.env.DATABASE_URL`.
- **SSL:** Enabled (`ssl: { rejectUnauthorized: false }`) for remote Supabase URLs; automatically disabled when connecting to `localhost` or `127.0.0.1`.
- **User Responsibility:** The user only provides `DATABASE_URL`; application setup scripts handle schema creation, trigger creation, sequence syncing, and data migration.

### 2.2 Schema Isolation
- Every database object lives in a dedicated PostgreSQL schema specified by `DB_SCHEMA` (validated against `/^[a-z_][a-z0-9_]*$/i`, default `mymovies`).
- `CREATE SCHEMA IF NOT EXISTS mymovies;`
- No tables, sequences, functions, triggers, or sessions are placed in `public`. Multiple independent projects can share the same Supabase PostgreSQL database without colliding.

### 2.3 Table Definitions (`mymovies.*`)

1. **`mymovies.admin`**
   - `username VARCHAR(50) PRIMARY KEY`
   - `password VARCHAR(100) NOT NULL` (bcrypt hash)
   - `created_at TIMESTAMPTZ DEFAULT NOW()`
2. **`mymovies.genre`**
   - `id SERIAL PRIMARY KEY`
   - `title VARCHAR(50) UNIQUE NOT NULL`
3. **`mymovies.language`**
   - `id SERIAL PRIMARY KEY`
   - `title VARCHAR(50) UNIQUE NOT NULL`
4. **`mymovies.award`**
   - `id SERIAL PRIMARY KEY`
   - `title VARCHAR(50) NOT NULL`
   - `awarddescription VARCHAR(100) NOT NULL`
   - `awardreciever VARCHAR(10) NOT NULL CHECK (awardreciever IN ('Actor', 'Director', 'Movie'))`
5. **`mymovies.users`**
   - `id SERIAL PRIMARY KEY`
   - `username VARCHAR(30) UNIQUE NOT NULL`
   - `email VARCHAR(100) UNIQUE NOT NULL`
   - `bio VARCHAR(500)`
   - `avatar TEXT`
   - `password VARCHAR(100) NOT NULL`
   - `creationdate TIMESTAMPTZ DEFAULT NOW()`
6. **`mymovies.movie`**
   - `id SERIAL PRIMARY KEY`
   - `title VARCHAR(150) NOT NULL`
   - `duration INTEGER NOT NULL`
   - `coverphoto TEXT NOT NULL`
   - `poster TEXT NOT NULL`
   - `description TEXT NOT NULL`
   - `releasedate DATE NOT NULL`
   - `country VARCHAR(80) NOT NULL`
   - `language VARCHAR(50) NOT NULL REFERENCES mymovies.language(title) ON UPDATE CASCADE`
   - `avgrating NUMERIC(3,1) DEFAULT 0`
7. **`mymovies.celeb`**
   - `id SERIAL PRIMARY KEY`
   - `name VARCHAR(100) NOT NULL`
   - `avatar TEXT NOT NULL`
   - `bio TEXT`
   - `country VARCHAR(80) NOT NULL`
   - `gender VARCHAR(20) NOT NULL CHECK (gender IN ('Male', 'Female', 'Other'))`
8. **`mymovies.movie_genre`**
   - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
   - `genreid INTEGER REFERENCES mymovies.genre(id) ON DELETE CASCADE`
   - `PRIMARY KEY (movieid, genreid)`
9. **`mymovies.movie_celeb`**
   - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
   - `celebid INTEGER REFERENCES mymovies.celeb(id) ON DELETE CASCADE`
   - `celebtype VARCHAR(10) NOT NULL CHECK (celebtype IN ('Actor', 'Director'))`
   - `role VARCHAR(100) NOT NULL`
   - `PRIMARY KEY (movieid, celebid, celebtype, role)`
10. **`mymovies.movie_award`**
    - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
    - `awardid INTEGER REFERENCES mymovies.award(id) ON DELETE CASCADE`
    - `recievedate INTEGER NOT NULL`
    - `PRIMARY KEY (movieid, awardid, recievedate)`
11. **`mymovies.celeb_award`**
    - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
    - `celebid INTEGER REFERENCES mymovies.celeb(id) ON DELETE CASCADE`
    - `awardid INTEGER REFERENCES mymovies.award(id) ON DELETE CASCADE`
    - `recievedate INTEGER NOT NULL`
    - `PRIMARY KEY (movieid, celebid, awardid, recievedate)`
12. **`mymovies.watchlist`**
    - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
    - `userid INTEGER REFERENCES mymovies.users(id) ON DELETE CASCADE`
    - `addeddate TIMESTAMPTZ DEFAULT NOW()`
    - `PRIMARY KEY (movieid, userid)`
13. **`mymovies.watchhistory`**
    - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
    - `userid INTEGER REFERENCES mymovies.users(id) ON DELETE CASCADE`
    - `addeddate TIMESTAMPTZ DEFAULT NOW()`
    - `PRIMARY KEY (movieid, userid)`
14. **`mymovies.user_review`**
    - `movieid INTEGER REFERENCES mymovies.movie(id) ON DELETE CASCADE`
    - `userid INTEGER REFERENCES mymovies.users(id) ON DELETE CASCADE`
    - `heading VARCHAR(500)`
    - `content TEXT`
    - `rating NUMERIC(3,1) NOT NULL CHECK (rating >= 0 AND rating <= 10)`
    - `addeddate TIMESTAMPTZ DEFAULT NOW()`
    - `PRIMARY KEY (movieid, userid)`
15. **`mymovies.session`** (for `connect-pg-simple`)
    - `sid VARCHAR NOT NULL PRIMARY KEY`
    - `sess JSON NOT NULL`
    - `expire TIMESTAMPTZ(6) NOT NULL` + index on `expire`

### 2.4 Trigger & Indexes
- **PL/pgSQL Trigger:** `mymovies.update_movie_avg_rating()` executes `AFTER INSERT OR UPDATE OR DELETE ON mymovies.user_review` and updates `mymovies.movie.avgrating = ROUND(COALESCE(AVG(rating), 0), 1)`.
- **Indexes:** B-tree indexes on `movie_genre(genreid)`, `movie_celeb(celebid)`, `watchhistory(userid, addeddate DESC)`, `watchlist(userid, addeddate DESC)`, `user_review(movieid)`, and `session(expire)`.

### 2.5 Row Compatibility Layer
- `SQLexecuter(sql, params)` normalizes PostgreSQL lowercase column names to `UPPERCASE` keys on each returned row object and converts numeric string values (`AVGRATING`, `RATING`) to numbers so existing EJS templates and client JS remain compatible.
- `withTransaction(fn)` provides transaction management (`BEGIN` / `COMMIT` / `ROLLBACK`) for multi-step writes.
- Errors are propagated to callers and handled by a global Express error handler rather than swallowed.

---

## 3. Data Migration (`MYMOVIES.sql` → Supabase)

- **Quote-aware Parser (`src/DB/parseOracleDump.js`):** Parses all `INSERT INTO "MYMOVIES"."..."` statements from `MYMOVIES.sql`, handling multi-line strings (`BIO`, `DESCRIPTION`, `CONTENT`), Oracle `''` escaped single quotes, `TO_DATE(...)` / `TO_TIMESTAMP(...)`, trailing whitespace trimming on titles/names, and `http://res.cloudinary.com` → `https://res.cloudinary.com` URL normalization.
- **Full Dataset Migration (`npm run db:setup`):** Migrates all 13 tables in topological FK order:
  - `AWARD` (18), `GENRE` (13), `LANGUAGE` (6), `USERS` (38), `MOVIE` (32), `CELEB` (147), `MOVIE_GENRE` (86), `MOVIE_CELEB` (168), `MOVIE_AWARD` (7), `CELEB_AWARD` (6), `USER_REVIEW` (52), `WATCHHISTORY` (77), `WATCHLIST` (29).
- **Idempotency & Sequence Sync:** Uses `ON CONFLICT DO NOTHING`, resets all `SERIAL` sequences via `setval(..., COALESCE(MAX(id), 1))`, and seeds `mymovies.admin` from `ADMIN_USERNAME` / `ADMIN_PASSWORD` (bcrypt cost 12) if empty.

---

## 4. Media Storage (Cloudinary + Upload Hardening)

- Keep Cloudinary using `.env` (`CLOUD_NAME`, `API_KEY`, `API_SECRET`), storing HTTPS `secure_url`.
- `multer.middleware.js` writes temp files using `crypto.randomUUID()` + extension in `public/temp/`, validates image MIME types (`jpeg`, `png`, `webp`, `avif`, `gif`), and enforces a 10 MB per-file size limit.
- Provide `uploaderKeepLocal()` in `src/utils/cloudinary.js` so local folder-scan imports do not delete source images from `ingest/` or `public/images/`, while form/browser uploads clean up `public/temp/` files safely via `fs.promises.unlink`.

---

## 5. Automated Admin Ingestion (UI + CLI)

### 5.1 Triggers & Endpoints
- **Admin UI (`/admin/autoImportPage`):** Linked from `src/views/admin.ejs`. Supports:
  1. **Scan Server Folder** (defaults to `ingest/movies` & `ingest/celebs`, with quick toggle for `public/images/movie_images` & `public/images/celebs`).
  2. **Upload Folder from Browser** (`<input type="file" webkitdirectory multiple>` for movies and/or celebs).
  3. **Editable Preview & Confirm Step** (`POST /admin/autoImport/scan` → editable preview table with metadata source badge → `POST /admin/autoImport/commit`).
- **CLI (`npm run ingest`):** `src/scripts/ingest.js -- [--movies ./ingest/movies] [--celebs ./ingest/celebs] [--dry-run]`.

### 5.2 Image Pairing & Deduplication
- **Movies:** `<Title>.<ext>` (poster) + `<Title> C.<ext>` (cover photo, case-insensitive ` C` suffix). Falls back to using the poster as cover photo if `C` is absent.
- **Celebrities:** `<Name>.<ext>` (skips `Anonymous.*`).
- **Duplicate Check:** Case-insensitive lookup against `mymovies.movie` and `mymovies.celeb` skips already-existing entries by default.

### 5.3 Multi-Tier Metadata Lookup (`src/services/metadataLookup.service.js`)
1. **Tier 1 — `MYMOVIES.sql` Dump Index:** Normalized title/name match via `parseOracleDump.js`.
2. **Tier 2 — TMDB REST API** (active when `TMDB_API_KEY` is set): Fetches movie overview, release date, runtime, spoken/original language (mapped to full language name), production country, genres, top 8 cast + roles + profile images, and directors; for celebs: biography, gender, place of birth → country.
3. **Tier 3 — Wikipedia + Wikidata REST APIs** (zero-key automatic fallback): Wikipedia REST summary + Wikidata entity claims (`P577`, `P2047`, `P495`, `P364`, `P136`, `P57`, `P161`, `P21`, `P27`).
4. **Fallback Defaults:** Sensible defaults (e.g., `duration: 120`, `country: 'Unknown'`, `language: 'English'`, `gender: 'Other'`) flagged with `needsReview: true` in the preview UI.

### 5.4 Commit Behavior
- Runs inside a transaction (`withTransaction`) per item:
  - Uploads images to Cloudinary (HTTPS).
  - Auto-upserts missing `mymovies.language` and `mymovies.genre` rows.
  - Inserts into `mymovies.celeb` or `mymovies.movie`.
  - Links existing celebs in `mymovies.movie_celeb`, or auto-creates missing top cast/directors (uploading TMDB portrait to Cloudinary or falling back to anonymous avatar).

---

## 6. Security & Bug-Fix Requirements

- Parameterized `$1` queries everywhere; bcrypt-hashed `mymovies.admin`; `requireAuth` & `requireAdmin` on all protected GET/POST/API routes; `req.session.userId` enforced for user mutations; `connect-pg-simple` session store in `mymovies.session` with `req.session.regenerate` & secure cookie flags; `helmet` CSP; `express-rate-limit` on `/login` & `/register`; XSS-safe DOM creation in client scripts.
- Fix existing bugs:
  - Rename `src/views/addReviewpage.ejs` → `src/views/addReviewPage.ejs`.
  - Remove broken `GET /home/movie` route.
  - Await all DB calls in `admin.controller.js` inside `withTransaction()`.
  - Fix `dur % (hour * 60)` → `dur % 60` in `public/script/movie.js`.
  - Fix `src="images/icons/search.svg"` → `src="/images/icons/search.svg"` in `src/views/components/header.ejs`.
  - Fix Advanced Search (`avgrating >=` instead of `<=`, `ORDER BY avgrating DESC, releasedate DESC`, and language deselect toggle in `public/script/advancedSearchPage.js`).
  - Auto-log watch history on `GET /movie?ID=...`.

---

## 7. Environment Variables Reference

| Variable | Required | Default / Notes |
|---|---|---|
| `PORT` | No | `8000` |
| `DATABASE_URL` | **Yes** | Supabase PostgreSQL connection URI |
| `DB_SCHEMA` | No | `mymovies` (schema isolating this project) |
| `SESSION_KEY` | **Yes** | Secret for signing `express-session` cookies |
| `CLOUD_NAME` | **Yes** | Cloudinary cloud name |
| `API_KEY` | **Yes** | Cloudinary API key |
| `API_SECRET` | **Yes** | Cloudinary API secret |
| `ADMIN_USERNAME` | No | `admin` (used by `db:setup` to seed `mymovies.admin`) |
| `ADMIN_PASSWORD` | No | `admin` (bcrypt-hashed by `db:setup`; change in production) |
| `TMDB_API_KEY` | No | Optional TMDB v3 API key for rich auto-import metadata |
| `INGEST_DIR` | No | `./ingest` (base folder containing `movies/` and `celebs/`) |
