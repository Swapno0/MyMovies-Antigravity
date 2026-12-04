import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
    addReview,
    addToWatchList,
    getCastInfo,
    getDirectorInfo,
    getMovieAwardInfo,
    getMovieGenreInfo,
    getMovieInfo,
    getReviews,
    getWatchList,
    logWatchHistory,
    parsePositiveInt,
    removeFromWatchList,
} from "../controller/movie.controller.js";
import { qualify, SQLexecuter } from "../DB/database.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
    const movieId = parsePositiveInt(req.query.ID);
    if (!movieId) {
        return res.status(400).send("Invalid movie ID");
    }

    let loggedInUser = req.session.loggedInUser?.loggedInUser;
    if (!loggedInUser?.rows?.length) {
        loggedInUser = await SQLexecuter(
            `SELECT id, username, email, bio, avatar, creationdate
             FROM ${qualify("users")}
             WHERE id = $1`,
            [req.session.userId]
        );
    }

    const movieInfo = await getMovieInfo(movieId);
    if (movieInfo.rows.length === 0) {
        return res.status(404).send("Movie not found");
    }

    const [
        movieGenreInfo,
        movieAwardInfo,
        castInfo,
        directorInfo,
        watchList,
        reviews,
    ] = await Promise.all([
        getMovieGenreInfo(movieId),
        getMovieAwardInfo(movieId),
        getCastInfo(movieId),
        getDirectorInfo(movieId),
        getWatchList(req),
        getReviews(movieId),
        logWatchHistory(movieId, req.session.userId),
    ]);

    return res.render("movie", {
        loggedInUser,
        movieInfo,
        movieGenreInfo,
        movieAwardInfo,
        castInfo,
        directorInfo,
        watchList,
        reviews,
    });
});

router.get("/getWatchList", async (req, res) => {
    const watchList = await getWatchList(req);
    return res.json(watchList);
});

router.post("/addToWatchList", addToWatchList);
router.post("/removeFromWatchList", removeFromWatchList);

router.get("/addReviewPage", (req, res) => {
    const movieID = parsePositiveInt(req.query.ID);
    if (!movieID) {
        return res.status(400).send("Invalid movie ID");
    }
    const userName = req.session.userid;
    return res.render("addReviewPage", { movieID, userName });
});

router.post("/addReview", addReview);

export default router;
