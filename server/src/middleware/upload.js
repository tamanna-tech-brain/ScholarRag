const multer = require('multer');
const path = require('path');
const { AppError } = require('./errorHandler');

function createUploadMiddleware(maxFileSizeMb = 20) {
  const maxBytes = Math.round(maxFileSizeMb * 1024 * 1024);

  const storage = multer.memoryStorage();

  const fileFilter = (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validMime =
      file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
    if (ext !== '.pdf' || !validMime) {
      return cb(new AppError(400, 'Only PDF files (.pdf) are allowed.'));
    }
    cb(null, true);
  };

  return multer({
    storage,
    limits: { fileSize: maxBytes },
    fileFilter,
  });
}

function assertPdfMagicBytes(buffer) {
  if (!buffer || buffer.length < 5) {
    throw new AppError(400, 'Uploaded PDF file is empty or too small.');
  }
  const header = buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    throw new AppError(400, 'Invalid PDF signature. File contents are not a valid PDF.');
  }
}

module.exports = { createUploadMiddleware, assertPdfMagicBytes };
