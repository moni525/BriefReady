const MAX_BODY_BYTES = 8 * 1024; // 8 KB
const GEMINI_TIMEOUT_MS = 12000;
const GEMINI_MODEL = 'gemini-2.5-flash';

const SYSTEM_PROMPT = `You are a strict requirements extractor for BriefReady.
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
3. Use "Confirmed" only for concrete, explicit statements (numbers, named technologies, specific dates, explicit owners, named features).
4. Use "Unclear" for subjective, vague, or ambiguous phrases (e.g. "modern", "ASAP", "a few", "like X").
5. Return ONLY the JSON array. Do not include prose, explanations, or markdown code fences. If nothing qualifies, return [].`;

export function parseBodySafely(rawBody) {
  if (rawBody == null) return null;
  if (typeof rawBody === 'string') {
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
      return { error: 'Request body exceeds 8 KB limit.', status: 413 };
    }
    try {
      return { data: JSON.parse(rawBody) };
    } catch {
      return { error: 'Invalid JSON request body.', status: 400 };
    }
  }
  if (typeof rawBody === 'object') {
    const size = Buffer.byteLength(JSON.stringify(rawBody), 'utf8');
    if (size > MAX_BODY_BYTES) {
      return { error: 'Request body exceeds 8 KB limit.', status: 413 };
    }
    return { data: rawBody };
  }
  return { error: 'Unsupported request body format.', status: 400 };
}

export function extractJsonArray(rawText) {
  if (typeof rawText !== 'string') return null;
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

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const contentLength = Number(req.headers?.['content-length'] || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Request body exceeds 8 KB limit.' });
  }

  const parsedBody = parseBodySafely(req.body);
  if (!parsedBody) {
    return res.status(400).json({ error: 'Missing request body.' });
  }
  if (parsedBody.error) {
    return res.status(parsedBody.status).json({ error: parsedBody.error });
  }

  const { text } = parsedBody.data || {};
  if (typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ error: 'Input "text" must be a non-empty string.' });
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    return res.status(413).json({ error: 'Input text exceeds 8 KB limit.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'AI extraction is not configured on the server (GEMINI_API_KEY is missing).',
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const response = await fetch(endpoint, {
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
      return res.status(502).json({
        error: `Gemini API returned status ${response.status}.`,
        detail: errDetail ? errDetail.slice(0, 200) : undefined,
      });
    }

    const payload = await response.json();
    const candidateText =
      payload?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || '')
        .join('') || '';

    if (!candidateText.trim()) {
      return res.status(502).json({ error: 'AI service returned an empty response.' });
    }

    const findings = extractJsonArray(candidateText);
    return res.status(200).json({ findings });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      return res.status(504).json({ error: 'AI extraction timed out. Showing rules-based findings only.' });
    }
    return res.status(502).json({
      error: 'Could not reach or parse AI extraction response.',
    });
  } finally {
    clearTimeout(timeoutId);
  }
}
