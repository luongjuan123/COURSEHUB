const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/errors');

const ALLOWED_ROLES = new Set(['STUDENT', 'INSTRUCTOR']);

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new AppError(500, 'AUTH_MISCONFIGURED', 'Authentication service is not configured');
  }
  return secret;
}

function signAccessToken(user) {
  const secret = getJwtSecret();
  const payload = {
    sub: String(user.id),
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    role: user.role,
  };
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authentication required',
    });
  }

  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Authorization header must use Bearer token format',
    });
  }

  let secret;
  try {
    secret = getJwtSecret();
  } catch (err) {
    return next(err);
  }

  try {
    const decoded = jwt.verify(parts[1], secret, { algorithms: ['HS256'] });
    const id = Number(decoded.id ?? decoded.sub);
    if (!Number.isSafeInteger(id) || id <= 0 || !ALLOWED_ROLES.has(decoded.role)) {
      return res.status(401).json({
        error: 'UNAUTHORIZED',
        message: 'Invalid token claims',
      });
    }
    req.user = {
      id,
      email: decoded.email,
      full_name: decoded.full_name,
      role: decoded.role,
    };
    return next();
  } catch {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Invalid or expired access token',
    });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: 'Insufficient permissions for this action',
      });
    }
    return next();
  };
}

module.exports = {
  signAccessToken,
  requireAuth,
  requireRole,
};
