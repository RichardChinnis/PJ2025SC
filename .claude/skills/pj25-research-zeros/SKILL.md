---
name: pj25-research-zeros
description: Use when the user wants to research zero-scored proposals in a chapter. Accepts a chapter key like CH10, CH08a, etc.
---

# Research Zero-Scored Proposals

Research all proposals scored 0 in chapter `$ARGUMENTS` and write findings to the inbox for automatic database processing.

## Step 1: Get zero-scored proposals

Use `mcp__postgres__query`:

```sql
SELECT p.id, p.short_name, p.full_text FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '$ARGUMENTS' AND s.score = 0 ORDER BY p.id;
```

If no rows returned, tell the user there are no zero-scored proposals in this chapter and stop.

## Step 2: Dispatch a research agent

Use the Agent tool. The agent prompt must prescribe this exact tool sequence:

**Stage A — Query the database using `mcp__postgres__query`:**

Run these two queries to get zero-scored proposals and any existing evidence URLs:

```sql
SELECT p.id, p.short_name, p.full_text FROM proposals p JOIN scores s ON s.proposal_id = p.id WHERE p.chapter_key = '$ARGUMENTS' AND s.score = 0 ORDER BY p.id;
```

```sql
SELECT e.proposal_id, e.url FROM evidence e WHERE e.proposal_id LIKE '$ARGUMENTS-%' ORDER BY e.proposal_id;
```

**Stage B — Research each proposal using `WebSearch`:**

- For each proposal, use `WebSearch` to find evidence of implementation or reversal since January 2025
- Search Tier 1 first (site:gov, site:federalregister.gov, site:congress.gov, site:whitehouse.gov), then Tier 2 (CRS, GAO, CBO), then Tier 3 (AP, Reuters, major newspapers)
- Do NOT include evidence URLs already in the database
- Apply the scoring rubric: +2 requires Tier 1 enacted action, +1 requires Tier 1/2 concrete steps, -1 requires Tier 1/2 contradictory action, -2 requires Tier 1 explicit rejection
- Only include proposals where evidence warrants a score change. Do NOT include proposals that should stay at 0.

**Stage C — Write results using the `Write` tool (exactly one call):**

After all research is complete, use the `Write` tool to write the complete JSON array to this exact path:

`/var/www/html/PJ2025SC/inbox/scores/$ARGUMENTS-research-zeros.json`

JSON format:

```json
[
  {
    "proposal_id": "CH##-001",
    "new_score": 1,
    "confidence": "Medium",
    "evidence_summary": "Brief summary of all evidence...",
    "notes": "Researched YYYY-MM-DD",
    "evidence": [
      {
        "url": "https://...",
        "tier": 1,
        "tier_label": "Official Government",
        "date": "2025-06",
        "summary": "What this source shows...",
        "direction": "+advancing",
        "author_org_flag": false
      }
    ]
  }
]
```

Tier labels: 1="Official Government", 2="Nonpartisan Institutional", 3="Quality Journalism", 4="Advocacy/Partisan", 5="Social Media/Informal"

If no proposals warrant a score change, write an empty array `[]`.

## Step 3: Confirm processing

The inbox watcher will automatically pick up the JSON file, validate it, write the evidence and score updates to the database, bump the version counter, and move the file to `inbox/processed/`.

Check that the file was processed:

```
ls /var/www/html/PJ2025SC/inbox/processed/ | grep $ARGUMENTS-research-zeros
```

If not processed, check: `pm2 logs pj2025sc --lines 20 --nostream`

Then report to the user: how many proposals were researched, how many changed, and a table of changes (proposal_id, old score, new score, brief reason).
