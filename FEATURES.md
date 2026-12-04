# Features Status

Honest inventory of implemented functionality in BriefReady (Round 2: The Build).

| Feature | Status | Notes |
| --- | --- | --- |
| Single-request textarea + Review / Load example / Clear + empty input validation | Done | Friendly warning shown via `aria-live` on empty submit. |
| Side-by-side view (original highlighted text left, findings right, stacked on mobile) | Done | Green for Confirmed, amber for Unclear; responsive down to 360px. |
| Pure browser rules engine (`src/lib/analyse.js`) | Done | Extracts 14 brief fields, detects vague terms, enforces 12 required decisions, handles Hinglish phrases. |
| Honesty rule enforcement (exact quotes + `[start, end)` indices, Missing = no quote) | Done | Verified across 16 sample requests in Vitest. |
| Edit or delete any finding with live output regeneration | Done | Editing re-checks substring indices; deleting updates highlights and outputs immediately. |
| Three editable output textareas (Draft brief, Deliverables checklist, Questions for client) | Done | Supports manual edits, Reset to generated, and Copy with `execCommand` fallback + "Copied" state. |
| Grounded AI extraction (`server/index.js`, `api/extract.js`, `src/lib/verify.js`) | Done | Node/Express proxy + Vercel adapter, opt-in checkbox (off by default), 8 KB body limit, timeout/error fallback, `"AI-found, quote verified"` tag, discarded count. Tested with mocked Gemini responses in Vitest; live Gemini API call requires `GEMINI_API_KEY`. |
| Light and dark mode via CSS variables (no `localStorage`) | Done | Theme state lives in React memory only. |
| Accessibility (labels, keyboard navigation, focus rings, text+color status, `aria-live`) | Done | Implemented in markup and CSS; pending interactive browser verification. |
| Client-reply merge (Round 3 — Improvement 2) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
| Project-type checklists, Markdown export, print view (Round 3 — Improvement 3) | Not started | Planned for Round 3; see `ROUND3_IMPROVEMENTS.md`. |
