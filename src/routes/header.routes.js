import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import { getAllCelebs, getAllMovies } from "../controller/header.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
    const [allMovies, allCelebs] = await Promise.all([getAllMovies(), getAllCelebs()]);
    return res.json({ allMovies, allCelebs });
});

export default router;
