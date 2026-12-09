const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getEnv } = require('../config/env');
const { AppError } = require('./errorHandler');

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication required. Provide a Bearer token.');
    }

    const token = header.slice(7).trim();
    const { jwtSecret } = getEnv();
    let payload;
    try {
      payload = jwt.verify(token, jwtSecret);
    } catch {
      throw new AppError(401, 'Invalid or expired authentication token.');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, 'User account no longer exists.');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { requireAuth };
