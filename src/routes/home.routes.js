import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
    addToWatchHistory,
    addToWatchList,
    getForYou,
    getMostPopularCelebrities,
    getNewlyAddedMovies,
    getTopPicksMovies,
    getTopRatedMovies,
    getWatchHistory,
    getWatchList,
    removeFromWatchList,
} from "../controller/home.controller.js";
import { qualify, SQLexecuter } from "../DB/database.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
    let loggedInUser = req.session.loggedInUser?.loggedInUser;
    if (!loggedInUser?.rows?.length) {
        loggedInUser = await SQLexecuter(
            `SELECT id, username, email, bio, avatar, creationdate
             FROM ${qualify("users")}
             WHERE id = $1`,
            [req.session.userId]
        );
    }

    const [
        newlyAddedMovies,
        topRatedMovies,
        mostPopularCelebrities,
        topPicksMovies,
        forYouMovies,
        watchHistory,
    ] = await Promise.all([
        getNewlyAddedMovies(),
        getTopRatedMovies(),
        getMostPopularCelebrities(),
        getTopPicksMovies(),
        getForYou(req),
        getWatchHistory(req),
    ]);

    return res.render("home", {
        loggedInUser,
        newlyAddedMovies,
        topRatedMovies,
        mostPopularCelebrities,
        topPicksMovies,
        forYouMovies,
        watchHistory,
    });
});

router.post("/getWatchList", async (req, res) => {
    const watchList = await getWatchList(req);
    return res.json(watchList);
});

router.post("/addToWatchHistory", addToWatchHistory);
router.post("/addToWatchList", addToWatchList);
router.post("/removeFromWatchList", removeFromWatchList);

export default router;
