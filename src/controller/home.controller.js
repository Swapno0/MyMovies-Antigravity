import { qualify, SQLexecuter } from "../DB/database.js";

function parsePositiveInt(val) {
    const num = Number(val);
    return Number.isInteger(num) && num > 0 ? num : null;
}

export async function getNewlyAddedMovies() {
    return SQLexecuter(
        `SELECT * FROM ${qualify("movie")}
         ORDER BY releasedate DESC
         LIMIT 15`
    );
}

export async function getTopRatedMovies() {
    return SQLexecuter(
        `SELECT * FROM ${qualify("movie")}
         ORDER BY avgrating DESC
         LIMIT 15`
    );
}

export async function getMostPopularCelebrities() {
    return SQLexecuter(
        `SELECT c.id, c.name, c.avatar, COUNT(a.awardid)::int AS awardcount
         FROM ${qualify("celeb")} c
         LEFT JOIN ${qualify("celeb_award")} a ON c.id = a.celebid
         GROUP BY c.id, c.name, c.avatar
         ORDER BY awardcount DESC, c.id ASC
         LIMIT 20`
    );
}

export async function getTopPicksMovies() {
    return SQLexecuter(
        `SELECT m.id, m.title, m.poster, m.avgrating, COUNT(a.awardid)::int AS awardcount
         FROM ${qualify("movie")} m
         LEFT JOIN ${qualify("movie_award")} a ON m.id = a.movieid
         GROUP BY m.id, m.title, m.poster, m.avgrating
         ORDER BY awardcount DESC, m.avgrating DESC
         LIMIT 15`
    );
}

export async function getForYou(req) {
    const userId = req.session.userId;
    if (!userId) return [];

    const genreStats = await SQLexecuter(
        `SELECT g.id, g.title, COUNT(mg.genreid)::int AS total
         FROM ${qualify("user_review")} u
         JOIN ${qualify("movie")} m ON u.movieid = m.id
         JOIN ${qualify("movie_genre")} mg ON u.movieid = mg.movieid
         JOIN ${qualify("genre")} g ON g.id = mg.genreid
         WHERE u.userid = $1
         GROUP BY g.id, g.title
         ORDER BY total DESC`,
        [userId]
    );

    const reviewCount = genreStats.rows.reduce((sum, row) => sum + Number(row.TOTAL || 0), 0);
    const movieMap = new Map();

    if (reviewCount > 10) {
        for (const datum of genreStats.rows) {
            const num = Math.max(1, Math.ceil((Number(datum.TOTAL) / reviewCount) * 15));
            const movies = await SQLexecuter(
                `SELECT m.*
                 FROM ${qualify("movie")} m
                 JOIN ${qualify("movie_genre")} mg ON m.id = mg.movieid
                 WHERE mg.genreid = $1
                 ORDER BY m.avgrating DESC
                 LIMIT $2`,
                [datum.ID, num]
            );
            for (const row of movies.rows) {
                movieMap.set(row.ID, row);
            }
        }
    }

    return Array.from(movieMap.values());
}

export async function getWatchHistory(req) {
    const userId = req.session.userId;
    return SQLexecuter(
        `SELECT m.poster, m.id, m.title, m.avgrating, u.username
         FROM ${qualify("watchhistory")} w
         JOIN ${qualify("movie")} m ON w.movieid = m.id
         JOIN ${qualify("users")} u ON w.userid = u.id
         WHERE w.userid = $1
         ORDER BY w.addeddate DESC
         LIMIT 15`,
        [userId]
    );
}

export async function addToWatchHistory(req, res) {
    const userId = req.session.userId;
    const movieId = parsePositiveInt(req.body.movieID);
    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }

    await SQLexecuter(
        `INSERT INTO ${qualify("watchhistory")} (movieid, userid, addeddate)
         VALUES ($1, $2, NOW())
         ON CONFLICT (movieid, userid)
         DO UPDATE SET addeddate = NOW()`,
        [movieId, userId]
    );

    return res.json({ ok: true });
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
