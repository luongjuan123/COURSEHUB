const express = require('express');

const router = express.Router();

// POST /api/v1/auth/register — Register new STUDENT account (201 / 400 / 409)
router.post('/register', (req, res) => {
  // TODO (TV2): Validate email format & password >= 8 chars, hash with bcrypt, insert STUDENT
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'POST /api/v1/auth/register — TV2 TODO',
  });
});

// POST /api/v1/auth/login — Authenticate and return JWT + role (200 / 401)
router.post('/login', (req, res) => {
  // TODO (TV2): Verify email/password with bcrypt, sign JWT with process.env.JWT_SECRET
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'POST /api/v1/auth/login — TV2 TODO',
  });
});

module.exports = router;
