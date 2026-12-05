# BriefReady

Paste one vague client project request and get an honest, editable project brief, deliverables checklist, and prioritized client follow-up questions. BriefReady separates what the client actually said from what is unclear or missing.

**Live demo:** https://briefready-puce.vercel.app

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

- Pure rules-based analysis works immediately in `npm run dev` (up to 10,000 characters per request, rendered safely as plain text).
- To also run the optional local Node/Express AI proxy (`server/index.js` on port `3001`), set `GEMINI_API_KEY` in `.env` or `.env.local`, then run in a second terminal:
  ```bash
  npm run server
  ```
  Vite proxies `/api/*` requests from `http://localhost:5173` to `http://localhost:3001`.
- When deploying to Vercel, `api/extract.js` serves `POST /api/extract` as a serverless function.

### Run Tests & Build
```bash
npm test
npm run build
```

## Architecture & AI Model

- **Client-side rules engine (`src/lib/analyse.js`):** Runs deterministically in the browser with zero network calls or persistence. Separates named pages (`Named pages`) from total page counts (`Pages/screens (total)`), flags ambiguous scope nouns (`menu`, `gallery`, `blog`, `dashboard`) as Unclear, and enforces a 10,000-character input limit.
- **Server-side AI proxy (`server/index.js` for local Express dev, `api/extract.js` for Vercel serverless):** Exposes `POST /api/extract` with an 8 KB payload limit, input validation, and a 12-second timeout. Reads `GEMINI_API_KEY` solely from server environment variables and never exposes it to the browser.
- **AI model used:** Google Gemini `gemini-2.5-flash` (called via the Gemini `generateContent` REST API with `responseMimeType: "application/json"` and `temperature: 0.1`), prompted to return **only** a JSON array of `{field, status, quote}` and never invent details.
- **Quote verifier & honesty safeguards (`src/lib/verify.js`):**
  - Accepts an AI finding only if its `quote` is an exact substring (case-insensitive allowed, storing the real slice from the original text and `[start, end)` indices) of the pasted request.
  - **Rules win:** AI findings never override or duplicate a rules-engine finding (same field or overlapping quote span is dropped and counted as a duplicate).
  - **Confirmed allowlist:** AI can mark `Confirmed` freely only for `Deliverable`, `Features`, `Technology/platform`, `Content and assets`, `Constraints`, `Responsibilities`, `Audience`, and `Hosting and domain`. For `Pages/screens (total)`, `Timeline`, `Budget`, `Design direction`, `Revisions`, and `Definition of done`, AI requires an explicit number, date, amount, or named tool (otherwise downgraded to `Unclear`).
  - **Quote length & vague-word guard:** Quotes over 80 characters or spanning multiple clauses are discarded; leading vague words are trimmed or the finding is downgraded to `Unclear`; `Pages/screens` can never be marked `Confirmed` from a feature or named-page list.
  - **Transparent labelling:** Verified AI findings are tagged `"AI-found, quote exists in request"` with a tooltip advising the reviewer to verify the quote supports the finding, and overlapping highlights prefer the shortest quote without stacking marks.
- **Fallback & states:** Shows a loading indicator with the review button disabled while the AI call runs, and friendly status messages for empty input, requests over 10,000 characters, AI timeouts/failures (keeping the rules-only result), and AI returning no usable findings.
- **Export & examples:** Includes a 3-example quick-load menu (vague, coffee shop, and detailed brief) that runs the review immediately, plus per-box **Copy**, **Copy all**, and **Download .md** (`brief.md`) export.

## Setting `GEMINI_API_KEY` (Optional AI Layer)

AI extraction is **optional and off by default**. Without `GEMINI_API_KEY`, the rules-based analyzer still runs completely in the browser.

1. Copy `.env.example` to `.env.local` (or `.env`) for local `npm run server` / `vercel dev` testing:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   ```
2. On Vercel, open **Project Settings -> Environment Variables**, add `GEMINI_API_KEY` with your Gemini API key, and redeploy.
3. Never expose this key in `VITE_*` variables; `server/index.js` and `api/extract.js` read `process.env.GEMINI_API_KEY` strictly server-side.

## Project Structure

```text
BriefReady/
├── api/
│   └── extract.js              # Vercel serverless endpoint delegating to server/extract.js
├── server/
│   ├── extract.js              # Shared Gemini extraction helper (8 KB limit, timeout, strict JSON prompt)
│   └── index.js                # Node/Express proxy exposing POST /api/extract and GET /api/health
├── src/
│   ├── components/
│   │   ├── FindingsPanel.jsx   # Editable & deletable findings list with status filters
│   │   ├── HighlightedText.jsx # Safe text-node + <mark> highlighter for the original request
│   │   └── OutputCard.jsx      # Editable output textarea with Copy + execCommand fallback
│   ├── lib/
│   │   ├── __tests__/          # Vitest tests (samples, examples, verifier, generators, extract API, server)
│   │   ├── analyse.js          # Pure rules-based extraction & vague-term engine (no React)
│   │   ├── examples.js         # 3 built-in example requests (vague, coffee shop, detailed)
│   │   ├── generators.js       # Draft brief, checklist, client questions, and combined Markdown export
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
  - `express` & `dotenv` (local Node/Express `/api/extract` proxy)
  - `vite` & `@vitejs/plugin-react` (build tooling and dev server)
  - `vitest` (unit testing)
  - Google Gemini API (`gemini-2.5-flash` via `server/index.js` / `api/extract.js`, optional opt-in only)
  - Vercel (static frontend hosting + serverless function runtime)
- **Originality:** No starter templates, UI libraries, or previously created code were used.
