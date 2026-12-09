const multer = require('multer');

class AppError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = 'AppError';
  }
}

function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'Uploaded file exceeds the maximum allowed size limit.',
      });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ error: `Invalid identifier: ${err.value}` });
  }

  if (err.code === 11000) {
    return res.status(409).json({ error: 'A record with that value already exists.' });
  }

  console.error('Unhandled API Error:', err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = { AppError, errorHandler };
