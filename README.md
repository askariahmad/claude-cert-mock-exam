# Claude Certification Mock Exam (`CCAR-F` & `CCDV-F`)

A client-side practice and simulation workbench for **Anthropic's Claude Certified Architect – Foundations (`CCAR-F`)** and **Claude Certified Developer – Foundations (`CCDV-F`)** certifications, modeled on official Pearson VUE scoring and blueprint rules.

---

## Key Features

- **Two Certification Tracks**:
  - **`CCAR-F` (Architect)**: 60 items per official mock, 120-minute timer, 5 weighted domains (`D1`–`D5`), and 4-of-6 architectural scenario selection.
  - **`CCDV-F` (Developer)**: 53 items per official mock, 120-minute timer, 8 weighted domains (`D1`–`D8`), including **Select-TWO** multi-response items.
- **Official Scaled Scoring Engine (`100–1,000`, Cut Score `720`)**:
  - Criterion-referenced piecewise-linear scaled score anchored at `720 PASS`.
  - Pass/Fail determined strictly by total scaled score (domain percentages are diagnostic).
  - Strict **all-or-nothing** grading on multi-response (`Select TWO`) items with zero partial credit.
  - Zero penalty for unanswered items.
- **Bias-Free Shuffling & Dynamic Rationale Resolution**:
  - Deterministic Mulberry32 PRNG option shuffling eliminates fixed answer-letter bias.
  - Option references inside explanations (`{{OPT:<optionId>}}`) resolve dynamically to the live `A`–`E` order shown on screen.
- **Exam & Study Modes**:
  - **Proctored Mode**: Timed 120-minute simulation, flag-for-review, 5-column item navigator, and submission review dialog.
  - **Study Mode**: Immediate per-item answer checking with full distractor and architectural explanations.
  - **Keyboard Shortcuts**: `1`–`5` to select options, `F` to flag, `ArrowLeft` / `ArrowRight` to navigate.
- **Domain Skill Radar & Analytics**:
  - Interactive **Domain Skill Radar Chart** in both the **Readiness Snapshot** and **Analytics** page, color-coded by mastery band (`Strong >= 80%`, `Near Cut 72–79%`, `Needs Review < 72%`) with a dashed `72%` threshold ring.
  - Local persistence (`localStorage`) with **Export JSON** and **Import JSON** progress backup.
- **Responsive & Accessible UI**:
  - Mobile-friendly layouts with `44px` touch targets, Light/Dark/System theme switching, native `<dialog>` and `popover` primitives, and `prefers-reduced-motion` / `forced-colors` support.

---

## Question Corpus

All unique questions are stored in a single unified glossary at `src/data/questions-glossary.json` (**893** unique items) paired with **17** published exam presets in `src/data/presets.json`.

---

## Project Structure

```text
claude-cert-mock-exam/
├── scripts/ingest/          # PDF & HTML ingestion, normalization, and errata patching
├── src/
│   ├── components/          # Hub, Runner, Briefing, ScoreReport, Analytics, RadarChart, Reference
│   ├── data/                # questions-glossary.json, presets.json, ingestion-report.json
│   ├── engine/              # blueprints.ts, composer.ts, scoring.ts, storage.ts
│   ├── styles/              # tokens.css, app.css
│   └── types/               # exam.ts
├── tests/                   # Vitest suites (ingest, scoring, composer)
├── DESIGN.md                # Multi-view design contract
├── package.json
└── vite.config.ts
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+ (`npm`)

### Install & Run Locally

```powershell
npm.cmd install
npm.cmd run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173/`).

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm.cmd run dev` | Start Vite development server |
| `npm.cmd run build` | Typecheck (`tsc -b`) and build production bundle into `dist/` |
| `npm.cmd run preview` | Preview the production build locally |
| `npm.cmd test` | Run Vitest unit tests (`tests/*.test.ts`) |
| `npm.cmd run typecheck` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npm.cmd run ingest` | Re-run source ingestion pipeline |
