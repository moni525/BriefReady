# Round 3 Improvements

## Status of Improvement 1: Grounded AI Extraction (Done in Round 2)
`api/extract.js`, `src/lib/verify.js`, the opt-in UI toggle, verified-quote tagging, and discarded-suggestion counts are implemented.

### What Remains to Harden for Improvement 1
- **Live end-to-end smoke check with a real `GEMINI_API_KEY`** under `vercel dev` and deployed Vercel Preview to verify latency and JSON reliability on messy multi-paragraph inputs.
- **Per-IP rate limiting** on `api/extract.js` (e.g., Upstash Redis or Vercel Edge rate limit) before opening a public hackathon demo URL so abusive traffic cannot exhaust API quota.
- **Repeated-phrase disambiguation** in `verify.js`: currently `indexOf` highlights the first occurrence of a quote when the same phrase appears multiple times in a long request.
- **Overlap priority when AI + rules match slightly different boundaries** of the same phrase (e.g., `"25k"` vs `"Budget is around 25k"`).

---

## Improvement 2: Client-Reply Merge (Planned for Round 3)
- Add a secondary `"Paste client reply"` panel once questions have been sent.
- Run the rules engine (and optional grounded AI + verifier) against the client's reply text.
- Match answered items back to previously **Missing** or **Unclear** findings:
  - Move resolved items to **Confirmed** with the client's exact reply quote.
  - Tag resolved findings with `"from client reply"`.
  - Keep unresolved items as **Missing** / **Unclear** and automatically shrink the **Questions for the client** list to only what remains open.

---

## Improvement 3: Project-Type Checklists & Export Polish (Planned for Round 3)
- **Project-type selector / auto-detection** (`Website`, `Mobile App`, `Logo / Brand Identity`, `Dashboard / SaaS`) that adapts the required decisions list:
  - *Logo*: vector deliverables (`SVG/EPS`), colour modes (`CMYK/RGB`), usage rights, variations — omits hosting/domain and pages.
  - *Mobile App*: iOS/Android targets, App Store / Play Store accounts, offline/push notifications, API backend.
  - *Dashboard*: user roles, data sources, exports, auth/SSO.
  - *Website*: current 12-item baseline.
- **Markdown export (`.md` download)** combining Draft brief, Deliverables checklist, and Open questions in one clean file.
- **Print-friendly `@media print` stylesheet** hiding input controls and rendering the highlighted request + brief cleanly to PDF.
