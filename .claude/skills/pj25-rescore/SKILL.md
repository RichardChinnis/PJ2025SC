---
name: pj25-rescore
description: Use when the user wants to re-evaluate all scores in a chapter based on existing evidence. Accepts a chapter key like CH10, CH08a, etc.
---

# Re-Score Chapter

Re-evaluate all scores in chapter `$ARGUMENTS` based on current evidence and verification status. Does NOT search for new evidence.

## Step 1: Dispatch a scoring agent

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
- +1: Requires Tier 1 or Tier 2 verified source showing concrete steps (proposed rule, budget request, memo)
- 0: No qualifying evidence
- -1: Requires Tier 1 or Tier 2 evidence of contradictory action
- -2: Requires Tier 1 source showing explicit rejection
- Discount evidence with verdict HALLUCINATED or MISMATCH
- Treat NOT CHECKED evidence cautiously — weight it less than VERIFIED
- Only include proposals where the score CHANGES

**Stage C — Write results using the `Write` tool (exactly one call):**

Use the `Write` tool to write the complete JSON array to this exact path:

`/var/www/html/PJ2025SC/inbox/scores/$ARGUMENTS-rescore.json`

JSON format:

```json
[
  {
    "proposal_id": "CH##-001",
    "new_score": 2,
    "confidence": "High",
    "evidence_summary": "Updated summary...",
    "notes": "Re-scored YYYY-MM-DD: reason for change"
  }
]
```

No `evidence` array needed — this only updates scores, not evidence.

If no scores change, write an empty array `[]`.

## Step 2: Confirm and report

Confirm the scores file was processed:

```
ls /var/www/html/PJ2025SC/inbox/processed/ | grep $ARGUMENTS-rescore
```

If not processed, check: `pm2 logs pj2025sc --lines 20 --nostream`

Report: how many proposals reviewed, how many scores changed, table of changes (proposal_id, old score, new score, reason).
