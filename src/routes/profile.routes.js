import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
    getUserInfo,
    getUserReviews,
    getWatchHistory,
    getWatchList,
} from "../controller/profile.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
    const [userInfo, watchHistory, watchList, userReviews] = await Promise.all([
        getUserInfo(req),
        getWatchHistory(req),
        getWatchList(req),
        getUserReviews(req),
    ]);

    return res.render("profilePage", {
        userInfo,
        watchHistory,
        watchList,
        userReviews,
    });
});

export default router;
