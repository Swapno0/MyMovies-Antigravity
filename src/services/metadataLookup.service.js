import { parseOracleDump } from "../DB/parseOracleDump.js";

const LANGUAGE_CODE_MAP = {
    en: "English",
    hi: "Hindi",
    bn: "Bangla",
    es: "Spanish",
    fr: "French",
    de: "German",
    ja: "Japanese",
    ko: "Korean",
    zh: "Chinese",
    it: "Italian",
    pt: "Portuguese",
    ru: "Russian",
    ta: "Tamil",
    te: "Telugu",
    kn: "Kannada",
    ml: "Malayalam",
    mr: "Marathi",
    pa: "Punjabi",
    ar: "Arabic",
    tr: "Turkish",
};

function mapLanguageCode(code) {
    if (!code) return "English";
    const lower = String(code).toLowerCase();
    if (LANGUAGE_CODE_MAP[lower]) return LANGUAGE_CODE_MAP[lower];
    try {
        const display = new Intl.DisplayNames(["en"], { type: "language" }).of(lower);
        if (display) return display;
    } catch {
        // ignore unknown ISO code
    }
    return "English";
}

function normalizeKey(str) {
    return String(str || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");
}

let dumpIndexCache = null;

function getDumpIndex() {
    if (dumpIndexCache) return dumpIndexCache;

    try {
        const dump = parseOracleDump();
        const genreById = new Map((dump.GENRE || []).map((g) => [String(g.ID), g.TITLE]));
        const celebById = new Map((dump.CELEB || []).map((c) => [String(c.ID), c]));

        const movieGenres = new Map();
        for (const mg of dump.MOVIE_GENRE || []) {
            const mId = String(mg.MOVIEID);
            const gTitle = genreById.get(String(mg.GENREID));
            if (!gTitle) continue;
            if (!movieGenres.has(mId)) movieGenres.set(mId, []);
            movieGenres.get(mId).push(gTitle);
        }

        const movieCast = new Map();
        const movieDirectors = new Map();
        for (const mc of dump.MOVIE_CELEB || []) {
            const mId = String(mc.MOVIEID);
            const celeb = celebById.get(String(mc.CELEBID));
            if (!celeb) continue;
            if (mc.CELEBTYPE === "Director") {
                if (!movieDirectors.has(mId)) movieDirectors.set(mId, []);
                movieDirectors.get(mId).push({ name: celeb.NAME });
            } else {
                if (!movieCast.has(mId)) movieCast.set(mId, []);
                movieCast.get(mId).push({ name: celeb.NAME, role: mc.ROLE || "Actor" });
            }
        }

        const moviesByTitle = new Map();
        for (const m of dump.MOVIE || []) {
            const key = normalizeKey(m.TITLE);
            const mId = String(m.ID);
            moviesByTitle.set(key, {
                title: m.TITLE,
                duration: Number(m.DURATION) || 120,
                releaseDate: m.RELEASEDATE ? String(m.RELEASEDATE).slice(0, 10) : "2000-01-01",
                country: m.COUNTRY || "Unknown",
                language: m.LANGUAGE || "English",
                description: m.DESCRIPTION || "",
                genres: movieGenres.get(mId) || [],
                cast: movieCast.get(mId) || [],
                directors: movieDirectors.get(mId) || [],
                source: "MYMOVIES.sql",
                needsReview: false,
            });
        }

        const celebsByName = new Map();
        for (const c of dump.CELEB || []) {
            const key = normalizeKey(c.NAME);
            celebsByName.set(key, {
                name: c.NAME,
                gender: ["Male", "Female", "Other"].includes(c.GENDER) ? c.GENDER : "Other",
                country: c.COUNTRY || "Unknown",
                bio: c.BIO || "",
                source: "MYMOVIES.sql",
                needsReview: false,
            });
        }

        dumpIndexCache = { moviesByTitle, celebsByName };
    } catch {
        dumpIndexCache = { moviesByTitle: new Map(), celebsByName: new Map() };
    }

    return dumpIndexCache;
}

async function fetchJson(url, fetchFn = fetch, headers = {}) {
    const res = await fetchFn(url, {
        headers: {
            "User-Agent": "MyMoviesApp/1.0",
            Accept: "application/json",
            ...headers,
        },
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return res.json();
}

async function lookupMovieTMDB(title, apiKey, fetchFn) {
    const search = await fetchJson(
        `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(title)}`,
        fetchFn
    );
    const first = search?.results?.[0];
    if (!first?.id) return null;

    const details = await fetchJson(
        `https://api.themoviedb.org/3/movie/${first.id}?api_key=${encodeURIComponent(apiKey)}&append_to_response=credits`,
        fetchFn
    );
    if (!details) return null;

    const cast = (details.credits?.cast || []).slice(0, 8).map((c) => ({
        name: c.name,
        role: c.character || "Actor",
        profileUrl: c.profile_path ? `https://image.tmdb.org/t/p/w500${c.profile_path}` : null,
        gender: c.gender === 1 ? "Female" : c.gender === 2 ? "Male" : "Other",
    }));

    const directors = (details.credits?.crew || [])
        .filter((c) => c.job === "Director")
        .slice(0, 3)
        .map((d) => ({
            name: d.name,
            profileUrl: d.profile_path ? `https://image.tmdb.org/t/p/w500${d.profile_path}` : null,
            gender: d.gender === 1 ? "Female" : d.gender === 2 ? "Male" : "Other",
        }));

    return {
        title: details.title || title,
        duration: Number(details.runtime) || 120,
        releaseDate: details.release_date || new Date().toISOString().slice(0, 10),
        country: details.production_countries?.[0]?.name || "Unknown",
        language: mapLanguageCode(details.original_language),
        description: details.overview || `${title} — imported via TMDB.`,
        genres: (details.genres || []).map((g) => g.name).filter(Boolean),
        cast,
        directors,
        source: "TMDB",
        needsReview: !details.runtime || !details.release_date || !details.overview,
    };
}

async function lookupCelebTMDB(name, apiKey, fetchFn) {
    const search = await fetchJson(
        `https://api.themoviedb.org/3/search/person?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(name)}`,
        fetchFn
    );
    const first = search?.results?.[0];
    if (!first?.id) return null;

    const details = await fetchJson(
        `https://api.themoviedb.org/3/person/${first.id}?api_key=${encodeURIComponent(apiKey)}`,
        fetchFn
    );
    if (!details) return null;

    const placeParts = String(details.place_of_birth || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const country = placeParts.length > 0 ? placeParts[placeParts.length - 1] : "Unknown";
    const gender = details.gender === 1 ? "Female" : details.gender === 2 ? "Male" : "Other";

    return {
        name: details.name || name,
        gender,
        country,
        bio: details.biography || `${name} — imported via TMDB.`,
        source: "TMDB",
        needsReview: country === "Unknown" || !details.biography,
    };
}

async function getWikidataEntity(qid, fetchFn) {
    const data = await fetchJson(
        `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`,
        fetchFn
    );
    return data?.entities?.[qid] || null;
}

async function resolveWikidataLabels(qids, fetchFn) {
    const unique = [...new Set(qids.filter(Boolean))];
    if (unique.length === 0) return new Map();
    const data = await fetchJson(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(unique.slice(0, 20).join("|"))}&props=labels&languages=en&format=json`,
        fetchFn
    );
    const map = new Map();
    for (const [id, ent] of Object.entries(data?.entities || {})) {
        const label = ent?.labels?.en?.value;
        if (label) map.set(id, label);
    }
    return map;
}

function getClaimEntityIds(claims, prop, limit = 8) {
    return (claims?.[prop] || [])
        .slice(0, limit)
        .map((c) => c?.mainsnak?.datavalue?.value?.id)
        .filter(Boolean);
}

async function lookupMovieWikipedia(title, fetchFn) {
    const summary =
        (await fetchJson(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(`${title} (film)`)}`,
            fetchFn
        )) ||
        (await fetchJson(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
            fetchFn
        ));

    if (!summary || summary.type === "disambiguation") return null;

    let releaseDate = null;
    let duration = null;
    let country = "Unknown";
    let language = "English";
    let genres = [];
    let cast = [];
    let directors = [];

    if (summary.wikibase_item) {
        const entity = await getWikidataEntity(summary.wikibase_item, fetchFn);
        const claims = entity?.claims;
        if (claims) {
            const rawTime = claims.P577?.[0]?.mainsnak?.datavalue?.value?.time;
            if (rawTime) {
                const m = rawTime.match(/^\+?(\d{4}-\d{2}-\d{2})/);
                if (m) releaseDate = m[1];
            }
            const rawDur = claims.P2047?.[0]?.mainsnak?.datavalue?.value?.amount;
            if (rawDur) {
                const parsed = Math.round(Number(rawDur.replace(/^\+/, "")));
                if (parsed > 0) duration = parsed;
            }

            const countryIds = getClaimEntityIds(claims, "P495", 1);
            const langIds = getClaimEntityIds(claims, "P364", 1);
            const genreIds = getClaimEntityIds(claims, "P136", 4);
            const directorIds = getClaimEntityIds(claims, "P57", 2);
            const castIds = getClaimEntityIds(claims, "P161", 6);

            const labels = await resolveWikidataLabels(
                [...countryIds, ...langIds, ...genreIds, ...directorIds, ...castIds],
                fetchFn
            );

            if (countryIds[0] && labels.get(countryIds[0])) country = labels.get(countryIds[0]);
            if (langIds[0] && labels.get(langIds[0])) language = labels.get(langIds[0]);
            genres = genreIds.map((id) => labels.get(id)).filter(Boolean);
            directors = directorIds.map((id) => labels.get(id)).filter(Boolean).map((n) => ({ name: n }));
            cast = castIds.map((id) => labels.get(id)).filter(Boolean).map((n) => ({ name: n, role: "Actor" }));
        }
    }

    return {
        title,
        duration: duration || 120,
        releaseDate: releaseDate || new Date().toISOString().slice(0, 10),
        country,
        language,
        description: summary.extract || `${title} — imported via Wikipedia.`,
        genres,
        cast,
        directors,
        source: "Wikipedia/Wikidata",
        needsReview: !releaseDate || !duration,
    };
}

async function lookupCelebWikipedia(name, fetchFn) {
    const summary = await fetchJson(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`,
        fetchFn
    );
    if (!summary || summary.type === "disambiguation") return null;

    let gender = "Other";
    let country = "Unknown";

    if (summary.wikibase_item) {
        const entity = await getWikidataEntity(summary.wikibase_item, fetchFn);
        const claims = entity?.claims;
        if (claims) {
            const genderId = claims.P21?.[0]?.mainsnak?.datavalue?.value?.id;
            if (genderId === "Q6581097") gender = "Male";
            else if (genderId === "Q6581072") gender = "Female";

            const countryIds = getClaimEntityIds(claims, "P27", 1);
            if (countryIds[0]) {
                const labels = await resolveWikidataLabels(countryIds, fetchFn);
                if (labels.get(countryIds[0])) country = labels.get(countryIds[0]);
            }
        }
    }

    return {
        name,
        gender,
        country,
        bio: summary.extract || `${name} — imported via Wikipedia.`,
        source: "Wikipedia/Wikidata",
        needsReview: country === "Unknown" || gender === "Other",
    };
}

/**
 * Multi-tier metadata lookup for a movie title:
 * Tier 1: MYMOVIES.sql -> Tier 2: TMDB -> Tier 3: Wikipedia/Wikidata -> Tier 4: Defaults.
 */
export async function lookupMovieMetadata(title, options = {}) {
    const cleanTitle = String(title || "").trim();
    const fetchFn = options.fetchFn || fetch;
    const tmdbKey = options.tmdbApiKey ?? process.env.TMDB_API_KEY;

    // Tier 1: MYMOVIES.sql
    const { moviesByTitle } = getDumpIndex();
    const dumpHit = moviesByTitle.get(normalizeKey(cleanTitle));
    if (dumpHit) {
        return { ...dumpHit, title: cleanTitle };
    }

    if (!options.skipNetwork) {
        // Tier 2: TMDB
        if (tmdbKey) {
            try {
                const tmdbHit = await lookupMovieTMDB(cleanTitle, tmdbKey, fetchFn);
                if (tmdbHit) return tmdbHit;
            } catch {
                // Fall through to Wikipedia/Wikidata
            }
        }

        // Tier 3: Wikipedia + Wikidata
        try {
            const wikiHit = await lookupMovieWikipedia(cleanTitle, fetchFn);
            if (wikiHit) return wikiHit;
        } catch {
            // Fall through to defaults
        }
    }

    // Tier 4: Sensible Defaults
    return {
        title: cleanTitle,
        duration: 120,
        releaseDate: new Date().toISOString().slice(0, 10),
        country: "Unknown",
        language: "English",
        description: `${cleanTitle} — imported automatically.`,
        genres: [],
        cast: [],
        directors: [],
        source: "Default",
        needsReview: true,
    };
}

/**
 * Multi-tier metadata lookup for a celebrity name:
 * Tier 1: MYMOVIES.sql -> Tier 2: TMDB -> Tier 3: Wikipedia/Wikidata -> Tier 4: Defaults.
 */
export async function lookupCelebMetadata(name, options = {}) {
    const cleanName = String(name || "").trim();
    const fetchFn = options.fetchFn || fetch;
    const tmdbKey = options.tmdbApiKey ?? process.env.TMDB_API_KEY;

    // Tier 1: MYMOVIES.sql
    const { celebsByName } = getDumpIndex();
    const dumpHit = celebsByName.get(normalizeKey(cleanName));
    if (dumpHit) {
        return { ...dumpHit, name: cleanName };
    }

    if (!options.skipNetwork) {
        // Tier 2: TMDB
        if (tmdbKey) {
            try {
                const tmdbHit = await lookupCelebTMDB(cleanName, tmdbKey, fetchFn);
                if (tmdbHit) return tmdbHit;
            } catch {
                // Fall through to Wikipedia/Wikidata
            }
        }

        // Tier 3: Wikipedia + Wikidata
        try {
            const wikiHit = await lookupCelebWikipedia(cleanName, fetchFn);
            if (wikiHit) return wikiHit;
        } catch {
            // Fall through to defaults
        }
    }

    // Tier 4: Sensible Defaults
    return {
        name: cleanName,
        gender: "Other",
        country: "Unknown",
        bio: `${cleanName} — imported automatically.`,
        source: "Default",
        needsReview: true,
    };
}
