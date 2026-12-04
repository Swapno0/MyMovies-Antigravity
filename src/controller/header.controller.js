import { qualify, SQLexecuter } from "../DB/database.js";

export async function getAllMovies() {
    return SQLexecuter(
        `SELECT id, title, poster FROM ${qualify("movie")} ORDER BY title ASC`
    );
}

export async function getAllCelebs() {
    return SQLexecuter(
        `SELECT id, name, avatar FROM ${qualify("celeb")} ORDER BY name ASC`
    );
}
