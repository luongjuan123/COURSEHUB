const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { seedDemo } = require('./seed-demo.cjs');

test('PostgreSQL schema, repeatable seeds and demo account safety', async (t) => {
  const connectionString = process.env.DATABASE_URL;
  assert.equal(process.env.COURSEHUB_DB_TEST, '1', 'Explicitly enable disposable DB tests');
  assert.match(new URL(connectionString).pathname, /(_ci|_test)$/, 'Use a disposable DB');
  const pool = new Pool({ connectionString });
  t.after(() => pool.end());
  const seed = readFileSync(path.join(__dirname, 'seed.sql'), 'utf8');
  const password = randomBytes(24).toString('hex');

  await t.test('SQL seed preserves edits and fills missing samples beside user data', async () => {
    const { rows: before } = await pool.query('SELECT id, due_date FROM assignments ORDER BY id');
    assert.equal(before.length, 18);
    await pool.query(seed);
    const { rows: repeated } = await pool.query('SELECT id, due_date FROM assignments ORDER BY id');
    assert.deepEqual(repeated, before);
    const { rows: [week] } = await pool.query('SELECT id FROM syllabus_weeks WHERE course_id = 1 AND week_number = 10');
    const { rows: [custom] } = await pool.query(
      `INSERT INTO assignments (week_id, title, description, due_date)
       VALUES ($1, 'User-created fixture', 'Keep this data', NOW()) RETURNING id`, [week.id]
    );
    await pool.query('DELETE FROM assignments WHERE id = $1', [before[5].id]);
    await pool.query(seed);
    assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM assignments')).rows[0].count, 19);
    assert.equal((await pool.query('SELECT title FROM assignments WHERE id = $1', [custom.id])).rows[0].title, 'User-created fixture');
    await pool.query('DELETE FROM assignments WHERE id = $1', [custom.id]);
  });

  await t.test('demo seed creates bcrypt accounts and 2 completed / 4 pending samples', async () => {
    await seedDemo({ connectionString, password });
    await seedDemo({ connectionString, password });
    const { rows: users } = await pool.query('SELECT * FROM users ORDER BY email');
    assert.equal(users.length, 2);
    assert.deepEqual(users.map((user) => user.role), ['INSTRUCTOR', 'STUDENT']);
    for (const user of users) assert.equal(await bcrypt.compare(password, user.password_hash), true);
    const { rows: [counts] } = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE s.status = 'SUBMITTED')::int AS completed,
              COUNT(*) FILTER (WHERE s.id IS NULL)::int AS pending
       FROM assignments a
       LEFT JOIN submissions s ON s.assignment_id = a.id
         AND s.student_id = (SELECT id FROM users WHERE role = 'STUDENT')`
    );
    assert.deepEqual(counts, { completed: 2, pending: 16 });
    const { rows: [cloudCounts] } = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE s.status = 'SUBMITTED')::int AS completed,
              COUNT(*) FILTER (WHERE s.id IS NULL)::int AS pending
       FROM assignments a
       JOIN syllabus_weeks sw ON sw.id = a.week_id
       LEFT JOIN submissions s ON s.assignment_id = a.id
         AND s.student_id = (SELECT id FROM users WHERE role = 'STUDENT')
       WHERE sw.course_id = 1`
    );
    assert.deepEqual(cloudCounts, { completed: 2, pending: 4 });
  });

  await t.test('rerunning demo seed preserves changed names, passwords and submissions', async () => {
    await pool.query("UPDATE users SET full_name = 'Edited demo name' WHERE role = 'STUDENT'");
    await pool.query("UPDATE submissions SET note = 'Edited submission'");
    const { rows: beforeUsers } = await pool.query('SELECT * FROM users ORDER BY id');
    const { rows: beforeSubmissions } = await pool.query('SELECT * FROM submissions ORDER BY id');
    await seedDemo({ connectionString, password: randomBytes(24).toString('hex') });
    assert.deepEqual((await pool.query('SELECT * FROM users ORDER BY id')).rows, beforeUsers);
    assert.deepEqual((await pool.query('SELECT * FROM submissions ORDER BY id')).rows, beforeSubmissions);
  });

  await t.test('missing password and conflicting roles fail without changing data', async () => {
    await assert.rejects(seedDemo({ connectionString, password: '' }), /SEED_DEMO_PASSWORD/);
    await pool.query("UPDATE users SET role = 'STUDENT' WHERE email = 'instructor@coursehub.demo'");
    const { rows: before } = await pool.query('SELECT * FROM users ORDER BY id');
    await assert.rejects(seedDemo({ connectionString, password }), /unexpected role/);
    assert.deepEqual((await pool.query('SELECT * FROM users ORDER BY id')).rows, before);
    await pool.query("UPDATE users SET role = 'INSTRUCTOR' WHERE email = 'instructor@coursehub.demo'");
  });
});
