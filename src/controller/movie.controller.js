import { qualify, SQLexecuter } from "../DB/database.js";

export function parsePositiveInt(val) {
    const num = Number(val);
    return Number.isInteger(num) && num > 0 ? num : null;
}

export async function getMovieInfo(movieId) {
    return SQLexecuter(
        `SELECT * FROM ${qualify("movie")} WHERE id = $1`,
        [movieId]
    );
}

export async function getMovieGenreInfo(movieId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("movie_genre")} m
         JOIN ${qualify("genre")} g ON m.genreid = g.id
         WHERE m.movieid = $1`,
        [movieId]
    );
}

export async function getMovieAwardInfo(movieId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("movie_award")} m
         JOIN ${qualify("award")} a ON m.awardid = a.id
         WHERE m.movieid = $1`,
        [movieId]
    );
}

export async function getCastInfo(movieId) {
    return SQLexecuter(
        `SELECT c.id, c.avatar, c.name, m.role
         FROM ${qualify("celeb")} c
         JOIN ${qualify("movie_celeb")} m ON c.id = m.celebid
         WHERE m.movieid = $1 AND m.celebtype = 'Actor'`,
        [movieId]
    );
}

export async function getDirectorInfo(movieId) {
    return SQLexecuter(
        `SELECT c.id, c.avatar, c.name
         FROM ${qualify("celeb")} c
         JOIN ${qualify("movie_celeb")} m ON c.id = m.celebid
         WHERE m.movieid = $1 AND m.celebtype = 'Director'`,
        [movieId]
    );
}

export async function logWatchHistory(movieId, userId) {
    if (!movieId || !userId) return;
    await SQLexecuter(
        `INSERT INTO ${qualify("watchhistory")} (movieid, userid, addeddate)
         VALUES ($1, $2, NOW())
         ON CONFLICT (movieid, userid)
         DO UPDATE SET addeddate = NOW()`,
        [movieId, userId]
    );
}

export async function addReview(req, res) {
    const userId = req.session.userId;
    const movieId = parsePositiveInt(req.body.movieID);
    const ratingNum = Number(req.body.rating);

    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }
    if (req.body.rating === "" || req.body.rating === undefined || Number.isNaN(ratingNum) || ratingNum < 0 || ratingNum > 10) {
        return res.json({ redirectURL: "/home" });
    }

    const heading = (req.body.heading ?? "").trim() || " ";
    const content = (req.body.content ?? "").trim() || " ";

    await SQLexecuter(
        `INSERT INTO ${qualify("user_review")} (movieid, userid, heading, content, rating, addeddate)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (movieid, userid)
         DO UPDATE SET
             heading = EXCLUDED.heading,
             content = EXCLUDED.content,
             rating = EXCLUDED.rating,
             addeddate = NOW()`,
        [movieId, userId, heading, content, ratingNum]
    );

    return res.json({ redirectURL: `/movie?ID=${movieId}` });
}

export async function getWatchList(req) {
    const userId = req.session.userId;
    return SQLexecuter(
        `SELECT * FROM ${qualify("watchlist")}
         WHERE userid = $1
         ORDER BY addeddate DESC`,
        [userId]
    );
}

export async function addToWatchList(req, res) {
    const userId = req.session.userId;
    const movieId = parsePositiveInt(req.body.movieID);
    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }

    await SQLexecuter(
        `INSERT INTO ${qualify("watchlist")} (movieid, userid, addeddate)
         VALUES ($1, $2, NOW())
         ON CONFLICT (movieid, userid) DO NOTHING`,
        [movieId, userId]
    );

    return res.json({ ok: true });
}

export async function removeFromWatchList(req, res) {
    const userId = req.session.userId;
    const movieId = parsePositiveInt(req.body.movieID);
    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }

    await SQLexecuter(
        `DELETE FROM ${qualify("watchlist")}
         WHERE userid = $1 AND movieid = $2`,
        [userId, movieId]
    );

    return res.json({ ok: true });
}

export async function getReviews(movieId) {
    return SQLexecuter(
        `SELECT ur.*, u.username
         FROM ${qualify("user_review")} ur
         JOIN ${qualify("users")} u ON ur.userid = u.id
         WHERE ur.movieid = $1 AND TRIM(COALESCE(ur.content, '')) != ''
         ORDER BY ur.addeddate DESC`,
        [movieId]
    );
}
