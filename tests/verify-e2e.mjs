// ==============================================================================
// CourseHub Cloud — Automated Functional Verification (T1, T2, T3, T5, T6)
// ==============================================================================
// Usage:
//   BASE_URL=https://<public-url> SEED_DEMO_PASSWORD=<pass> node tests/verify-e2e.mjs
// Optional:
//   INSTRUCTOR_EMAIL=instructor@coursehub.demo
//   STUDENT_EMAIL=student@coursehub.demo
//   VERIFY_FILE_UPLOAD=true   (uploads & cleans up a real PDF to GCS/storage)
// ==============================================================================

import assert from 'node:assert/strict';

const BASE_URL = (process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || '';
const INSTRUCTOR_EMAIL = process.env.INSTRUCTOR_EMAIL || 'instructor@coursehub.demo';
const STUDENT_EMAIL = process.env.STUDENT_EMAIL || 'student@coursehub.demo';
const VERIFY_FILE_UPLOAD = process.env.VERIFY_FILE_UPLOAD === 'true';

const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

async function req(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json() : await res.text();
  return { status: res.status, headers: res.headers, body };
}

function authHeaders(token, extra = {}) {
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

async function run() {
  const results = [];
  const record = (code, detail) => {
    results.push({ code, detail });
    console.log(`[PASS] ${code}: ${detail}`);
  };

  // --- T1: Public URL renders SPA ---
  const home = await req('/');
  assert.equal(home.status, 200, `Expected GET / to return 200, got ${home.status}`);
  assert.match(String(home.body), /<div id="root">/, 'Missing SPA root div');
  record('T1', `GET ${BASE_URL}/ returned 200 with SPA shell`);

  // --- T5: /health returns 200 and connected DB ---
  const health = await req('/health');
  assert.equal(health.status, 200, `Expected /health 200, got ${health.status}`);
  assert.equal(health.body.status, 'ok');
  assert.equal(health.body.database, 'connected');
  record('T5', `/health connected (timestamp=${health.body.timestamp})`);

  // --- T2: Register new student & Login demo accounts ---
  const uniqueSuffix = Date.now();
  const tempEmail = `qa-e2e-${uniqueSuffix}@coursehub.demo`;
  const tempPassword = `QaTest-${uniqueSuffix}!`;

  const reg = await req('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: 'QA E2E Student',
      email: tempEmail,
      password: tempPassword,
      role: 'INSTRUCTOR', // verify server ignores escalation attempt
    }),
  });
  assert.equal(reg.status, 201, `Expected register 201, got ${reg.status}`);
  assert.equal(reg.body.user.role, 'STUDENT', 'Server must force STUDENT role on register');

  const tempLogin = await req('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: tempEmail, password: tempPassword }),
  });
  assert.equal(tempLogin.status, 200);
  const tempToken = tempLogin.body.access_token;
  assert.ok(tempToken, 'Missing JWT for registered student');

  let instructorToken = '';
  let studentToken = '';
  if (DEMO_PASSWORD) {
    const instLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INSTRUCTOR_EMAIL, password: DEMO_PASSWORD }),
    });
    assert.equal(instLogin.status, 200, `Demo instructor login failed (${instLogin.status})`);
    assert.equal(instLogin.body.user.role, 'INSTRUCTOR');
    instructorToken = instLogin.body.access_token;

    const stuLogin = await req('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: STUDENT_EMAIL, password: DEMO_PASSWORD }),
    });
    assert.equal(stuLogin.status, 200, `Demo student login failed (${stuLogin.status})`);
    assert.equal(stuLogin.body.user.role, 'STUDENT');
    studentToken = stuLogin.body.access_token;

    const stuPending = await req('/api/v1/assignments?status=pending', {
      headers: authHeaders(studentToken),
    });
    const stuCompleted = await req('/api/v1/assignments?status=completed', {
      headers: authHeaders(studentToken),
    });
    assert.equal(stuPending.status, 200);
    assert.equal(stuCompleted.status, 200);
    assert.ok(stuCompleted.body.assignments.length >= 2, 'Expected >= 2 demo completed submissions');
    assert.ok(stuPending.body.assignments.length >= 4, 'Expected >= 4 demo pending assignments');
    record(
      'T2',
      `Register+login ok; demo student sees ${stuCompleted.body.assignments.length} completed / ${stuPending.body.assignments.length} pending`
    );
  } else {
    record('T2', 'Register+login ok (skipped demo account check: SEED_DEMO_PASSWORD not set)');
  }

  // --- T3: Full CRUD (Instructor Assignment + Student Submission + Filters + Cleanup) ---
  if (instructorToken) {
    const syllabus = await req('/api/v1/syllabus', { headers: authHeaders(instructorToken) });
    assert.equal(syllabus.status, 200);
    assert.equal(syllabus.body.weeks.length, 10, 'Expected 10 seeded weeks');
    const week1Id = syllabus.body.weeks[0].id;

    const due = new Date(Date.now() + 14 * 86400_000).toISOString();
    const createdTask = await req('/api/v1/assignments', {
      method: 'POST',
      headers: authHeaders(instructorToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        week_id: week1Id,
        title: `QA Smoke Task ${uniqueSuffix}`,
        description: 'Automated E2E CRUD test assignment',
        due_date: due,
      }),
    });
    assert.equal(createdTask.status, 201);
    const taskId = createdTask.body.id;

    try {
      const updatedTask = await req(`/api/v1/assignments/${taskId}`, {
        method: 'PUT',
        headers: authHeaders(instructorToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ title: `QA Smoke Task Updated ${uniqueSuffix}` }),
      });
      assert.equal(updatedTask.status, 200);

      // Submit URL as newly registered student
      const createdSub = await req('/api/v1/submissions', {
        method: 'POST',
        headers: authHeaders(tempToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          assignment_id: taskId,
          submission_url: 'https://example.com/qa-submission',
          note: 'Initial URL submission',
        }),
      });
      assert.equal(createdSub.status, 201);
      const subId = createdSub.body.id;

      // Verify ownership protection (demo student cannot modify temp student's submission)
      if (studentToken) {
        const hijack = await req(`/api/v1/submissions/${subId}`, {
          method: 'PUT',
          headers: authHeaders(studentToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ submission_url: 'https://example.com/hijack' }),
        });
        assert.equal(hijack.status, 403, 'Expected 403 when updating another student submission');
      }

      // Verify completed filter includes this task
      const completedAfterPost = await req('/api/v1/assignments?status=completed', {
        headers: authHeaders(tempToken),
      });
      assert.ok(
        completedAfterPost.body.assignments.some((a) => a.id === taskId),
        'Expected submitted task in ?status=completed'
      );

      // Optionally verify real PDF upload to GCS/storage
      let uploadedKey = null;
      if (VERIFY_FILE_UPLOAD) {
        const form = new FormData();
        form.append('note', 'PDF replacement submission');
        form.append('file', new Blob([VALID_PDF], { type: 'application/pdf' }), 'qa-test.pdf');
        const updatedFileSub = await req(`/api/v1/submissions/${subId}`, {
          method: 'PUT',
          headers: authHeaders(tempToken),
          body: form,
        });
        assert.equal(
          updatedFileSub.status,
          200,
          `File upload PUT failed (${updatedFileSub.status}): ${JSON.stringify(updatedFileSub.body)}`
        );
        assert.match(
          updatedFileSub.body.file_key,
          /^submissions\/assignment_\d+\/student_\d+_\d+\.pdf$/
        );
        uploadedKey = updatedFileSub.body.file_key;
      } else {
        const updatedSub = await req(`/api/v1/submissions/${subId}`, {
          method: 'PUT',
          headers: authHeaders(tempToken, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ note: 'Updated note' }),
        });
        assert.equal(updatedSub.status, 200);
      }

      // Delete submission -> task returns to pending
      const delSub = await req(`/api/v1/submissions/${subId}`, {
        method: 'DELETE',
        headers: authHeaders(tempToken),
      });
      assert.equal(delSub.status, 200);

      const pendingAfterDelete = await req('/api/v1/assignments?status=pending', {
        headers: authHeaders(tempToken),
      });
      assert.ok(
        pendingAfterDelete.body.assignments.some((a) => a.id === taskId),
        'Expected task back in ?status=pending after deleting submission'
      );

      record(
        'T3',
        `Instructor CRUD + Student submission CRUD + ownership 403 + filters ok${uploadedKey ? ` (GCS upload key=${uploadedKey})` : ''}`
      );
    } finally {
      await req(`/api/v1/assignments/${taskId}`, {
        method: 'DELETE',
        headers: authHeaders(instructorToken),
      });
    }
  }

  // --- T6: Invalid inputs & RBAC never crash server ---
  const badEmail = await req('/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ full_name: 'Bad', email: 'not-an-email', password: 'password123' }),
  });
  assert.equal(badEmail.status, 400);

  const badStatus = await req('/api/v1/assignments?status=bogus', {
    headers: authHeaders(tempToken),
  });
  assert.equal(badStatus.status, 400);

  const badRole = await req('/api/v1/syllabus', {
    method: 'POST',
    headers: authHeaders(tempToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ week_number: 1, title: 'Forbidden' }),
  });
  assert.equal(badRole.status, 403);

  const badJson = await req('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{broken-json',
  });
  assert.equal(badJson.status, 400);

  const badUpload = new FormData();
  badUpload.append('assignment_id', '1');
  badUpload.append('file', new Blob(['not-a-pdf'], { type: 'application/pdf' }), 'spoof.pdf');
  const spoofRes = await req('/api/v1/submissions', {
    method: 'POST',
    headers: authHeaders(tempToken),
    body: badUpload,
  });
  assert.equal(spoofRes.status, 400);

  const healthAfterErrors = await req('/health');
  assert.equal(healthAfterErrors.status, 200);
  record('T6', 'Bad email (400), bad status (400), RBAC (403), bad JSON (400), spoof PDF (400); app stayed healthy');

  console.log(`\nALL CHECKS PASSED (${results.length} scenarios) against ${BASE_URL}`);
}

run().catch((err) => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
