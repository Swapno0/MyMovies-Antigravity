import pg from "pg";

const { Pool } = pg;

const SCHEMA_REGEX = /^[a-z_][a-z0-9_]*$/i;

function resolveSchema() {
    const raw = (process.env.DB_SCHEMA || "mymovies").trim();
    if (!SCHEMA_REGEX.test(raw)) {
        throw new Error(`Invalid DB_SCHEMA "${raw}". Must match /^[a-z_][a-z0-9_]*$/i.`);
    }
    return raw;
}

export const DB_SCHEMA = resolveSchema();

export function qualify(tableName) {
    return `${DB_SCHEMA}.${tableName}`;
}

function createPool() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
        return null;
    }

    const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
    return new Pool({
        connectionString,
        ssl: isLocal ? false : { rejectUnauthorized: false },
    });
}

let poolInstance = createPool();

export function getPool() {
    if (!poolInstance) {
        poolInstance = createPool();
    }
    if (!poolInstance) {
        throw new Error("DATABASE_URL is not configured.");
    }
    return poolInstance;
}

const NUMERIC_UPPER_KEYS = new Set(["AVGRATING", "RATING"]);

function normalizeRow(row) {
    if (!row || typeof row !== "object") return row;
    const normalized = {};
    for (const [key, value] of Object.entries(row)) {
        const upperKey = key.toUpperCase();
        if (NUMERIC_UPPER_KEYS.has(upperKey) && value !== null && value !== undefined) {
            const num = Number(value);
            normalized[upperKey] = Number.isNaN(num) ? value : num;
        } else {
            normalized[upperKey] = value;
        }
    }
    return normalized;
}

/**
 * Verifies database connectivity on server startup.
 */
export async function connectDB() {
    try {
        const pool = getPool();
        await pool.query("SELECT 1");
        console.log(`\nPostgreSQL Connected (schema: ${DB_SCHEMA}) !!`);
    } catch (error) {
        console.error("PostgreSQL Connection Error:", error.message);
        process.exit(1);
    }
}

/**
 * Executes a parameterized SQL query and normalizes returned row keys to UPPERCASE.
 * @param {string} sql
 * @param {Array} params
 */
export async function SQLexecuter(sql, params = []) {
    const pool = getPool();
    const result = await pool.query(sql, params);
    return {
        rows: (result.rows || []).map(normalizeRow),
        rowCount: result.rowCount,
    };
}

/**
 * Runs a multi-statement callback inside a single PostgreSQL transaction.
 * @param {(txExec: (sql: string, params?: Array) => Promise<{rows: Array, rowCount: number}>) => Promise<T>} fn
 * @template T
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
    const pool = getPool();
    const client = await pool.connect();
    const txExec = async (sql, params = []) => {
        const result = await client.query(sql, params);
        return {
            rows: (result.rows || []).map(normalizeRow),
            rowCount: result.rowCount,
        };
    };

    try {
        await client.query("BEGIN");
        const output = await fn(txExec);
        await client.query("COMMIT");
        return output;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
