---
name: pj25-refresh
description: Use when the user wants a full refresh of a chapter — new evidence research for ALL proposals regardless of current score, followed by a rescore. Accepts a chapter key like CH10, CH08a, etc.
---

# Full Chapter Refresh

Research new evidence for ALL proposals in chapter `$ARGUMENTS` (not just zeros), then re-score the entire chapter. This is a two-phase operation.

## Phase 1: Research New Evidence

### Step 1: Get evidence count baseline

Use `mcp__postgres__query` to record the current evidence count so we can report how many were added:

```sql
SELECT COUNT(*) as before_count FROM evidence WHERE proposal_id LIKE '$ARGUMENTS-%';
```

### Step 2: Dispatch a research agent

Use the Agent tool. The agent prompt must prescribe this exact tool sequence:

**Stage A — Query the database using `mcp__postgres__query`:**

Run these two queries to get all proposals and existing evidence URLs:

```sql
SELECT p.id, p.short_name, p.full_text, s.score as current_score FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '$ARGUMENTS' ORDER BY p.id;
```

```sql
SELECT e.proposal_id, e.url FROM evidence e WHERE e.proposal_id LIKE '$ARGUMENTS-%' ORDER BY e.proposal_id;
```

**Stage B — Research each proposal using `WebSearch`:**

- For EVERY proposal, use `WebSearch` to find NEW evidence not already in the database
- Search Tier 1 first (site:gov, site:federalregister.gov, site:congress.gov, site:whitehouse.gov), then Tier 2, then Tier 3
- Focus on developments since January 2025
- Do NOT include evidence URLs already in the database
- Only include proposals where NEW evidence was found
- For large chapters (40+ proposals), search in batches of ~20, accumulating all results in memory

**Stage C — Write results using the `Write` tool (exactly one call):**

After all research is complete, use the `Write` tool to write the complete JSON array to this exact path:

`/var/www/html/PJ2025SC/inbox/evidence/$ARGUMENTS-refresh-evidence.json`

JSON format:

```json
[
  {
    "proposal_id": "CH##-001",
    "evidence": [
      {
        "url": "https://...",
        "tier": 1,
        "tier_label": "Official Government",
        "date": "2025-09",
        "summary": "What this source shows...",
        "direction": "+advancing",
        "author_org_flag": false
      }
    ]
  }
]
```

Tier labels: 1="Official Government", 2="Nonpartisan Institutional", 3="Quality Journalism", 4="Advocacy/Partisan", 5="Social Media/Informal"

### Step 3: Wait for evidence processing

The inbox watcher will automatically insert the evidence. Confirm the file was processed:

```
ls /var/www/html/PJ2025SC/inbox/processed/ | grep $ARGUMENTS-refresh-evidence
```

If the file hasn't been processed after a few seconds, check for errors: `pm2 logs pj2025sc --lines 20 --nostream`

## Phase 2: Re-Score

### Step 4: Dispatch a scoring agent

Use the Agent tool. The agent prompt must prescribe this exact tool sequence:

**Stage A — Query the database using `mcp__postgres__query`:**

Run these two queries to get all proposals with scores and all evidence with verdicts:

```sql
SELECT p.id, p.short_name, p.full_text, s.score as current_score, s.confidence, s.evidence_summary FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '$ARGUMENTS' ORDER BY p.id;
```

```sql
SELECT e.proposal_id, e.url, e.tier, e.tier_label, e.summary, e.direction, v.verdict FROM evidence e LEFT JOIN verification v ON v.evidence_id = e.id WHERE e.proposal_id LIKE '$ARGUMENTS-%' ORDER BY e.proposal_id, e.tier;
```

**Stage B — Evaluate each proposal against the scoring rubric:**

- +2: Requires Tier 1 source (VERIFIED/PARTIAL/PAYWALL) showing enacted action (signed EO, finalized rule, completed action)
- +1: Requires Tier 1 or Tier 2 source showing concrete steps (proposed rule, budget request, memo)
- 0: No qualifying evidence
- -1: Requires Tier 1 or Tier 2 evidence of contradictory action
- -2: Requires Tier 1 source showing explicit rejection
- Discount evidence with verdict HALLUCINATED or MISMATCH
- Treat NOT CHECKED evidence cautiously — weight it less than VERIFIED
- Only include proposals where the score CHANGES

**Stage C — Write results using the `Write` tool (exactly one call):**

Use the `Write` tool to write the complete JSON array to this exact path:

`/var/www/html/PJ2025SC/inbox/scores/$ARGUMENTS-refresh-scores.json`

JSON format:

```json
[
  {
    "proposal_id": "CH##-001",
    "new_score": 1,
    "confidence": "Medium",
    "evidence_summary": "Summary of all evidence...",
    "notes": "Full refresh YYYY-MM-DD"
  }
]
```

If no scores change, write an empty array `[]`.

After writing, the agent should report: total proposals reviewed, how many changed, and a table of changes (proposal_id, old score, new score, reason).

### Step 5: Wait for score processing

Confirm the scores file was processed:

```
ls /var/www/html/PJ2025SC/inbox/processed/ | grep $ARGUMENTS-refresh-scores
```

If not processed, check: `pm2 logs pj2025sc --lines 20 --nostream`

### Step 6: Update refresh date and report

Use the `mcp__postgres-rw__query` tool to update the chapter's last refresh date and bump version:

```sql
UPDATE chapters SET last_refreshed = CURRENT_DATE WHERE key = '$ARGUMENTS';
```

```sql
UPDATE metadata SET value = value + 1 WHERE key = 'version';
```

Then get final stats and the evidence count delta via `mcp__postgres__query`:

```sql
SELECT ROUND(AVG(score)::numeric, 2) as mean, COUNT(*) FILTER (WHERE score >= 1) as advancing, COUNT(*) FILTER (WHERE score = 0) as zeros, COUNT(*) as total FROM scores s JOIN proposals p ON p.id = s.proposal_id WHERE p.chapter_key = '$ARGUMENTS' AND score IS NOT NULL;
```

```sql
SELECT COUNT(*) as after_count FROM evidence WHERE proposal_id LIKE '$ARGUMENTS-%';
```

Report: total proposals, new evidence entries added (after_count minus before_count from Step 1), score changes (table from scoring agent), updated chapter mean.
