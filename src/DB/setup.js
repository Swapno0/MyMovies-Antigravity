import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcrypt";
import { DB_SCHEMA, getPool, qualify, withTransaction } from "./database.js";
import { parseOracleDump } from "./parseOracleDump.js";

const SEED_ORDER = [
    {
        table: "award",
        dumpKey: "AWARD",
        columns: ["id", "title", "awarddescription", "awardreciever"],
        mapRow: (r) => [Number(r.ID), r.TITLE, r.AWARDDESCRIPTION, r.AWARDRECIEVER],
    },
    {
        table: "genre",
        dumpKey: "GENRE",
        columns: ["id", "title"],
        mapRow: (r) => [Number(r.ID), r.TITLE],
    },
    {
        table: "language",
        dumpKey: "LANGUAGE",
        columns: ["id", "title"],
        mapRow: (r) => [Number(r.ID), r.TITLE],
    },
    {
        table: "users",
        dumpKey: "USERS",
        columns: ["id", "username", "email", "bio", "avatar", "password", "creationdate"],
        mapRow: (r) => [Number(r.ID), r.USERNAME, r.EMAIL, r.BIO, r.AVATAR, r.PASSWORD, r.CREATIONDATE],
    },
    {
        table: "movie",
        dumpKey: "MOVIE",
        columns: [
            "id",
            "title",
            "duration",
            "coverphoto",
            "poster",
            "description",
            "releasedate",
            "country",
            "language",
            "avgrating",
        ],
        mapRow: (r) => [
            Number(r.ID),
            r.TITLE,
            Number(r.DURATION),
            r.COVERPHOTO,
            r.POSTER,
            r.DESCRIPTION,
            r.RELEASEDATE,
            r.COUNTRY,
            r.LANGUAGE,
            Number(r.AVGRATING ?? 0),
        ],
    },
    {
        table: "celeb",
        dumpKey: "CELEB",
        columns: ["id", "name", "avatar", "bio", "country", "gender"],
        mapRow: (r) => [Number(r.ID), r.NAME, r.AVATAR, r.BIO, r.COUNTRY, r.GENDER],
    },
    {
        table: "movie_genre",
        dumpKey: "MOVIE_GENRE",
        columns: ["movieid", "genreid"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.GENREID)],
    },
    {
        table: "movie_celeb",
        dumpKey: "MOVIE_CELEB",
        columns: ["movieid", "celebid", "celebtype", "role"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.CELEBID), r.CELEBTYPE, r.ROLE],
    },
    {
        table: "movie_award",
        dumpKey: "MOVIE_AWARD",
        columns: ["movieid", "awardid", "recievedate"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.AWARDID), Number(r.RECIEVEDATE)],
    },
    {
        table: "celeb_award",
        dumpKey: "CELEB_AWARD",
        columns: ["movieid", "celebid", "awardid", "recievedate"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.CELEBID), Number(r.AWARDID), Number(r.RECIEVEDATE)],
    },
    {
        table: "user_review",
        dumpKey: "USER_REVIEW",
        columns: ["movieid", "userid", "heading", "content", "rating", "addeddate"],
        mapRow: (r) => [
            Number(r.MOVIEID),
            Number(r.USERID),
            r.HEADING,
            r.CONTENT,
            Number(r.RATING),
            r.ADDEDDATE,
        ],
    },
    {
        table: "watchhistory",
        dumpKey: "WATCHHISTORY",
        columns: ["movieid", "userid", "addeddate"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.USERID), r.ADDEDDATE],
    },
    {
        table: "watchlist",
        dumpKey: "WATCHLIST",
        columns: ["movieid", "userid", "addeddate"],
        mapRow: (r) => [Number(r.MOVIEID), Number(r.USERID), r.ADDEDDATE],
    },
];

const SERIAL_TABLES = ["award", "genre", "language", "users", "movie", "celeb"];

async function runSetup() {
    const pool = getPool();
    const schemaPath = path.resolve(process.cwd(), "src/DB/schema.sql");
    const rawDdl = fs.readFileSync(schemaPath, "utf8");
    const ddl = rawDdl.replaceAll("{{SCHEMA}}", DB_SCHEMA);

    console.log(`Applying schema "${DB_SCHEMA}"...`);
    await pool.query(ddl);

    console.log("Parsing MYMOVIES.sql...");
    const dumpData = parseOracleDump();

    const adminUsername = (process.env.ADMIN_USERNAME || "admin").trim();
    const adminPassword = process.env.ADMIN_PASSWORD || "admin";
    const adminHash = await bcrypt.hash(adminPassword, 12);

    await withTransaction(async (txExec) => {
        for (const spec of SEED_ORDER) {
            const rows = dumpData[spec.dumpKey] || [];
            if (rows.length === 0) continue;

            const colCount = spec.columns.length;
            const valueTuples = [];
            const params = [];

            for (const row of rows) {
                const mapped = spec.mapRow(row);
                const placeholders = mapped.map((_, cIdx) => `$${params.length + cIdx + 1}`).join(", ");
                valueTuples.push(`(${placeholders})`);
                params.push(...mapped);
            }

            const sql = `INSERT INTO ${qualify(spec.table)} (${spec.columns.join(", ")}) VALUES ${valueTuples.join(", ")} ON CONFLICT DO NOTHING`;
            await txExec(sql, params);
        }

        for (const table of SERIAL_TABLES) {
            const qualified = qualify(table);
            await txExec(
                `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${qualified}), 1), true)`,
                [qualified]
            );
        }

        await txExec(
            `INSERT INTO ${qualify("admin")} (username, password) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING`,
            [adminUsername, adminHash]
        );
    });

    console.log(`\nDatabase setup complete for schema "${DB_SCHEMA}". Row counts:`);
    const summaryTables = [...SEED_ORDER.map((s) => s.table), "admin"];
    for (const table of summaryTables) {
        const res = await pool.query(`SELECT COUNT(*)::int AS cnt FROM ${qualify(table)}`);
        console.log(`  ${qualify(table)}: ${res.rows[0].cnt}`);
    }

    await pool.end();
}

runSetup().catch(async (err) => {
    console.error("Database setup failed:", err);
    try {
        await getPool().end();
    } catch {
        // ignore pool close error
    }
    process.exit(1);
});
