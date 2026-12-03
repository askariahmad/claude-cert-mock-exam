# Design Contract — Claude Certification Exam Workbench

This document locks the shared visual grammar across every view (`ExamHub`, `ExamRunner`, `ScoreReport`, `HistoryAnalytics`, `StudyReference`, and native `<dialog>` overlays) to guarantee architectural cohesion.

## 1. Visual Direction & Mood
- **Persona**: Quiet technical Pearson VUE / assessment testing studio — high reading legibility for long architecture prompts, zero marketing fluff, zero decorative chrome.
- **Surfaces**: Cool slate-paper ground in Light mode and deep slate-graphite in Dark mode, never raw `#ffffff` or `#000000`. All colors flow from `:root` CSS variables using `oklch()` and `color-mix(in oklab, ...)`.
- **Elevation & Framing**: Flat 1px architectural rules (`var(--border-subtle)`) and subtle background tonal steps; shadow reserved strictly for modal `<dialog>` top-layer containers. No colored left-border stripes, no neon glow shadows, no gradients.

## 2. Typography
- **Display / Headings**: `'Fraunces'` (`var(--font-display)`), normal roman styling, `text-wrap: balance`, `overflow-wrap: break-word`. Never emphasize a single word inside a heading.
- **Body / UI Controls**: `'IBM Plex Sans'` (`var(--font-sans)`), body size `1rem` (`16px`) with comfortable `1.6` line height for exam reading stamina. Numeric readouts (timers, scaled scores, question navigator tiles) use `font-variant-numeric: tabular-nums`.
- **Code & API Symbols Only**: `'JetBrains Mono'` (`var(--font-mono)`), reserved strictly for inline code spans (`tool_use`, `--output-format json`, `CLAUDE.md`) and preformatted excerpts inside prompts and rationales. Never apply monospace to metadata tags, dates, or KPI counters.
- **Labels**: Natural sentence/title case. Never use tracked uppercase eyebrows, decorative numeric prefixes, middle-dot concatenated metadata (`·`), or arrow characters (`→`) glued into button labels.

## 3. Spacing, Layout & Motion
- **4px Rhythm**: `--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-6: 24px`, `--space-8: 32px`.
- **Container Queries & Grid**: Cards, exam workspaces, and score analytics respond via `@container` rules (`container-type: inline-size`) and CSS Grid rather than brittle viewport-only breaks. Both `html` and `body` enforce `overflow-x: clip`.
- **Motion Restraint**: Animate only `transform` and `opacity` (including `scaleX(...)` for mastery bars). Never use `transition: all`. Honor `@media (prefers-reduced-motion: reduce)`.

## 4. Accessibility & Platform Primitives
- Native `<dialog>` via `.showModal()` for exam submission review and preset/mock briefings (`overscroll-behavior: contain` on modal and backdrop; no redundant `role="dialog"`).
- Native `popover="auto"` for non-modal reference/shortcut overlays.
- Instant `2px` `--accent` `:focus-visible` outlines, subtle `:active` press (`translateY(1px)`), explicit `:disabled` opacity, `>= 24px` control targets, `@media (forced-colors: active)` system color support, and crisp inline `<svg aria-hidden="true">` icons in place of emoji.
