const http = require('http');
const app = require('../server');
const { pool } = require('../db');

let server;

beforeAll(done => {
  server = app.listen(0, done);
});

afterAll(async () => {
  server.close();
  await pool.end();
});

function get(path) {
  return new Promise((resolve, reject) => {
    const url = `http://localhost:${server.address().port}${path}`;
    http.get(url, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data, headers: res.headers }));
    }).on('error', reject);
  });
}

test('GET / returns 200 with dashboard HTML', async () => {
  const r = await get('/');
  expect(r.status).toBe(200);
  expect(r.body).toContain('PROJECT 2025 IMPLEMENTATION SCORECARD');
  expect(r.body).toContain('SECTION 1');
  expect(r.body).toContain('White House Office');
});

test('GET /chapter/CH01 returns 200 with chapter detail', async () => {
  const r = await get('/chapter/CH01');
  expect(r.status).toBe(200);
  expect(r.body).toContain('White House Office');
  expect(r.body).toContain('Rick Dearborn');
  expect(r.body).toContain('CH01-001');
});

test('GET /chapter/CH08a returns 200 for split chapter', async () => {
  const r = await get('/chapter/CH08a');
  expect(r.status).toBe(200);
  expect(r.body).toContain('U.S. Agency for Global Media');
});

test('GET /chapter/CH99 returns 404', async () => {
  const r = await get('/chapter/CH99');
  expect(r.status).toBe(404);
});

test('GET /style.css returns 200', async () => {
  const r = await get('/style.css');
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/css/);
});
