const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

const router = express.Router();

// GET /api/v1/syllabus — List 10 weeks with attached assignments (Logged-in)
router.get('/', requireAuth, (req, res) => {
  // TODO (TV2): Query syllabus_weeks ordered by week_number with nested assignments
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'GET /api/v1/syllabus — TV2 TODO',
  });
});

// POST /api/v1/syllabus — Create syllabus week (INSTRUCTOR only)
router.post('/', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Insert into syllabus_weeks
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'POST /api/v1/syllabus — TV2 TODO',
  });
});

// PUT /api/v1/syllabus/:id — Update week title, description, slide_url (INSTRUCTOR only)
router.put('/:id', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Update syllabus_weeks by id (return 404 if not found)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'PUT /api/v1/syllabus/:id — TV2 TODO',
  });
});

// DELETE /api/v1/syllabus/:id — Delete syllabus week (INSTRUCTOR only)
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Delete syllabus_weeks by id (return 404 if not found)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'DELETE /api/v1/syllabus/:id — TV2 TODO',
  });
});

module.exports = router;
