const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getEnv } = require('../config/env');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

function signToken(user) {
  const { jwtSecret, jwtExpiresIn } = getEnv();
  return jwt.sign({ sub: user._id.toString(), email: user.email }, jwtSecret, {
    expiresIn: jwtExpiresIn,
  });
}

function createAuthRouter() {
  const router = express.Router();

  router.post('/register', async (req, res, next) => {
    try {
      const { name, email, password } = req.body || {};
      if (!name || !String(name).trim()) {
        throw new AppError(400, 'Name is required.');
      }
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
        throw new AppError(400, 'A valid email address is required.');
      }
      if (!password || String(password).length < 6) {
        throw new AppError(400, 'Password must be at least 6 characters long.');
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        throw new AppError(409, 'An account with this email already exists.');
      }

      const passwordHash = await bcrypt.hash(String(password), 10);
      const user = await User.create({
        name: String(name).trim(),
        email: normalizedEmail,
        passwordHash,
      });

      const token = signToken(user);
      res.status(201).json({ token, user: user.toSafeJSON() });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        throw new AppError(400, 'Email and password are required.');
      }

      const user = await User.findOne({ email: String(email).trim().toLowerCase() });
      if (!user) {
        throw new AppError(401, 'Invalid email or password.');
      }

      const valid = await bcrypt.compare(String(password), user.passwordHash);
      if (!valid) {
        throw new AppError(401, 'Invalid email or password.');
      }

      const token = signToken(user);
      res.json({ token, user: user.toSafeJSON() });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user.toSafeJSON() });
  });

  return router;
}

module.exports = { createAuthRouter };
