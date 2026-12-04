# Architecture

BriefReady processes a single pasted project request through a deterministic browser rules engine, an optional quote-verified AI pass, an editable findings store, and deterministic text generators.

## Data Flow

```mermaid
flowchart TD
    A["Client pastes request text"] --> B["Browser Rules Engine (src/lib/analyse.js)"]
    A -->|"Opt-in checkbox ON"| C["Proxy: server/index.js (Express) or api/extract.js (Vercel)"]
    C -->|"POST with GEMINI_API_KEY"| D["Gemini API (gemini-2.5-flash)"]
    D -->|"JSON array of {field, status, quote}"| E["Quote Verifier (src/lib/verify.js)"]
    E -->|"Exact substring found -> AI-found, quote verified"| F["Merge & Dedupe"]
    E -->|"Quote not in input -> Discarded & counted"| G["Discarded Counter"]
    B --> F
    F --> H["Findings List (Confirmed / Unclear / Missing)"]
    H --> I["Left Panel: Highlighted Original Text"]
    H -->|"User edits or deletes finding"| H
    H --> J["Output Generators (src/lib/generators.js)"]
    J --> K["Draft Brief (editable + Copy)"]
    J --> L["Deliverables Checklist (editable + Copy)"]
    J --> M["Questions for Client (editable + Copy)"]
```

## Key Technical Decisions & Rationale

1. **Rules engine runs purely in the browser (`src/lib/analyse.js`)**
   - **Why:** Determinism, instant feedback with zero network latency, offline reliability, and privacy by default. Client requests never leave the browser unless the user explicitly checks *"Use AI to find more"*.
   - **Isolation:** Zero React imports in `src/lib/*`, making every rule, verifier, and generator straightforward to unit-test with Vitest.

2. **One Vercel serverless proxy (`api/extract.js`) instead of client-side API calls**
   - **Why:** Keeps `GEMINI_API_KEY` exclusively on the server (`process.env.GEMINI_API_KEY` sent via `x-goog-api-key` header). Enforces an 8 KB payload limit, input validation, and a 12-second `AbortController` timeout so a slow or failing upstream call degrades gracefully back to rules-only results.

3. **Strict quote verifier (`src/lib/verify.js`) to stop hallucination**
   - **Why:** LLMs frequently paraphrase or infer unstated requirements (e.g., turning `"by 15 Dec"` into `"December 15th deadline"` or inventing `"$5,000"`). `verifyAiFindings` checks every AI item against the original text (allowing case-insensitive match while storing the exact original slice and `[start, end)` indices) and discards anything not found verbatim.

4. **Safe text rendering without `dangerouslySetInnerHTML`**
   - **Why:** User-pasted text can contain `<script>` or HTML-like characters. `HighlightedText.jsx` splits the raw string into non-overlapping index segments and renders plain React text nodes and `<mark>` elements, eliminating XSS risk.

5. **Plain CSS with CSS variables and zero `localStorage` / database**
   - **Why:** Fast bundle, full control over light/dark theme contrast, responsive layout down to 360px, and zero persistence of client project text.
