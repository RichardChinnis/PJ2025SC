// watcher.js — Watches inbox/ for JSON files, validates, and writes to PostgreSQL
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const bus = require('./events');

// Watcher needs write access, so use the owner connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL_OWNER || process.env.DATABASE_URL,
});

const INBOX = path.join(__dirname, 'inbox');
const PROCESSED = path.join(INBOX, 'processed');
const DIRS = ['evidence', 'scores', 'verification'];

// Ensure directories exist
[INBOX, PROCESSED, ...DIRS.map(d => path.join(INBOX, d))].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ── Processors ──

async function processEvidence(data, filename) {
  const client = await pool.connect();
  let inserted = 0;
  try {
    await client.query('BEGIN');
    for (const entry of data) {
      if (!entry.proposal_id || !Array.isArray(entry.evidence)) {
        console.warn(`  Skipping invalid entry in ${filename}: missing proposal_id or evidence array`);
        continue;
      }
      for (const ev of entry.evidence) {
        if (!ev.url || !ev.tier || !ev.summary || !ev.direction) {
          console.warn(`  Skipping evidence with missing fields for ${entry.proposal_id}`);
          continue;
        }
        const { rowCount } = await client.query(
          `INSERT INTO evidence (proposal_id, url, tier, tier_label, date, summary, direction, author_org_flag, author_org_note, created_date)
           SELECT $1::text,$2::text,$3::int,$4::text,$5::text,$6::text,$7::text,$8::boolean,$9::text,CURRENT_DATE
           WHERE NOT EXISTS (SELECT 1 FROM evidence WHERE proposal_id = $1::text AND url = $2::text)`,
          [entry.proposal_id, ev.url, ev.tier, ev.tier_label || tierLabel(ev.tier),
           ev.date || null, ev.summary, ev.direction,
           ev.author_org_flag || false, ev.author_org_note || null]
        );
        inserted += rowCount;
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { inserted };
}

async function processScores(data, filename) {
  const client = await pool.connect();
  let updated = 0;
  let evidenceInserted = 0;
  try {
    await client.query('BEGIN');
    for (const entry of data) {
      if (!entry.proposal_id || entry.new_score === undefined) {
        console.warn(`  Skipping invalid entry in ${filename}: missing proposal_id or new_score`);
        continue;
      }
      // Validate score range
      const score = entry.new_score;
      if (score !== null && (score < -2 || score > 2)) {
        console.warn(`  Skipping ${entry.proposal_id}: invalid score ${score}`);
        continue;
      }
      // Insert any evidence that came with the score update
      if (Array.isArray(entry.evidence)) {
        for (const ev of entry.evidence) {
          if (!ev.url || !ev.tier || !ev.summary || !ev.direction) continue;
          const { rowCount } = await client.query(
            `INSERT INTO evidence (proposal_id, url, tier, tier_label, date, summary, direction, author_org_flag, author_org_note, created_date)
             SELECT $1::text,$2::text,$3::int,$4::text,$5::text,$6::text,$7::text,$8::boolean,$9::text,CURRENT_DATE
             WHERE NOT EXISTS (SELECT 1 FROM evidence WHERE proposal_id = $1::text AND url = $2::text)`,
            [entry.proposal_id, ev.url, ev.tier, ev.tier_label || tierLabel(ev.tier),
             ev.date || null, ev.summary, ev.direction,
             ev.author_org_flag || false, ev.author_org_note || null]
          );
          evidenceInserted += rowCount;
        }
      }
      // Update score
      await client.query(
        `UPDATE scores SET score = $1, confidence = $2, evidence_summary = $3, notes = $4, scored_date = CURRENT_DATE
         WHERE proposal_id = $5`,
        [score, entry.confidence || null, entry.evidence_summary || null,
         entry.notes || null, entry.proposal_id]
      );
      updated++;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { updated, evidenceInserted };
}

async function processVerification(data, filename) {
  const client = await pool.connect();
  let verified = 0;
  let tierCorrected = 0;
  try {
    await client.query('BEGIN');
    for (const entry of data) {
      if (!entry.evidence_id || !entry.verdict) {
        console.warn(`  Skipping invalid entry in ${filename}: missing evidence_id or verdict`);
        continue;
      }
      const validVerdicts = ['VERIFIED', 'PARTIAL', 'REDIRECT', 'PAYWALL', 'NOT FOUND', 'MISMATCH', 'HALLUCINATED', 'NOT CHECKED'];
      if (!validVerdicts.includes(entry.verdict)) {
        console.warn(`  Skipping ${entry.evidence_id}: invalid verdict "${entry.verdict}"`);
        continue;
      }
      await client.query(
        `INSERT INTO verification (evidence_id, verdict, notes, checked_date)
         VALUES ($1,$2,$3,CURRENT_DATE)
         ON CONFLICT (evidence_id) DO UPDATE SET verdict = EXCLUDED.verdict, notes = EXCLUDED.notes, checked_date = EXCLUDED.checked_date`,
        [entry.evidence_id, entry.verdict, entry.notes || null]
      );
      verified++;
      // Tier correction
      if (entry.tier_correction && entry.tier_correction >= 1 && entry.tier_correction <= 5) {
        await client.query(
          `UPDATE evidence SET tier = $1, tier_label = $2 WHERE id = $3`,
          [entry.tier_correction, entry.tier_correction_label || tierLabel(entry.tier_correction), entry.evidence_id]
        );
        tierCorrected++;
      }
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { verified, tierCorrected };
}

// ── Helpers ──

function tierLabel(tier) {
  const labels = {
    1: 'Official Government', 2: 'Nonpartisan Institutional',
    3: 'Quality Journalism', 4: 'Advocacy/Partisan', 5: 'Social Media/Informal'
  };
  return labels[tier] || 'Unknown';
}

async function bumpVersion() {
  await pool.query("UPDATE metadata SET value = value + 1 WHERE key = 'version'");
}

function moveToProcessed(filepath, filename) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(PROCESSED, `${ts}_${filename}`);
  fs.renameSync(filepath, dest);
  return dest;
}

// ── File Processing ──

async function processFile(dir, filename) {
  const filepath = path.join(INBOX, dir, filename);
  if (!filename.endsWith('.json')) return;

  console.log(`\n[${new Date().toISOString()}] Processing ${dir}/${filename}`);

  let data;
  try {
    data = JSON.parse(fs.readFileSync(filepath, 'utf8'));
  } catch (err) {
    console.error(`  Invalid JSON: ${err.message}`);
    return;
  }

  if (!Array.isArray(data)) {
    console.error(`  Expected JSON array, got ${typeof data}`);
    return;
  }

  if (data.length === 0) {
    console.log('  Empty array — nothing to process');
    moveToProcessed(filepath, filename);
    return;
  }

  try {
    let result;
    switch (dir) {
      case 'evidence':
        result = await processEvidence(data, filename);
        console.log(`  Inserted ${result.inserted} evidence entries`);
        break;
      case 'scores':
        result = await processScores(data, filename);
        console.log(`  Updated ${result.updated} scores, inserted ${result.evidenceInserted} evidence entries`);
        break;
      case 'verification':
        result = await processVerification(data, filename);
        console.log(`  Verified ${result.verified} entries, corrected ${result.tierCorrected} tiers`);
        break;
      default:
        console.warn(`  Unknown directory: ${dir}`);
        return;
    }

    await bumpVersion();
    bus.emit('version:changed');
    const dest = moveToProcessed(filepath, filename);
    console.log(`  Version bumped. Moved to ${path.basename(dest)}`);
  } catch (err) {
    console.error(`  Processing error: ${err.message}`);
  }
}

// ── Watcher ──

function scan() {
  for (const dir of DIRS) {
    const dirPath = path.join(INBOX, dir);
    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.json')).sort();
    for (const file of files) {
      processFile(dir, file);
    }
  }
}

function startWatcher() {
  console.log('Inbox watcher started');
  console.log(`  Watching: ${INBOX}/{${DIRS.join(',')}}/`);
  console.log(`  Processed files go to: ${PROCESSED}/`);

  // Initial scan
  scan();

  // Watch for new files
  for (const dir of DIRS) {
    const dirPath = path.join(INBOX, dir);
    fs.watch(dirPath, (event, filename) => {
      if (event === 'rename' && filename && filename.endsWith('.json')) {
        const filepath = path.join(dirPath, filename);
        if (fs.existsSync(filepath)) {
          // Small delay to ensure file is fully written
          setTimeout(() => processFile(dir, filename), 200);
        }
      }
    });
  }
}

// Run standalone or export for integration
if (require.main === module) {
  startWatcher();
} else {
  module.exports = { startWatcher, scan, processFile };
}
