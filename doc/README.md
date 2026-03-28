# Source Documents

This folder contains the source materials used to build the Project 2025 Implementation Scorecard.

## PDF

- **2025_MandateForLeadership_FULL.pdf** — The complete Heritage Foundation "Mandate for Leadership 2025" document (920 pages).

## Chapter Folders (CH01–CH30)

Each folder contains two files:

- **CHAPTER_XX_SOURCE.txt** — The chapter text extracted from the PDF. This is what the scoring agents read to identify policy proposals.
- **INSTRUCTIONS_CHXX.md** — The prompt given to each agent, including the scoring rubric, evidence hierarchy, and output format requirements.

These folders originally contained agent-generated output (evidence logs, scored proposals, verification reports, etc.), but that data now lives in the PostgreSQL database and has been removed to avoid duplication.

## Methodology and Workflow

- **SCORECARD_SPEC.md** — The scoring rubric, evidence tier hierarchy, and output format that define how proposals are evaluated.
- **TEMPLATE_CHAPTER_INSTRUCTIONS.md** — The template used to generate each chapter's `INSTRUCTIONS_CHXX.md` file.
- **VERIFICATION_PROTOCOL.md** — The protocol for verifying evidence URLs and flagging scores that lose tier support.
- **Project_2025_Scorecard_Workflow_Guide.md** — End-to-end description of the original agent workflow: extraction, research, scoring, verification, and assembly.
- **extract_chapters.sh** — Shell script that splits the full PDF into per-chapter text files using `pdftotext` and page ranges.
