const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-at-least-32-characters-long';
process.env.STORAGE_MODE = 'memory';
process.env.MAX_UPLOAD_MB = '10';

const db = require('../src/config/db');
const app = require('../src/server');
const {
  validateUploadedFile,
  buildFileKey,
  _devMemoryObjects,
} = require('../src/services/storage.service');
const { signAccessToken } = require('../src/middleware/auth.middleware');
const { isSafeHttpUrl, isValidEmail, parsePositiveInt } = require('../src/utils/errors');

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const VALID_ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`,
      });
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => server.close(resolve));
}

function futureIso(days = 7) {
  return new Date(Date.now() + days * 86400_000).toISOString();
}

function pastIso(days = 7) {
  return new Date(Date.now() - days * 86400_000).toISOString();
}

test('Validation helpers enforce contract rules', () => {
  assert.equal(parsePositiveInt('42', 'id'), 42);
  assert.throws(() => parsePositiveInt('0', 'id'));
  assert.throws(() => parsePositiveInt('-1', 'id'));
  assert.throws(() => parsePositiveInt('1.5', 'id'));
  assert.throws(() => parsePositiveInt('abc', 'id'));

  assert.equal(isValidEmail('student@coursehub.demo'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail('a@b'), false);

  assert.equal(isSafeHttpUrl('https://example.com/file.pdf'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('https://user:pass@example.com'), false);
});

test('File validation enforces PDF/ZIP extensions, magic bytes, and size', () => {
  assert.deepEqual(
    validateUploadedFile({ originalname: 'lab.PDF', size: VALID_PDF.length, buffer: VALID_PDF }),
    { ext: 'pdf', contentType: 'application/pdf' }
  );
  assert.deepEqual(
    validateUploadedFile({ originalname: 'code.zip', size: VALID_ZIP.length, buffer: VALID_ZIP }),
    { ext: 'zip', contentType: 'application/zip' }
  );

  assert.throws(
    () => validateUploadedFile({ originalname: 'evil.sh', size: 10, buffer: Buffer.from('#!/bin/sh') }),
    (err) => err.status === 400 && err.code === 'INVALID_FILE_TYPE'
  );
  assert.throws(
    () => validateUploadedFile({ originalname: 'fake.pdf', size: 12, buffer: Buffer.from('not a pdf!!!') }),
    (err) => err.status === 400 && err.code === 'INVALID_FILE_CONTENT'
  );
  assert.throws(
    () => validateUploadedFile({ originalname: 'empty.pdf', size: 0, buffer: Buffer.alloc(0) }),
    (err) => err.status === 400 && err.code === 'EMPTY_FILE'
  );
  assert.match(
    buildFileKey(5, 12, 'pdf', 1700000000000),
    /^submissions\/assignment_5\/student_12_1700000000000\.pdf$/
  );
});

test('HTTP API endpoints follow docs/api-contract.md', async (t) => {
  const originalQuery = db.pool.query.bind(db.pool);
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://mock:mock@127.0.0.1:5432/mock';

  const studentToken = signAccessToken({
    id: 2,
    email: 'student@coursehub.demo',
    full_name: 'Student Demo',
    role: 'STUDENT',
  });
  const instructorToken = signAccessToken({
    id: 1,
    email: 'instructor@coursehub.demo',
    full_name: 'Instructor Demo',
    role: 'INSTRUCTOR',
  });

  const { server, baseUrl } = await startServer();
  t.after(async () => {
    db.pool.query = originalQuery;
    process.env.DATABASE_URL = originalDatabaseUrl;
    _devMemoryObjects.clear();
    await closeServer(server);
  });

  await t.test('GET /health returns 200 when DB connects and 503 when DB fails', async () => {
    db.pool.query = async () => ({ rows: [{ '?column?': 1 }], rowCount: 1 });
    let res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    let body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'connected');

    db.pool.query = async () => {
      throw new Error('DB down');
    };
    res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 503);
    body = await res.json();
    assert.equal(body.status, 'error');
    assert.equal(body.database, 'disconnected');
  });

  await t.test('GET /api and unknown /api routes return JSON 404', async () => {
    const res1 = await fetch(`${baseUrl}/api`);
    assert.equal(res1.status, 404);
    assert.equal((await res1.json()).error, 'NOT_FOUND');

    const res2 = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(res2.status, 404);
    assert.equal((await res2.json()).error, 'NOT_FOUND');
  });

  await t.test('Malformed JSON returns 400 INVALID_JSON without crashing', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"bad":',
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'INVALID_JSON');
  });

  await t.test('Protected routes reject missing and invalid JWT with 401', async () => {
    let res = await fetch(`${baseUrl}/api/v1/syllabus`);
    assert.equal(res.status, 401);

    const forged = jwt.sign({ id: 1, role: 'INSTRUCTOR' }, 'wrong-secret-key-at-least-32-chars');
    res = await fetch(`${baseUrl}/api/v1/syllabus`, {
      headers: { Authorization: `Bearer ${forged}` },
    });
    assert.equal(res.status, 401);
  });

  await t.test('POST /api/v1/auth/register forces STUDENT role, validates inputs, handles 409', async () => {
    // Reject short password
    let res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'A', email: 'a@example.com', password: 'short' }),
    });
    assert.equal(res.status, 400);

    // Capture SQL params to verify role is forced to STUDENT
    let capturedSql = '';
    db.pool.query = async (sql, params) => {
      capturedSql = sql;
      return {
        rows: [
          {
            id: 10,
            full_name: params[0],
            email: params[1],
            role: 'STUDENT',
            created_at: new Date().toISOString(),
          },
        ],
        rowCount: 1,
      };
    };

    res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Nguyen Van Test',
        email: 'TEST@COURSEHUB.DEMO',
        password: 'strongpassword123',
        role: 'INSTRUCTOR',
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.user.role, 'STUDENT');
    assert.equal(body.user.email, 'test@coursehub.demo');
    assert.equal(body.user.password_hash, undefined);
    assert.ok(body.access_token);
    assert.match(capturedSql, /'STUDENT'/);

    // Duplicate email -> 409
    db.pool.query = async () => {
      const err = new Error('duplicate');
      err.code = '23505';
      throw err;
    };
    res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Dup',
        email: 'dup@coursehub.demo',
        password: 'strongpassword123',
      }),
    });
    assert.equal(res.status, 409);
  });

  await t.test('Role-based access control rejects STUDENT on instructor routes and vice versa', async () => {
    let res = await fetch(`${baseUrl}/api/v1/syllabus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ week_number: 1, title: 'Week 1' }),
    });
    assert.equal(res.status, 403);

    res = await fetch(`${baseUrl}/api/v1/assignments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        week_id: 1,
        title: 'Task',
        description: 'Desc',
        due_date: futureIso(),
      }),
    });
    assert.equal(res.status, 403);

    res = await fetch(`${baseUrl}/api/v1/submissions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${instructorToken}`,
      },
      body: JSON.stringify({
        assignment_id: 1,
        submission_url: 'https://example.com/work',
      }),
    });
    assert.equal(res.status, 403);
  });

  await t.test('GET /api/v1/courses requires auth and returns course counts', async () => {
    let res = await fetch(`${baseUrl}/api/v1/courses`);
    assert.equal(res.status, 401);

    db.pool.query = async () => ({
      rows: [
        {
          id: 1,
          code: 'CLOUD-301',
          title: 'Điện toán đám mây',
          category: 'Cloud Computing',
          description: 'Cloud course',
          created_at: new Date().toISOString(),
          week_count: 10,
          assignment_count: 6,
          submitted_count: 2,
        },
        {
          id: 2,
          code: 'WEB-302',
          title: 'Lập trình Web nâng cao',
          category: 'Modern Web Engineering',
          description: 'Web course',
          created_at: new Date().toISOString(),
          week_count: 10,
          assignment_count: 4,
          submitted_count: 0,
        },
      ],
      rowCount: 2,
    });

    res = await fetch(`${baseUrl}/api/v1/courses`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.courses.length, 2);
    assert.equal(body.courses[0].code, 'CLOUD-301');
    assert.equal(body.courses[1].week_count, 10);
  });

  await t.test('GET /api/v1/syllabus filters by course_id and rejects invalid values', async () => {
    let res = await fetch(`${baseUrl}/api/v1/syllabus?course_id=abc`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 400);

    const capturedParams = [];
    db.pool.query = async (sql, params) => {
      capturedParams.push({ sql, params });
      if (sql.includes('FROM syllabus_weeks')) {
        return {
          rows: [
            {
              id: 11,
              course_id: 2,
              week_number: 1,
              title: 'Tuần 1: Kiến trúc Web hiện đại',
              description: 'Desc',
              slide_url: null,
              updated_at: new Date().toISOString(),
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    };

    res = await fetch(`${baseUrl}/api/v1/syllabus?course_id=2`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.weeks.length, 1);
    assert.equal(body.weeks[0].course_id, 2);
    assert.deepEqual(capturedParams[0].params, [2]);
    assert.deepEqual(capturedParams[1].params, [2, 2]);
  });

  await t.test('GET /api/v1/assignments validates ?status and filters by course_id', async () => {
    let res = await fetch(`${baseUrl}/api/v1/assignments?status=invalid`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 400);

    let capturedSql = '';
    let capturedParams = null;
    db.pool.query = async (sql, params) => {
      capturedSql = sql;
      capturedParams = params;
      return {
        rows: [
          {
            id: 1,
            week_id: 11,
            course_id: 2,
            week_number: 1,
            title: 'Web Lab 01',
            description: 'Desc',
            due_date: futureIso(),
            status: 'OPEN',
            created_at: new Date().toISOString(),
            submission_id: 99,
            submission_url: 'https://example.com/lab1',
            file_key: null,
            note: 'Done',
            submission_status: 'SUBMITTED',
            submitted_at: new Date().toISOString(),
          },
        ],
        rowCount: 1,
      };
    };

    res = await fetch(`${baseUrl}/api/v1/assignments?course_id=2&status=pending`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    assert.match(capturedSql, /sw\.course_id = \$2/);
    assert.match(capturedSql, /s\.status <> 'SUBMITTED'/);
    assert.deepEqual(capturedParams, [2, 2]);
    const body = await res.json();
    assert.equal(body.assignments[0].course_id, 2);
    assert.equal(body.assignments[0].submission.id, 99);
  });

  await t.test('POST/PUT/DELETE /api/v1/submissions handle PDF upload, ownership, and closed assignments', async () => {
    // Reject spoofed PDF
    const badForm = new FormData();
    badForm.append('assignment_id', '1');
    badForm.append('file', new Blob(['not-pdf'], { type: 'application/pdf' }), 'fake.pdf');

    db.pool.query = async (sql) => {
      if (sql.includes('FROM assignments')) {
        return { rows: [{ id: 1, due_date: futureIso(), status: 'OPEN' }], rowCount: 1 };
      }
      if (sql.includes('FROM submissions WHERE assignment_id')) {
        return { rows: [], rowCount: 0 };
      }
      throw new Error(`Unexpected query: ${sql}`);
    };

    let res = await fetch(`${baseUrl}/api/v1/submissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: badForm,
    });
    assert.equal(res.status, 400);

    // Reject closed/past-due assignment
    db.pool.query = async () => ({
      rows: [{ id: 1, due_date: pastIso(), status: 'OPEN' }],
      rowCount: 1,
    });
    res = await fetch(`${baseUrl}/api/v1/submissions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        assignment_id: 1,
        submission_url: 'https://example.com/late',
      }),
    });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'ASSIGNMENT_CLOSED');

    // Valid PDF upload
    let storedKey = null;
    db.pool.query = async (sql, params) => {
      if (sql.includes('FROM assignments')) {
        return { rows: [{ id: 3, due_date: futureIso(), status: 'OPEN' }], rowCount: 1 };
      }
      if (sql.includes('FROM submissions WHERE assignment_id')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO submissions')) {
        storedKey = params[3];
        return {
          rows: [
            {
              id: 55,
              assignment_id: params[0],
              student_id: params[1],
              submission_url: params[2],
              file_key: params[3],
              note: params[4],
              status: 'SUBMITTED',
              submitted_at: new Date().toISOString(),
            },
          ],
          rowCount: 1,
        };
      }
      throw new Error(`Unexpected query: ${sql}`);
    };

    const goodForm = new FormData();
    goodForm.append('assignment_id', '3');
    goodForm.append('note', 'Lab report');
    goodForm.append('file', new Blob([VALID_PDF], { type: 'application/pdf' }), 'report.pdf');

    res = await fetch(`${baseUrl}/api/v1/submissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: goodForm,
    });
    assert.equal(res.status, 201);
    const created = await res.json();
    assert.match(created.file_key, /^submissions\/assignment_3\/student_2_\d+\.pdf$/);
    assert.equal(_devMemoryObjects.has(storedKey), true);

    // Ownership enforcement on PUT (different student_id -> 403)
    db.pool.query = async () => ({
      rows: [
        {
          id: 55,
          assignment_id: 3,
          student_id: 999,
          submission_url: null,
          file_key: storedKey,
          note: 'Other student',
          due_date: futureIso(),
          assignment_status: 'OPEN',
        },
      ],
      rowCount: 1,
    });
    res = await fetch(`${baseUrl}/api/v1/submissions/55`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ submission_url: 'https://example.com/hijack' }),
    });
    assert.equal(res.status, 403);

    // Owner DELETE succeeds and removes object
    db.pool.query = async (sql) => {
      if (sql.includes('SELECT s.id')) {
        return {
          rows: [
            {
              id: 55,
              student_id: 2,
              file_key: storedKey,
              due_date: futureIso(),
              assignment_status: 'OPEN',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('DELETE FROM submissions')) {
        return { rowCount: 1 };
      }
      throw new Error(`Unexpected query: ${sql}`);
    };
    res = await fetch(`${baseUrl}/api/v1/submissions/55`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 200);
    assert.equal(_devMemoryObjects.has(storedKey), false);
  });

  await t.test('Unexpected server errors return 500 without leaking raw message', async () => {
    db.pool.query = async () => {
      throw new Error('secret-db-internal-detail');
    };
    const res = await fetch(`${baseUrl}/api/v1/syllabus`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(res.status, 500);
    const body = await res.json();
    assert.equal(body.error, 'INTERNAL_ERROR');
    assert.equal(body.message, 'Internal server error');
  });
});
