const queries = require('../queries');
const { pool } = require('../db');

afterAll(() => pool.end());

test('getOverall returns score, pct_advancing, total_proposals', async () => {
  const r = await queries.getOverall();
  expect(r.mean_score).toBeGreaterThan(0);
  expect(r.mean_score).toBeLessThan(2);
  expect(r.pct_advancing).toBeGreaterThan(0);
  expect(r.total_proposals).toBeGreaterThan(1500);
  expect(r.chapter_count).toBe(34);
});

test('getSections returns 5 sections with chapters', async () => {
  const sections = await queries.getSections();
  expect(sections).toHaveLength(5);
  expect(sections[0].number).toBe(1);
  expect(sections[0].chapters.length).toBeGreaterThan(0);
  sections.forEach(s => {
    expect(s.mean_score).toBeDefined();
    expect(s.distribution).toBeDefined();
    s.chapters.forEach(ch => {
      expect(ch.key).toMatch(/^CH\d{2}/);
      expect(ch.scores.mean_score).toBeDefined();
    });
  });
});

test('getChapter returns full detail for CH01', async () => {
  const ch = await queries.getChapter('CH01');
  expect(ch.title).toBe('White House Office');
  expect(ch.author.name).toBe('Rick Dearborn');
  expect(ch.selection_analysis).toBeTruthy();
  expect(ch.proposals.length).toBe(22);
  ch.proposals.forEach(p => {
    expect(p.id).toMatch(/^CH01-/);
    expect(p.evidence).toBeDefined();
  });
});

test('getChapter returns null for nonexistent chapter', async () => {
  const ch = await queries.getChapter('CH99');
  expect(ch).toBeNull();
});

test('getVersion returns a number', async () => {
  const v = await queries.getVersion();
  expect(typeof v).toBe('number');
  expect(v).toBeGreaterThanOrEqual(1);
});
