import { Router } from "express";
import { requireAdmin } from "../middleware/auth.middleware.js";
import { upload } from "../middleware/multer.middleware.js";
import {
    addCelebs,
    addMovies,
    commitAutoImport,
    deleteCeleb,
    deleteMovie,
    getALLCastInfo,
    getAllCastAwards,
    getAllCastInfo,
    getAllCelebsAwards,
    getAllDirectorAwards,
    getAllGenres,
    getAllMovies,
    getAllMoviesAwards,
    getCelebAwardInfo,
    getCelebInfo,
    getMovieAwardInfo,
    getMovieCastInfo,
    getMovieDirectorInfo,
    getMovieGenreInfo,
    getMovieInfo,
    parsePositiveInt,
    scanAutoImport,
    updateCeleb,
    updateMovie,
} from "../controller/admin.controller.js";

const router = Router();

router.use(requireAdmin);

router.get("/", (req, res) => {
    res.render("admin");
});

router.get("/addMoviesPage", async (req, res) => {
    const allGenre = await getAllGenres();
    const error = req.session.error;
    delete req.session.error;
    res.render("addMoviesPage", { allGenre, error });
});

router.get("/addCelebsPage", (req, res) => {
    const error = req.session.error;
    const msg = req.session.success_msg;
    delete req.session.error;
    delete req.session.success_msg;
    res.render("addCelebsPage", { error, msg });
});

router.get("/updateMoviesHomePage", async (req, res) => {
    const allMovies = await getAllMovies();
    const error = req.session.error;
    const msg = req.session.success_msg;
    delete req.session.error;
    delete req.session.success_msg;
    res.render("updateMoviesHomePage", { error, msg, allMovies });
});

router.get("/updateMoviesPage", async (req, res) => {
    const movieId = parsePositiveInt(req.query.ID);
    if (!movieId) {
        return res.status(400).send("Invalid movie ID");
    }

    const movieInfo = await getMovieInfo(movieId);
    if (movieInfo.rows.length === 0) {
        return res.status(404).send("Movie not found");
    }

    const [
        movieCastInfo,
        movieDirectorInfo,
        allCastInfo,
        movieAwards,
        castAwards,
        directorAwards,
        allGenreInfo,
        movieGenreInfo,
        movieAwardInfo,
    ] = await Promise.all([
        getMovieCastInfo(movieId),
        getMovieDirectorInfo(movieId),
        getALLCastInfo(),
        getAllMoviesAwards(),
        getAllCastAwards(),
        getAllDirectorAwards(),
        getAllGenres(),
        getMovieGenreInfo(movieId),
        getMovieAwardInfo(movieId),
    ]);

    return res.render("updateMoviesPage", {
        movieInfo,
        movieCastInfo,
        movieDirectorInfo,
        movieGenreInfo,
        allGenreInfo,
        allCastInfo,
        movieAwards,
        castAwards,
        directorAwards,
        movieAwardInfo,
    });
});

router.get("/updateCelebsHomePage", async (req, res) => {
    const allCasts = await getALLCastInfo();
    res.render("updateCelebsHomePage", { allCasts });
});

router.get("/updateCelebsPage", async (req, res) => {
    const celebId = parsePositiveInt(req.query.ID);
    if (!celebId) {
        return res.status(400).send("Invalid celebrity ID");
    }

    const celebInfo = await getCelebInfo(celebId);
    if (celebInfo.rows.length === 0) {
        return res.status(404).send("Celebrity not found");
    }

    const [celebAwards, celebAwardInfo, allMovies] = await Promise.all([
        getAllCelebsAwards(),
        getCelebAwardInfo(celebId),
        getAllMovies(),
    ]);

    return res.render("updateCelebsPage", {
        celebInfo,
        celebAwards,
        celebAwardInfo,
        allMovies,
    });
});

router.post(
    "/addCelebs",
    upload.fields([{ name: "avatar", maxCount: 1 }]),
    addCelebs
);

router.post("/getCastInfo", getAllCastInfo);

router.post(
    "/addMovies",
    upload.fields([
        { name: "poster", maxCount: 1 },
        { name: "coverPhoto", maxCount: 1 },
    ]),
    addMovies
);

router.post(
    "/updateMovie",
    upload.fields([
        { name: "poster", maxCount: 1 },
        { name: "coverPhoto", maxCount: 1 },
    ]),
    updateMovie
);

router.post(
    "/updateCeleb",
    upload.fields([{ name: "avatar", maxCount: 1 }]),
    updateCeleb
);

router.post("/deleteMovie", deleteMovie);
router.post("/deleteCeleb", deleteCeleb);

router.get("/autoImportPage", (req, res) => {
    res.render("autoImportPage");
});

router.post(
    "/autoImport/scan",
    upload.fields([
        { name: "movieFiles", maxCount: 200 },
        { name: "celebFiles", maxCount: 200 },
    ]),
    scanAutoImport
);

router.post("/autoImport/commit", commitAutoImport);

export default router;
