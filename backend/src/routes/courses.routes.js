const express = require('express');
const { query } = require('../config/db');
const { requireAuth } = require('../middleware/auth.middleware');
const { asyncHandler } = require('../utils/errors');

const router = express.Router();

// GET /api/v1/courses — List all courses with week/assignment/submission counts (Logged-in)
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const isStudent = req.user.role === 'STUDENT';
    const { rows } = isStudent
      ? await query(
          `SELECT
             c.id, c.code, c.title, c.category, c.description, c.created_at,
             COUNT(DISTINCT sw.id)::int AS week_count,
             COUNT(DISTINCT a.id)::int AS assignment_count,
             COUNT(DISTINCT a.id) FILTER (WHERE s.status = 'SUBMITTED')::int AS submitted_count
           FROM courses c
           LEFT JOIN syllabus_weeks sw ON sw.course_id = c.id
           LEFT JOIN assignments a ON a.week_id = sw.id
           LEFT JOIN submissions s
             ON s.assignment_id = a.id AND s.student_id = $1
           GROUP BY c.id
           ORDER BY c.id ASC`,
          [req.user.id]
        )
      : await query(
          `SELECT
             c.id, c.code, c.title, c.category, c.description, c.created_at,
             COUNT(DISTINCT sw.id)::int AS week_count,
             COUNT(DISTINCT a.id)::int AS assignment_count,
             0::int AS submitted_count
           FROM courses c
           LEFT JOIN syllabus_weeks sw ON sw.course_id = c.id
           LEFT JOIN assignments a ON a.week_id = sw.id
           GROUP BY c.id
           ORDER BY c.id ASC`
        );

    return res.status(200).json({ courses: rows });
  })
);

module.exports = router;
