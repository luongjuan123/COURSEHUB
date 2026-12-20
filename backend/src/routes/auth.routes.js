const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../config/db');
const { signAccessToken } = require('../middleware/auth.middleware');
const {
  AppError,
  asyncHandler,
  isValidEmail,
  parseTrimmedString,
} = require('../utils/errors');

const router = express.Router();

const BCRYPT_COST = 12;
// Precomputed dummy hash to keep login latency consistent when email is absent
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('coursehub-timing-equalizer', 10);

function formatPublicUser(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
  };
}

// POST /api/v1/auth/register — Register new STUDENT account (201 / 400 / 409)
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const fullName = parseTrimmedString(req.body?.full_name, 'full_name', {
      required: true,
      maxLength: 120,
    });
    const rawEmail = parseTrimmedString(req.body?.email, 'email', {
      required: true,
      maxLength: 150,
    });
    const email = rawEmail.toLowerCase();
    if (!isValidEmail(email)) {
      throw new AppError(400, 'INVALID_EMAIL', 'Please provide a valid email address');
    }

    const password = req.body?.password;
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      throw new AppError(
        400,
        'INVALID_PASSWORD',
        'Password must be between 8 characters and 72 bytes'
      );
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    let result;
    try {
      // Force STUDENT role regardless of client payload to prevent privilege escalation
      result = await query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, 'STUDENT')
         RETURNING id, full_name, email, role, created_at`,
        [fullName, email, passwordHash]
      );
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }
      throw err;
    }

    const user = formatPublicUser(result.rows[0]);
    const accessToken = signAccessToken(user);

    return res.status(201).json({
      access_token: accessToken,
      user,
    });
  })
);

// POST /api/v1/auth/login — Authenticate and return JWT + user (200 / 401)
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const rawEmail = req.body?.email;
    const password = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof password !== 'string' || !rawEmail.trim() || !password) {
      throw new AppError(400, 'INVALID_INPUT', 'Email and password are required');
    }

    const email = rawEmail.trim().toLowerCase();
    const { rows } = await query(
      `SELECT id, full_name, email, password_hash, role
       FROM users
       WHERE LOWER(email) = $1`,
      [email]
    );

    const record = rows[0];
    const hashToCompare = record ? record.password_hash : DUMMY_PASSWORD_HASH;
    const valid = await bcrypt.compare(password, hashToCompare);

    if (!record || !valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const user = formatPublicUser(record);
    const accessToken = signAccessToken(user);

    return res.status(200).json({
      access_token: accessToken,
      user,
    });
  })
);

module.exports = router;
