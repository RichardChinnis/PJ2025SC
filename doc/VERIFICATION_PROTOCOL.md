# Evidence Verification Protocol

## Purpose

After all chapters are scored, verify that cited evidence URLs are real, accessible, and accurately characterized. Adjust scores only where surviving evidence no longer meets minimum tier requirements. Remediate any gaps where scores lack properly cited evidence.

## Core Evidence Rule

**Every non-zero score must be supported by at least one verified URL.**

- A proposal scored +1, +2, −1, or −2 with **zero URLs** in the evidence log is treated the same as a proposal whose URLs were all hallucinated — it must be remediated or downgraded.
- A proposal scored 0 (No Observable Action) with no URL requires no remediation — the absence of evidence IS the evidence.
- "Evidence" without a source citation is not evidence. It is an unverified assertion.

## Scope

- All URLs in all `CH##_EVIDENCE_LOG.md` files across 30 chapters
- All non-zero-scored proposals that lack URLs (flagged for remediation)
- Estimated volume: 1,500–2,500 URLs total

## Execution Sequence

The verification agent performs steps in this exact order:

### Step 0 — Pre-Flight: Identify URL-Less Non-Zero Scores (DO THIS FIRST)

Before checking any URLs, scan the scored proposals file and cross-reference against the evidence log:

1. List every proposal scored +1, +2, −1, or −2
2. For each, check whether the evidence log contains at least one URL for that proposal
3. Flag any non-zero proposal with ZERO URLs as **"URL-LESS — REQUIRES REMEDIATION"**
4. Include these in Section 3 of the verification report as automatic remediation targets

This step catches the most dangerous gap: scores based on unsourced assertions. It runs before URL fetching because no amount of URL verification can fix a score that has no URLs to verify.

### Step 1 — URL Verification (Priority Order)

Verify URLs in this order (highest-stakes first):

1. **Tier 1 sources supporting +2 or −2 scores** — These are the proposals where the scorecard says "fully implemented" or "fully reversed" based on official government records. A hallucinated URL here is the most damaging error.
2. **Tier 1–2 sources supporting +1 or −1 scores** — Important but less critical since partial advancement/recession is a softer claim.
3. **All remaining URLs** — Tier 3–5 sources and supporting citations. Spot-check at minimum; full verification if time permits.

## Verification Agent Architecture

**One combined verify+remediate agent per chapter.** Each agent receives only:
- `CH##_EVIDENCE_LOG.md` — the URLs to verify
- `CH##_SCORED_PROPOSALS.md` — the scores to cross-reference
- This protocol file — for procedures and output format

No other project context is needed. The agent performs two passes: verify first, remediate second.

### CRITICAL: Write Incrementally, Not at the End

**Do NOT accumulate all results in context and write files at the end.** Large chapters (40+ proposals) will overflow context and increase hallucination risk. Instead:

1. **Write the verification report as soon as Pass 1 completes** — before starting remediation. This preserves the audit record even if the agent fails during Pass 2.
2. **During remediation, update files as each fix is made** — edit the evidence log and scored proposals file after each individual remediation action, not in a batch at the end.
3. **Append to the remediation log incrementally** — write each change to `CH##_REMEDIATION_LOG.md` as it happens.

This ensures that progress is saved to disk continuously. If the agent hits a token limit or fails mid-run, completed work is preserved and a recovery agent can pick up from where it left off.

### Large Chapter Strategy (40+ proposals)

For chapters with 40+ proposals, the verification agent should consider splitting its work:
- Verify and remediate proposals in groups of ~20
- Write intermediate results to disk after each group
- This keeps the working context manageable and reduces hallucination risk

### Split Chapter Strategy (CH08, CH23, CH26, CH27)

Split chapters have two team assignments (a and b) sharing one folder. Each split has its own set of deliverables with distinct prefixes (e.g., `CH08a_` and `CH08b_`).

- **Run one verification agent per split**, not per folder. CH08a and CH08b are separate verification runs.
- Each agent reads only its own files: `CH##a_EVIDENCE_LOG.md` + `CH##a_SCORED_PROPOSALS.md` (or `CH##b_`)
- Each agent writes its own outputs: `CH##a_VERIFICATION_REPORT.md`, `CH##a_REMEDIATION_LOG.md` (or `CH##b_`)
- The agent must NOT read or modify the other split's files
- Proposal IDs use the split prefix (CH08a-001, CH08b-001) — do not confuse across splits

### Per-URL Checks

For each URL in the evidence log:

| Check | Method | Pass Criteria |
|---|---|---|
| 1. URL resolves | WebFetch the URL | HTTP 200 or 301/302 redirect to valid page |
| 2. Content matches summary | Compare fetched content against the evidence summary text | Key facts in the summary are present in the fetched content |
| 3. Tier classification correct | Check the actual source domain against tier definitions | Government domain (.gov) = Tier 1; CRS/GAO/IG = Tier 2; AP/Reuters/major papers = Tier 3; Think tanks = Tier 4; Social media = Tier 5 |
| 4. Direction correct | Check whether the content actually supports the assigned direction (advancing/receding/neutral) | Content describes action consistent with the stated direction |

### Per-URL Verdict

Each URL receives one of:
- **VERIFIED** — URL resolves, content matches, tier correct, direction correct
- **PARTIAL** — URL resolves but content partially matches (e.g., summary overstates what the source says)
- **REDIRECT** — URL redirects to a different page; content may or may not match at new location
- **PAYWALL** — URL resolves but content is behind a paywall; cannot verify
- **NOT FOUND** — URL returns 404 or does not resolve
- **MISMATCH** — URL resolves but content does not match the evidence summary
- **HALLUCINATED** — URL does not exist at all (domain is real but specific page/article is fabricated)

## Score Impact Assessment

After all URLs in a chapter are verified, assess score impact:

### Scores That Stand (no action needed)
- A score whose minimum tier requirement is still met by surviving verified sources
- Example: +2 score with 5 Tier 1 sources; 1 is hallucinated, 4 are verified → score stands, remove bad citation

### Scores That Need Adjustment
- A +2 or −2 score with **zero verified Tier 1 sources remaining** → must downgrade
- A +1 or −1 score with **zero verified Tier 1 or Tier 2 sources remaining** → must downgrade
- A score where the verified evidence actually supports a **different direction** than originally scored

### Adjustment Rules
- If a +2 loses all Tier 1 but has verified Tier 2 evidence → downgrade to +1
- If a +2 loses all Tier 1 and Tier 2 → downgrade to 0
- If a +1 loses all Tier 1–2 but has verified Tier 3 → downgrade to 0
- If direction was wrong (evidence actually shows receding, not advancing) → rescore from scratch
- Document all adjustments in the verification report with rationale

## Output Per Chapter

Each verification agent produces:

### `CH##_VERIFICATION_REPORT.md`

**Section 1: URL Verification Results**

| Proposal ID | URL | Tier | Verdict | Notes |
|---|---|---|---|---|
| CH##-001 | [url] | 1 | VERIFIED | Content matches |
| CH##-001 | [url] | 3 | NOT FOUND | 404 error |
| CH##-002 | [url] | 1 | HALLUCINATED | Domain exists but article does not |

**Section 2: Verification Summary**

| Metric | Count |
|---|---|
| Total URLs checked | |
| VERIFIED | |
| PARTIAL | |
| REDIRECT | |
| PAYWALL | |
| NOT FOUND | |
| MISMATCH | |
| HALLUCINATED | |

**Section 3: Score Impact Assessment**

| Proposal ID | Original Score | Verified Tier 1 Sources | Verified Tier 2 Sources | Score Holds? | Recommended Action |
|---|---|---|---|---|---|
| CH##-001 | +2 | 3 of 4 | 1 of 1 | YES | Remove bad URL from evidence log |
| CH##-005 | +2 | 0 of 2 | 1 of 1 | NO | Downgrade to +1 |

**Section 4: Adjusted Scores (if any)**

| Proposal ID | Original Score | Adjusted Score | Reason |
|---|---|---|---|
| CH##-005 | +2 | +1 | Both Tier 1 sources hallucinated; Tier 2 CRS report verified |

## Phase 2: Remediation

After the verification report is written, a **remediation agent** runs to fix the issues found. The remediation agent receives the verification report and the original evidence/scored files.

### Remediation Tasks

**Task 1 — Fix URL-less non-zero scores:**
For every proposal scored +1, +2, −1, or −2 that has zero URLs in the evidence log:
- Use WebSearch to find a proper source (prioritize Tier 1 .gov sources)
- If a valid source is found: add it to the evidence log with proper tier, date, summary, and direction
- If no valid source can be found: downgrade the score (apply the adjustment rules above)

**Task 2 — Fix scores that lost tier support:**
For every proposal flagged in the verification report as needing a score adjustment:
- Use WebSearch to find a replacement Tier 1 source (for +2/−2 scores) or Tier 1-2 source (for +1/−1 scores)
- If a valid source is found: add it to the evidence log, score holds
- If no valid source can be found: downgrade per the adjustment rules

**Task 3 — Fix tier misclassifications:**
For every URL flagged with an incorrect tier:
- Correct the tier in the evidence log
- Re-evaluate whether the proposal still meets its minimum tier requirement after correction

**Task 4 — Remove bad URLs:**
- Remove any HALLUCINATED or MISMATCH URLs from the evidence log
- Remove any NOT FOUND URLs that cannot be recovered via web.archive.org

### Remediation Output

The remediation agent updates the following files IN PLACE:
- `CH##_EVIDENCE_LOG.md` — URLs added, removed, or tier-corrected
- `CH##_SCORED_PROPOSALS.md` — scores adjusted where necessary

And writes:
- `CH##_REMEDIATION_LOG.md` — a record of every change made, with before/after and rationale

### Combined Verification + Remediation

To save tokens, both steps can be performed by a single agent in sequence:
1. First pass: verify all URLs, write verification report
2. Second pass: remediate all issues found, update files, write remediation log

The verification report captures the state BEFORE remediation. The remediation log captures what was changed. Both are preserved for audit purposes.

---

## Handling Edge Cases

- **Government site restructured:** If whitehouse.gov or agency sites have been reorganized and URLs redirect, follow the redirect. If content is at the new location, mark REDIRECT + VERIFIED.
- **Archived content:** If a URL is dead but the content exists on web.archive.org, mark REDIRECT and cite the archive URL.
- **Paywalled sources:** Mark PAYWALL. If the headline/snippet visible without login confirms the evidence summary, mark PAYWALL + PARTIAL.
- **PDFs:** Some Federal Register and congressional sources are PDFs. WebFetch may not render them fully. If the URL resolves to a PDF and the title/metadata match, mark PARTIAL.
- **Rate limiting:** Government sites may rate-limit rapid fetching. Build in delays between fetches if needed.

## When to Run

After all 30 chapters (34 team assignments) have completed scoring. Before publishing or assembling the master scorecard.

## Estimated Effort

- ~30 verification agents (one per chapter)
- ~50–100 URLs per chapter (varies by chapter size)
- Primary bottleneck: WebFetch latency, not agent reasoning
- Can run all 30 in parallel since they're fully independent
