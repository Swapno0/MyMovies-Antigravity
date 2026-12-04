import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    filterCelebFiles,
    pairMovieFiles,
    scanIngestionSources,
} from "../src/services/ingest.service.js";
import {
    lookupCelebMetadata,
    lookupMovieMetadata,
} from "../src/services/metadataLookup.service.js";

describe("ingest service", () => {
    it("pairs movie posters with case-insensitive ' C' covers and falls back to poster", () => {
        const paired = pairMovieFiles([
            { fileName: "Interstellar.webp", filePath: "/tmp/Interstellar.webp" },
            { fileName: "interstellar c.webp", filePath: "/tmp/interstellar c.webp" },
            { fileName: "KGF Chapter 1.jpg", filePath: "/tmp/KGF Chapter 1.jpg" },
            { fileName: "notes.txt", filePath: "/tmp/notes.txt" },
        ]);

        assert.equal(paired.length, 2);

        const interstellar = paired.find((m) => m.title === "Interstellar");
        assert.ok(interstellar);
        assert.equal(interstellar.posterPath, "/tmp/Interstellar.webp");
        assert.equal(interstellar.coverPath, "/tmp/interstellar c.webp");
        assert.equal(interstellar.coverFallback, false);

        const kgf = paired.find((m) => m.title === "KGF Chapter 1");
        assert.ok(kgf);
        assert.equal(kgf.posterPath, "/tmp/KGF Chapter 1.jpg");
        assert.equal(kgf.coverPath, "/tmp/KGF Chapter 1.jpg");
        assert.equal(kgf.coverFallback, true);
    });

    it("filters celeb files and skips Anonymous.* and non-images", () => {
        const celebs = filterCelebFiles([
            { fileName: "Anonymous.webp", filePath: "/tmp/Anonymous.webp" },
            { fileName: "Yash.png", filePath: "/tmp/Yash.png" },
            { fileName: "README.md", filePath: "/tmp/README.md" },
        ]);

        assert.equal(celebs.length, 1);
        assert.equal(celebs[0].name, "Yash");
    });

    it("filters duplicates and resolves MYMOVIES.sql vs Default fallback metadata", async () => {
        const existingMovies = new Set(["interstellar"]);
        const existingCelebs = new Set(["matt damon"]);

        const result = await scanIngestionSources({
            movieFiles: [
                { fileName: "Interstellar.webp", filePath: "/tmp/Interstellar.webp" },
                { fileName: "3 Idiots.webp", filePath: "/tmp/3 Idiots.webp" },
                { fileName: "Brand New Indie Film.png", filePath: "/tmp/Brand New Indie Film.png" },
            ],
            celebFiles: [
                { fileName: "Matt Damon.webp", filePath: "/tmp/Matt Damon.webp" },
                { fileName: "Farhan Akhtar.webp", filePath: "/tmp/Farhan Akhtar.webp" },
                { fileName: "Unknown Actor XYZ.jpg", filePath: "/tmp/Unknown Actor XYZ.jpg" },
            ],
            existingMovies,
            existingCelebs,
            lookupOptions: { skipNetwork: true },
        });

        assert.deepEqual(result.skippedDuplicates.movies, ["Interstellar"]);
        assert.deepEqual(result.skippedDuplicates.celebs, ["Matt Damon"]);

        assert.equal(result.movies.length, 2);
        const threeIdiots = result.movies.find((m) => m.title === "3 Idiots");
        assert.equal(threeIdiots.source, "MYMOVIES.sql");
        assert.equal(threeIdiots.needsReview, false);
        assert.equal(threeIdiots.language, "Hindi");

        const indie = result.movies.find((m) => m.title === "Brand New Indie Film");
        assert.equal(indie.source, "Default");
        assert.equal(indie.needsReview, true);

        assert.equal(result.celebs.length, 2);
        const farhan = result.celebs.find((c) => c.name === "Farhan Akhtar");
        assert.equal(farhan.source, "MYMOVIES.sql");
        assert.equal(farhan.needsReview, false);

        const unknown = result.celebs.find((c) => c.name === "Unknown Actor XYZ");
        assert.equal(unknown.source, "Default");
        assert.equal(unknown.needsReview, true);
    });

    it("uses TMDB when apiKey and fetchFn are provided", async () => {
        const mockFetch = async (url) => ({
            ok: true,
            async json() {
                if (url.includes("/search/movie")) {
                    return { results: [{ id: 555 }] };
                }
                if (url.includes("/movie/555")) {
                    return {
                        title: "Dune: Part Two",
                        runtime: 166,
                        release_date: "2024-03-01",
                        original_language: "en",
                        production_countries: [{ name: "USA" }],
                        overview: "Paul Atreides unites with Chani and the Fremen.",
                        genres: [{ name: "Sci-Fi" }, { name: "Adventure" }],
                        credits: {
                            cast: [{ name: "Zendaya", character: "Chani", gender: 1 }],
                            crew: [{ name: "Denis Villeneuve", job: "Director", gender: 2 }],
                        },
                    };
                }
                if (url.includes("/search/person")) {
                    return { results: [{ id: 777 }] };
                }
                if (url.includes("/person/777")) {
                    return {
                        name: "Zendaya",
                        gender: 1,
                        place_of_birth: "Oakland, California, USA",
                        biography: "American actress and singer.",
                    };
                }
                return null;
            },
        });

        const movie = await lookupMovieMetadata("Dune: Part Two", {
            tmdbApiKey: "fake-key",
            fetchFn: mockFetch,
        });
        assert.equal(movie.source, "TMDB");
        assert.equal(movie.language, "English");
        assert.equal(movie.country, "USA");
        assert.equal(movie.duration, 166);
        assert.deepEqual(movie.genres, ["Sci-Fi", "Adventure"]);

        const celeb = await lookupCelebMetadata("Zendaya", {
            tmdbApiKey: "fake-key",
            fetchFn: mockFetch,
        });
        assert.equal(celeb.source, "TMDB");
        assert.equal(celeb.country, "USA");
        assert.equal(celeb.gender, "Female");
    });
});
