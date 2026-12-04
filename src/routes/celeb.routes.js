import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
    getCelebAwardInfo,
    getCelebInfo,
    getCelebMovieInfo,
    getCelebTypeInfo,
    parsePositiveInt,
} from "../controller/celeb.controller.js";
import { qualify, SQLexecuter } from "../DB/database.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
    const celebId = parsePositiveInt(req.query.ID);
    if (!celebId) {
        return res.status(400).send("Invalid celebrity ID");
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

    const celebInfo = await getCelebInfo(celebId);
    if (celebInfo.rows.length === 0) {
        return res.status(404).send("Celebrity not found");
    }

    const [celebMovieInfo, celebTypeInfo, celebAwardInfo] = await Promise.all([
        getCelebMovieInfo(celebId),
        getCelebTypeInfo(celebId),
        getCelebAwardInfo(celebId),
    ]);

    return res.render("celeb", {
        loggedInUser,
        celebInfo,
        celebMovieInfo,
        celebTypeInfo,
        celebAwardInfo,
    });
});

export default router;
