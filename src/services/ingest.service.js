import fs from "node:fs/promises";
import path from "node:path";
import { qualify, SQLexecuter, withTransaction } from "../DB/database.js";
import { uploader, uploaderKeepLocal } from "../utils/cloudinary.js";
import { lookupCelebMetadata, lookupMovieMetadata } from "./metadataLookup.service.js";

const IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"]);
const ANONYMOUS_AVATAR_URL = "/images/celebs/Anonymous.webp";

function normalizeName(str) {
    return String(str || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isImageFile(fileName) {
    const ext = path.extname(fileName || "").toLowerCase();
    return IMAGE_EXTENSIONS.has(ext);
}

/**
 * Pairs `<Title>.<ext>` posters with `<Title> C.<ext>` cover photos.
 * Falls back to using poster as cover when `C` is absent.
 * @param {Array<{fileName: string, filePath: string}>} fileEntries
 */
export function pairMovieFiles(fileEntries) {
    const posters = new Map();
    const covers = new Map();

    for (const entry of fileEntries) {
        const baseName = path.basename(entry.fileName || "");
        if (!isImageFile(baseName)) continue;

        const ext = path.extname(baseName);
        const stem = baseName.slice(0, baseName.length - ext.length).trim();
        if (!stem) continue;

        const coverMatch = stem.match(/^(.+?)\s+c$/i);
        if (coverMatch) {
            const title = coverMatch[1].trim();
            covers.set(normalizeName(title), { title, filePath: entry.filePath, fileName: baseName });
        } else {
            posters.set(normalizeName(stem), { title: stem, filePath: entry.filePath, fileName: baseName });
        }
    }

    const paired = [];
    for (const [key, poster] of posters.entries()) {
        const cover = covers.get(key);
        paired.push({
            title: poster.title,
            posterPath: poster.filePath,
            posterName: poster.fileName,
            coverPath: cover ? cover.filePath : poster.filePath,
            coverName: cover ? cover.fileName : poster.fileName,
            coverFallback: !cover,
        });
    }

    // Handle orphan cover files if no poster exists
    for (const [key, cover] of covers.entries()) {
        if (!posters.has(key)) {
            paired.push({
                title: cover.title,
                posterPath: cover.filePath,
                posterName: cover.fileName,
                coverPath: cover.filePath,
                coverName: cover.fileName,
                coverFallback: true,
            });
        }
    }

    return paired.sort((a, b) => a.title.localeCompare(b.title));
}

/**
 * Filters celebrity image entries, skipping `Anonymous.*` and non-image files.
 * @param {Array<{fileName: string, filePath: string}>} fileEntries
 */
export function filterCelebFiles(fileEntries) {
    const celebs = [];
    const seen = new Set();

    for (const entry of fileEntries) {
        const baseName = path.basename(entry.fileName || "");
        if (!isImageFile(baseName)) continue;

        const ext = path.extname(baseName);
        const stem = baseName.slice(0, baseName.length - ext.length).trim();
        if (!stem || /^anonymous$/i.test(stem)) continue;

        const key = normalizeName(stem);
        if (seen.has(key)) continue;
        seen.add(key);

        celebs.push({
            name: stem,
            avatarPath: entry.filePath,
            avatarName: baseName,
        });
    }

    return celebs.sort((a, b) => a.name.localeCompare(b.name));
}

async function getExistingCatalogSets() {
    const [movieRes, celebRes] = await Promise.all([
        SQLexecuter(`SELECT title FROM ${qualify("movie")}`),
        SQLexecuter(`SELECT name FROM ${qualify("celeb")}`),
    ]);

    return {
        existingMovies: new Set(movieRes.rows.map((r) => normalizeName(r.TITLE))),
        existingCelebs: new Set(celebRes.rows.map((r) => normalizeName(r.NAME))),
    };
}

async function mapWithConcurrency(items, limit, fn) {
    const results = new Array(items.length);
    let idx = 0;

    async function worker() {
        while (idx < items.length) {
            const current = idx++;
            results[current] = await fn(items[current], current);
        }
    }

    const workers = Array.from({ length: Math.min(limit, items.length || 1) }, () => worker());
    await Promise.all(workers);
    return results;
}

/**
 * Scans paired movie and celebrity file entries, deduplicates against the DB,
 * and enriches metadata using the multi-tier lookup service.
 */
export async function scanIngestionSources({
    movieFiles = [],
    celebFiles = [],
    includeDuplicates = false,
    lookupOptions = {},
    existingMovies = null,
    existingCelebs = null,
}) {
    const catalog =
        existingMovies && existingCelebs
            ? { existingMovies, existingCelebs }
            : await getExistingCatalogSets();

    const pairedMovies = pairMovieFiles(movieFiles);
    const filteredCelebs = filterCelebFiles(celebFiles);

    const skippedDuplicates = { movies: [], celebs: [] };
    const moviesToLookup = [];
    const celebsToLookup = [];

    for (const m of pairedMovies) {
        if (!includeDuplicates && catalog.existingMovies.has(normalizeName(m.title))) {
            skippedDuplicates.movies.push(m.title);
        } else {
            moviesToLookup.push(m);
        }
    }

    for (const c of filteredCelebs) {
        if (!includeDuplicates && catalog.existingCelebs.has(normalizeName(c.name))) {
            skippedDuplicates.celebs.push(c.name);
        } else {
            celebsToLookup.push(c);
        }
    }

    const enrichedMovies = await mapWithConcurrency(moviesToLookup, 5, async (item) => {
        const meta = await lookupMovieMetadata(item.title, lookupOptions);
        return {
            ...meta,
            title: meta.title || item.title,
            posterPath: item.posterPath,
            posterName: item.posterName,
            coverPath: item.coverPath,
            coverName: item.coverName,
            coverFallback: item.coverFallback,
        };
    });

    const enrichedCelebs = await mapWithConcurrency(celebsToLookup, 5, async (item) => {
        const meta = await lookupCelebMetadata(item.name, lookupOptions);
        return {
            ...meta,
            name: meta.name || item.name,
            avatarPath: item.avatarPath,
            avatarName: item.avatarName,
        };
    });

    return {
        movies: enrichedMovies,
        celebs: enrichedCelebs,
        skippedDuplicates,
    };
}

async function readFolderEntries(dirPath) {
    if (!dirPath) return [];
    try {
        const entries = await fs.readdir(dirPath, { withFileTypes: true });
        return entries
            .filter((e) => e.isFile() && e.name !== ".gitkeep")
            .map((e) => ({
                fileName: e.name,
                filePath: path.join(dirPath, e.name),
            }));
    } catch {
        return [];
    }
}

/**
 * Scans server-side directories for movie and celebrity images.
 */
export async function scanServerFolders({
    moviesDir,
    celebsDir,
    includeDuplicates = false,
    lookupOptions = {},
    existingMovies = null,
    existingCelebs = null,
}) {
    const [movieFiles, celebFiles] = await Promise.all([
        readFolderEntries(moviesDir),
        readFolderEntries(celebsDir),
    ]);

    return scanIngestionSources({
        movieFiles,
        celebFiles,
        includeDuplicates,
        lookupOptions,
        existingMovies,
        existingCelebs,
    });
}

async function uploadImage(filePath, deleteLocal) {
    if (!filePath) return null;
    if (/^https?:\/\//i.test(filePath)) return filePath;
    const res = deleteLocal ? await uploader(filePath) : await uploaderKeepLocal(filePath);
    return res?.url || null;
}

/**
 * Commits confirmed preview items to Cloudinary and PostgreSQL inside per-item transactions.
 */
export async function commitIngestionItems({
    movies = [],
    celebs = [],
    deleteTempFiles = false,
}) {
    const importedCelebs = [];
    const importedMovies = [];
    const errors = [];

    // 1. Commit celebs first so movies in the same batch can link to them
    for (const celeb of celebs) {
        try {
            const name = (celeb.name || "").trim();
            if (!name) continue;

            const avatarUrl = await uploadImage(celeb.avatarPath, deleteTempFiles);
            if (!avatarUrl) {
                throw new Error(`Failed to upload avatar for "${name}"`);
            }

            const gender = ["Male", "Female", "Other"].includes(celeb.gender) ? celeb.gender : "Other";
            const country = (celeb.country || "Unknown").trim() || "Unknown";
            const bio = (celeb.bio || "").trim() || null;

            const saved = await withTransaction(async (txExec) => {
                const existing = await txExec(
                    `SELECT id FROM ${qualify("celeb")} WHERE LOWER(name) = LOWER($1) LIMIT 1`,
                    [name]
                );
                if (existing.rows.length > 0) {
                    return { id: existing.rows[0].ID, name, skipped: true };
                }

                const inserted = await txExec(
                    `INSERT INTO ${qualify("celeb")} (name, avatar, bio, country, gender)
                     VALUES ($1, $2, $3, $4, $5)
                     RETURNING id`,
                    [name, avatarUrl, bio, country, gender]
                );
                return { id: inserted.rows[0].ID, name, skipped: false };
            });

            importedCelebs.push(saved);
        } catch (err) {
            errors.push({ type: "celeb", name: celeb.name, error: err.message });
        }
    }

    // 2. Commit movies
    for (const movie of movies) {
        try {
            const title = (movie.title || "").trim();
            if (!title) continue;

            const sameFile = movie.posterPath && movie.coverPath === movie.posterPath;
            const posterUrl = await uploadImage(movie.posterPath, sameFile ? false : deleteTempFiles);
            const coverUrl = sameFile
                ? posterUrl
                : await uploadImage(movie.coverPath, deleteTempFiles);

            if (sameFile && deleteTempFiles && movie.posterPath) {
                await fs.unlink(movie.posterPath).catch(() => {});
            }

            if (!posterUrl || !coverUrl) {
                throw new Error(`Failed to upload poster/cover for "${title}"`);
            }

            const duration = Math.max(1, parseInt(movie.duration, 10) || 120);
            const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(movie.releaseDate || "")
                ? movie.releaseDate
                : new Date().toISOString().slice(0, 10);
            const language = (movie.language || "English").trim() || "English";
            const country = (movie.country || "Unknown").trim() || "Unknown";
            const description = (movie.description || `${title} — imported automatically.`).trim();
            const genres = Array.isArray(movie.genres)
                ? movie.genres
                : String(movie.genres || "")
                      .split(",")
                      .map((g) => g.trim())
                      .filter(Boolean);
            const cast = Array.isArray(movie.cast) ? movie.cast : [];
            const directors = Array.isArray(movie.directors) ? movie.directors : [];

            // Pre-upload any remote TMDB celeb portraits before starting DB transaction
            const celebUrlMap = new Map();
            for (const person of [...cast, ...directors]) {
                if (person?.name && person?.profileUrl && !celebUrlMap.has(normalizeName(person.name))) {
                    const uploaded = await uploadImage(person.profileUrl, false).catch(() => null);
                    if (uploaded) celebUrlMap.set(normalizeName(person.name), uploaded);
                }
            }

            const saved = await withTransaction(async (txExec) => {
                const existing = await txExec(
                    `SELECT id FROM ${qualify("movie")} WHERE LOWER(title) = LOWER($1) LIMIT 1`,
                    [title]
                );
                if (existing.rows.length > 0) {
                    return { id: existing.rows[0].ID, title, skipped: true };
                }

                await txExec(
                    `INSERT INTO ${qualify("language")} (title) VALUES ($1) ON CONFLICT (title) DO NOTHING`,
                    [language]
                );

                const inserted = await txExec(
                    `INSERT INTO ${qualify("movie")}
                        (title, duration, coverphoto, poster, description, releasedate, country, language)
                     VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8)
                     RETURNING id`,
                    [title, duration, coverUrl, posterUrl, description, releaseDate, country, language]
                );
                const movieId = inserted.rows[0].ID;

                for (const genreTitle of genres) {
                    const cleanGenre = genreTitle.trim();
                    if (!cleanGenre) continue;
                    await txExec(
                        `INSERT INTO ${qualify("genre")} (title) VALUES ($1) ON CONFLICT (title) DO NOTHING`,
                        [cleanGenre]
                    );
                    const gRes = await txExec(
                        `SELECT id FROM ${qualify("genre")} WHERE title = $1`,
                        [cleanGenre]
                    );
                    if (gRes.rows.length > 0) {
                        await txExec(
                            `INSERT INTO ${qualify("movie_genre")} (movieid, genreid)
                             VALUES ($1, $2) ON CONFLICT DO NOTHING`,
                            [movieId, gRes.rows[0].ID]
                        );
                    }
                }

                async function ensureCelebId(person) {
                    const personName = (person?.name || "").trim();
                    if (!personName) return null;
                    const found = await txExec(
                        `SELECT id FROM ${qualify("celeb")} WHERE LOWER(name) = LOWER($1) LIMIT 1`,
                        [personName]
                    );
                    if (found.rows.length > 0) return found.rows[0].ID;

                    const avatar = celebUrlMap.get(normalizeName(personName)) || ANONYMOUS_AVATAR_URL;
                    const gender = ["Male", "Female", "Other"].includes(person?.gender) ? person.gender : "Other";
                    const created = await txExec(
                        `INSERT INTO ${qualify("celeb")} (name, avatar, bio, country, gender)
                         VALUES ($1, $2, $3, $4, $5)
                         RETURNING id`,
                        [personName, avatar, null, "Unknown", gender]
                    );
                    return created.rows[0].ID;
                }

                for (const actor of cast) {
                    const celebId = await ensureCelebId(actor);
                    if (!celebId) continue;
                    const role = (actor.role || "Actor").trim().slice(0, 100);
                    await txExec(
                        `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                         VALUES ($1, $2, 'Actor', $3) ON CONFLICT DO NOTHING`,
                        [movieId, celebId, role]
                    );
                }

                for (const dir of directors) {
                    const celebId = await ensureCelebId(dir);
                    if (!celebId) continue;
                    await txExec(
                        `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                         VALUES ($1, $2, 'Director', 'None') ON CONFLICT DO NOTHING`,
                        [movieId, celebId]
                    );
                }

                return { id: movieId, title, skipped: false };
            });

            importedMovies.push(saved);
        } catch (err) {
            errors.push({ type: "movie", title: movie.title, error: err.message });
        }
    }

    return { importedMovies, importedCelebs, errors };
}
