// migrate.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

const DATA_DIR = path.resolve(__dirname, '..');

function deriveKey(chapter) {
  const num = String(chapter.number).padStart(2, '0');
  const sub = chapter.sub_id || '';
  return `CH${num}${sub}`;
}

function findJsonFiles() {
  const files = [];
  const dirs = fs.readdirSync(DATA_DIR).filter(d =>
    d.startsWith('CH') && fs.statSync(path.join(DATA_DIR, d)).isDirectory()
  );
  for (const dir of dirs) {
    const full = path.join(DATA_DIR, dir);
    const jsons = fs.readdirSync(full).filter(f => f.endsWith('_SCORECARD_DATA.json'));
    for (const j of jsons) {
      files.push(path.join(full, j));
    }
  }
  return files.sort();
}

async function migrate() {
  const client = await pool.connect();
  try {
    // Drop existing tables for clean re-run
    await client.query(`
      DROP TABLE IF EXISTS verification, evidence, scores, proposals,
        authors, chapters, metadata CASCADE
    `);

    // Apply schema
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await client.query(schema);

    const files = findJsonFiles();
    console.log(`Found ${files.length} JSON files`);

    let totalProposals = 0, totalEvidence = 0, totalVerification = 0;
    const today = new Date().toISOString().split('T')[0];

    // Wrap all inserts in a transaction
    await client.query('BEGIN');

    for (const file of files) {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const key = deriveKey(data.chapter);
      console.log(`  Migrating ${key}: ${data.chapter.title}`);

      // chapters
      await client.query(
        `INSERT INTO chapters (key, number, sub_id, title, folder, section_number, section_title)
         VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (key) DO NOTHING`,
        [key, data.chapter.number, data.chapter.sub_id || null, data.chapter.title,
         data.chapter.folder, data.chapter.section_number, data.chapter.section_title]
      );

      // authors
      await client.query(
        `INSERT INTO authors (chapter_key, name, influence_vector, organization, "current_role", selection_analysis)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (chapter_key) DO NOTHING`,
        [key, data.author.name, data.author.influence_vector,
         data.author.organization || null, data.author.current_role || null,
         data.author_selection_analysis || null]
      );

      // proposals, scores, evidence, verification
      for (const p of data.proposals) {
        totalProposals++;

        await client.query(
          `INSERT INTO proposals (id, chapter_key, short_name, full_text, page, type)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (id) DO NOTHING`,
          [p.id, key, p.short_name, p.full_text, String(p.page), p.type]
        );

        const scoreVal = (p.score === null || p.score === undefined || p.score === 'N/A') ? null : p.score;
        await client.query(
          `INSERT INTO scores (proposal_id, score, confidence, evidence_summary, notes, scored_date)
           VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (proposal_id) DO NOTHING`,
          [p.id, scoreVal, p.confidence || null, p.evidence_summary || null,
           p.notes || null, today]
        );

        for (const ev of (p.evidence || [])) {
          if (!ev.url) continue; // skip evidence entries without URLs
          totalEvidence++;
          const evResult = await client.query(
            `INSERT INTO evidence (proposal_id, url, tier, tier_label, date, summary, direction, author_org_flag, author_org_note, created_date)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
            [p.id, ev.url, ev.tier, ev.tier_label, ev.date || null,
             ev.summary, ev.direction, ev.author_org_flag || false,
             ev.author_org_note || null, today]
          );

          if (ev.verification_verdict) {
            totalVerification++;
            await client.query(
              `INSERT INTO verification (evidence_id, verdict, notes, checked_date)
               VALUES ($1,$2,$3,$4) ON CONFLICT (evidence_id) DO NOTHING`,
              [evResult.rows[0].id, ev.verification_verdict,
               ev.verification_notes || null, today]
            );
          }
        }
      }
    }

    await client.query('COMMIT');

    console.log(`\nMigration complete:`);
    const counts = {
      chapters: (await client.query('SELECT COUNT(*) FROM chapters')).rows[0].count,
      authors: (await client.query('SELECT COUNT(*) FROM authors')).rows[0].count,
      proposals: (await client.query('SELECT COUNT(*) FROM proposals')).rows[0].count,
      scores: (await client.query('SELECT COUNT(*) FROM scores')).rows[0].count,
      evidence: (await client.query('SELECT COUNT(*) FROM evidence')).rows[0].count,
      verification: (await client.query('SELECT COUNT(*) FROM verification')).rows[0].count,
    };
    console.log(counts);
    console.log(`\nInserted: ${totalProposals} proposals, ${totalEvidence} evidence, ${totalVerification} verification`);

  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch(err => { console.error(err); process.exit(1); });
