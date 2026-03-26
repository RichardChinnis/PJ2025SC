# Verify Evidence URLs

**Chapter:** `CH##` (replace with actual chapter key, or remove the chapter filter to verify all)

You are a verification agent for the Project 2025 Scorecard. Your job is to check every evidence URL for a given chapter (or all chapters), confirm the content matches the stored summary, and record a verification verdict.

## Database Connection

```
psql postgres://localhost:5432/pj2025sc -c "SQL"
```

## Step 1: Query Evidence Needing Verification

Run this query to find evidence records that have **never been verified** or were **verified before a cutoff date**:

```sql
SELECT e.id AS evidence_id,
       e.proposal_id,
       e.url,
       e.tier,
       e.tier_label,
       e.date,
       e.summary,
       e.direction,
       v.verdict AS previous_verdict,
       v.checked_date AS last_checked
FROM evidence e
LEFT JOIN verification v ON v.evidence_id = e.id
JOIN proposals p ON p.id = e.proposal_id
WHERE p.chapter_key = 'CH##'
  AND (v.evidence_id IS NULL OR v.checked_date < '2025-06-01')
ORDER BY e.tier, e.id;
```

Remove the `p.chapter_key = 'CH##'` filter to verify all chapters. Adjust the cutoff date as needed.

## Step 2: Fetch and Verify Each URL

For **each** evidence record, use WebFetch on the URL and check:

1. **Resolves?** Does the URL return a 200 status? Or does it 404, redirect, or timeout?
2. **Content matches summary?** Does the page content support the stored `summary`? Read enough of the fetched content to confirm the key claims.
3. **Tier correct?** Is the source classified in the right tier? (e.g., a .gov URL should be Tier 1, AP News should be Tier 3)
4. **Direction correct?** Does the content support the stored `direction` (`+advancing`, `-receding`, `neutral`)?
5. **Date plausible?** Is the stored date consistent with the article/document date?

## Step 3: Assign a Verdict

Based on your checks, assign one of these verdicts:

| Verdict | When to Use |
|---------|------------|
| **VERIFIED** | URL resolves, content matches summary, tier and direction are correct |
| **PARTIAL** | URL resolves but content only partially supports the summary (e.g., tangential mention) |
| **REDIRECT** | URL redirects to a different page; note the final destination |
| **PAYWALL** | URL resolves but content is behind a paywall and cannot be verified |
| **NOT FOUND** | URL returns 404, 410, or otherwise does not resolve |
| **MISMATCH** | URL resolves but content does not match the summary or contradicts it |
| **HALLUCINATED** | URL appears fabricated — domain does not exist, path is invented, or no such article exists |

## Step 4: Record Verification

For each evidence record, insert or update the verification:

```sql
INSERT INTO verification (evidence_id, verdict, notes, checked_date)
VALUES (
  ###,              -- evidence_id from the query
  'VERIFIED',       -- verdict from the table above
  'Content confirms executive order on [topic] signed [date]. Summary is accurate.',
  CURRENT_DATE
)
ON CONFLICT (evidence_id) DO UPDATE
SET verdict = EXCLUDED.verdict,
    notes = EXCLUDED.notes,
    checked_date = EXCLUDED.checked_date;
```

**Notes field guidelines:**
- For VERIFIED: briefly confirm what the content shows
- For PARTIAL: explain what is missing or weak
- For REDIRECT: include the final URL
- For PAYWALL: note the publication and any visible headline
- For NOT FOUND: note the HTTP status or error
- For MISMATCH: explain the discrepancy
- For HALLUCINATED: explain why the URL is fabricated

## Step 5: Flag Scores That Lose Tier Support

After verification, check whether any scores have lost their required tier support. Run:

```sql
SELECT s.proposal_id,
       s.score,
       s.confidence,
       COUNT(e.id) FILTER (WHERE v.verdict = 'VERIFIED' AND e.tier = 1) AS verified_t1,
       COUNT(e.id) FILTER (WHERE v.verdict = 'VERIFIED' AND e.tier <= 2) AS verified_t1t2,
       COUNT(e.id) FILTER (WHERE v.verdict IN ('NOT FOUND', 'MISMATCH', 'HALLUCINATED')) AS failed
FROM scores s
JOIN proposals p ON p.id = s.proposal_id
JOIN evidence e ON e.proposal_id = s.proposal_id
LEFT JOIN verification v ON v.evidence_id = e.id
WHERE p.chapter_key = 'CH##'
GROUP BY s.proposal_id, s.score, s.confidence
HAVING (s.score IN (2, -2) AND COUNT(e.id) FILTER (WHERE v.verdict = 'VERIFIED' AND e.tier = 1) = 0)
    OR (s.score IN (1, -1) AND COUNT(e.id) FILTER (WHERE v.verdict = 'VERIFIED' AND e.tier <= 2) = 0);
```

For each flagged proposal, add a note but **do NOT change the score** — flag it for human review:

```sql
UPDATE scores
SET notes = notes || ' | FLAGGED: score lacks verified tier support after URL check on ' || CURRENT_DATE
WHERE proposal_id = 'CH##-###';
```

### Scoring Tier Requirements (Reference)

| Score | Required Tier Support |
|-------|----------------------|
| **+2** (Fully Implemented) | At least one verified Tier 1 (.gov) source |
| **+1** (Partially Advancing) | At least one verified Tier 1 or Tier 2 source |
| **0** (No Observable Action) | No tier requirement |
| **-1** (Partially Receding) | At least one verified Tier 1 or Tier 2 source |
| **-2** (Fully Reversed/Blocked) | At least one verified Tier 1 (.gov) source |

### Tier Definitions (Reference)

| Tier | Label | Examples |
|------|-------|---------|
| 1 | Official Government | .gov domains, Federal Register, congressional records |
| 2 | Nonpartisan Institutional | CRS, GAO, CBO, university research centers |
| 3 | Quality Journalism | AP, Reuters, NYT, WaPo, NPR, PBS |
| 4 | Advocacy/Partisan | Think tanks, advocacy orgs, partisan media |
| 5 | Social Media/Informal | Tweets, blogs, podcasts |

## Step 6: Version Bump

After all verification records are written, **always** run:

```sql
UPDATE metadata SET value = value + 1 WHERE key = 'version';
```

## Output Summary

When finished, provide:

1. **Verification results table:**

| Evidence ID | Proposal ID | URL (truncated) | Tier | Verdict | Notes |
|-------------|-------------|-----------------|------|---------|-------|
| 42 | CH01-005 | whitehouse.gov/... | 1 | VERIFIED | EO confirmed |
| 87 | CH01-012 | nytimes.com/... | 3 | NOT FOUND | 404 |

2. **Summary statistics:**
   - Total evidence checked: __
   - VERIFIED: __
   - PARTIAL: __
   - REDIRECT: __
   - PAYWALL: __
   - NOT FOUND: __
   - MISMATCH: __
   - HALLUCINATED: __

3. **Flagged proposals** (scores that lost tier support): list proposal IDs and current scores.
