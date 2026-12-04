import rateLimit from "express-rate-limit";

function wantsJson(req) {
    return (
        req.xhr ||
        Boolean(req.headers.accept && req.headers.accept.includes("application/json")) ||
        req.is("application/json") ||
        req.method !== "GET"
    );
}

/**
 * Requires an authenticated user session.
 */
export function requireAuth(req, res, next) {
    const userId = req.session?.userId ?? req.session?.userid;
    if (userId) {
        return next();
    }

    if (wantsJson(req)) {
        return res.status(401).json({ error: "Authentication required" });
    }
    return res.redirect("/login");
}

/**
 * Requires an authenticated admin session.
 */
export function requireAdmin(req, res, next) {
    if (req.session?.isAdmin === true) {
        return next();
    }

    if (wantsJson(req)) {
        return res.status(403).json({ error: "Admin access required" });
    }
    if (req.session?.userId ?? req.session?.userid) {
        return res.status(403).send("Forbidden: Admin access required");
    }
    return res.redirect("/login");
}

/**
 * Rate limiter for login and registration endpoints.
 */
export const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many authentication attempts. Please try again later." },
});
