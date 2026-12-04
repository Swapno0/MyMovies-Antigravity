import "dotenv/config";
import { connectDB, getPool } from "./DB/database.js";
import { app } from "./app.js";

console.log("🚀 Starting MyMovies server at", new Date().toLocaleTimeString());

const port = process.env.PORT || 8000;

await connectDB();

const server = app.listen(port, () => {
    console.log(`Server is running at port: ${port}`);
});

async function shutdown(signal) {
    console.log(`\nReceived ${signal}. Shutting down gracefully...`);
    server.close(async () => {
        try {
            await getPool().end();
        } catch {
            // ignore pool close errors during shutdown
        }
        process.exit(0);
    });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
