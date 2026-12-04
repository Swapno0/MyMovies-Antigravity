import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import express from "express";
import session from "express-session";
import { app } from "../src/app.js";
import { requireAdmin, requireAuth } from "../src/middleware/auth.middleware.js";
import movieRouter from "../src/routes/movie.routes.js";
import celebRouter from "../src/routes/celeb.routes.js";
import homeRouter from "../src/routes/home.routes.js";
import adminRouter from "../src/routes/admin.routes.js";

function createMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        redirectTarget: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
        send(payload) {
            this.body = payload;
            return this;
        },
        redirect(target) {
            this.statusCode = 302;
            this.redirectTarget = target;
            return this;
        },
    };
    return res;
}

describe("security middleware & route hardening", () => {
    let server;
    let baseUrl;

    before(async () => {
        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
    });

    it("sets helmet security headers and removes unauthenticated /img upload route", async () => {
        const res = await fetch(`${baseUrl}/login_page`);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("x-content-type-options"), "nosniff");
        assert.ok(res.headers.get("content-security-policy"), "CSP header should be present");

        const imgRes = await fetch(`${baseUrl}/img`, { method: "POST" });
        assert.equal(imgRes.status, 404);
    });

    it("blocks unauthenticated GET and POST requests across protected routes", async () => {
        const protectedGets = [
            "/home",
            "/profile",
            "/movie?ID=1",
            "/celeb?ID=1",
            "/advancedSearch",
            "/searchShow",
            "/admin",
            "/admin/autoImportPage",
        ];

        for (const route of protectedGets) {
            const res = await fetch(`${baseUrl}${route}`, { redirect: "manual" });
            assert.ok(
                res.status === 302 || res.status === 401 || res.status === 403,
                `Expected 302/401/403 for unauthenticated GET ${route}, got ${res.status}`
            );
        }

        const protectedPosts = [
            "/home/addToWatchList",
            "/home/addToWatchHistory",
            "/movie/addReview",
            "/advancedSearch/filter",
            "/admin/addMovies",
            "/admin/deleteMovie",
            "/admin/autoImport/scan",
            "/admin/autoImport/commit",
        ];

        for (const route of protectedPosts) {
            const res = await fetch(`${baseUrl}${route}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json" },
                body: JSON.stringify({}),
                redirect: "manual",
            });
            assert.ok(
                res.status === 401 || res.status === 403,
                `Expected 401/403 for unauthenticated POST ${route}, got ${res.status}`
            );
        }
    });

    it("enforces requireAuth and requireAdmin role boundaries", () => {
        // Unauthenticated API call -> 401
        const unauthReq = { session: {}, method: "POST", headers: { accept: "application/json" }, is: () => true };
        const unauthRes = createMockRes();
        let nextCalled = false;
        requireAuth(unauthReq, unauthRes, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, false);
        assert.equal(unauthRes.statusCode, 401);

        // Regular user attempting admin route -> 403
        const userReq = {
            session: { userId: 42, isAuth: true },
            method: "GET",
            headers: {},
            is: () => false,
        };
        const adminRes = createMockRes();
        requireAdmin(userReq, adminRes, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, false);
        assert.equal(adminRes.statusCode, 403);

        // Valid admin session -> next()
        const adminReq = { session: { isAdmin: true }, method: "GET", headers: {}, is: () => false };
        const okRes = createMockRes();
        requireAdmin(adminReq, okRes, () => {
            nextCalled = true;
        });
        assert.equal(nextCalled, true);
    });

    it("rejects invalid IDs and SQL injection payloads with 400 before querying DB", async () => {
        const testApp = express();
        testApp.use(express.json());
        testApp.use(
            session({
                secret: "test-secret",
                resave: false,
                saveUninitialized: true,
            })
        );
        // Inject authenticated user & admin session for input-validation testing
        testApp.use((req, _res, next) => {
            req.session.userId = 1;
            req.session.userid = "testuser";
            req.session.isAuth = true;
            req.session.isAdmin = true;
            next();
        });
        testApp.use("/movie", movieRouter);
        testApp.use("/celeb", celebRouter);
        testApp.use("/home", homeRouter);
        testApp.use("/admin", adminRouter);

        const testServer = http.createServer(testApp);
        await new Promise((resolve) => testServer.listen(0, "127.0.0.1", resolve));
        const { port } = testServer.address();
        const testUrl = `http://127.0.0.1:${port}`;

        try {
            const payloads = ["abc", "-5", "1 OR 1=1", "1; DROP TABLE mymovies.movie;--"];
            for (const badId of payloads) {
                const mRes = await fetch(`${testUrl}/movie?ID=${encodeURIComponent(badId)}`);
                assert.equal(mRes.status, 400, `Expected 400 for /movie?ID=${badId}`);

                const cRes = await fetch(`${testUrl}/celeb?ID=${encodeURIComponent(badId)}`);
                assert.equal(cRes.status, 400, `Expected 400 for /celeb?ID=${badId}`);

                const aRes = await fetch(`${testUrl}/admin/updateMoviesPage?ID=${encodeURIComponent(badId)}`);
                assert.equal(aRes.status, 400, `Expected 400 for /admin/updateMoviesPage?ID=${badId}`);

                const wRes = await fetch(`${testUrl}/home/addToWatchList`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ movieID: badId }),
                });
                assert.equal(wRes.status, 400, `Expected 400 for POST /home/addToWatchList with ${badId}`);
            }
        } finally {
            await new Promise((resolve) => testServer.close(resolve));
        }
    });
});
