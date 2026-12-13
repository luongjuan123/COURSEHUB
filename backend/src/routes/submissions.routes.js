const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

const router = express.Router();

// POST /api/v1/submissions — Submit assignment (PDF/ZIP <= 10 MB to Object Storage OR URL + note)
router.post('/', requireAuth, requireRole('STUDENT'), (req, res) => {
  // TODO (TV2): Validate file type/size (MAX_UPLOAD_MB), upload to GCS/S3 at
  // submissions/assignment_<id>/student_<id>_<timestamp>.<ext>, upsert into submissions
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'POST /api/v1/submissions — TV2 TODO',
  });
});

// PUT /api/v1/submissions/:id — Update submission URL/file/note (STUDENT owner only)
router.put('/:id', requireAuth, requireRole('STUDENT'), (req, res) => {
  // TODO (TV2): Verify student_id ownership, update submission (return 403/404)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'PUT /api/v1/submissions/:id — TV2 TODO',
  });
});

// DELETE /api/v1/submissions/:id — Delete submission (STUDENT owner only)
router.delete('/:id', requireAuth, requireRole('STUDENT'), (req, res) => {
  // TODO (TV2): Verify student_id ownership, delete submission (return 403/404)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'DELETE /api/v1/submissions/:id — TV2 TODO',
  });
});

module.exports = router;
