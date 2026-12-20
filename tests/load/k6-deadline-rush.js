// =============================================================================
// CourseHub Cloud — k6 Load Test ("Deadline Rush" Scenario, Owned by TV5)
// =============================================================================
// Ramps 20 -> 50 -> 100 VUs over ~3 minutes against /health, /api/v1/syllabus,
// and /api/v1/assignments.
// Run: k6 run -e BASE_URL=http://localhost:8080 -e AUTH_TOKEN=<jwt> tests/load/k6-deadline-rush.js
// =============================================================================

import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '1m', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const AUTH_TOKEN = __ENV.AUTH_TOKEN || '';

export default function () {
  const headers = AUTH_TOKEN
    ? { Authorization: `Bearer ${AUTH_TOKEN}` }
    : {};

  // 1. Public health check
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, {
    'health status is 200': (r) => r.status === 200,
  });

  // 2. Syllabus 10 weeks
  const syllabusRes = http.get(`${BASE_URL}/api/v1/syllabus`, { headers });
  check(syllabusRes, {
    'syllabus status is 200 (or 401 without AUTH_TOKEN)': (r) =>
      AUTH_TOKEN ? r.status === 200 : r.status === 401,
  });

  // 3. Assignments list (pending filter exercises JOIN + WHERE)
  const assignmentsRes = http.get(`${BASE_URL}/api/v1/assignments?status=pending`, { headers });
  check(assignmentsRes, {
    'assignments status is 200 (or 401 without AUTH_TOKEN)': (r) =>
      AUTH_TOKEN ? r.status === 200 : r.status === 401,
  });

  sleep(1);
}
