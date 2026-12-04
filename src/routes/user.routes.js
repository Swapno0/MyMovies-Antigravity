import { Router } from "express";
import { loginUser, logoutUser, registerUser } from "../controller/user.controller.js";
import { upload } from "../middleware/multer.middleware.js";
import { authRateLimiter } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/", (req, res) => {
    if (req.session.isAuth && req.session.userId) {
        return res.redirect("/home");
    }
    if (req.session.isAdmin || req.session.isAdminAuth) {
        return res.redirect("/admin");
    }
    return res.render("index");
});

router.get("/login", (req, res) => res.redirect("/login_page"));

router.get("/login_page", (req, res) => {
    const error = req.session.error;
    delete req.session.error;
    res.render("login_page", { error });
});

router.get("/signup_page", (req, res) => {
    const error = req.session.error;
    delete req.session.error;
    res.render("signup_page", { error });
});

router.post(
    "/register",
    authRateLimiter,
    upload.fields([
        { name: "avatar", maxCount: 1 },
        { name: "coverImage", maxCount: 1 },
    ]),
    registerUser
);

router.post("/login", authRateLimiter, loginUser);

router.get("/logout", logoutUser);

export default router;
