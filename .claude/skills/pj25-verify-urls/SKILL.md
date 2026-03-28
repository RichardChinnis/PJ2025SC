---
name: pj25-verify-urls
description: Use when the user wants to re-verify evidence URLs for a chapter. Accepts a chapter key like CH10, CH08a, etc.
---

# Verify Evidence URLs

Re-verify all evidence URLs in chapter `$ARGUMENTS` and write results to the inbox for automatic database processing.

## Step 1: Dispatch a verification agent

Use the Agent tool. The agent prompt must prescribe this exact tool sequence:

**Stage A — Query the database using `mcp__postgres__query`:**

Run this query to get evidence needing verification:

```sql
SELECT e.id, e.proposal_id, e.url, e.tier, e.tier_label, e.summary, e.direction FROM evidence e LEFT JOIN verification v ON v.evidence_id = e.id WHERE e.proposal_id LIKE '$ARGUMENTS-%' AND (v.evidence_id IS NULL OR v.checked_date < CURRENT_DATE - INTERVAL '30 days') ORDER BY e.proposal_id, e.tier;
```

If no rows returned, report that all evidence in this chapter is recently verified and stop (do not write a file).

**Stage B — Verify each URL using `WebFetch`:**

- For each URL, use `WebFetch` to check if it resolves and if content matches the summary
- Assign a verdict: VERIFIED, PARTIAL, REDIRECT, PAYWALL, NOT FOUND, MISMATCH, HALLUCINATED
- If the tier classification is wrong, include a correction
- Include ALL evidence entries in the output, even if VERIFIED

**Stage C — Write results using the `Write` tool (exactly one call):**

After all verification is complete, use the `Write` tool to write the complete JSON array to this exact path:

`/var/www/html/PJ2025SC/inbox/verification/$ARGUMENTS-verify-urls.json`

JSON format:

```json
[
  {
    "evidence_id": 123,
    "verdict": "VERIFIED",
    "notes": "Content matches summary",
    "tier_correction": null,
    "tier_correction_label": null
  }
]
```

After writing, the agent should report: total URLs checked, verdict breakdown, and any tier corrections.

## Step 2: Wait for processing

Confirm the file was processed:

```
ls /var/www/html/PJ2025SC/inbox/processed/ | grep $ARGUMENTS-verify-urls
```

If not processed, check: `pm2 logs pj2025sc --lines 20 --nostream`

## Step 3: Flag scores at risk

Use `mcp__postgres__query` to check for +2 scores that lost Tier 1 support:

```sql
SELECT s.proposal_id, s.score FROM scores s JOIN proposals p ON p.id = s.proposal_id WHERE p.chapter_key = '$ARGUMENTS' AND s.score = 2 AND NOT EXISTS (SELECT 1 FROM evidence e JOIN verification v ON v.evidence_id = e.id WHERE e.proposal_id = s.proposal_id AND e.tier = 1 AND v.verdict IN ('VERIFIED', 'PARTIAL', 'REDIRECT', 'PAYWALL'));
```

Report: total URLs checked, verdict breakdown, tier corrections, and any scores flagged for review.
