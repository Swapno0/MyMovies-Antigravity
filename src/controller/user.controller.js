import bcrypt from "bcrypt";
import { uploader } from "../utils/cloudinary.js";
import { qualify, SQLexecuter } from "../DB/database.js";

function regenerateSession(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((err) => {
            if (err) return reject(err);
            return resolve();
        });
    });
}

function saveSession(req) {
    return new Promise((resolve, reject) => {
        req.session.save((err) => {
            if (err) return reject(err);
            return resolve();
        });
    });
}

export async function registerUser(req, res) {
    const userName = (req.body.userName || "").trim();
    const email = (req.body.email || "").trim();
    const bio = (req.body.bio || "").trim();
    const password = req.body.password || "";

    if (!userName || userName.length > 30) {
        req.session.error = "Username must be between 1 and 30 characters";
        return res.redirect("/signup_page");
    }
    if (!email || email.length > 100) {
        req.session.error = "Valid email is required (max 100 characters)";
        return res.redirect("/signup_page");
    }
    if (!password) {
        req.session.error = "Password is required";
        return res.redirect("/signup_page");
    }

    const existing = await SQLexecuter(
        `SELECT id FROM ${qualify("users")} WHERE username = $1 OR email = $2`,
        [userName, email]
    );
    if (existing.rows.length > 0) {
        req.session.error = "User with that username or email already exists";
        return res.redirect("/signup_page");
    }

    const avatarLocalPath = req.files?.avatar?.[0]?.path || null;
    if (!avatarLocalPath) {
        req.session.error = "Avatar is required.";
        return res.redirect("/signup_page");
    }

    const storedAvatar = await uploader(avatarLocalPath);
    if (!storedAvatar?.url) {
        req.session.error = "Failed to upload avatar image.";
        return res.redirect("/signup_page");
    }

    const encryptedPassword = await bcrypt.hash(password, 12);

    const createdUser = await SQLexecuter(
        `INSERT INTO ${qualify("users")} (username, email, bio, avatar, password)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, username, email, bio, avatar, creationdate`,
        [userName, email, bio || null, storedAvatar.url, encryptedPassword]
    );

    if (createdUser.rows.length === 0) {
        req.session.error = "Something went wrong while registering the user";
        return res.redirect("/signup_page");
    }

    const userRow = createdUser.rows[0];

    await regenerateSession(req);
    req.session.userId = userRow.ID;
    req.session.userid = userRow.USERNAME;
    req.session.isAuth = true;
    req.session.loggedInUser = { loggedInUser: { rows: [userRow] } };
    await saveSession(req);

    return res.redirect("/home");
}

export async function loginUser(req, res) {
    const userName = (req.body.userName || "").trim();
    const password = req.body.password || "";

    if (!userName || !password) {
        req.session.error = "Username and password are required.";
        return res.redirect("/login_page");
    }

    // Check DB-backed admin credentials first
    const adminResult = await SQLexecuter(
        `SELECT username, password FROM ${qualify("admin")} WHERE username = $1`,
        [userName]
    );
    if (adminResult.rows.length > 0) {
        const adminRow = adminResult.rows[0];
        const isAdminMatch = await bcrypt.compare(password, adminRow.PASSWORD);
        if (isAdminMatch) {
            await regenerateSession(req);
            req.session.isAdmin = true;
            req.session.isAdminAuth = true;
            req.session.adminUsername = adminRow.USERNAME;
            await saveSession(req);
            return res.redirect("/admin");
        }
    }

    // Check regular user credentials
    const userResult = await SQLexecuter(
        `SELECT id, username, email, bio, avatar, password, creationdate
         FROM ${qualify("users")}
         WHERE username = $1`,
        [userName]
    );
    if (userResult.rows.length === 0) {
        req.session.error = "Username doesn't exist";
        return res.redirect("/login_page");
    }

    const userRow = userResult.rows[0];
    const isMatch = await bcrypt.compare(password, userRow.PASSWORD);
    if (!isMatch) {
        req.session.error = "Password doesn't match";
        return res.redirect("/login_page");
    }

    const safeUser = {
        ID: userRow.ID,
        USERNAME: userRow.USERNAME,
        EMAIL: userRow.EMAIL,
        BIO: userRow.BIO,
        AVATAR: userRow.AVATAR,
        CREATIONDATE: userRow.CREATIONDATE,
    };

    await regenerateSession(req);
    req.session.userId = safeUser.ID;
    req.session.userid = safeUser.USERNAME;
    req.session.isAuth = true;
    req.session.loggedInUser = { loggedInUser: { rows: [safeUser] } };
    await saveSession(req);

    return res.redirect("/home");
}

export function logoutUser(req, res) {
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.redirect("/");
    });
}
