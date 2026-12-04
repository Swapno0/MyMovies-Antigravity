import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { upload } from "../middleware/multer.middleware.js";
import {
    filter,
    getAllGenres,
    getAllLanguage,
    getAllMovies,
} from "../controller/advSearch.controller.js";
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

    const [allMovies, allGenre, allLanguage] = await Promise.all([
        getAllMovies(),
        getAllGenres(),
        getAllLanguage(),
    ]);

    return res.render("advancedSearchPage", {
        allMovies,
        loggedInUser,
        allGenre,
        allLanguage,
    });
});

router.post("/filter", upload.none(), filter);

export default router;
