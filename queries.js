// queries.js — Query functions for the Project 2025 Scorecard
const db = require('./db');

/**
 * Returns the version number from the metadata table.
 */
async function getVersion() {
  const { rows } = await db.query(
    `SELECT value FROM metadata WHERE key = 'version'`
  );
  return rows[0]?.value ?? null;
}

/**
 * Returns overall scorecard statistics across all proposals.
 */
async function getOverall() {
  const { rows } = await db.query(`
    SELECT
      ROUND(AVG(s.score)::numeric, 2)::float        AS mean_score,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE s.score > 0)
        / NULLIF(COUNT(s.score), 0), 1
      )::float                                        AS pct_advancing,
      COUNT(p.id)::int                                AS total_proposals,
      COUNT(s.score)::int                             AS total_scoreable,
      COUNT(DISTINCT p.chapter_key)::int              AS chapter_count
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
  `);
  return rows[0];
}

/**
 * Returns an array of 5 sections, each with chapter summaries and distributions.
 * Uses 2 queries: one for chapter-level stats, one for section-level stats.
 */
async function getSections() {
  // Chapter-level stats
  const chapterResult = await db.query(`
    SELECT
      c.key,
      c.number,
      c.sub_id,
      c.title,
      c.section_number,
      c.section_title,
      COUNT(p.id)::int                                AS total_proposals,
      COUNT(s.score)::int                             AS scoreable,
      ROUND(AVG(s.score)::numeric, 2)::float          AS mean_score,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE s.score > 0)
        / NULLIF(COUNT(s.score), 0), 1
      )::float                                        AS pct_advancing,
      COUNT(*) FILTER (WHERE s.score =  2)::int       AS plus2,
      COUNT(*) FILTER (WHERE s.score =  1)::int       AS plus1,
      COUNT(*) FILTER (WHERE s.score =  0)::int       AS zero,
      COUNT(*) FILTER (WHERE s.score = -1)::int       AS minus1,
      COUNT(*) FILTER (WHERE s.score = -2)::int       AS minus2,
      COUNT(*) FILTER (WHERE s.score IS NULL)::int    AS na
    FROM chapters c
    LEFT JOIN proposals p ON p.chapter_key = c.key
    LEFT JOIN scores s ON s.proposal_id = p.id
    GROUP BY c.key, c.number, c.sub_id, c.title, c.section_number, c.section_title
    ORDER BY c.number, c.sub_id
  `);

  // Section-level stats (weighted by proposal, not chapter)
  const sectionResult = await db.query(`
    SELECT
      c.section_number                                AS number,
      c.section_title                                 AS title,
      ROUND(AVG(s.score)::numeric, 2)::float          AS mean_score,
      COUNT(p.id)::int                                AS total_proposals,
      COUNT(*) FILTER (WHERE s.score =  2)::int       AS plus2,
      COUNT(*) FILTER (WHERE s.score =  1)::int       AS plus1,
      COUNT(*) FILTER (WHERE s.score =  0)::int       AS zero,
      COUNT(*) FILTER (WHERE s.score = -1)::int       AS minus1,
      COUNT(*) FILTER (WHERE s.score = -2)::int       AS minus2,
      COUNT(*) FILTER (WHERE s.score IS NULL)::int    AS na
    FROM chapters c
    LEFT JOIN proposals p ON p.chapter_key = c.key
    LEFT JOIN scores s ON s.proposal_id = p.id
    GROUP BY c.section_number, c.section_title
    ORDER BY c.section_number
  `);

  // Group chapters by section
  const chaptersBySection = {};
  for (const row of chapterResult.rows) {
    const sn = row.section_number;
    if (!chaptersBySection[sn]) chaptersBySection[sn] = [];
    chaptersBySection[sn].push({
      key: row.key,
      number: row.number,
      sub_id: row.sub_id,
      title: row.title,
      scores: {
        total: row.total_proposals,
        total_proposals: row.total_proposals,
        scoreable: row.scoreable,
        mean_score: row.mean_score,
        pct_advancing: row.pct_advancing,
        distribution: {
          plus2: row.plus2,
          plus1: row.plus1,
          zero: row.zero,
          minus1: row.minus1,
          minus2: row.minus2,
          na: row.na,
        },
      },
    });
  }

  return sectionResult.rows.map((s) => ({
    number: s.number,
    title: s.title,
    mean_score: s.mean_score,
    total_proposals: s.total_proposals,
    distribution: {
      plus2: s.plus2,
      plus1: s.plus1,
      zero: s.zero,
      minus1: s.minus1,
      minus2: s.minus2,
      na: s.na,
    },
    chapters: chaptersBySection[s.number] || [],
  }));
}

/**
 * Returns full chapter detail including author, proposals, evidence, and verification.
 * Returns null if the chapter key does not exist.
 */
async function getChapter(key) {
  // 1. Chapter + author metadata
  const { rows: chapterRows } = await db.query(
    `
    SELECT
      c.key, c.number, c.sub_id, c.title, c.folder,
      c.section_number, c.section_title, c.last_refreshed,
      a.name              AS author_name,
      a.influence_vector  AS author_influence_vector,
      a.organization      AS author_organization,
      a."current_role"    AS author_current_role,
      a.selection_analysis
    FROM chapters c
    LEFT JOIN authors a ON a.chapter_key = c.key
    WHERE c.key = $1
    `,
    [key]
  );

  if (chapterRows.length === 0) return null;
  const ch = chapterRows[0];

  // 2. Score aggregates
  const { rows: aggRows } = await db.query(
    `
    SELECT
      COUNT(p.id)::int                                AS total_proposals,
      COUNT(s.score)::int                             AS scoreable,
      ROUND(AVG(s.score)::numeric, 2)::float          AS mean_score,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE s.score > 0)
        / NULLIF(COUNT(s.score), 0), 1
      )::float                                        AS pct_advancing,
      COUNT(*) FILTER (WHERE s.score =  2)::int       AS plus2,
      COUNT(*) FILTER (WHERE s.score =  1)::int       AS plus1,
      COUNT(*) FILTER (WHERE s.score =  0)::int       AS zero,
      COUNT(*) FILTER (WHERE s.score = -1)::int       AS minus1,
      COUNT(*) FILTER (WHERE s.score = -2)::int       AS minus2,
      COUNT(*) FILTER (WHERE s.score IS NULL)::int    AS na
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1
    `,
    [key]
  );
  const agg = aggRows[0];

  // 3. Proposals with scores, sorted by score DESC then id
  const { rows: proposalRows } = await db.query(
    `
    SELECT
      p.id, p.short_name, p.full_text, p.page, p.type,
      s.score, s.confidence, s.evidence_summary, s.notes, s.scored_date
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1
    ORDER BY s.score DESC NULLS LAST, p.id
    `,
    [key]
  );

  // 4. Evidence with verification, for all proposals in this chapter
  const { rows: evidenceRows } = await db.query(
    `
    SELECT
      e.id, e.proposal_id, e.url, e.tier, e.tier_label,
      e.date, e.summary, e.direction,
      e.author_org_flag, e.author_org_note,
      v.verdict, v.notes AS verification_notes, v.checked_date
    FROM evidence e
    LEFT JOIN verification v ON v.evidence_id = e.id
    WHERE e.proposal_id LIKE $1
    ORDER BY e.proposal_id, e.tier ASC, e.date DESC NULLS LAST
    `,
    [key + '-%']
  );

  // Group evidence by proposal_id
  const evidenceByProposal = {};
  for (const e of evidenceRows) {
    if (!evidenceByProposal[e.proposal_id]) evidenceByProposal[e.proposal_id] = [];
    evidenceByProposal[e.proposal_id].push({
      id: e.id,
      url: e.url,
      tier: e.tier,
      tier_label: e.tier_label,
      date: e.date,
      summary: e.summary,
      direction: e.direction,
      author_org_flag: e.author_org_flag,
      author_org_note: e.author_org_note,
      verdict: e.verdict,
      verification_notes: e.verification_notes,
      checked_date: e.checked_date,
    });
  }

  // Assemble proposals with their evidence
  const proposals = proposalRows.map((p) => ({
    id: p.id,
    short_name: p.short_name,
    full_text: p.full_text,
    page: p.page,
    type: p.type,
    score: p.score,
    confidence: p.confidence,
    evidence_summary: p.evidence_summary,
    notes: p.notes,
    scored_date: p.scored_date,
    evidence: evidenceByProposal[p.id] || [],
  }));

  return {
    key: ch.key,
    number: ch.number,
    sub_id: ch.sub_id,
    title: ch.title,
    folder: ch.folder,
    section_number: ch.section_number,
    section_title: ch.section_title,
    last_refreshed: ch.last_refreshed,
    author: {
      name: ch.author_name,
      influence_vector: ch.author_influence_vector,
      organization: ch.author_organization,
      current_role: ch.author_current_role,
    },
    selection_analysis: ch.selection_analysis,
    scores: {
      total: agg.total_proposals,
      total_proposals: agg.total_proposals,
      scoreable: agg.scoreable,
      mean_score: agg.mean_score,
      pct_advancing: agg.pct_advancing,
      distribution: {
        plus2: agg.plus2,
        plus1: agg.plus1,
        zero: agg.zero,
        minus1: agg.minus1,
        minus2: agg.minus2,
        na: agg.na,
      },
    },
    proposals,
  };
}

async function getChapterScores(key) {
  const { rows: aggRows } = await db.query(
    `SELECT
      ROUND(AVG(s.score)::numeric, 2)::float AS mean_score,
      ROUND(
        100.0 * COUNT(*) FILTER (WHERE s.score > 0)
        / NULLIF(COUNT(s.score), 0), 1
      )::float AS pct_advancing,
      COUNT(p.id)::int AS total,
      COUNT(*) FILTER (WHERE s.score = 2)::int AS plus2,
      COUNT(*) FILTER (WHERE s.score = 1)::int AS plus1,
      COUNT(*) FILTER (WHERE s.score = 0)::int AS zero,
      COUNT(*) FILTER (WHERE s.score = -1)::int AS minus1,
      COUNT(*) FILTER (WHERE s.score = -2)::int AS minus2,
      COUNT(*) FILTER (WHERE s.score IS NULL)::int AS na
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1`,
    [key]
  );
  if (!aggRows.length || aggRows[0].total === 0) return null;
  const a = aggRows[0];

  const { rows: proposalRows } = await db.query(
    `SELECT p.id, s.score
    FROM proposals p
    LEFT JOIN scores s ON s.proposal_id = p.id
    WHERE p.chapter_key = $1
    ORDER BY p.id`,
    [key]
  );

  return {
    mean_score: a.mean_score,
    pct_advancing: a.pct_advancing,
    total: a.total,
    distribution: {
      plus2: a.plus2, plus1: a.plus1, zero: a.zero,
      minus1: a.minus1, minus2: a.minus2, na: a.na,
    },
    proposals: proposalRows.map(p => ({ id: p.id, score: p.score })),
  };
}

module.exports = { getVersion, getOverall, getSections, getChapter, getChapterScores };
