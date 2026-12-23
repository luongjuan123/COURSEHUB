const express = require('express');
const { query } = require('../config/db');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');
const { deleteSubmissionObject } = require('../services/storage.service');
const {
  AppError,
  asyncHandler,
  parsePositiveInt,
  parseIsoDate,
  parseTrimmedString,
} = require('../utils/errors');

const router = express.Router();
const ALLOWED_ASSIGNMENT_STATUS = new Set(['OPEN', 'CLOSED']);

function parseCourseId(value) {
  if (value === undefined || value === null || value === '') return 1;
  return parsePositiveInt(value, 'course_id');
}

function parseAssignmentStatus(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_STATUS', 'status must be OPEN or CLOSED');
  }
  const normalized = value.trim().toUpperCase();
  if (!ALLOWED_ASSIGNMENT_STATUS.has(normalized)) {
    throw new AppError(400, 'INVALID_STATUS', 'status must be OPEN or CLOSED');
  }
  return normalized;
}

// GET /api/v1/assignments?course_id=1&status=pending|completed — List assignments with student submission status
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const courseId = parseCourseId(req.query.course_id);
    const rawFilter = req.query.status;
    let filter = null;
    if (rawFilter !== undefined && rawFilter !== '') {
      if (typeof rawFilter !== 'string' || !['pending', 'completed'].includes(rawFilter)) {
        throw new AppError(
          400,
          'INVALID_STATUS',
          'Query parameter status must be either pending or completed'
        );
      }
      filter = rawFilter;
    }

    if (req.user.role === 'STUDENT') {
      const conditions = ['sw.course_id = $2'];
      const params = [req.user.id, courseId];

      if (filter === 'pending') {
        conditions.push("(s.id IS NULL OR s.status <> 'SUBMITTED')");
      } else if (filter === 'completed') {
        conditions.push("s.status = 'SUBMITTED'");
      }

      const whereClause = `WHERE ${conditions.join(' AND ')}`;
      const { rows } = await query(
        `SELECT
           a.id, a.week_id, sw.course_id, sw.week_number, a.title, a.description, a.due_date, a.status, a.created_at,
           s.id AS submission_id, s.submission_url, s.file_key, s.note,
           s.status AS submission_status, s.submitted_at
         FROM assignments a
         JOIN syllabus_weeks sw ON sw.id = a.week_id
         LEFT JOIN submissions s
           ON s.assignment_id = a.id AND s.student_id = $1
         ${whereClause}
         ORDER BY a.due_date ASC, a.id ASC`,
        params
      );

      const assignments = rows.map((row) => ({
        id: row.id,
        week_id: row.week_id,
        course_id: row.course_id,
        week_number: row.week_number,
        title: row.title,
        description: row.description,
        due_date: row.due_date,
        status: row.status,
        created_at: row.created_at,
        submitted: row.submission_status === 'SUBMITTED',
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
      }));

      return res.status(200).json({ assignments });
    }

    // INSTRUCTOR view: return all assignments with total submitted count
    const { rows } = await query(
      `SELECT
         a.id, a.week_id, sw.course_id, sw.week_number, a.title, a.description, a.due_date, a.status, a.created_at,
         COUNT(s.id) FILTER (WHERE s.status = 'SUBMITTED')::int AS submission_count
       FROM assignments a
       JOIN syllabus_weeks sw ON sw.id = a.week_id
       LEFT JOIN submissions s ON s.assignment_id = a.id
       WHERE sw.course_id = $1
       GROUP BY a.id, sw.course_id, sw.week_number
       ORDER BY a.due_date ASC, a.id ASC`,
      [courseId]
    );

    const assignments = rows.map((row) => ({
      ...row,
      submitted: false,
      submission: null,
    }));

    return res.status(200).json({ assignments });
  })
);

// POST /api/v1/assignments — Create assignment (INSTRUCTOR only)
router.post(
  '/',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const weekId = parsePositiveInt(req.body?.week_id, 'week_id');
    const title = parseTrimmedString(req.body?.title, 'title', {
      required: true,
      maxLength: 200,
    });
    const description = parseTrimmedString(req.body?.description, 'description', {
      required: true,
      maxLength: 5000,
    });
    const dueDate = parseIsoDate(req.body?.due_date, 'due_date');
    const status =
      req.body?.status !== undefined ? parseAssignmentStatus(req.body.status) : 'OPEN';

    const weekCheck = await query('SELECT id FROM syllabus_weeks WHERE id = $1', [weekId]);
    if (weekCheck.rowCount === 0) {
      throw new AppError(400, 'WEEK_NOT_FOUND', 'Referenced syllabus week does not exist');
    }

    const { rows } = await query(
      `INSERT INTO assignments (week_id, title, description, due_date, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, week_id, title, description, due_date, status, created_at`,
      [weekId, title, description, dueDate, status]
    );

    return res.status(201).json(rows[0]);
  })
);

// PUT /api/v1/assignments/:id — Update assignment info or due_date (INSTRUCTOR only)
router.put(
  '/:id',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');
    const updates = [];
    const values = [];

    if (req.body?.week_id !== undefined) {
      const weekId = parsePositiveInt(req.body.week_id, 'week_id');
      const weekCheck = await query('SELECT id FROM syllabus_weeks WHERE id = $1', [weekId]);
      if (weekCheck.rowCount === 0) {
        throw new AppError(400, 'WEEK_NOT_FOUND', 'Referenced syllabus week does not exist');
      }
      values.push(weekId);
      updates.push(`week_id = $${values.length}`);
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
          required: true,
          maxLength: 5000,
        })
      );
      updates.push(`description = $${values.length}`);
    }
    if (req.body?.due_date !== undefined) {
      values.push(parseIsoDate(req.body.due_date, 'due_date'));
      updates.push(`due_date = $${values.length}`);
    }
    if (req.body?.status !== undefined) {
      values.push(parseAssignmentStatus(req.body.status));
      updates.push(`status = $${values.length}`);
    }

    if (updates.length === 0) {
      throw new AppError(400, 'INVALID_INPUT', 'No updatable fields provided');
    }

    values.push(id);
    const result = await query(
      `UPDATE assignments
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, week_id, title, description, due_date, status, created_at`,
      values
    );

    if (result.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Assignment not found');
    }

    return res.status(200).json(result.rows[0]);
  })
);

// DELETE /api/v1/assignments/:id — Delete assignment (INSTRUCTOR only)
router.delete(
  '/:id',
  requireAuth,
  requireRole('INSTRUCTOR'),
  asyncHandler(async (req, res) => {
    const id = parsePositiveInt(req.params.id, 'id');

    const { rows: fileRows } = await query(
      'SELECT file_key FROM submissions WHERE assignment_id = $1 AND file_key IS NOT NULL',
      [id]
    );

    const result = await query(
      'DELETE FROM assignments WHERE id = $1 RETURNING id',
      [id]
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Assignment not found');
    }

    await Promise.allSettled(
      fileRows.map((row) => deleteSubmissionObject(row.file_key))
    );

    return res.status(200).json({
      message: 'Assignment deleted',
      id,
    });
  })
);

module.exports = router;
