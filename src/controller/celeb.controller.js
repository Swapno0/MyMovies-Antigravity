import { qualify, SQLexecuter } from "../DB/database.js";

export function parsePositiveInt(val) {
    const num = Number(val);
    return Number.isInteger(num) && num > 0 ? num : null;
}

export async function getCelebInfo(celebId) {
    return SQLexecuter(
        `SELECT * FROM ${qualify("celeb")} WHERE id = $1`,
        [celebId]
    );
}

export async function getCelebMovieInfo(celebId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("movie_celeb")} mc
         JOIN ${qualify("movie")} m ON mc.movieid = m.id
         WHERE mc.celebid = $1
         ORDER BY m.releasedate DESC`,
        [celebId]
    );
}

export async function getCelebTypeInfo(celebId) {
    return SQLexecuter(
        `SELECT c.id, mc.celebtype
         FROM ${qualify("celeb")} c
         LEFT JOIN ${qualify("movie_celeb")} mc ON c.id = mc.celebid
         WHERE c.id = $1
         GROUP BY c.id, mc.celebtype`,
        [celebId]
    );
}

export async function getCelebAwardInfo(celebId) {
    return SQLexecuter(
        `SELECT (a.title || ' for ' || a.awarddescription) AS award_name,
                a.id, c.recievedate, c.movieid, m.title
         FROM ${qualify("celeb_award")} c
         JOIN ${qualify("award")} a ON c.awardid = a.id
         JOIN ${qualify("movie")} m ON c.movieid = m.id
         WHERE c.celebid = $1
         ORDER BY c.recievedate DESC`,
        [celebId]
    );
}
