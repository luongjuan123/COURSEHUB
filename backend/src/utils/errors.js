class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parsePositiveInt(value, fieldName = 'id') {
  const str = String(value ?? '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} must be a positive integer`);
  }
  const parsed = Number(str);
  if (!Number.isSafeInteger(parsed)) {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} is out of range`);
  }
  return parsed;
}

function isValidEmail(value) {
  if (typeof value !== 'string') return false;
  const email = value.trim();
  if (email.length < 5 || email.length > 150) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const url = new URL(trimmed);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function parseIsoDate(value, fieldName = 'due_date') {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} must be a valid ISO date string`);
  }
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} must be a valid ISO date string`);
  }
  return new Date(timestamp).toISOString();
}

function parseTrimmedString(value, fieldName, { required = false, maxLength = 5000 } = {}) {
  if (value === undefined || value === null) {
    if (required) {
      throw new AppError(400, 'INVALID_INPUT', `${fieldName} is required`);
    }
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (required && !trimmed) {
    throw new AppError(400, 'INVALID_INPUT', `${fieldName} cannot be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      'INVALID_INPUT',
      `${fieldName} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed || null;
}

function mapPgError(err) {
  if (!err || typeof err.code !== 'string') return null;
  switch (err.code) {
    case '23505':
      return new AppError(409, 'CONFLICT', 'Resource already exists');
    case '23503':
      return new AppError(400, 'INVALID_REFERENCE', 'Referenced resource does not exist');
    case '22P02':
      return new AppError(400, 'INVALID_INPUT', 'Invalid input syntax');
    case '23514':
      return new AppError(400, 'INVALID_INPUT', 'Value violates allowed constraint');
    default:
      return null;
  }
}

module.exports = {
  AppError,
  asyncHandler,
  parsePositiveInt,
  isValidEmail,
  isSafeHttpUrl,
  parseIsoDate,
  parseTrimmedString,
  mapPgError,
};
