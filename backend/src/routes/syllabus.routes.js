const express = require('express');
const { query } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const { deleteSubmissionObject } = require('../services/storage.service');
const {
  AppError,
  asyncHandler,
  parsePositiveInt,
  parseTrimmedString,
  isSafeHttpUrl,
} = require('../utils/errors');

const router = express.Router();

function parseCourseId(value) {
  if (value === undefined || value === null || value === '') return 1;
  return parsePositiveInt(value, 'course_id');
}

function parseWeekNumber(value) {
  const num = parsePositiveInt(value, 'week_number');
  if (num < 1 || num > 10) {
    throw new AppError(400, 'INVALID_WEEK_NUMBER', 'week_number must be between 1 and 10');
  }
  return num;
}

function parseSlideUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_URL', 'slide_url must be a valid HTTP/HTTPS URL');
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!isSafeHttpUrl(trimmed)) {
    throw new AppError(400, 'INVALID_URL', 'slide_url must start with http:// or https://');
  }
  return trimmed;
}

// GET /api/v1/syllabus?course_id=1 — List 10 weeks with attached assignments (Logged-in)
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const courseId = parseCourseId(req.query.course_id);
    const isStudent = req.user.role === 'STUDENT';
    const [weeksResult, assignmentsResult] = await Promise.all([
      query(
        `SELECT id, course_id, week_number, title, description, slide_url, updated_at
         FROM syllabus_weeks
         WHERE course_id = $1
         ORDER BY week_number ASC`,
        [courseId]
      ),
      isStudent
        ? query(
            `SELECT
               a.id, a.week_id, a.title, a.description, a.due_date, a.status, a.created_at,
               s.id AS submission_id, s.submission_url, s.file_key, s.note,
               s.status AS submission_status, s.submitted_at
             FROM assignments a
             JOIN syllabus_weeks sw ON sw.id = a.week_id
             LEFT JOIN submissions s
               ON s.assignment_id = a.id AND s.student_id = $1
             WHERE sw.course_id = $2
             ORDER BY a.due_date ASC, a.id ASC`,
            [req.user.id, courseId]
          )
        : query(
            `SELECT
               a.id, a.week_id, a.title, a.description, a.due_date, a.status, a.created_at,
               COUNT(s.id) FILTER (WHERE s.status = 'SUBMITTED')::int AS submission_count
             FROM assignments a
             JOIN syllabus_weeks sw ON sw.id = a.week_id
             LEFT JOIN submissions s ON s.assignment_id = a.id
             WHERE sw.course_id = $1
             GROUP BY a.id
             ORDER BY a.due_date ASC, a.id ASC`,
            [courseId]
          ),
    ]);

    const assignmentsByWeek = new Map();
    for (const row of assignmentsResult.rows) {
      const submitted = isStudent && row.submission_status === 'SUBMITTED';
      const assignment = {
        id: row.id,
        week_id: row.week_id,
        title: row.title,
        description: row.description,
        due_date: row.due_date,
        status: row.status,
        created_at: row.created_at,
        ...(isStudent
          ? {
              submitted,
              submission: row.submission_id
                ? {
                    id: row.submission_id,
                    assignment_id: row.id,
                    student_id: req.user.id,
                    submission_url: row.submission_url,
                    file_key: row.file_key,
                    note: row.note,
                    status: row.submission_status,
                    submitted_at: row.submitted_at,
                  }
                : null,
            }
          : {
              submission_count: row.submission_count || 0,
            }),
      };

      const bucket = assignmentsByWeek.get(row.week_id) || [];
      bucket.push(assignment);
      assignmentsByWeek.set(row.week_id, bucket);
    }

    const weeks = weeksResult.rows.map((week) => ({
      ...week,
      assignments: assignmentsByWeek.get(week.id) || [],
    }));

    return res.status(200).json({ weeks });
  })
);

// POST /api/v1/syllabus — Create syllabus week (INSTRUCTOR only)
router.post(
  '/',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const courseId = parseCourseId(req.body?.course_id);
    const weekNumber = parseWeekNumber(req.body?.week_number);
    const title = parseTrimmedString(req.body?.title, 'title', {
      required: true,
      maxLength: 200,
    });
    const description = parseTrimmedString(req.body?.description, 'description', {
      required: false,
      maxLength: 5000,
    });
    const slideUrl = parseSlideUrl(req.body?.slide_url);

    const courseCheck = await query('SELECT id FROM courses WHERE id = $1', [courseId]);
    if (courseCheck.rowCount === 0) {
      throw new AppError(400, 'COURSE_NOT_FOUND', 'Referenced course does not exist');
    }

    let result;
    try {
      result = await query(
        `INSERT INTO syllabus_weeks (course_id, week_number, title, description, slide_url)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, course_id, week_number, title, description, slide_url, updated_at`,
        [courseId, weekNumber, title, description, slideUrl]
      );
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError(409, 'WEEK_EXISTS', `Week ${weekNumber} already exists`);
      }
      throw err;
    }

    return res.status(201).json({
      ...result.rows[0],
      assignments: [],
    });
  })
);

// PUT /api/v1/syllabus/:id — Update week title, description, slide_url (INSTRUCTOR only)
router.put(
  '/:id',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const updates = [];
    const values = [];

    if (req.body?.week_number !== undefined) {
      values.push(parseWeekNumber(req.body.week_number));
      updates.push(`week_number = $${values.length}`);
    }
    if (req.body?.title !== undefined) {
      values.push(
        parseTrimmedString(req.body.title, 'title', { required: true, maxLength: 200 })
      );
      updates.push(`title = $${values.length}`);
    }
    if (req.body?.description !== undefined) {
      values.push(
        parseTrimmedString(req.body.description, 'description', {
          required: false,
          maxLength: 5000,
        })
      );
      updates.push(`description = $${values.length}`);
    }
    if (req.body?.slide_url !== undefined) {
      values.push(parseSlideUrl(req.body.slide_url));
      updates.push(`slide_url = $${values.length}`);
    }

    if (updates.length === 0) {
      throw new AppError(400, 'INVALID_INPUT', 'No updatable fields provided');
    }

    updates.push('updated_at = NOW()');
    values.push(id);

    let result;
    try {
      result = await query(
        `UPDATE syllabus_weeks
         SET ${updates.join(', ')}
         WHERE id = $${values.length}
         RETURNING id, course_id, week_number, title, description, slide_url, updated_at`,
        values
      );
    } catch (err) {
      if (err.code === '23505') {
        throw new AppError(409, 'WEEK_EXISTS', 'That week number is already in use');
      }
      throw err;
    }

    if (result.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Syllabus week not found');
    }

    return res.status(200).json(result.rows[0]);
  })
);

// DELETE /api/v1/syllabus/:id — Delete syllabus week (INSTRUCTOR only)
router.delete(
  '/:id',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');

    const { rows: fileRows } = await query(
      `SELECT s.file_key
       FROM submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE a.week_id = $1 AND s.file_key IS NOT NULL`,
      [id]
    );

    const result = await query(
      'DELETE FROM syllabus_weeks WHERE id = $1 RETURNING id',
      [id]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Syllabus week not found');
    }

    await Promise.allSettled(
      fileRows.map((row) => deleteSubmissionObject(row.file_key))
    );

    return res.status(200).json({
      message: 'Syllabus week deleted',
      id,
    });
  })
);

module.exports = router;
