import path from "node:path";
import { uploader } from "../utils/cloudinary.js";
import { qualify, SQLexecuter, withTransaction } from "../DB/database.js";
import {
    commitIngestionItems,
    scanIngestionSources,
    scanServerFolders,
} from "../services/ingest.service.js";

export function parsePositiveInt(val) {
    const num = Number(val);
    return Number.isInteger(num) && num > 0 ? num : null;
}

function escapeLike(str) {
    return str.replace(/[\\%_]/g, "\\$&");
}

function parseInputDate(raw) {
    if (!raw || typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const mdy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mdy) {
        const [, mm, dd, yyyy] = mdy;
        return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
    }
    return null;
}

export async function getAllGenres() {
    return SQLexecuter(`SELECT * FROM ${qualify("genre")} ORDER BY title ASC`);
}

export async function getAllMoviesAwards() {
    return SQLexecuter(
        `SELECT id, (title || ' for ' || awarddescription) AS award_name
         FROM ${qualify("award")}
         WHERE awardreciever = 'Movie'
         ORDER BY title ASC`
    );
}

export async function getAllDirectorAwards() {
    return SQLexecuter(
        `SELECT id, (title || ' for ' || awarddescription) AS award_name
         FROM ${qualify("award")}
         WHERE awardreciever = 'Director'
         ORDER BY title ASC`
    );
}

export async function getAllCastAwards() {
    return SQLexecuter(
        `SELECT id, (title || ' for ' || awarddescription) AS award_name
         FROM ${qualify("award")}
         WHERE awardreciever = 'Actor'
         ORDER BY title ASC`
    );
}

export async function getAllCelebsAwards() {
    return SQLexecuter(
        `SELECT id, (title || ' for ' || awarddescription) AS award_name
         FROM ${qualify("award")}
         WHERE awardreciever IN ('Actor', 'Director')
         ORDER BY title ASC`
    );
}

export async function getCelebAwardInfo(celebId) {
    return SQLexecuter(
        `SELECT (a.title || ' for ' || a.awarddescription) AS award_name,
                a.id, c.recievedate, c.movieid
         FROM ${qualify("celeb_award")} c
         JOIN ${qualify("award")} a ON c.awardid = a.id
         WHERE c.celebid = $1
         ORDER BY c.recievedate DESC`,
        [celebId]
    );
}

export async function getAllMovies() {
    return SQLexecuter(`SELECT * FROM ${qualify("movie")} ORDER BY id DESC`);
}

export async function getAllCastInfo(req, res) {
    const input = (req.body.input || "").trim();
    if (!input) {
        return res.json({ rows: [] });
    }
    const castInfo = await SQLexecuter(
        `SELECT * FROM ${qualify("celeb")}
         WHERE name ILIKE $1 ESCAPE '\\'
         ORDER BY name ASC
         LIMIT 25`,
        [`${escapeLike(input)}%`]
    );
    return res.json(castInfo);
}

export async function getALLCastInfo() {
    return SQLexecuter(`SELECT * FROM ${qualify("celeb")} ORDER BY name ASC`);
}

export async function getCelebInfo(celebId) {
    return SQLexecuter(`SELECT * FROM ${qualify("celeb")} WHERE id = $1`, [celebId]);
}

export async function getMovieCastInfo(movieId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("celeb")} c
         JOIN ${qualify("movie_celeb")} m ON c.id = m.celebid
         WHERE m.movieid = $1 AND m.celebtype = 'Actor'`,
        [movieId]
    );
}

export async function getMovieDirectorInfo(movieId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("celeb")} c
         JOIN ${qualify("movie_celeb")} m ON c.id = m.celebid
         WHERE m.movieid = $1 AND m.celebtype = 'Director'`,
        [movieId]
    );
}

export async function getMovieGenreInfo(movieId) {
    return SQLexecuter(
        `SELECT *
         FROM ${qualify("genre")} g
         JOIN ${qualify("movie_genre")} m ON g.id = m.genreid
         WHERE m.movieid = $1`,
        [movieId]
    );
}

export async function getMovieInfo(movieId) {
    return SQLexecuter(`SELECT * FROM ${qualify("movie")} WHERE id = $1`, [movieId]);
}

export async function getMovieAwardInfo(movieId) {
    return SQLexecuter(
        `SELECT (a.title || ' for ' || a.awarddescription) AS award_name,
                a.id, m.recievedate
         FROM ${qualify("movie_award")} m
         JOIN ${qualify("award")} a ON m.awardid = a.id
         WHERE m.movieid = $1
         ORDER BY m.recievedate DESC`,
        [movieId]
    );
}

export async function addCelebs(req, res) {
    const name = (req.body.name || "").trim();
    const gender = (req.body.gender || "").trim();
    const bio = (req.body.bio || "").trim();
    const country = (req.body.country || "").trim();

    if (!name || name.length > 100) {
        req.session.error = "Name must be between 1 and 100 characters";
        return res.redirect("/admin/addCelebsPage");
    }
    if (!["Male", "Female", "Other"].includes(gender)) {
        req.session.error = "Gender must be Male, Female, or Other";
        return res.redirect("/admin/addCelebsPage");
    }
    if (!country) {
        req.session.error = "Country is required";
        return res.redirect("/admin/addCelebsPage");
    }

    const avatarLocalPath = req.files?.avatar?.[0]?.path || null;
    if (!avatarLocalPath) {
        req.session.error = "Avatar is required.";
        return res.redirect("/admin/addCelebsPage");
    }

    const storedAvatar = await uploader(avatarLocalPath);
    if (!storedAvatar?.url) {
        req.session.error = "Failed to upload avatar image.";
        return res.redirect("/admin/addCelebsPage");
    }

    const inserted = await SQLexecuter(
        `INSERT INTO ${qualify("celeb")} (name, avatar, bio, country, gender)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [name, storedAvatar.url, bio || null, country, gender]
    );

    if (inserted.rows.length === 0) {
        req.session.error = "Something went wrong while adding the celebrity";
        return res.redirect("/admin/addCelebsPage");
    }

    req.session.success_msg = "Previous Celebrity was added successfully";
    return res.redirect("/admin/addCelebsPage");
}

export async function addMovies(req, res) {
    let movieData = {};
    let cast = [];
    let genre = [];
    let director = [];

    try {
        movieData = JSON.parse(req.body.movieData || "{}");
        cast = JSON.parse(req.body.cast || "[]");
        genre = JSON.parse(req.body.genre || "[]");
        director = JSON.parse(req.body.director || "[]");
    } catch {
        return res.status(400).json({ error: "Invalid JSON payload" });
    }

    const title = (movieData.moviesName || "").trim();
    const releaseDate = parseInputDate(movieData.releaseDate);
    const duration = Number(movieData.duration);
    const language = (movieData.language || "").trim();
    const country = (movieData.country || "").trim();
    const description = (movieData.description || "").trim();

    if (!title) {
        req.session.error = "Must add Movie Title";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!releaseDate) {
        req.session.error = "Must add valid Release Date";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!Number.isInteger(duration) || duration <= 0) {
        req.session.error = "Must add valid Duration";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!language) {
        req.session.error = "Must add Language";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!country) {
        req.session.error = "Must add Country";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!description) {
        req.session.error = "Must add Description";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }

    const posterLocalPath = req.files?.poster?.[0]?.path || null;
    const coverPhotoLocalPath = req.files?.coverPhoto?.[0]?.path || null;

    if (!posterLocalPath) {
        req.session.error = "Poster is required.";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }
    if (!coverPhotoLocalPath) {
        req.session.error = "Cover Photo is required.";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }

    const [storedPoster, storedCoverPhoto] = await Promise.all([
        uploader(posterLocalPath),
        uploader(coverPhotoLocalPath),
    ]);

    if (!storedPoster?.url || !storedCoverPhoto?.url) {
        req.session.error = "Failed to upload movie images.";
        return res.json({ redirectURL: "/admin/addMoviesPage" });
    }

    await withTransaction(async (txExec) => {
        await txExec(
            `INSERT INTO ${qualify("language")} (title) VALUES ($1) ON CONFLICT (title) DO NOTHING`,
            [language]
        );

        const movieResult = await txExec(
            `INSERT INTO ${qualify("movie")}
                (title, duration, coverphoto, poster, description, releasedate, country, language)
             VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8)
             RETURNING id`,
            [
                title,
                duration,
                storedCoverPhoto.url,
                storedPoster.url,
                description,
                releaseDate,
                country,
                language,
            ]
        );

        const movieId = movieResult.rows[0].ID;

        for (const genreIdRaw of genre) {
            const genreId = parsePositiveInt(genreIdRaw);
            if (!genreId) continue;
            await txExec(
                `INSERT INTO ${qualify("movie_genre")} (movieid, genreid)
                 VALUES ($1, $2)
                 ON CONFLICT DO NOTHING`,
                [movieId, genreId]
            );
        }

        for (const item of cast) {
            const celebId = parsePositiveInt(item?.celebID);
            const role = (item?.role || "").trim();
            if (!celebId || !role) continue;
            await txExec(
                `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                 VALUES ($1, $2, 'Actor', $3)
                 ON CONFLICT DO NOTHING`,
                [movieId, celebId, role]
            );
        }

        for (const item of director) {
            const celebId = parsePositiveInt(item?.celebID);
            if (!celebId) continue;
            await txExec(
                `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                 VALUES ($1, $2, 'Director', 'None')
                 ON CONFLICT DO NOTHING`,
                [movieId, celebId]
            );
        }
    });

    return res.json({ redirectURL: "/admin" });
}

export async function updateMovie(req, res) {
    let movieData = {};
    let cast = null;
    let director = null;
    let genre = null;
    let movieAward = null;

    try {
        movieData = JSON.parse(req.body.movieData || "{}");
        cast = req.body.cast ? JSON.parse(req.body.cast) : null;
        genre = req.body.genre ? JSON.parse(req.body.genre) : null;
        director = req.body.director ? JSON.parse(req.body.director) : null;
        movieAward = req.body.movieAward ? JSON.parse(req.body.movieAward) : null;
    } catch {
        return res.status(400).json({ error: "Invalid JSON payload" });
    }

    const movieId = parsePositiveInt(movieData.movieID);
    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }

    const posterLocalPath = req.files?.poster?.[0]?.path || null;
    const coverPhotoLocalPath = req.files?.coverPhoto?.[0]?.path || null;

    const [storedPoster, storedCoverPhoto] = await Promise.all([
        posterLocalPath ? uploader(posterLocalPath) : Promise.resolve(null),
        coverPhotoLocalPath ? uploader(coverPhotoLocalPath) : Promise.resolve(null),
    ]);

    await withTransaction(async (txExec) => {
        if (movieData.changed_movieTitle?.trim()) {
            await txExec(
                `UPDATE ${qualify("movie")} SET title = $1 WHERE id = $2`,
                [movieData.changed_movieTitle.trim(), movieId]
            );
        }
        const parsedDate = parseInputDate(movieData.changed_releaseDate);
        if (parsedDate) {
            await txExec(
                `UPDATE ${qualify("movie")} SET releasedate = $1::date WHERE id = $2`,
                [parsedDate, movieId]
            );
        }
        if (movieData.changed_duration !== undefined && movieData.changed_duration !== "") {
            const dur = Number(movieData.changed_duration);
            if (Number.isInteger(dur) && dur > 0) {
                await txExec(
                    `UPDATE ${qualify("movie")} SET duration = $1 WHERE id = $2`,
                    [dur, movieId]
                );
            }
        }
        if (movieData.changed_language?.trim()) {
            const lang = movieData.changed_language.trim();
            await txExec(
                `INSERT INTO ${qualify("language")} (title) VALUES ($1) ON CONFLICT (title) DO NOTHING`,
                [lang]
            );
            await txExec(
                `UPDATE ${qualify("movie")} SET language = $1 WHERE id = $2`,
                [lang, movieId]
            );
        }
        if (movieData.changed_country?.trim()) {
            await txExec(
                `UPDATE ${qualify("movie")} SET country = $1 WHERE id = $2`,
                [movieData.changed_country.trim(), movieId]
            );
        }
        if (movieData.changed_description?.trim()) {
            await txExec(
                `UPDATE ${qualify("movie")} SET description = $1 WHERE id = $2`,
                [movieData.changed_description.trim(), movieId]
            );
        }
        if (storedPoster?.url) {
            await txExec(
                `UPDATE ${qualify("movie")} SET poster = $1 WHERE id = $2`,
                [storedPoster.url, movieId]
            );
        }
        if (storedCoverPhoto?.url) {
            await txExec(
                `UPDATE ${qualify("movie")} SET coverphoto = $1 WHERE id = $2`,
                [storedCoverPhoto.url, movieId]
            );
        }

        if (Array.isArray(cast)) {
            await txExec(
                `DELETE FROM ${qualify("movie_celeb")} WHERE movieid = $1 AND celebtype = 'Actor'`,
                [movieId]
            );
            for (const item of cast) {
                const celebId = parsePositiveInt(item?.celebID);
                const role = (item?.role || "").trim();
                if (!celebId || !role) continue;
                await txExec(
                    `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                     VALUES ($1, $2, 'Actor', $3)
                     ON CONFLICT DO NOTHING`,
                    [movieId, celebId, role]
                );
            }
        }

        if (Array.isArray(director)) {
            await txExec(
                `DELETE FROM ${qualify("movie_celeb")} WHERE movieid = $1 AND celebtype = 'Director'`,
                [movieId]
            );
            for (const item of director) {
                const celebId = parsePositiveInt(item?.celebID);
                if (!celebId) continue;
                await txExec(
                    `INSERT INTO ${qualify("movie_celeb")} (movieid, celebid, celebtype, role)
                     VALUES ($1, $2, 'Director', 'None')
                     ON CONFLICT DO NOTHING`,
                    [movieId, celebId]
                );
            }
        }

        if (Array.isArray(genre)) {
            await txExec(`DELETE FROM ${qualify("movie_genre")} WHERE movieid = $1`, [movieId]);
            for (const item of genre) {
                const genreId = parsePositiveInt(item?.genreID);
                if (!genreId) continue;
                await txExec(
                    `INSERT INTO ${qualify("movie_genre")} (movieid, genreid)
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING`,
                    [movieId, genreId]
                );
            }
        }

        if (Array.isArray(movieAward)) {
            await txExec(`DELETE FROM ${qualify("movie_award")} WHERE movieid = $1`, [movieId]);
            for (const item of movieAward) {
                const awardId = parsePositiveInt(item?.awardID);
                const recieveDate = Number(item?.recieveDate);
                if (!awardId || !Number.isInteger(recieveDate)) continue;
                await txExec(
                    `INSERT INTO ${qualify("movie_award")} (movieid, awardid, recievedate)
                     VALUES ($1, $2, $3)
                     ON CONFLICT DO NOTHING`,
                    [movieId, awardId, recieveDate]
                );
            }
        }
    });

    return res.json({ redirectURL: `/admin/updateMoviesPage?ID=${movieId}` });
}

export async function deleteMovie(req, res) {
    const movieId = parsePositiveInt(req.body.movieID);
    if (!movieId) {
        return res.status(400).json({ error: "Invalid movieID" });
    }

    await withTransaction(async (txExec) => {
        await txExec(`DELETE FROM ${qualify("movie")} WHERE id = $1`, [movieId]);
    });

    return res.json({ redirectURL: "/admin/updateMoviesHomePage" });
}

export async function updateCeleb(req, res) {
    let celebData = {};
    let celebAward = null;

    try {
        celebData = JSON.parse(req.body.celebData || "{}");
        celebAward = req.body.celebAward ? JSON.parse(req.body.celebAward) : null;
    } catch {
        return res.status(400).json({ error: "Invalid JSON payload" });
    }

    const celebId = parsePositiveInt(celebData.celebID);
    if (!celebId) {
        return res.status(400).json({ error: "Invalid celebID" });
    }

    const avatarLocalPath = req.files?.avatar?.[0]?.path || null;
    const storedAvatar = avatarLocalPath ? await uploader(avatarLocalPath) : null;

    await withTransaction(async (txExec) => {
        if (celebData.changed_name?.trim()) {
            await txExec(
                `UPDATE ${qualify("celeb")} SET name = $1 WHERE id = $2`,
                [celebData.changed_name.trim(), celebId]
            );
        }
        if (celebData.changed_bio?.trim()) {
            await txExec(
                `UPDATE ${qualify("celeb")} SET bio = $1 WHERE id = $2`,
                [celebData.changed_bio.trim(), celebId]
            );
        }
        if (celebData.changed_country?.trim()) {
            await txExec(
                `UPDATE ${qualify("celeb")} SET country = $1 WHERE id = $2`,
                [celebData.changed_country.trim(), celebId]
            );
        }
        if (["Male", "Female", "Other"].includes(celebData.changed_gender?.trim())) {
            await txExec(
                `UPDATE ${qualify("celeb")} SET gender = $1 WHERE id = $2`,
                [celebData.changed_gender.trim(), celebId]
            );
        }
        if (storedAvatar?.url) {
            await txExec(
                `UPDATE ${qualify("celeb")} SET avatar = $1 WHERE id = $2`,
                [storedAvatar.url, celebId]
            );
        }

        if (Array.isArray(celebAward)) {
            await txExec(`DELETE FROM ${qualify("celeb_award")} WHERE celebid = $1`, [celebId]);
            for (const item of celebAward) {
                const movieId = parsePositiveInt(item?.movieID);
                const awardId = parsePositiveInt(item?.awardID);
                const recieveDate = Number(item?.recieveDate);
                if (!movieId || !awardId || !Number.isInteger(recieveDate)) continue;
                await txExec(
                    `INSERT INTO ${qualify("celeb_award")} (movieid, celebid, awardid, recievedate)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT DO NOTHING`,
                    [movieId, celebId, awardId, recieveDate]
                );
            }
        }
    });

    return res.json({ redirectURL: `/admin/updateCelebsPage?ID=${celebId}` });
}

export async function deleteCeleb(req, res) {
    const celebId = parsePositiveInt(req.body.celebID);
    if (!celebId) {
        return res.status(400).json({ error: "Invalid celebID" });
    }

    await withTransaction(async (txExec) => {
        await txExec(`DELETE FROM ${qualify("movie_celeb")} WHERE celebid = $1`, [celebId]);
        await txExec(`DELETE FROM ${qualify("celeb_award")} WHERE celebid = $1`, [celebId]);
        await txExec(`DELETE FROM ${qualify("celeb")} WHERE id = $1`, [celebId]);
    });

    return res.json({ redirectURL: "/admin/updateCelebsHomePage" });
}

function resolveSafeWorkspaceDir(relOrAbsPath) {
    const root = process.cwd();
    const resolved = path.resolve(root, relOrAbsPath || "");
    if (!resolved.startsWith(root + path.sep) && resolved !== root) {
        throw new Error("Directory path must reside inside the project workspace");
    }
    return resolved;
}

export async function scanAutoImport(req, res) {
    const mode = req.body.mode || (req.files?.movieFiles?.length || req.files?.celebFiles?.length ? "upload" : "server");
    const includeDuplicates = req.body.includeDuplicates === true || req.body.includeDuplicates === "true";

    if (mode === "upload") {
        const movieFiles = (req.files?.movieFiles || []).map((f) => ({
            fileName: path.basename(f.originalname),
            filePath: f.path,
        }));
        const celebFiles = (req.files?.celebFiles || []).map((f) => ({
            fileName: path.basename(f.originalname),
            filePath: f.path,
        }));

        const scanResult = await scanIngestionSources({
            movieFiles,
            celebFiles,
            includeDuplicates,
        });
        return res.json({ ...scanResult, isBrowserUpload: true });
    }

    const preset = req.body.sourcePreset || "ingest";
    const baseIngest = process.env.INGEST_DIR || "./ingest";
    const defaultMovies = preset === "public" ? "public/images/movie_images" : path.join(baseIngest, "movies");
    const defaultCelebs = preset === "public" ? "public/images/celebs" : path.join(baseIngest, "celebs");

    const moviesDir = resolveSafeWorkspaceDir(req.body.moviesDir || defaultMovies);
    const celebsDir = resolveSafeWorkspaceDir(req.body.celebsDir || defaultCelebs);

    const scanResult = await scanServerFolders({
        moviesDir,
        celebsDir,
        includeDuplicates,
    });
    return res.json({ ...scanResult, isBrowserUpload: false });
}

export async function commitAutoImport(req, res) {
    const movies = Array.isArray(req.body.movies) ? req.body.movies : [];
    const celebs = Array.isArray(req.body.celebs) ? req.body.celebs : [];
    const deleteTempFiles = Boolean(req.body.isBrowserUpload);

    const result = await commitIngestionItems({
        movies,
        celebs,
        deleteTempFiles,
    });

    return res.json(result);
}
