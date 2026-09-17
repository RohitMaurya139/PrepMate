import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { unlink } from "node:fs/promises";

// Kept outside the project tree in containers via UPLOAD_DIR; the files are
// deleted immediately after parsing either way.
const uploadPath = process.env.UPLOAD_DIR?.trim() || "./uploads";

fs.mkdirSync(uploadPath, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadPath),

  filename: (_req, file, cb) => {
    /**
     * Never reuse the client-supplied name. It let one user overwrite another
     * user's in-flight upload, and a name like "../../index.js" could escape
     * the upload directory entirely.
     */
    const safeExtension = path.extname(file.originalname).toLowerCase() === ".pdf" ? ".pdf" : ".pdf";

    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExtension}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (file.mimetype === "application/pdf") return cb(null, true);

  cb(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "Only PDF files are allowed"));
};

export const upload = multer({
  storage,
  fileFilter,
  // Browsers send file names as UTF-8; multer's latin1 default would garble any non-ASCII name.
  defParamCharset: "utf8",
  limits: {
    fileSize: 20 * 1024 * 1024,
    files: 1,
    // Text fields are kept in memory, and busboy's defaults allow any number of
    // them at up to 1 MB each, so one request with a few thousand fields could
    // run the service out of memory. An upload only ever sends `targetRole`
    // (at most 120 characters), so these leave generous room and nothing more.
    fields: 5,
    fieldSize: 8 * 1024,
    parts: 6,
  },
});

/** Remove a temp upload whatever happened to the request. */
export const discardUpload = async (file) => {
  if (!file?.path) return;

  await unlink(file.path).catch((error) => {
    if (error.code !== "ENOENT") {
      console.error(`[resume] could not delete ${file.path}: ${error.message}`);
    }
  });
};
