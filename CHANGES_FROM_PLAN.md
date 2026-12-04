# Changes From Plan

1. **Vercel serverless function (`api/extract.js`) instead of a Node/Express proxy**
   - **Original plan:** Run a separate Node/Express server to proxy requests to the Gemini API.
   - **Actual build:** Implemented a single Vercel serverless function at `api/extract.js`. This keeps the frontend and API in one repository and one `vercel` deployment without managing two servers or CORS configuration.

2. **Improvement 1 (Grounded AI extraction) built in Round 2**
   - Included `api/extract.js`, `src/lib/verify.js`, the opt-in `"Use AI to find more"` checkbox, `"AI-found, quote verified"` badge, and `"N AI suggestions discarded (quote not found)"` reporting directly in Round 2.

3. **In-memory theme state instead of `localStorage`**
   - Initialized light/dark theme from `prefers-color-scheme` and stored toggles in React state only, strictly respecting the no-`localStorage` constraint.

4. **Split pure library modules for clarity**
   - Separated field/priority constants (`src/lib/schema.js`) and output generators (`src/lib/generators.js`) from `src/lib/analyse.js` and `src/lib/verify.js` to keep each file focused and independently testable.
