import fs from "node:fs";
import path from "node:path";

const INSERT_PREFIX_RE = /INSERT\s+INTO\s+"MYMOVIES"\."([A-Z0-9_]+)"\s+VALUES\s*\(/gi;

const URL_COLUMNS = new Set(["AVATAR", "COVERPHOTO", "POSTER"]);

const TABLE_COLUMNS = {
    AWARD: ["ID", "TITLE", "AWARDDESCRIPTION", "AWARDRECIEVER"],
    GENRE: ["ID", "TITLE"],
    LANGUAGE: ["ID", "TITLE"],
    USERS: ["ID", "USERNAME", "EMAIL", "BIO", "AVATAR", "PASSWORD", "CREATIONDATE"],
    MOVIE: ["ID", "TITLE", "DURATION", "COVERPHOTO", "POSTER", "DESCRIPTION", "RELEASEDATE", "COUNTRY", "LANGUAGE", "AVGRATING"],
    CELEB: ["ID", "NAME", "AVATAR", "BIO", "COUNTRY", "GENDER"],
    MOVIE_GENRE: ["MOVIEID", "GENREID"],
    MOVIE_CELEB: ["MOVIEID", "CELEBID", "CELEBTYPE", "ROLE"],
    MOVIE_AWARD: ["MOVIEID", "AWARDID", "RECIEVEDATE"],
    CELEB_AWARD: ["MOVIEID", "CELEBID", "AWARDID", "RECIEVEDATE"],
    USER_REVIEW: ["MOVIEID", "USERID", "HEADING", "CONTENT", "RATING", "ADDEDDATE"],
    WATCHHISTORY: ["MOVIEID", "USERID", "ADDEDDATE"],
    WATCHLIST: ["MOVIEID", "USERID", "ADDEDDATE"],
};

const TRIM_COLUMNS = new Set([
    "TITLE",
    "NAME",
    "COUNTRY",
    "LANGUAGE",
    "GENDER",
    "CELEBTYPE",
    "ROLE",
    "AWARDRECIEVER",
    "AWARDDESCRIPTION",
    "USERNAME",
    "EMAIL",
]);

function normalizeCloudinaryUrl(value) {
    if (typeof value !== "string") return value;
    return value.replace(/^http:\/\/res\.cloudinary\.com\//i, "https://res.cloudinary.com/");
}

/**
 * Reads a single-quoted SQL string starting at `startIdx` (the opening `'`).
 * Returns `{ value, nextIdx }` where `nextIdx` is the index immediately after the closing `'`.
 */
function readSqlString(sql, startIdx) {
    let i = startIdx + 1;
    let out = "";
    const len = sql.length;

    while (i < len) {
        const ch = sql[i];
        if (ch === "'") {
            if (i + 1 < len && sql[i + 1] === "'") {
                out += "'";
                i += 2;
                continue;
            }
            return { value: out, nextIdx: i + 1 };
        }
        out += ch;
        i += 1;
    }

    throw new Error(`Unterminated SQL string literal starting at index ${startIdx}`);
}

/**
 * Parses the argument list of `VALUES (...)` starting at `startIdx` (immediately after `(`).
 * Returns `{ values, nextIdx }` where `nextIdx` is the index immediately after `)`.
 */
function parseValuesFrom(sql, startIdx) {
    const values = [];
    let i = startIdx;
    const len = sql.length;

    while (i < len) {
        while (i < len && /\s/.test(sql[i])) i += 1;
        if (i >= len) break;

        if (sql[i] === ")") {
            return { values, nextIdx: i + 1 };
        }

        if (sql[i] === "'") {
            const { value, nextIdx } = readSqlString(sql, i);
            values.push(value);
            i = nextIdx;
        } else {
            // Unquoted token: NULL, number, or TO_DATE(...) / TO_TIMESTAMP(...)
            const rest = sql.slice(i);
            const fnMatch = rest.match(/^(TO_DATE|TO_TIMESTAMP)\s*\(/i);
            if (fnMatch) {
                let parenIdx = i + fnMatch[0].length;
                while (parenIdx < len && /\s/.test(sql[parenIdx])) parenIdx += 1;
                if (sql[parenIdx] !== "'") {
                    throw new Error(`Expected date string inside ${fnMatch[1]} at index ${parenIdx}`);
                }
                const { value: dateVal, nextIdx: afterStr } = readSqlString(sql, parenIdx);
                // Advance to closing ')' of TO_DATE / TO_TIMESTAMP
                let closeIdx = afterStr;
                let inStr = false;
                while (closeIdx < len) {
                    if (sql[closeIdx] === "'") {
                        if (inStr && closeIdx + 1 < len && sql[closeIdx + 1] === "'") {
                            closeIdx += 2;
                            continue;
                        }
                        inStr = !inStr;
                    } else if (!inStr && sql[closeIdx] === ")") {
                        closeIdx += 1;
                        break;
                    }
                    closeIdx += 1;
                }
                values.push(dateVal);
                i = closeIdx;
            } else {
                let end = i;
                while (end < len && sql[end] !== "," && sql[end] !== ")") {
                    end += 1;
                }
                const rawToken = sql.slice(i, end).trim();
                if (/^null$/i.test(rawToken)) {
                    values.push(null);
                } else {
                    values.push(rawToken);
                }
                i = end;
            }
        }

        while (i < len && /\s/.test(sql[i])) i += 1;
        if (sql[i] === ",") {
            i += 1;
        } else if (sql[i] === ")") {
            return { values, nextIdx: i + 1 };
        }
    }

    throw new Error(`Unterminated VALUES (...) clause starting at index ${startIdx}`);
}

/**
 * Parses `MYMOVIES.sql` into normalized row objects grouped by uppercase table name.
 * @param {string} [dumpPath]
 * @returns {Record<string, Array<Record<string, string | number | null>>>}
 */
export function parseOracleDump(dumpPath = path.resolve(process.cwd(), "MYMOVIES.sql")) {
    const sql = fs.readFileSync(dumpPath, "utf8");
    const result = {};
    for (const table of Object.keys(TABLE_COLUMNS)) {
        result[table] = [];
    }

    INSERT_PREFIX_RE.lastIndex = 0;
    let match;
    while ((match = INSERT_PREFIX_RE.exec(sql)) !== null) {
        const table = match[1].toUpperCase();
        const columns = TABLE_COLUMNS[table];
        if (!columns) {
            continue;
        }

        const { values, nextIdx } = parseValuesFrom(sql, INSERT_PREFIX_RE.lastIndex);
        INSERT_PREFIX_RE.lastIndex = nextIdx;

        if (values.length !== columns.length) {
            throw new Error(
                `Column count mismatch for ${table}: expected ${columns.length}, got ${values.length}`
            );
        }

        const row = {};
        for (let idx = 0; idx < columns.length; idx += 1) {
            const col = columns[idx];
            let val = values[idx];
            if (typeof val === "string") {
                if (TRIM_COLUMNS.has(col)) {
                    val = val.trim();
                }
                if (URL_COLUMNS.has(col)) {
                    val = normalizeCloudinaryUrl(val);
                }
            }
            row[col] = val;
        }

        result[table].push(row);
    }

    return result;
}
