const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

async function seedDemo({ connectionString, password }) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }
  if (!password || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('SEED_DEMO_PASSWORD must have at least 8 characters and at most 72 bytes');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 10000 });
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('coursehub-demo-seed'))");

    const accounts = [
      ['CourseHub Demo Instructor', 'instructor@coursehub.demo', 'INSTRUCTOR'],
      ['CourseHub Demo Student', 'student@coursehub.demo', 'STUDENT'],
    ];
    let studentId;
    for (const [fullName, email, role] of accounts) {
      await client.query(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING`,
        [fullName, email, passwordHash, role]
      );
      const { rows: [user] } = await client.query(
        'SELECT id, role FROM users WHERE email = $1 FOR UPDATE', [email]
      );
      if (user.role !== role) {
        throw new Error('An existing demo account has an unexpected role; no data changed');
      }
      if (role === 'STUDENT') studentId = user.id;
    }

    const { rows: assignments } = await client.query(
      `SELECT a.id, sw.week_number
       FROM assignments a JOIN syllabus_weeks sw ON sw.id = a.week_id
       WHERE (sw.week_number = 1 AND a.title = $1)
          OR (sw.week_number = 2 AND a.title = $2)
       ORDER BY sw.week_number`,
      ['Lab 01 — Khởi tạo Git Repo & Chống Conflict', 'Lab 02 — Xây dựng API Auth & Syllabus']
    );
    if (assignments.length !== 2 || assignments[0].week_number !== 1 || assignments[1].week_number !== 2) {
      throw new Error('Expected the first two demo assignments; run seed.sql first');
    }
    for (const assignment of assignments) {
      await client.query(
        `INSERT INTO submissions (assignment_id, student_id, submission_url, note, status)
         VALUES ($1, $2, $3, $4, 'SUBMITTED')
         ON CONFLICT (assignment_id, student_id) DO NOTHING`,
        [assignment.id, studentId,
          `https://example.com/submissions/lab-${assignment.week_number}`,
          'Demo URL submission; replace with your own work.']
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    if (client) client.release();
    await pool.end();
  }
}

if (require.main === module) {
  seedDemo({ connectionString: process.env.DATABASE_URL, password: process.env.SEED_DEMO_PASSWORD })
    .then(() => console.log('Demo accounts and URL submissions are ready; existing data was preserved.'))
    .catch(() => {
      // Connection errors may contain credentials; keep raw errors out of logs.
      console.error('Demo seed failed. Check database access, schema, seed data, account roles and SEED_DEMO_PASSWORD (8 characters minimum, 72 bytes maximum).');
      process.exitCode = 1;
    });
}

module.exports = { seedDemo };
