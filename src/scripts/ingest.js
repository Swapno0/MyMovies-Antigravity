import "dotenv/config";
import path from "node:path";
import { getPool } from "../DB/database.js";
import { commitIngestionItems, scanServerFolders } from "../services/ingest.service.js";

function parseArgs(argv) {
    const baseDir = process.env.INGEST_DIR || "./ingest";
    const opts = {
        moviesDir: path.resolve(process.cwd(), baseDir, "movies"),
        celebsDir: path.resolve(process.cwd(), baseDir, "celebs"),
        dryRun: false,
        includeDuplicates: false,
    };

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === "--movies" && argv[i + 1]) {
            opts.moviesDir = path.resolve(process.cwd(), argv[++i]);
        } else if (arg === "--celebs" && argv[i + 1]) {
            opts.celebsDir = path.resolve(process.cwd(), argv[++i]);
        } else if (arg === "--dry-run") {
            opts.dryRun = true;
        } else if (arg === "--include-duplicates") {
            opts.includeDuplicates = true;
        }
    }

    return opts;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    console.log("Scanning folders:");
    console.log(`  Movies: ${opts.moviesDir}`);
    console.log(`  Celebs: ${opts.celebsDir}`);
    if (opts.dryRun) {
        console.log("  Mode: DRY RUN (no Cloudinary or DB writes)");
    }

    const scanResult = await scanServerFolders({
        moviesDir: opts.moviesDir,
        celebsDir: opts.celebsDir,
        includeDuplicates: opts.includeDuplicates,
    });

    console.log(
        `\nDiscovered ${scanResult.movies.length} new movie(s) and ${scanResult.celebs.length} new celebrity(ies).`
    );
    console.log(
        `Skipped duplicates: ${scanResult.skippedDuplicates.movies.length} movie(s), ${scanResult.skippedDuplicates.celebs.length} celebrity(ies).`
    );

    if (scanResult.movies.length > 0) {
        console.log("\nMovies queued:");
        for (const m of scanResult.movies) {
            const flag = m.needsReview ? " [NEEDS REVIEW]" : "";
            const coverNote = m.coverFallback ? " (cover=poster)" : "";
            console.log(`  - ${m.title} [${m.source}] (${m.releaseDate}, ${m.language})${coverNote}${flag}`);
        }
    }

    if (scanResult.celebs.length > 0) {
        console.log("\nCelebrities queued:");
        for (const c of scanResult.celebs) {
            const flag = c.needsReview ? " [NEEDS REVIEW]" : "";
            console.log(`  - ${c.name} [${c.source}] (${c.gender}, ${c.country})${flag}`);
        }
    }

    if (opts.dryRun) {
        console.log("\nDry run complete.");
        return;
    }

    if (scanResult.movies.length === 0 && scanResult.celebs.length === 0) {
        console.log("\nNothing to import.");
        return;
    }

    console.log("\nCommitting to Cloudinary & PostgreSQL...");
    const result = await commitIngestionItems({
        movies: scanResult.movies,
        celebs: scanResult.celebs,
        deleteTempFiles: false,
    });

    console.log(`\nImport finished:`);
    console.log(`  Imported celebs: ${result.importedCelebs.length}`);
    console.log(`  Imported movies: ${result.importedMovies.length}`);
    if (result.errors.length > 0) {
        console.log(`  Errors (${result.errors.length}):`);
        for (const e of result.errors) {
            console.error(`    - [${e.type}] ${e.name || e.title}: ${e.error}`);
        }
    }
}

main()
    .catch((err) => {
        console.error("Ingest failed:", err);
        process.exitCode = 1;
    })
    .finally(async () => {
        try {
            await getPool().end();
        } catch {
            // ignore if pool was never created
        }
    });
