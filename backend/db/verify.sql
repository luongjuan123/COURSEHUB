-- Run only against a disposable test database; all fixture rows are rolled back.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
  test_user_id INTEGER;
  test_assignment_id INTEGER;
  first_week_id INTEGER;
BEGIN
  IF current_database() !~ '(_ci|_test)$' THEN
    RAISE EXCEPTION 'Use a disposable database ending in _ci or _test';
  END IF;
  IF current_setting('server_version_num')::INTEGER / 10000 <> 16 THEN
    RAISE EXCEPTION 'PostgreSQL 16 is required';
  END IF;
  IF (SELECT COUNT(*) FROM courses) <> 4 THEN
    RAISE EXCEPTION 'Expected 4 seeded courses';
  END IF;
  IF (SELECT COUNT(*) FROM syllabus_weeks) <> 40 THEN
    RAISE EXCEPTION 'Expected 40 seeded weeks';
  END IF;
  IF (SELECT COUNT(*) FROM assignments) <> 18 THEN
    RAISE EXCEPTION 'Expected 18 seeded assignments';
  END IF;
  IF (SELECT COUNT(*) FROM syllabus_weeks WHERE course_id = 1) <> 10 THEN
    RAISE EXCEPTION 'Expected 10 seeded weeks for CLOUD-301';
  END IF;
  IF (
    SELECT COUNT(*) FROM assignments a
    JOIN syllabus_weeks sw ON sw.id = a.week_id
    WHERE sw.course_id = 1
  ) <> 6 THEN
    RAISE EXCEPTION 'Expected 6 seeded assignments for CLOUD-301';
  END IF;

  SELECT id INTO first_week_id FROM syllabus_weeks WHERE course_id = 1 AND week_number = 1;
  INSERT INTO users (full_name, email, password_hash, role)
  VALUES ('Constraint fixture', 'constraint-fixture@example.invalid', 'not-a-login-hash', 'STUDENT')
  RETURNING id INTO test_user_id;

  BEGIN
    INSERT INTO users (full_name, email, password_hash, role)
    VALUES ('Invalid role', 'invalid-role@example.invalid', 'not-a-login-hash', 'ADMIN');
    RAISE EXCEPTION 'Invalid role was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO users (full_name, email, password_hash, role)
    VALUES ('Duplicate', 'constraint-fixture@example.invalid', 'not-a-login-hash', 'STUDENT');
    RAISE EXCEPTION 'Duplicate email was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO syllabus_weeks (course_id, week_number, title) VALUES (1, 11, 'Invalid week');
    RAISE EXCEPTION 'Week outside 1-10 was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO assignments (week_id, title, description, due_date)
    VALUES (-1, 'Invalid week reference', 'fixture', NOW());
    RAISE EXCEPTION 'Invalid assignment foreign key was accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;

  INSERT INTO assignments (week_id, title, description, due_date)
  VALUES (first_week_id, 'Constraint fixture', 'fixture', NOW())
  RETURNING id INTO test_assignment_id;
  INSERT INTO submissions (assignment_id, student_id, submission_url)
  VALUES (test_assignment_id, test_user_id, 'https://example.com/fixture');
  BEGIN
    INSERT INTO submissions (assignment_id, student_id, submission_url)
    VALUES (test_assignment_id, test_user_id, 'https://example.com/duplicate');
    RAISE EXCEPTION 'Duplicate student/assignment submission was accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO submissions (assignment_id, student_id, status)
    VALUES (test_assignment_id, -1, 'SUBMITTED');
    RAISE EXCEPTION 'Invalid student foreign key was accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    UPDATE submissions SET status = 'INVALID' WHERE assignment_id = test_assignment_id;
    RAISE EXCEPTION 'Invalid submission status was accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;

  DELETE FROM assignments WHERE id = test_assignment_id;
  IF EXISTS (SELECT 1 FROM submissions WHERE assignment_id = test_assignment_id) THEN
    RAISE EXCEPTION 'Assignment deletion did not cascade to submissions';
  END IF;
END $$;
ROLLBACK;
