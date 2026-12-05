export const MAX_BODY_BYTES = 8 * 1024; // 8 KB
export const GEMINI_TIMEOUT_MS = 12000;
export const GEMINI_MODEL = 'gemini-2.5-flash';

export const SYSTEM_PROMPT = `You are a strict requirements extractor for BriefReady.
Your job is to inspect a client's project request and return ONLY a JSON array of findings in the exact format:
[
  {
    "field": "<one of the allowed fields>",
    "status": "Confirmed" | "Unclear",
    "quote": "<exact verbatim substring from the request>"
  }
]

Allowed "field" values:
- "deliverable"
- "pages/screens"
- "features"
- "platform"
- "timeline"
- "budget"
- "content owner"
- "constraints"
- "responsibilities"
- "audience"
- "design direction"
- "hosting/domain"
- "revisions"
- "definition of done"

Rules you MUST follow:
1. NEVER invent, assume, infer, or paraphrase details.
2. Every "quote" MUST be an exact, verbatim substring copied character-for-character from the user's input text.
3. Keep every "quote" short (under 80 characters, single clause only) — pick the shortest exact phrase that supports the finding, never a whole multi-clause sentence.
4. Use "Confirmed" only for concrete, explicit statements (numbers, named technologies, specific dates, explicit owners, named features). Never mark "pages/screens" as "Confirmed" from a list of features or named pages; only mark "pages/screens" Confirmed when an explicit total number of pages/screens is stated (e.g. "5 pages").
5. Use "Unclear" for subjective, vague, or ambiguous phrases (e.g. "modern", "ASAP", "a few", "like X").
6. Return ONLY the JSON array. Do not include prose, explanations, or markdown code fences. If nothing qualifies, return [].`;

export function extractJsonArray(rawText) {
  if (typeof rawText !== 'string') {
    throw new Error('Empty response text from AI service.');
  }
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  if (!Array.isArray(parsed)) {
    throw new Error('Model response was not a JSON array.');
  }
  return parsed;
}

export async function extractFindingsWithGemini(
  text,
  { apiKey = process.env.GEMINI_API_KEY, fetchImpl = globalThis.fetch, timeoutMs = GEMINI_TIMEOUT_MS } = {}
) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { status: 400, error: 'Input "text" must be a non-empty string.' };
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    return { status: 413, error: 'Input text exceeds 8 KB limit.' };
  }
  if (!apiKey) {
    return {
      status: 503,
      error: 'AI extraction is not configured on the server (GEMINI_API_KEY is missing).',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Extract findings from this client request. Remember: every quote must appear verbatim in the text below.\n\n"""\n${text}\n"""`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errDetail = await response.text().catch(() => '');
      return {
        status: 502,
        error: `Gemini API returned status ${response.status}.`,
        detail: errDetail ? errDetail.slice(0, 200) : undefined,
      };
    }

    const payload = await response.json();
    const candidateText =
      payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';

    if (!candidateText.trim()) {
      return { status: 502, error: 'AI service returned an empty response.' };
    }

    const findings = extractJsonArray(candidateText);
    return { status: 200, findings };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return {
        status: 504,
        error: 'AI extraction timed out. Showing rules-based findings only.',
      };
    }
    return {
      status: 502,
      error: 'Could not reach or parse AI extraction response.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
