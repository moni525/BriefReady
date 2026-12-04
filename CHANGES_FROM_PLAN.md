# Changes From Plan

1. **Both a local Node/Express proxy (`server/index.js`) and a Vercel serverless function (`api/extract.js`)**
   - **Original plan:** Run a Node/Express proxy for `POST /api/extract`.
   - **Actual build:** Implemented `server/index.js` (Express proxy for local dev via Vite's `/api` proxy) AND `api/extract.js` (Vercel serverless adapter), sharing the same `server/extract.js` Gemini client so both local Node/Express development and single-deploy Vercel hosting work without duplicating logic.

2. **Improvement 1 (Grounded AI extraction) built in Round 2**
   - Included `api/extract.js`, `src/lib/verify.js`, the opt-in `"Use AI to find more"` checkbox, `"AI-found, quote verified"` badge, and `"N AI suggestions discarded (quote not found)"` reporting directly in Round 2.

3. **In-memory theme state instead of `localStorage`**
   - Initialized light/dark theme from `prefers-color-scheme` and stored toggles in React state only, strictly respecting the no-`localStorage` constraint.

4. **Split pure library modules for clarity**
   - Separated field/priority constants (`src/lib/schema.js`) and output generators (`src/lib/generators.js`) from `src/lib/analyse.js` and `src/lib/verify.js` to keep each file focused and independently testable.
