const http = require('http');
const app = require('../server');
const { pool } = require('../db');

const basePath = process.env.BASE_PATH || '';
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
    const url = `http://localhost:${server.address().port}${basePath}${path}`;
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

test('GET /static/style.css returns 200', async () => {
  const r = await get('/static/style.css');
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/css/);
});

test('GET /chapter/CH01/scores returns JSON with scores', async () => {
  const r = await get('/chapter/CH01/scores');
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/json/);
  const data = JSON.parse(r.body);
  expect(data).toHaveProperty('mean_score');
  expect(data).toHaveProperty('pct_advancing');
  expect(data).toHaveProperty('total');
  expect(data).toHaveProperty('distribution');
  expect(data).toHaveProperty('proposals');
  expect(Array.isArray(data.proposals)).toBe(true);
  expect(data.proposals[0]).toHaveProperty('id');
  expect(data.proposals[0]).toHaveProperty('score');
});

test('GET /chapter/CH99/scores returns 404', async () => {
  const r = await get('/chapter/CH99/scores');
  expect(r.status).toBe(404);
});

test('GET /events returns SSE stream with dashboard data', async () => {
  return new Promise((resolve, reject) => {
    const url = `http://localhost:${server.address().port}${basePath}/events`;
    http.get(url, res => {
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe('text/event-stream');
      expect(res.headers['cache-control']).toBe('no-cache');

      let data = '';
      res.on('data', chunk => {
        data += chunk;
        if (data.includes('\n\n')) {
          res.destroy();
          const lines = data.split('\n');
          const idLine = lines.find(l => l.startsWith('id:'));
          const dataLine = lines.find(l => l.startsWith('data:'));
          expect(idLine).toBeDefined();
          expect(dataLine).toBeDefined();
          const payload = JSON.parse(dataLine.replace('data:', ''));
          expect(payload).toHaveProperty('version');
          expect(payload).toHaveProperty('overall');
          expect(payload).toHaveProperty('sections');
          expect(payload.overall).toHaveProperty('mean_score');
          expect(Array.isArray(payload.sections)).toBe(true);
          resolve();
        }
      });
      setTimeout(() => { res.destroy(); reject(new Error('SSE timeout')); }, 5000);
    }).on('error', reject);
  });
});
