const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

const router = express.Router();

// GET /api/v1/assignments?status=pending|completed — List assignments with student submission status
router.get('/', requireAuth, (req, res) => {
  // TODO (TV2): LEFT JOIN submissions on student_id; support ?status=pending and ?status=completed
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'GET /api/v1/assignments — TV2 TODO',
  });
});

// POST /api/v1/assignments — Create assignment (INSTRUCTOR only)
router.post('/', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Validate week_id, title, description, due_date and insert into assignments
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'POST /api/v1/assignments — TV2 TODO',
  });
});

// PUT /api/v1/assignments/:id — Update assignment info or due_date (INSTRUCTOR only)
router.put('/:id', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Update assignment by id (return 400/404 as appropriate)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'PUT /api/v1/assignments/:id — TV2 TODO',
  });
});

// DELETE /api/v1/assignments/:id — Delete assignment (INSTRUCTOR only)
router.delete('/:id', requireAuth, requireRole('INSTRUCTOR'), (req, res) => {
  // TODO (TV2): Delete assignment by id (return 404 if not found)
  res.status(501).json({
    error: 'NOT_IMPLEMENTED',
    message: 'DELETE /api/v1/assignments/:id — TV2 TODO',
  });
});

module.exports = router;
