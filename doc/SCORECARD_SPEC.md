# Project 2025 Implementation Scorecard — Product Specification

## Overview

A single self-contained HTML file (`scorecard.html`) that presents the results of the Project 2025 Scorecard evaluation. The file requires no server, no dependencies, and no internet connection to view — all data, styles, and interactivity are embedded.

## Audience

Anyone who wants to understand, at a glance, how much of *Mandate for Leadership 2025: The Conservative Promise* has been implemented by the current administration as of March 2026.

## Scoring Model

- **Each proposal carries equal weight.** No type-based or chapter-based weighting.
- **Score range:** −2.00 (fully reversed) to +2.00 (fully implemented)
- **N/A proposals** are excluded from all score calculations.
- **Chapter score:** Mean of all scoreable proposal scores in that chapter.
- **Section score:** Mean of all scoreable proposal scores across all chapters in that section (weighted by proposal count, not chapter count).
- **Overall score:** Mean of all scoreable proposal scores across the entire Mandate.
- **Percentage advancing:** Count of proposals scored +1 or +2, divided by total scoreable proposals.

## Color System

All scores map to a five-point color scale:

| Score | Color | Hex | Meaning |
|---|---|---|---|
| +2 | Dark Green | #2d8a4e | Fully Implemented |
| +1 | Light Green | #7bc67e | Partially Advancing |
| 0 | Gray | #b0b0b0 | No Observable Action |
| −1 | Light Red | #e07070 | Partially Receding |
| −2 | Dark Red | #c0392b | Fully Reversed / Blocked |
| N/A | Light Gray | #e0e0e0 | Not Scoreable |

For continuous scores (chapter averages, section averages, overall), interpolate between these anchors on the same gradient.

---

## Page Structure

The HTML file has two views:

### View 1: Dashboard (landing page, fits on one screen)

This is the "understood at a glance" page. No scrolling required for the core information.

#### Top Banner

```
PROJECT 2025 IMPLEMENTATION SCORECARD

    [ 1.12 / 2.00 ]          [ 75% ]
     Overall Score         Proposals Advancing

XXX proposals evaluated across 30 chapters
Based on the Mandate for Leadership 2025 by The Heritage Foundation
Evaluation date: March 2026
```

- The overall score is displayed large and centered, with the color of the number matching its position on the gradient.
- "Proposals Advancing" = percentage of scoreable proposals at +1 or +2.
- Below these two numbers, a single line of context (total proposals, chapter count, date).

#### Section Blocks (5 blocks, stacked vertically)

Each section is a compact card:

```
┌─────────────────────────────────────────────────────────────────┐
│ SECTION 1: TAKING THE REINS OF GOVERNMENT       1.35 / 2.00   │
│                                                                 │
│  CH01  White House Office         ████████████████░░░░░░  1.36  │
│  CH02  Executive Office of Pres.  ██████████████░░░░░░░░  1.20  │
│  CH03  Central Personnel          ████████████░░░░░░░░░░  1.09  │
│                                                                 │
│  +2: 44   +1: 39   0: 20   −1: 1   −2: 0   │ 104 proposals    │
└─────────────────────────────────────────────────────────────────┘
```

Each section card contains:
- **Section title and section score** (top line)
- **Chapter rows** — each shows: chapter number, short name (truncated if needed), a horizontal color bar representing the chapter's mean score, and the numeric score. The bar fills from left on the green-to-red gradient proportional to the score: −2.00 = full red, 0.00 = half gray, +2.00 = full green.
- **Score distribution summary** (bottom line) — count of proposals at each score level across the section, plus total proposal count.
- **Each chapter row is clickable** — clicking navigates to that chapter's detail view (View 2).

#### Dashboard Design Constraints

- All 5 section blocks must fit on a single 1920x1080 screen without scrolling.
- Font sizes and spacing should be calibrated for readability at this density.
- No expandable rows, no hover tooltips, no interactivity beyond click-to-navigate on the dashboard.
- Print-friendly: the dashboard should produce a clean one-page printout.

---

### View 2: Chapter Detail (one per chapter, scrollable)

Clicking a chapter row on the dashboard navigates to a chapter detail section. A "Back to Dashboard" link is always visible at the top.

#### Chapter Header

```
CHAPTER 5: DEPARTMENT OF HOMELAND SECURITY

Author: Ken Cuccinelli
Influence Vector: Advisory / Informal Influence
Organization: Center for Renewing America (Advisory Board)
Current Role: Senior Fellow at CRA (not in government)

Chapter Score: 1.13 / 2.00
Proposals: 40 total | 75% advancing
```

#### Author Selection Analysis

Between the chapter header and the score distribution, include a **2-4 sentence narrative paragraph** that synthesizes what the selection of this author tells the reader about the intent behind the chapter. This is NOT a biography. It is an analytical statement connecting the author's record to the direction and ambition of the proposals.

The paragraph should address:
1. What the author's record suggests about the desired direction for this area of government (expansion, contraction, restructuring, elimination, etc.)
2. Specific examples from the author's history that demonstrate this pattern (prior government actions, public statements, organizational advocacy, litigation)
3. Whether this record aligns with or diverges from what the proposals actually call for

**Tone:** Direct, factual, analytical. Not hagiographic, not hostile. State what the record shows.

**Example:**
> The record of Ken Cuccinelli on immigration enforcement suggests a dramatic expansion of DHS's deportation and border security apparatus. As Acting DHS Deputy Secretary, Cuccinelli implemented the public charge rule that was struck down by courts, expanded expedited removal, and publicly advocated for reducing legal immigration pathways. His chapter's proposals — reinstating Remain in Mexico, ending catch-and-release, increasing detention capacity, and militarizing the border — are a direct continuation of this record. The selection of Cuccinelli signals that the Mandate's DHS chapter is an operational blueprint from someone who attempted these policies once and is designing them to succeed the second time.

**Data source:** The assembly agent generates this paragraph from the Author Research Dossier (career timeline, influence vector, public statements, and claim annotations). Every factual claim in the paragraph must be traceable to a sourced entry in the dossier.

---

#### Score Distribution Bar

A horizontal stacked bar chart showing the count of proposals at each score level, using the color system:

```
[████████████████ +2: 15 ][████████████████ +1: 15 ][██████████ 0: 10 ]
```

Proportional widths. Each segment labeled with score level and count.

#### Proposal Table

A table of all proposals in the chapter, sorted by score (highest first, then by proposal ID within each score level):

| # | Score | Proposal Name | Type | Page |
|---|---|---|---|---|
| 001 | +2 | Reinstate Remain in Mexico policy | EO/Memo | 135 |
| 002 | +2 | End catch-and-release | EO/Memo | 136 |
| ... | ... | ... | ... | ... |
| 038 | 0 | Restructure CISA as non-regulatory entity | Org Restr. | 155 |

**Proposal Name** is a short label (5–10 words) — not the full paraphrased text. It should be scannable. The full proposal text appears in the expandable row.

**Score column** is color-coded with the score's color as a background fill or dot.

#### Expandable Evidence Rows

Each proposal row is expandable. Clicking it reveals:

```
▼ CH05-001: Reinstate Remain in Mexico policy                    +2

  PROPOSAL TEXT:
  The next administration should immediately reinstate the Migrant
  Protection Protocols (Remain in Mexico) program requiring asylum
  seekers to wait in Mexico during proceedings.

  Page: 135 | Type: Executive Order / Memo | Actor: President

  EVIDENCE:
  ┌──────────────────────────────────────────────────────────────┐
  │ ✓ TIER 1 — Federal Register                                 │
  │   Executive Order 14XXXX, Jan 21, 2025                       │
  │   "Reinstating MPP effective immediately"                    │
  │   URL: https://federalregister.gov/...                       │
  │   Direction: +advancing                                      │
  │   Verification: VERIFIED ✓                                   │
  ├──────────────────────────────────────────────────────────────┤
  │ ✓ TIER 1 — DHS.gov                                          │
  │   DHS Implementation Memo, Feb 3, 2025                       │
  │   "MPP operational at 12 ports of entry"                     │
  │   URL: https://dhs.gov/...                                   │
  │   Direction: +advancing                                      │
  │   Verification: VERIFIED ✓                                   │
  ├──────────────────────────────────────────────────────────────┤
  │ ✓ TIER 3 — Associated Press                                  │
  │   AP News, Mar 15, 2025                                      │
  │   "Remain in Mexico fully operational, 45K enrolled"         │
  │   URL: https://apnews.com/...                                │
  │   Direction: +advancing                                      │
  │   Verification: VERIFIED ✓                                   │
  └──────────────────────────────────────────────────────────────┘

  AUTHOR CONNECTION:
  Cuccinelli implemented the original MPP as Acting DHS Deputy
  Secretary. Current DHS leadership includes former Cuccinelli
  colleagues.
```

Each evidence entry shows:
- Verification badge (✓ VERIFIED, ⚠ PARTIAL, ✗ NOT FOUND, etc.) — from the verification step
- Tier and source type
- Date
- Evidence summary (one line)
- URL (clickable link)
- Direction
- Author-org flag (if the source is affiliated with the chapter author's organization, display a small flag: "⚑ Author-affiliated source")

Evidence entries are sorted by tier (Tier 1 first), then by date (most recent first).

---

## Data Requirements

To generate the scorecard, the assembly agent needs the following files from each chapter folder:

| File | Used For |
|---|---|
| `CH##_SCORED_PROPOSALS.md` (or `CH##_SCORED_CLAIMS.md` for early chapters) | Proposal names, scores, types, page numbers |
| `CH##_EVIDENCE_LOG.md` | Evidence entries for expandable rows |
| `CH##_VERIFICATION_REPORT.md` | Verification badges for each URL |
| `CH##_AUTHOR_DOSSIER.md` | Author info for chapter header |
| `CH##_SUMMARY_BRIEF.md` | Score distribution, top implemented/stalled, cross-chapter connections |

## Proposal Naming

Each proposal needs a **short name** (5–10 words) for the proposal table. This name does not currently exist in the deliverables — the scored proposal sheets have full paraphrased text. The assembly step must generate these short names from the full text. Rules:

- Lead with the action verb: "Reinstate...", "Eliminate...", "Defund...", "Restructure..."
- Include the target: "...Remain in Mexico", "...Gender Policy Council", "...EPA WOTUS rule"
- 5–10 words maximum
- Must be unique within the chapter

## Cross-Chapter Features (Nice to Have)

These are not required for v1 but would add value:

- **Author Network Map:** A visualization showing which authors are connected through shared organizations, especially Advisory Board orgs. Lines between chapters indicate shared personnel or organizational ties.
- **Implementation by Type:** A breakdown showing implementation rates by proposal type (EO/Memo, Rulemaking, Personnel, Budget, Legislative, etc.) across the entire Mandate. This would reveal the pattern that executive-authority proposals implement at ~90% while legislative proposals stall.
- **Timeline View:** A horizontal timeline from Jan 2025 to March 2026 showing when +2 scores were achieved (EO signing dates, rule finalization dates, etc.). This would visualize the "Day One" surge vs. ongoing implementation.
- **Author Influence Correlation:** A scatter plot of chapter scores vs. author influence vector category (Inside Government vs. Advisory vs. Outside Advocate). Tests the hypothesis that chapters written by authors now inside government show higher implementation.

## Technical Notes

- **Single file:** All CSS, JavaScript, and data are embedded in one HTML file. No external dependencies.
- **CSS Grid or Flexbox** for the dashboard layout. No frameworks needed.
- **Vanilla JavaScript** for expandable rows and click-to-navigate. No React/Vue/etc.
- **Print stylesheet:** A `@media print` rule that renders the dashboard as a clean one-page printout, hiding interactive elements.
- **Data embedding:** All proposal scores, evidence entries, and verification results are embedded as a JSON object in a `<script>` tag at the top of the file. The HTML is generated from this data by JavaScript on page load. This makes updates simple — regenerate the JSON block, paste it into the HTML shell.
- **Responsive:** The dashboard should work on desktop (primary target) and degrade gracefully on tablet/mobile.
- **Accessibility:** Color is not the only indicator of score — numeric scores are always visible alongside color coding. ARIA labels on interactive elements.

## Assembly Process

After all 30 chapters are scored and verified:

1. **Extract data** from all chapter deliverables into a single JSON structure
2. **Generate short proposal names** from full proposal text
3. **Calculate** chapter scores, section scores, and overall score
4. **Embed** the JSON into the HTML template
5. **Output** `scorecard.html` to the project root

This can be done by a single assembly agent that reads all chapter files and produces the final HTML.

---

## File Inventory at Completion

When the entire project is complete, the root folder will contain:

| File | Purpose |
|---|---|
| `scorecard.html` | **The final product** — open in any browser |
| `TEMPLATE_CHAPTER_INSTRUCTIONS.md` | The instruction template (archival) |
| `VERIFICATION_PROTOCOL.md` | The verification protocol (archival) |
| `SCORECARD_SPEC.md` | This specification (archival) |
| `Project_2025_Scorecard_Workflow_Guide.md` | The original workflow guide (archival) |
| `2025_MandateForLeadership_FULL.pdf` | The source document (reference) |
| `CH01_White_House_Office/` | Chapter 1 folder with all deliverables |
| `CH02_Executive_Office.../` | Chapter 2 folder |
| ... | ... |
| `CH30_Federal_Trade.../` | Chapter 30 folder |

Each chapter folder contains:
- `INSTRUCTIONS_CH##.md` — The team's instructions
- `CHAPTER_##_SOURCE.txt` — The raw chapter text
- `CH##_AUTHOR_DOSSIER.md` — Author research
- `CH##_PROPOSALS_EXTRACTED.md` — Extracted proposals
- `CH##_EVIDENCE_BATCH_#.md` — Evidence research (multiple batches)
- `CH##_EVIDENCE_LOG.md` — Merged evidence log
- `CH##_SCORED_PROPOSALS.md` — Scored proposals
- `CH##_SUMMARY_BRIEF.md` — Chapter summary
- `CH##_VERIFICATION_REPORT.md` — URL verification results (after verification step)
