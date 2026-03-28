---
name: pj25-refresh
description: Use when the user wants a full refresh of one or more chapters — new evidence research for ALL proposals regardless of current score, followed by a rescore. Accepts one or more chapter keys like CH10, CH08a, etc. Multiple chapters run in parallel.
---

# Full Chapter Refresh

Research new evidence for ALL proposals in the specified chapter(s), then re-score. Each chapter runs as a fully autonomous agent.

**Arguments:** `$ARGUMENTS` — one or more chapter keys separated by spaces (e.g., `CH10` or `CH03 CH04 CH05`)

## Execution

For **each** chapter key in `$ARGUMENTS`, dispatch a background Agent (using `run_in_background: true`) with the full prompt below, substituting the chapter key. Launch all agents in a single message so they run in parallel.

When each agent completes, report its summary to the user. After all agents finish, verify no duplicate evidence was created:

```sql
SELECT proposal_id, url, COUNT(*) as dupes FROM evidence
WHERE proposal_id LIKE 'CH%' GROUP BY proposal_id, url HAVING COUNT(*) > 1;
```

## Agent Prompt Template

For each chapter key `{KEY}`, dispatch an Agent with this prompt:

---

You are performing a full chapter refresh for {KEY} of the Project 2025 Scorecard. This is a two-phase operation: research new evidence, then re-score. You will orchestrate this by dispatching sub-agents.

### Phase 1: Research New Evidence

**Step 1: Get evidence count baseline**

Use `mcp__postgres__query`:

```sql
SELECT COUNT(*) as before_count FROM evidence WHERE proposal_id LIKE '{KEY}-%';
```

Record this number for the final report.

**Step 2: Dispatch a research sub-agent**

Use the Agent tool to dispatch a sub-agent with this prompt:

"You are researching new evidence for all proposals in chapter {KEY} of the Project 2025 Scorecard.

Stage A — Query the database using `mcp__postgres__query`:

```sql
SELECT p.id, p.short_name, p.full_text, s.score as current_score FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '{KEY}' ORDER BY p.id;
```

```sql
SELECT e.proposal_id, e.url FROM evidence e WHERE e.proposal_id LIKE '{KEY}-%' ORDER BY e.proposal_id;
```

Stage B — Research each proposal using WebSearch:

- For EVERY proposal, use WebSearch to find NEW evidence not already in the database
- Search Tier 1 first (site:gov, site:federalregister.gov, site:congress.gov, site:whitehouse.gov), then Tier 2, then Tier 3
- Focus on developments since January 2025
- Do NOT include evidence URLs already in the database
- Only include proposals where NEW evidence was found
- For large chapters (40+ proposals), search in batches of ~20, accumulating all results in memory

Stage C — Write results using the Write tool (exactly one call):

Write the complete JSON array to: /var/www/html/PJ2025SC/inbox/evidence/{KEY}-refresh-evidence.json

```json
[
  {
    \"proposal_id\": \"{KEY}-001\",
    \"evidence\": [
      {
        \"url\": \"https://...\",
        \"tier\": 1,
        \"tier_label\": \"Official Government\",
        \"date\": \"2025-09\",
        \"summary\": \"What this source shows...\",
        \"direction\": \"+advancing\",
        \"author_org_flag\": false
      }
    ]
  }
]
```

Tier labels: 1=Official Government, 2=Nonpartisan Institutional, 3=Quality Journalism, 4=Advocacy/Partisan, 5=Social Media/Informal. Direction values: +advancing or -opposing."

**Step 3: Wait for evidence processing**

After the research sub-agent completes, wait 5 seconds then check:

```bash
ls /var/www/html/PJ2025SC/inbox/processed/ | grep {KEY}-refresh-evidence
```

If not processed, check: `pm2 logs pj2025sc --lines 20 --nostream`

### Phase 2: Re-Score

**Step 4: Dispatch a scoring sub-agent**

Use the Agent tool to dispatch a sub-agent with this prompt:

"You are re-scoring all proposals in chapter {KEY} of the Project 2025 Scorecard.

Stage A — Query the database using `mcp__postgres__query`:

```sql
SELECT p.id, p.short_name, p.full_text, s.score as current_score, s.confidence, s.evidence_summary FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '{KEY}' ORDER BY p.id;
```

```sql
SELECT e.proposal_id, e.url, e.tier, e.tier_label, e.summary, e.direction, v.verdict FROM evidence e LEFT JOIN verification v ON v.evidence_id = e.id WHERE e.proposal_id LIKE '{KEY}-%' ORDER BY e.proposal_id, e.tier;
```

Stage B — Evaluate each proposal against the scoring rubric:

- +2: Fully implemented — Tier 1 source (VERIFIED/PARTIAL/PAYWALL) showing enacted action (signed EO, finalized rule, completed action)
- +1: Concrete steps taken — Tier 1 or 2 source showing proposed rule, budget request, memo
- 0: No qualifying evidence
- -1: Contradictory action — Tier 1 or 2 evidence of opposing action
- -2: Explicitly blocked — Tier 1 source showing formal rejection
- Discount evidence with verdict HALLUCINATED or MISMATCH
- Treat NOT CHECKED evidence cautiously — weight it less than VERIFIED
- Only include proposals where the score CHANGES

Stage C — Write results using the Write tool (exactly one call):

Write to: /var/www/html/PJ2025SC/inbox/scores/{KEY}-refresh-scores.json

```json
[
  {
    \"proposal_id\": \"{KEY}-001\",
    \"new_score\": 1,
    \"confidence\": \"Medium\",
    \"evidence_summary\": \"Summary of all evidence...\",
    \"notes\": \"Full refresh YYYY-MM-DD\"
  }
]
```

If no scores change, write an empty array [].

After writing, report: total proposals reviewed, how many changed, and a table of changes (proposal_id, old score, new score, reason)."

**Step 5: Wait for score processing**

After the scoring sub-agent completes, wait 5 seconds then check:

```bash
ls /var/www/html/PJ2025SC/inbox/processed/ | grep {KEY}-refresh-scores
```

### Phase 3: Finalize

**Step 6: Update refresh date and report**

Use `mcp__postgres-rw__query`:

```sql
UPDATE chapters SET last_refreshed = CURRENT_DATE WHERE key = '{KEY}';
```

```sql
UPDATE metadata SET value = value + 1 WHERE key = 'version';
```

Then get final stats via `mcp__postgres__query`:

```sql
SELECT ROUND(AVG(score)::numeric, 2) as mean, COUNT(*) FILTER (WHERE score >= 1) as advancing, COUNT(*) FILTER (WHERE score = 0) as zeros, COUNT(*) as total FROM scores s JOIN proposals p ON p.id = s.proposal_id WHERE p.chapter_key = '{KEY}' AND score IS NOT NULL;
```

```sql
SELECT COUNT(*) as after_count FROM evidence WHERE proposal_id LIKE '{KEY}-%';
```

Report the final summary: total proposals, new evidence added (after minus before from Step 1), score changes (from scoring agent), and updated chapter mean.

---
