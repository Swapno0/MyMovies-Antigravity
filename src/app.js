import express from "express";
import cookieParser from "cookie-parser";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DB_SCHEMA, getPool } from "./DB/database.js";

import userRouter from "./routes/user.routes.js";
import homeRouter from "./routes/home.routes.js";
import adminRouter from "./routes/admin.routes.js";
import movieRouter from "./routes/movie.routes.js";
import profileRouter from "./routes/profile.routes.js";
import celebRouter from "./routes/celeb.routes.js";
import headerRouter from "./routes/header.routes.js";
import advSearchRouter from "./routes/advSearch.routes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set("trust proxy", 1);

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
                styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
                fontSrc: ["'self'", "https://fonts.gstatic.com"],
                imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
                connectSrc: ["'self'"],
                objectSrc: ["'none'"],
                upgradeInsecureRequests: null,
            },
        },
    })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// EJS template view engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static assets
app.use(express.static(path.join(__dirname, "..", "public")));

// PostgreSQL-backed session store in DB_SCHEMA.session
const PgSession = connectPgSimple(session);
const sessionStore = process.env.DATABASE_URL
    ? new PgSession({
          pool: getPool(),
          schemaName: DB_SCHEMA,
          tableName: "session",
          createTableIfMissing: false,
      })
    : undefined;

app.use(
    session({
        store: sessionStore,
        secret: process.env.SESSION_KEY || "dev-fallback-session-secret",
        resave: false,
        saveUninitialized: false,
        cookie: {
            maxAge: 1000 * 60 * 60 * 24, // 1 day
            httpOnly: true,
            sameSite: "lax",
            secure: "auto",
        },
    })
);

// Application routers
app.use("/", userRouter);
app.use("/home", homeRouter);
app.use("/admin", adminRouter);
app.use("/movie", movieRouter);
app.use("/profile", profileRouter);
app.use("/celeb", celebRouter);
app.use("/searchShow", headerRouter);
app.use("/advancedSearch", advSearchRouter);

// Global error handler
app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    const status = err.status || (err.name === "MulterError" ? 400 : 500);
    if (status >= 500) {
        console.error("Unhandled server error:", err);
    }

    const message = status < 500 ? err.message : "Internal server error";
    if (req.xhr || req.headers.accept?.includes("application/json") || req.is("application/json")) {
        return res.status(status).json({ error: message });
    }
    return res.status(status).send(message);
});

export { app };
