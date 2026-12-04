import { qualify, SQLexecuter } from "../DB/database.js";

export async function getUserInfo(req) {
    const userId = req.session.userId;
    return SQLexecuter(
        `SELECT u.id, u.username, u.bio, u.avatar,
                TO_CHAR(u.creationdate, 'MON-YYYY-DAY') AS creationdate
         FROM ${qualify("users")} u
         WHERE u.id = $1`,
        [userId]
    );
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

export async function getWatchList(req) {
    const userId = req.session.userId;
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("watchlist")} w
         JOIN ${qualify("movie")} m ON w.movieid = m.id
         WHERE w.userid = $1
         ORDER BY w.addeddate DESC`,
        [userId]
    );
}

export async function getUserReviews(req) {
    const userId = req.session.userId;
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("user_review")} ur
         JOIN ${qualify("movie")} m ON ur.movieid = m.id
         WHERE ur.userid = $1
         ORDER BY ur.addeddate DESC`,
        [userId]
    );
}
