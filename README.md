# BriefReady

Paste one vague client project request and get an honest, editable project brief, deliverables checklist, and prioritized client follow-up questions. BriefReady separates what the client actually said from what is unclear or missing.

**Live demo:** `https://briefready.vercel.app` _(placeholder — deploy on Vercel to replace with your live URL)_

## The Honesty Rule

BriefReady must never present an assumption as a fact:
- Only phrases that appear verbatim in the client's original text can be marked **Confirmed**.
- Every **Confirmed** and **Unclear** finding must quote the original wording directly.
- Every **Missing** item has no quote and states `"Not stated in the request"`.
- In the generated **Draft brief**, any field without a Confirmed quote reads `"To be confirmed"`.
- When optional AI extraction is enabled, every AI suggestion is checked against the original text by `src/lib/verify.js`; any suggestion whose quote cannot be found verbatim in the input is discarded and counted.

## Run Locally

### Prerequisites
- Node.js 20+ and npm

### Steps
```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

- Pure rules-based analysis works immediately in `npm run dev`.
- To also test the `/api/extract` Vercel serverless function locally, install the Vercel CLI (`npm i -g vercel`) and run `vercel dev`.

### Run Tests & Build
```bash
npm test
npm run build
```

## Setting `GEMINI_API_KEY` (Optional AI Layer)

AI extraction is **optional and off by default**. Without `GEMINI_API_KEY`, the rules-based analyzer still runs completely in the browser.

1. Copy `.env.example` to `.env.local` for local `vercel dev` testing:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
2. On Vercel, open **Project Settings -> Environment Variables**, add `GEMINI_API_KEY` with your Gemini API key, and redeploy.
3. Never expose this key in `VITE_*` variables; `api/extract.js` reads `process.env.GEMINI_API_KEY` strictly server-side.

## Project Structure

```text
BriefReady/
├── api/
│   └── extract.js              # Vercel serverless endpoint calling Gemini (8 KB limit, timeout handling)
├── src/
│   ├── components/
│   │   ├── FindingsPanel.jsx   # Editable & deletable findings list with status filters
│   │   ├── HighlightedText.jsx # Safe text-node + <mark> highlighter for the original request
│   │   └── OutputCard.jsx      # Editable output textarea with Copy + execCommand fallback
│   ├── lib/
│   │   ├── __tests__/          # Vitest tests (16 sample requests, verifier, generators, extract API)
│   │   ├── analyse.js          # Pure rules-based extraction & vague-term engine (no React)
│   │   ├── generators.js       # Draft brief, checklist, and client questions generators
│   │   ├── schema.js           # 14 brief fields, 12 required decisions, priority order
│   │   └── verify.js           # Exact substring verifier for AI findings + merge helper
│   ├── App.jsx
│   ├── index.css               # Plain CSS with light/dark CSS variables
│   └── main.jsx
├── .env.example
├── .gitignore
├── ARCHITECTURE.md
├── CHANGES_FROM_PLAN.md
├── FEATURES.md
├── ROUND3_IMPROVEMENTS.md
├── USER_TESTING.md
├── package.json
├── vercel.json
└── vite.config.js
```

## DISCLOSURE

- **AI Assistance:** Built with AI assistance using Google Antigravity.
- **Libraries & External Services Used:**
  - `react` & `react-dom` (UI rendering)
  - `vite` & `@vitejs/plugin-react` (build tooling and dev server)
  - `vitest` (unit testing)
  - Google Gemini API (`gemini-2.5-flash` via `api/extract.js`, optional opt-in only)
  - Vercel (static frontend hosting + serverless function runtime)
- **Originality:** No starter templates, UI libraries, or previously created code were used.
