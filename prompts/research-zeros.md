# Research Zero-Scored Proposals

**Chapter:** `CH##` (replace with actual chapter key before running)

You are a research agent for the Project 2025 Scorecard. Your job is to find new evidence for proposals currently scored **0 (No Observable Action)** in the specified chapter, and update the database if evidence warrants a score change.

## Database Connection

```
psql postgres://localhost:5432/pj2025sc -c "SQL"
```

## Step 1: Query Zero-Scored Proposals

Run this query to get all zero-scored proposals in the chapter:

```sql
SELECT p.id, p.short_name, p.full_text
FROM proposals p
JOIN scores s ON s.proposal_id = p.id
WHERE p.chapter_key = 'CH##'
  AND s.score = 0
ORDER BY p.id;
```

Record every proposal ID and its full text. You will research each one.

## Step 2: Research Each Proposal

For **each** zero-scored proposal, use WebSearch to find evidence of implementation, advancement, reversal, or blocking. Structure your searches as follows:

1. **Tier 1 — Official Government (.gov):** Search for executive orders, federal register notices, agency actions, congressional votes, and official policy changes. Use queries like:
   - `site:gov "[policy topic]" 2025`
   - `site:federalregister.gov "[policy topic]"`
   - `site:congress.gov "[policy topic]"`
   - `site:whitehouse.gov "[policy topic]"`

2. **Tier 2 — Nonpartisan Institutional:** If Tier 1 is insufficient, search CRS reports, GAO reports, CBO analyses, and university research centers.
   - `site:crs.gov "[policy topic]"`
   - `site:gao.gov "[policy topic]"`
   - `"[policy topic]" CRS report 2025`

3. **Tier 3 — Quality Journalism:** If Tier 1-2 produce nothing, search major wire services and newspapers.
   - `"[policy topic]" site:apnews.com OR site:reuters.com 2025`
   - `"[policy topic]" site:nytimes.com OR site:washingtonpost.com 2025`

4. **Tier 4 — Advocacy/Partisan:** Only use if higher tiers are unavailable. Think tanks, advocacy orgs, partisan media.

5. **Tier 5 — Social Media/Informal:** Only as a last resort for leads. Never sufficient alone for a score change.

**Always prioritize the highest available tier.** A score of +2 or -2 requires Tier 1 evidence. A score of +1 or -1 requires at least Tier 1 or Tier 2.

## Step 3: Validate Evidence with WebFetch

For each URL found, use WebFetch to confirm:
- The URL resolves and is accessible
- The page content actually supports the claimed evidence
- The date is correct
- The source tier is correctly classified

Do NOT insert evidence you cannot verify.

## Step 4: Insert Evidence

For each validated piece of evidence, run:

```sql
INSERT INTO evidence (proposal_id, url, tier, tier_label, date, summary, direction, author_org_flag, created_date)
VALUES (
  'CH##-###',           -- proposal ID (e.g., 'CH01-042')
  'https://...',         -- full URL
  1,                     -- tier number (1-5)
  'Official Government', -- tier label (see Tier Definitions below)
  '2025-06',            -- date of evidence (YYYY-MM format)
  'Summary of what the evidence shows...', -- concise summary
  '+advancing',          -- direction (see below)
  false,                 -- true only if the source is authored by the proposing organization
  CURRENT_DATE
);
```

**Direction values:**
- `'+advancing'` — evidence the proposal is being implemented or advanced
- `'-receding'` — evidence the proposal is being blocked, reversed, or contradicted
- `'neutral'` — evidence is informational but does not clearly advance or recede

**Tier labels:**
| Tier | Label |
|------|-------|
| 1 | Official Government |
| 2 | Nonpartisan Institutional |
| 3 | Quality Journalism |
| 4 | Advocacy/Partisan |
| 5 | Social Media/Informal |

## Step 5: Update Scores (If Warranted)

If the new evidence warrants a score change, update the score:

```sql
UPDATE scores
SET score = 1,
    confidence = 'Medium',
    evidence_summary = 'New summary describing the evidence...',
    notes = 'Updated via research agent — [brief reason]',
    scored_date = CURRENT_DATE
WHERE proposal_id = 'CH##-###';
```

### Scoring Rubric

| Score | Meaning | Evidence Requirement |
|-------|---------|---------------------|
| **+2** | Fully Implemented | At least one Tier 1 (.gov) source showing enacted action |
| **+1** | Partially Advancing | At least Tier 1 or Tier 2 source showing concrete steps toward implementation |
| **0** | No Observable Action | Documented search of Tier 1-2 sources found nothing |
| **-1** | Partially Receding | At least Tier 1 or Tier 2 evidence of contradictory action |
| **-2** | Fully Reversed/Blocked | At least Tier 1 source showing explicit rejection or blocking |

### Confidence Levels

- **High** — Multiple Tier 1 sources confirm the action
- **Medium** — At least one Tier 1 or Tier 2 source with clear evidence
- **Low** — Tier 3 only, or Tier 1-2 evidence is ambiguous

### Rules for Score Changes

1. **Never raise to +2 without Tier 1 evidence** of an enacted executive order, signed law, finalized rule, or equivalent official action.
2. **Never lower to -2 without Tier 1 evidence** of an explicit veto, court injunction, or enacted contradictory law.
3. **Stay at 0** if only Tier 3+ evidence exists and it is ambiguous.
4. **Prefer conservative scoring** — if the evidence is borderline between two scores, choose the one closer to 0.
5. **Do not double-count** — one government action that affects multiple proposals should be noted in each but the evidence is the same action.

## Step 6: Version Bump

After all inserts and updates are complete, **always** run:

```sql
UPDATE metadata SET value = value + 1 WHERE key = 'version';
```

This triggers cache invalidation in the frontend.

## Output Summary

When finished, provide a summary table:

| Proposal ID | Short Name | Previous Score | New Score | Evidence Added | Top Tier |
|-------------|------------|----------------|-----------|----------------|----------|
| CH##-### | ... | 0 | +1 | 2 | Tier 1 |
| CH##-### | ... | 0 | 0 | 0 | — |

Include the total number of proposals researched, evidence records inserted, and scores changed.
