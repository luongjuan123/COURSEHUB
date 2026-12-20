const express = require('express');
const multer = require('multer');
const { query } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const {
  getMaxUploadBytes,
  uploadSubmission,
  deleteSubmissionObject,
} = require('../services/storage.service');
const {
  AppError,
  asyncHandler,
  parsePositiveInt,
  parseTrimmedString,
  isSafeHttpUrl,
} = require('../utils/errors');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: getMaxUploadBytes(),
    files: 1,
    fields: 10,
  },
});

function maybeMultipart(req, res, next) {
  if (req.is('multipart/form-data')) {
    return upload.single('file')(req, res, next);
  }
  return next();
}

function parseSubmissionUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_URL', 'submission_url must be a valid HTTP/HTTPS URL');
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isSafeHttpUrl(trimmed)) {
    throw new AppError(400, 'INVALID_URL', 'submission_url must start with http:// or https://');
  }
  return trimmed;
}

function assertAssignmentOpen(assignment) {
  if (assignment.status === 'CLOSED' || new Date(assignment.due_date).getTime() <= Date.now()) {
    throw new AppError(400, 'ASSIGNMENT_CLOSED', 'This assignment is closed for submissions');
  }
}

// POST /api/v1/submissions — Submit assignment (PDF/ZIP <= 10 MB to Object Storage OR URL + note)
router.post(
  '/',
  requireAuth,
  requireRole('STUDENT'),
  maybeMultipart,
  asyncHandler(async (req, res) => {
    const assignmentId = parsePositiveInt(req.body?.assignment_id, 'assignment_id');
    const note = parseTrimmedString(req.body?.note, 'note', {
      required: false,
      maxLength: 2000,
    });
    const submissionUrl = parseSubmissionUrl(req.body?.submission_url);

    if (!req.file && !submissionUrl) {
      throw new AppError(
        400,
        'SUBMISSION_REQUIRED',
        'Please attach a PDF/ZIP file or provide a valid submission_url'
      );
    }

    const assignmentResult = await query(
      'SELECT id, due_date, status FROM assignments WHERE id = $1',
      [assignmentId]
    );
    if (assignmentResult.rowCount === 0) {
      throw new AppError(404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found');
    }
    assertAssignmentOpen(assignmentResult.rows[0]);

    const existing = await query(
      'SELECT id FROM submissions WHERE assignment_id = $1 AND student_id = $2',
      [assignmentId, req.user.id]
    );
    if (existing.rowCount > 0) {
      throw new AppError(
        409,
        'SUBMISSION_EXISTS',
        'You have already submitted this assignment. Please update your existing submission.'
      );
    }

    let fileKey = null;
    if (req.file) {
      fileKey = await uploadSubmission({
        assignmentId,
        studentId: req.user.id,
        file: req.file,
      });
    }

    let result;
    try {
      result = await query(
        `INSERT INTO submissions (assignment_id, student_id, submission_url, file_key, note, status, submitted_at)
         VALUES ($1, $2, $3, $4, $5, 'SUBMITTED', NOW())
         RETURNING id, assignment_id, student_id, submission_url, file_key, note, status, submitted_at`,
        [assignmentId, req.user.id, req.file ? null : submissionUrl, fileKey, note]
      );
    } catch (err) {
      if (fileKey) {
        await deleteSubmissionObject(fileKey);
      }
      if (err.code === '23505') {
        throw new AppError(
          409,
          'SUBMISSION_EXISTS',
          'You have already submitted this assignment. Please update your existing submission.'
        );
      }
      throw err;
    }

    return res.status(201).json(result.rows[0]);
  })
);

// PUT /api/v1/submissions/:id — Update submission URL/file/note (STUDENT owner only)
router.put(
  '/:id',
  requireAuth,
  requireRole('STUDENT'),
  maybeMultipart,
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');

    const existingResult = await query(
      `SELECT s.id, s.assignment_id, s.student_id, s.submission_url, s.file_key, s.note,
              a.due_date, a.status AS assignment_status
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = $1`,
      [id]
    );
    if (existingResult.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Submission not found');
    }

    const existing = existingResult.rows[0];
    if (existing.student_id !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update your own submission');
    }
    assertAssignmentOpen({
      status: existing.assignment_status,
      due_date: existing.due_date,
    });

    const hasNote = req.body?.note !== undefined;
    const note = hasNote
      ? parseTrimmedString(req.body.note, 'note', { required: false, maxLength: 2000 })
      : existing.note;

    const hasUrlField = req.body?.submission_url !== undefined;
    const parsedUrl = hasUrlField ? parseSubmissionUrl(req.body.submission_url) : undefined;

    let nextFileKey = existing.file_key;
    let nextUrl = existing.submission_url;
    let uploadedNewKey = null;
    let keyToDeleteAfterSave = null;

    if (req.file) {
      uploadedNewKey = await uploadSubmission({
        assignmentId: existing.assignment_id,
        studentId: req.user.id,
        file: req.file,
      });
      nextFileKey = uploadedNewKey;
      nextUrl = null;
      if (existing.file_key) {
        keyToDeleteAfterSave = existing.file_key;
      }
    } else if (hasUrlField) {
      if (!parsedUrl) {
        throw new AppError(400, 'INVALID_URL', 'submission_url must start with http:// or https://');
      }
      nextUrl = parsedUrl;
      nextFileKey = null;
      if (existing.file_key) {
        keyToDeleteAfterSave = existing.file_key;
      }
    }

    if (!nextFileKey && !nextUrl) {
      throw new AppError(
        400,
        'SUBMISSION_REQUIRED',
        'Submission must include a file or submission_url'
      );
    }

    let result;
    try {
      result = await query(
        `UPDATE submissions
         SET submission_url = $1, file_key = $2, note = $3, status = 'SUBMITTED', submitted_at = NOW()
         WHERE id = $4 AND student_id = $5
         RETURNING id, assignment_id, student_id, submission_url, file_key, note, status, submitted_at`,
        [nextUrl, nextFileKey, note, id, req.user.id]
      );
    } catch (err) {
      if (uploadedNewKey) {
        await deleteSubmissionObject(uploadedNewKey);
      }
      throw err;
    }

    if (keyToDeleteAfterSave) {
      await deleteSubmissionObject(keyToDeleteAfterSave);
    }

    return res.status(200).json(result.rows[0]);
  })
);

// DELETE /api/v1/submissions/:id — Delete submission (STUDENT owner only)
router.delete(
  '/:id',
  requireAuth,
  requireRole('STUDENT'),
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');

    const existingResult = await query(
      `SELECT s.id, s.student_id, s.file_key, a.due_date, a.status AS assignment_status
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.id = $1`,
      [id]
    );
    if (existingResult.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Submission not found');
    }

    const existing = existingResult.rows[0];
    if (existing.student_id !== req.user.id) {
      throw new AppError(403, 'FORBIDDEN', 'You can only delete your own submission');
    }
    assertAssignmentOpen({
      status: existing.assignment_status,
      due_date: existing.due_date,
    });

    await query('DELETE FROM submissions WHERE id = $1 AND student_id = $2', [
      id,
      req.user.id,
    ]);

    if (existing.file_key) {
      await deleteSubmissionObject(existing.file_key);
    }

    return res.status(200).json({
      message: 'Submission deleted',
      id,
    });
  })
);

module.exports = router;
