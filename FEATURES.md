# Features Status

Honest inventory of implemented functionality in BriefReady (Round 2: The Build).

| Feature | Status | Notes |
| --- | --- | --- |
| Single-request textarea + Review / Load example / Clear + empty & >10,000-char validation | Done | Friendly warning shown via `aria-live` on empty submit or requests over 10,000 characters. |
| Side-by-side view (original highlighted text left, findings right, stacked on mobile) | Done | Green for Confirmed, amber for Unclear; safe React text nodes (never `dangerouslySetInnerHTML`); responsive down to 360px. |
| Pure browser rules engine (`src/lib/analyse.js`) | Done | Extracts 14 brief fields, detects vague terms, flags ambiguous nouns (`menu`, `gallery`, `blog`, `dashboard`), separates `Named pages` from `Pages/screens (total)`, enforces 12 required decisions, handles Hinglish phrases. |
| Honesty rule enforcement (exact quotes + `[start, end)` indices, Missing = no quote) | Done | Verified across 16 sample requests plus edge-case and AI-hardening tests in Vitest (82 passing tests). |
| Edit or delete any finding with live output regeneration | Done | Editing re-checks substring indices; deleting updates highlights and outputs immediately. |
| Three editable output textareas (Draft brief, Deliverables checklist, Questions for client) | Done | Supports manual edits, Reset to generated, and Copy with `execCommand` fallback + "Copied" state. |
| Grounded AI extraction — Improvement 1 (`server/index.js`, `api/extract.js`, `src/lib/verify.js`) | Done, hardening continues in Round 3 | Node/Express proxy + Vercel adapter using `gemini-2.5-flash`, opt-in checkbox (off by default), 8 KB limit, timeout/error fallback, RULES WIN deduplication, Confirmed field allowlist, 80-char single-clause quote limit, vague-word trimming/downgrade, `"AI-found, quote exists in request"` tag + tooltip, discarded & duplicate counts. Verified in Vitest and via live `POST /api/extract` check with local `.env.local`. |
| Light and dark mode via CSS variables (no `localStorage`) | Done | Defaults to dark studio theme; toggles to light theme in React state only. |
| Accessibility (labels, keyboard navigation, focus rings, text+color status, `aria-live`) | Done | Implemented in markup and CSS; automated browser QA blocked without Chrome remote debugging enabled. |
| Client-reply merge (Round 3 — Improvement 2) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
| Project-type checklists, Markdown export, print view (Round 3 — Improvement 3) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
