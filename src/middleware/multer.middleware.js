import crypto from "node:crypto";
import path from "node:path";
import multer from "multer";

const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/avif",
    "image/gif",
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const storage = multer.diskStorage({
    destination(req, file, cb) {
        cb(null, "public/temp");
    },
    filename(req, file, cb) {
        const ext = path.extname(file.originalname || "").toLowerCase();
        cb(null, `${crypto.randomUUID()}${ext}`);
    },
});

function imageFileFilter(req, file, cb) {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
        return cb(null, true);
    }
    const err = new Error(`Unsupported file type "${file.mimetype}". Only image uploads are allowed.`);
    err.status = 400;
    return cb(err, false);
}

export const upload = multer({
    storage,
    fileFilter: imageFileFilter,
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
    },
});

export const uploadBatch = upload.array("files", 200);
