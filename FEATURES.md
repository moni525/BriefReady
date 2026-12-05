# Features Status

Honest inventory of implemented functionality in BriefReady (`round2-polish`).

| Feature | Status | Notes |
| --- | --- | --- |
| Single-request textarea + 3-example menu (auto-reviews on select) + Clear + empty & >10,000-char validation | Done | Examples cover a vague ask, the coffee shop request, and a detailed brief; friendly warning shown via `aria-live` for empty or >10,000-char input. |
| Side-by-side view (original highlighted text left, findings right, stacked on mobile) | Done | Shortest-quote non-overlapping highlights; reading guide (`Confirmed = the client said it. Unclear = said, but vague. Missing = not mentioned.`) under Findings header; text + colour labels; responsive down to 360px. |
| Pure browser rules engine (`src/lib/analyse.js`) | Done | Extracts 14 brief fields, detects vague terms, flags ambiguous nouns (`menu`, `gallery`, `blog`, `dashboard`), separates `Named pages` from `Pages/screens (total)`, enforces 12 required decisions, handles Hinglish phrases. |
| Honesty rule enforcement (exact quotes + `[start, end)` indices, Missing = no quote) | Done | Verified across 16 sample requests plus edge-case and AI-hardening tests in Vitest (86 passing tests). |
| Edit or delete any finding with live output regeneration | Done | Editing re-checks substring indices; deleting updates highlights and outputs immediately. |
| Three editable output textareas + Copy, Copy all, and Download .md (`brief.md`) | Done | Per-box Copy with `execCommand` fallback + "Copied" state, plus combined **Copy all** and Blob URL **Download .md** (`brief.md`) with cleanup. |
| Grounded AI extraction — Improvement 1 (`server/index.js`, `api/extract.js`, `src/lib/verify.js`) | Done, hardening continues in Round 3 | Opt-in toggle (off by default), loading indicator + disabled button during AI call, friendly messages on timeout/failure/no usable findings (keeping rules-only results), RULES WIN deduplication, Confirmed field allowlist, 80-char single-clause limit, vague-word trimming/downgrade, `"AI-found, quote exists in request"` tag + tooltip. |
| Light and dark mode via CSS variables (no `localStorage`) | Done | Defaults to dark studio theme; toggles to light theme in React state only. |
| Accessibility (labels, keyboard navigation, focus rings, text+colour status, `aria-live`) | Done | Implemented in markup and CSS; automated browser QA blocked without Chrome remote debugging enabled. |
| Client-reply merge (Round 3 — Improvement 2) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
| Project-type checklists and print-friendly view (Round 3 — Improvement 3) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
