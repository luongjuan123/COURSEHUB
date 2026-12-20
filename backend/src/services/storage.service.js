const path = require('path');
const { AppError } = require('../utils/errors');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.zip']);
const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

let cachedToken = null;
let cachedTokenExpiresAt = 0;
let warnedMemoryFallback = false;

// Ephemeral in-memory map used strictly for local dev / automated unit tests
// when not running on Cloud Run and STORAGE_MODE is not set to "gcs".
const devMemoryObjects = new Map();

function getMaxUploadBytes() {
  const mb = Number(process.env.MAX_UPLOAD_MB) || 10;
  return mb * 1024 * 1024;
}

function validateUploadedFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new AppError(400, 'INVALID_FILE', 'File payload is missing');
  }
  const ext = path.extname(String(file.originalname || '')).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new AppError(400, 'INVALID_FILE_TYPE', 'Only .pdf and .zip files are allowed');
  }
  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Uploaded file cannot be empty');
  }
  if (file.buffer.length > getMaxUploadBytes()) {
    throw new AppError(
      413,
      'FILE_TOO_LARGE',
      `File exceeds maximum size of ${Number(process.env.MAX_UPLOAD_MB) || 10} MB`
    );
  }

  // Verify magic bytes to block disguised executables/scripts
  const buf = file.buffer;
  if (ext === '.pdf') {
    const isPdf = buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!isPdf) {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'File content is not a valid PDF document');
    }
  } else if (ext === '.zip') {
    const isZip =
      buf.length >= 4 &&
      buf[0] === 0x50 &&
      buf[1] === 0x4b &&
      ((buf[2] === 0x03 && buf[3] === 0x04) ||
        (buf[2] === 0x05 && buf[3] === 0x06) ||
        (buf[2] === 0x07 && buf[3] === 0x08));
    if (!isZip) {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'File content is not a valid ZIP archive');
    }
  }

  return {
    ext: ext.slice(1),
    contentType: ext === '.pdf' ? 'application/pdf' : 'application/zip',
  };
}

function buildFileKey(assignmentId, studentId, ext, timestamp = Date.now()) {
  return `submissions/assignment_${assignmentId}/student_${studentId}_${timestamp}.${ext}`;
}

function resolveStorageMode() {
  if (process.env.STORAGE_MODE === 'gcs') return 'gcs';
  if (process.env.STORAGE_MODE === 'memory') return 'memory';
  if (
    process.env.STORAGE_BUCKET &&
    (process.env.K_SERVICE || process.env.GCS_ACCESS_TOKEN || process.env.GCS_EMULATOR_HOST)
  ) {
    return 'gcs';
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'memory';
  }
  return 'unconfigured';
}

async function getGcsAccessToken() {
  if (process.env.GCS_ACCESS_TOKEN) {
    return process.env.GCS_ACCESS_TOKEN;
  }
  if (process.env.GCS_EMULATOR_HOST) {
    return null;
  }
  const now = Date.now();
  if (cachedToken && now < cachedTokenExpiresAt - 60_000) {
    return cachedToken;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(METADATA_TOKEN_URL, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AppError(503, 'STORAGE_AUTH_ERROR', 'Unable to obtain Cloud Storage credentials');
    }
    const payload = await res.json();
    cachedToken = payload.access_token;
    cachedTokenExpiresAt = now + (Number(payload.expires_in) || 300) * 1000;
    return cachedToken;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(503, 'STORAGE_AUTH_ERROR', 'Unable to reach Cloud Storage metadata service');
  } finally {
    clearTimeout(timeout);
  }
}

function getGcsBaseUrl() {
  return (process.env.GCS_EMULATOR_HOST || 'https://storage.googleapis.com').replace(/\/$/, '');
}

async function uploadToGcs(bucket, fileKey, buffer, contentType) {
  const token = await getGcsAccessToken();
  const headers = { 'Content-Type': contentType };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const uploadUrl =
    `${getGcsBaseUrl()}/upload/storage/v1/b/${encodeURIComponent(bucket)}/o` +
    `?uploadType=media&name=${encodeURIComponent(fileKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers,
      body: buffer,
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          severity: 'ERROR',
          level: 'error',
          message: 'GCS upload failed',
          status: res.status,
          bucket,
          file_key: fileKey,
        })
      );
      throw new AppError(502, 'STORAGE_UPLOAD_FAILED', 'Failed to upload file to object storage');
    }
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(502, 'STORAGE_UPLOAD_FAILED', 'Object storage upload timed out or failed');
  } finally {
    clearTimeout(timeout);
  }
}

async function deleteFromGcs(bucket, fileKey) {
  const token = await getGcsAccessToken();
  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const deleteUrl =
    `${getGcsBaseUrl()}/storage/v1/b/${encodeURIComponent(bucket)}/o/` +
    encodeURIComponent(fileKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(deleteUrl, {
      method: 'DELETE',
      headers,
      signal: controller.signal,
    });
    if (!res.ok && res.status !== 404) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          severity: 'WARNING',
          level: 'warn',
          message: 'GCS delete returned non-OK status',
          status: res.status,
          bucket,
          file_key: fileKey,
        })
      );
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        severity: 'WARNING',
        level: 'warn',
        message: 'GCS delete failed (best-effort cleanup)',
        file_key: fileKey,
        error: err.message,
      })
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function uploadSubmission({ assignmentId, studentId, file }) {
  const { ext, contentType } = validateUploadedFile(file);
  const fileKey = buildFileKey(assignmentId, studentId, ext);
  const mode = resolveStorageMode();

  if (mode === 'gcs') {
    const bucket = process.env.STORAGE_BUCKET;
    if (!bucket) {
      throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'STORAGE_BUCKET is not configured');
    }
    await uploadToGcs(bucket, fileKey, file.buffer, contentType);
    return fileKey;
  }

  if (mode === 'memory') {
    if (!warnedMemoryFallback) {
      warnedMemoryFallback = true;
      console.warn(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          severity: 'WARNING',
          level: 'warn',
          message: 'Using ephemeral in-memory storage adapter (non-production/dev only)',
        })
      );
    }
    devMemoryObjects.set(fileKey, { buffer: file.buffer, contentType });
    return fileKey;
  }

  throw new AppError(
    503,
    'STORAGE_NOT_CONFIGURED',
    'Persistent object storage is not configured for production file uploads'
  );
}

async function deleteSubmissionObject(fileKey) {
  if (!fileKey) return;
  const mode = resolveStorageMode();
  if (mode === 'gcs' && process.env.STORAGE_BUCKET) {
    await deleteFromGcs(process.env.STORAGE_BUCKET, fileKey);
    return;
  }
  if (mode === 'memory') {
    devMemoryObjects.delete(fileKey);
  }
}

module.exports = {
  getMaxUploadBytes,
  validateUploadedFile,
  buildFileKey,
  uploadSubmission,
  deleteSubmissionObject,
  _devMemoryObjects: devMemoryObjects,
};
