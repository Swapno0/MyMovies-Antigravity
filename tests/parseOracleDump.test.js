import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseOracleDump } from "../src/DB/parseOracleDump.js";

describe("parseOracleDump", () => {
    const parsed = parseOracleDump();

    it("extracts exact row counts for all 13 tables in MYMOVIES.sql", () => {
        const expectedCounts = {
            AWARD: 18,
            GENRE: 13,
            LANGUAGE: 6,
            USERS: 38,
            MOVIE: 32,
            CELEB: 147,
            MOVIE_GENRE: 86,
            MOVIE_CELEB: 168,
            MOVIE_AWARD: 7,
            CELEB_AWARD: 6,
            USER_REVIEW: 52,
            WATCHHISTORY: 77,
            WATCHLIST: 29,
        };

        for (const [table, count] of Object.entries(expectedCounts)) {
            assert.equal(
                parsed[table]?.length,
                count,
                `Expected ${count} rows for ${table}, got ${parsed[table]?.length}`
            );
        }
    });

    it("handles multi-line strings and Oracle escaped single quotes", () => {
        const farhan = parsed.CELEB.find((c) => c.ID === "100121");
        assert.ok(farhan, "Farhan Akhtar row should exist");
        assert.equal(farhan.NAME, "Farhan Akhtar");
        assert.ok(farhan.BIO.includes("\n"), "Expected multi-line BIO");

        const gayatri = parsed.CELEB.find((c) => c.ID === "100122");
        assert.ok(gayatri, "Gayatri Joshi row should exist");
        assert.ok(gayatri.BIO.includes("2004's Swades"), "Expected '' to unescape to '");
    });

    it("handles NULL values, TO_DATE extraction, trimmed titles, and HTTPS URLs", () => {
        const matt = parsed.CELEB.find((c) => c.ID === "100061");
        assert.ok(matt, "Matt Damon row should exist");
        assert.equal(matt.BIO, null);
        assert.ok(matt.AVATAR.startsWith("https://res.cloudinary.com/"));

        const interstellar = parsed.MOVIE.find((m) => m.ID === "100107");
        assert.ok(interstellar, "Interstellar row should exist");
        assert.equal(interstellar.TITLE, "Interstellar");
        assert.equal(interstellar.RELEASEDATE, "2014-11-15 00:00:00");
        assert.ok(interstellar.COVERPHOTO.startsWith("https://res.cloudinary.com/"));
        assert.ok(interstellar.POSTER.startsWith("https://res.cloudinary.com/"));
    });
});
