import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../utils/ApiError.js';

const serverDir = path.dirname(
  path.dirname(path.dirname(fileURLToPath(import.meta.url))),
);
// Serverless filesystems (Vercel) are read-only except /tmp, and /tmp
// is wiped between cold starts — evidence photos there are ephemeral.
// UPLOAD_DIR overrides everywhere (point it at a mounted volume on a
// long-lived host). Local dev keeps server/uploads.
export const uploadsDir =
  process.env.UPLOAD_DIR ||
  (process.env.VERCEL
    ? '/tmp/maintainiq-uploads'
    : path.join(serverDir, 'uploads'));
mkdirSync(path.join(uploadsDir, 'issues'), { recursive: true });

const ALLOWED = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: path.join(uploadsDir, 'issues'),
  filename: (req, file, cb) => {
    // Random name: original filename never touches the filesystem.
    cb(null, `${randomUUID()}${ALLOWED[file.mimetype]}`);
  },
});

export const uploadEvidence = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED[file.mimetype]) {
      return cb(
        ApiError.badRequest('Evidence photos must be JPG, PNG, or WebP', {
          evidence: 'Only JPG, PNG, or WebP images are allowed',
        }),
      );
    }
    cb(null, true);
  },
}).array('evidence', 3);


// MIME type is client-claimed and spoofable. Verify the actual file
// signature (magic bytes) after upload; delete and reject fakes.
const SIGNATURES = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) =>
    b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) =>
    b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP',
};

export function verifyEvidenceFiles(req, res, next) {
  for (const file of req.files || []) {
    const head = readFileSync(file.path).subarray(0, 12);
    if (!SIGNATURES[file.mimetype]?.(head)) {
      for (const f of req.files) unlinkSync(f.path);
      return next(
        ApiError.badRequest('Evidence file is not a real JPG, PNG, or WebP image', {
          evidence: 'File content does not match an allowed image type',
        }),
      );
    }
  }
  next();
}
