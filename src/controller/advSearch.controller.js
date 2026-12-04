import { qualify, SQLexecuter } from "../DB/database.js";

export async function getAllGenres() {
    return SQLexecuter(`SELECT * FROM ${qualify("genre")} ORDER BY title ASC`);
}

export async function getAllLanguage() {
    return SQLexecuter(`SELECT * FROM ${qualify("language")} ORDER BY title ASC`);
}

export async function getAllMovies() {
    return SQLexecuter(
        `SELECT * FROM ${qualify("movie")} ORDER BY avgrating DESC, releasedate DESC`
    );
}

function parseFilterDate(raw) {
    if (!raw || typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;

    // Accept YYYY-MM-DD
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return trimmed;
    }
    // Accept MM/DD/YYYY
    const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mdy) {
        const [, mm, dd, yyyy] = mdy;
        return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
    return null;
}

export async function filter(req, res) {
    let data = {};
    let genre = [];
    let language = [];

    try {
        data = typeof req.body.data === "string" ? JSON.parse(req.body.data) : req.body.data || {};
        genre = typeof req.body.genre === "string" ? JSON.parse(req.body.genre) : req.body.genre || [];
        language = typeof req.body.language === "string" ? JSON.parse(req.body.language) : req.body.language || [];
    } catch {
        return res.status(400).json({ error: "Invalid filter payload" });
    }

    const genreIds = Array.isArray(genre)
        ? genre.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];
    const languageIds = Array.isArray(language)
        ? language.map(Number).filter((n) => Number.isInteger(n) && n > 0)
        : [];

    const conditions = [];
    const params = [];
    let joins = `JOIN ${qualify("language")} l ON m.language = l.title`;

    if (genreIds.length > 0) {
        joins += ` JOIN ${qualify("movie_genre")} mg ON m.id = mg.movieid`;
        params.push(genreIds);
        conditions.push(`mg.genreid = ANY($${params.length}::int[])`);
    }

    if (languageIds.length === 1) {
        params.push(languageIds[0]);
        conditions.push(`l.id = $${params.length}`);
    }

    if (data.rating !== undefined && data.rating !== "") {
        const minRating = Number(data.rating);
        if (!Number.isNaN(minRating)) {
            params.push(minRating);
            conditions.push(`m.avgrating >= $${params.length}`);
        }
    }

    const startDate = parseFilterDate(data.startDate);
    const endDate = parseFilterDate(data.endDate);
    if (startDate && endDate) {
        params.push(startDate, endDate);
        conditions.push(`m.releasedate >= $${params.length - 1}::date AND m.releasedate <= $${params.length}::date`);
    } else if (startDate) {
        params.push(startDate);
        conditions.push(`m.releasedate >= $${params.length}::date`);
    } else if (endDate) {
        params.push(endDate);
        conditions.push(`m.releasedate <= $${params.length}::date`);
    }

    if (data.duration !== undefined && data.duration !== "") {
        const maxDuration = Number(data.duration);
        if (!Number.isNaN(maxDuration) && maxDuration > 0) {
            params.push(maxDuration);
            conditions.push(`m.duration <= $${params.length}`);
        }
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    let groupHaving = "";
    if (genreIds.length > 0) {
        params.push(genreIds.length);
        groupHaving = `GROUP BY m.id HAVING COUNT(DISTINCT mg.genreid) = $${params.length}`;
    }

    const sql = `
        SELECT m.*
        FROM ${qualify("movie")} m
        ${joins}
        ${whereClause}
        ${groupHaving}
        ORDER BY m.avgrating DESC, m.releasedate DESC
    `;

    const movieInfo = await SQLexecuter(sql, params);
    return res.json({ movieInfo });
}
