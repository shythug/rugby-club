import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const TYPES = { 'image/png': '.png', 'image/jpeg': '.jpg', 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov' };

const uploader = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString('hex') + TYPES[file.mimetype]),
  }),
  limits: { fileSize: (+process.env.MAX_UPLOAD_MB || 200) * 1024 * 1024 },
  fileFilter: (_req, file, cb) => TYPES[file.mimetype] ? cb(null, true) : cb(Object.assign(new Error('Upload a PNG or JPG image, or an MP4, WebM or MOV video'), { code: 'BAD_TYPE' })),
});

export const uploadHandler = (req, res) => uploader.single('file')(req, res, err => {
  if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : err.message });
  if (!req.file) return res.status(400).json({ error: 'Choose a file to upload' });
  res.status(201).json({ url: '/uploads/' + req.file.filename, type: req.file.mimetype.startsWith('video') ? 'video' : 'image' });
});
