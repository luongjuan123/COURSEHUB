-- ==============================================================================
-- CourseHub Cloud — PostgreSQL 16 Schema (Owned by TV4)
-- ==============================================================================
-- Tuân thủ Chương 2.2 của Tài liệu Đặc tả Kỹ thuật CourseHub Cloud.
-- Mọi thay đổi schema cần thống nhất trước với TV2 và cập nhật docs/api-contract.md.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('STUDENT', 'INSTRUCTOR')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS courses (
  id SERIAL PRIMARY KEY,
  code VARCHAR(40) UNIQUE NOT NULL,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(120) NOT NULL,
  description TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

INSERT INTO courses (id, code, title, category, description)
VALUES (
  1,
  'CLOUD-301',
  'Điện toán đám mây',
  'Cloud Computing',
  'Thiết kế kiến trúc 3 tầng, Docker, Serverless, Managed PostgreSQL, Bảo mật & CI/CD.'
)
ON CONFLICT (code) DO NOTHING;

SELECT setval(
  pg_get_serial_sequence('courses', 'id'),
  GREATEST((SELECT COALESCE(MAX(id), 1) FROM courses), 1),
  true
);

CREATE TABLE IF NOT EXISTS syllabus_weeks (
  id SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL DEFAULT 1 REFERENCES courses(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL CHECK (week_number >= 1 AND week_number <= 10),
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  slide_url TEXT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (course_id, week_number)
);

-- Nâng cấp idempotent cho cơ sở dữ liệu cũ chưa có cột course_id
ALTER TABLE syllabus_weeks
  ADD COLUMN IF NOT EXISTS course_id INTEGER NOT NULL DEFAULT 1 REFERENCES courses(id) ON DELETE CASCADE;

ALTER TABLE syllabus_weeks
  DROP CONSTRAINT IF EXISTS syllabus_weeks_week_number_key;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'syllabus_weeks'::regclass
      AND conname = 'syllabus_weeks_course_id_week_number_key'
  ) THEN
    ALTER TABLE syllabus_weeks
      ADD CONSTRAINT syllabus_weeks_course_id_week_number_key UNIQUE (course_id, week_number);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  week_id INTEGER NOT NULL REFERENCES syllabus_weeks(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  due_date TIMESTAMP NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS submissions (
  id SERIAL PRIMARY KEY,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submission_url TEXT NULL,
  file_key TEXT NULL,
  note TEXT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'DRAFT')),
  submitted_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (assignment_id, student_id)
);

-- Indexes phục vụ truy vấn danh sách & lọc trạng thái nhanh
CREATE INDEX IF NOT EXISTS idx_syllabus_weeks_course_id ON syllabus_weeks(course_id);
CREATE INDEX IF NOT EXISTS idx_assignments_week_id ON assignments(week_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student_id ON submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment_id ON submissions(assignment_id);
