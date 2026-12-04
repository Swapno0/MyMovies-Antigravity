import { v2 as cloudinary } from "cloudinary";
import fs from "node:fs/promises";

cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET,
});

async function safeUnlink(filePath) {
    if (!filePath) return;
    try {
        await fs.unlink(filePath);
    } catch {
        // Ignore missing or already-removed temp files
    }
}

async function uploadToCloudinary(localFilePath) {
    if (!localFilePath) return null;
    const response = await cloudinary.uploader.upload(localFilePath, {
        resource_type: "image",
    });
    if (response?.secure_url) {
        response.url = response.secure_url;
    }
    return response;
}

/**
 * Uploads a temporary local file to Cloudinary (HTTPS) and removes the local temp file.
 * @param {string} localFilePath
 */
export async function uploader(localFilePath) {
    if (!localFilePath) return null;
    try {
        return await uploadToCloudinary(localFilePath);
    } catch (error) {
        console.error("Cloudinary upload error:", error.message);
        return null;
    } finally {
        await safeUnlink(localFilePath);
    }
}

/**
 * Uploads a local file to Cloudinary (HTTPS) without deleting the source file.
 * Used for server-folder ingestion scans.
 * @param {string} localFilePath
 */
export async function uploaderKeepLocal(localFilePath) {
    if (!localFilePath) return null;
    try {
        return await uploadToCloudinary(localFilePath);
    } catch (error) {
        console.error("Cloudinary upload error:", error.message);
        return null;
    }
}
