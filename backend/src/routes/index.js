const express = require('express');
const authRoutes = require('./auth.routes');
const syllabusRoutes = require('./syllabus.routes');
const assignmentsRoutes = require('./assignments.routes');
const submissionsRoutes = require('./submissions.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/syllabus', syllabusRoutes);
router.use('/assignments', assignmentsRoutes);
router.use('/submissions', submissionsRoutes);

module.exports = router;
