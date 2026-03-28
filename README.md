# Project 2025 Implementation Scorecard

An evidence-based tracking system that scores the implementation status of **1,528 policy proposals** from [Project 2025: Mandate for Leadership](https://www.project2025.org/) across 30 chapters and 5 policy sections.

Every proposal is scored on a **-2 to +2 scale**, backed by **4,496 sourced evidence entries** drawn from government documents, nonpartisan institutions, and quality journalism. Evidence is tiered, verified, and continuously updated through AI-assisted research workflows.

![Dashboard Screenshot](assets/Screenshot.png)

## Current Snapshot (March 28, 2026)

| Metric | Value |
|--------|-------|
| Overall Score | **+1.01 / 2.00** |
| Proposals Advancing | **69.4%** |
| Fully Implemented (+2) | 551 |
| Concrete Steps (+1) | 508 |
| No Action (0) | 413 |
| Contradictory Action (-1) | 33 |
| Explicitly Blocked (-2) | 20 |
| Evidence Entries | 4,496 |
| Chapters | 30 (across 34 keys) |

## Scoring Rubric

| Score | Meaning | Evidence Required |
|-------|---------|-------------------|
| **+2** | Fully implemented | Tier 1 source showing enacted action (signed EO, finalized rule, completed action) |
| **+1** | Concrete steps taken | Tier 1 or 2 source showing proposed rule, budget request, executive memo |
| **0** | No qualifying evidence | — |
| **-1** | Contradictory action | Tier 1 or 2 evidence of action opposing the proposal |
| **-2** | Explicitly blocked | Tier 1 source showing formal rejection or legislative block |

### Evidence Tiers

1. **Official Government** — Federal Register, Congress.gov, WhiteHouse.gov, agency sites
2. **Nonpartisan Institutional** — CRS, GAO, CBO reports
3. **Quality Journalism** — AP, Reuters, major newspapers
4. **Advocacy/Partisan** — Think tanks, advocacy organizations
5. **Social Media/Informal** — Social media, blogs, informal sources

## Features

- **Master-detail dashboard** — Left panel shows all 5 sections with per-chapter score bars; right panel loads full chapter detail with expandable proposal evidence
- **Live updates via SSE** — Server-Sent Events push score changes to all connected browsers in real time. No polling, no page refresh.
- **Inbox pipeline** — Drop JSON files into `inbox/evidence/`, `inbox/scores/`, or `inbox/verification/` and the watcher automatically validates, inserts, bumps the version, and pushes updates to connected clients
- **AI agent workflows** — Claude Code skills automate evidence research, scoring, URL verification, and full chapter refreshes (see [`.claude/skills/`](.claude/skills/))

## Quick Start

### Prerequisites

- Node.js 18+
- PostgreSQL 12+

### Setup

```bash
# Clone and install
git clone https://github.com/RichardChinnis/PJ2025SC.git
cd PJ2025SC
npm install

# Create database and load data
createdb pj2025sc
psql -d pj2025sc -f data/pj2025sc.sql

# Configure environment
cp .env.example .env
# Edit .env with your database connection string and port

# Start
npm start
```

The app starts at `http://localhost:3000` (or whatever port you set in `.env`).

### Apache Reverse Proxy (optional)

If serving behind Apache at a subpath like `/pj2025sc`:

```bash
# Set BASE_PATH in .env
echo 'BASE_PATH=/pj2025sc' >> .env

# Add proxy config (requires sudo)
sudo bash setup-apache.sh
sudo bash setup-apache-sse.sh
```

## Architecture

```
Server-side rendered (Express + Nunjucks) — no SPA framework

Agent research → JSON in inbox/ → watcher.js validates & inserts
  → bumps version → SSE pushes to browsers → DOM updates in place
```

### Key Files

| File | Role |
|------|------|
| `server.js` | Express app, routes, SSE endpoint, cache management |
| `queries.js` | PostgreSQL query layer |
| `watcher.js` | Inbox file monitor, JSON validation, DB writes |
| `events.js` | Shared EventEmitter (watcher → SSE bridge) |
| `schema.sql` | Database schema (7 tables) |
| `data/pj2025sc.sql` | Full database dump with all scores and evidence |

### Database Dump

The included database dump (`data/pj2025sc.sql`) is current as of March 28, 2026 and represents the bulk of this project's value. Hundreds of thousands of Claude Opus 4.6 tokens were spent researching, scoring, and verifying evidence across all 1,528 proposals — sourcing government documents, cross-referencing nonpartisan reports, and validating URLs. The dump is provided so that anyone cloning this repo gets the full benefit of that work without needing to repeat it.

Compatible with PostgreSQL 12+. Restore with `psql -d pj2025sc -f data/pj2025sc.sql`.

### Database Schema

```
chapters → authors (1:1)
chapters → proposals (1:many)
proposals → scores (1:1)
proposals → evidence (1:many)
evidence → verification (1:1)
metadata (version counter for cache invalidation)
```

## AI Agent Skills

The `.claude/skills/` directory contains four [Claude Code](https://claude.ai/code) skills that automate scorecard maintenance. All skills take a **chapter key** as their argument — e.g., `CH01`, `CH08a`, `CH26b`.

| Skill | What it does |
|-------|-------------|
| `pj25-refresh` | Full chapter refresh — researches new evidence for all proposals, then re-scores |
| `pj25-research-zeros` | Finds evidence for proposals currently scored 0 |
| `pj25-rescore` | Re-evaluates all scores using existing evidence |
| `pj25-verify-urls` | Checks evidence URLs and assigns verification verdicts |

### Usage

In Claude Code, invoke a skill with its name and a chapter key:

```
/pj25-refresh CH14
/pj25-research-zeros CH18
/pj25-rescore CH04
/pj25-verify-urls CH11
```

Split chapters use a letter suffix: `CH08a` (U.S. Agency for Global Media), `CH08b` (Corporation for Public Broadcasting), `CH23a`/`CH23b`, `CH26a`/`CH26b`, `CH27a`/`CH27b`.

Each skill dispatches a subagent with a prescribed three-stage workflow: query the database, perform research or evaluation, write results to the inbox. The watcher handles the rest.

## Methodology

Full documentation of the scoring methodology, evidence protocols, and agent workflows is in the [`doc/`](doc/) directory:

- [**SCORECARD_SPEC.md**](doc/SCORECARD_SPEC.md) — Scoring rubric and evidence tier definitions
- [**VERIFICATION_PROTOCOL.md**](doc/VERIFICATION_PROTOCOL.md) — URL verification and verdict assignment
- [**Project_2025_Scorecard_Workflow_Guide.md**](doc/Project_2025_Scorecard_Workflow_Guide.md) — End-to-end workflow from PDF extraction to scored proposals
- [**TEMPLATE_CHAPTER_INSTRUCTIONS.md**](doc/TEMPLATE_CHAPTER_INSTRUCTIONS.md) — Template for per-chapter agent instructions

## Testing

```bash
npm test
```

Tests require a live PostgreSQL connection with populated data. The test suite validates query functions, HTTP endpoints, and the SSE stream.

## License

**Code:** [MIT License](LICENSE)

**Data** (`data/pj2025sc.sql`): [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/). You are free to use, share, and adapt the scored proposal data for any purpose, provided you give appropriate credit.
