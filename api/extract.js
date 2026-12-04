import {
  MAX_BODY_BYTES,
  extractFindingsWithGemini,
  extractJsonArray,
} from '../server/extract.js';

export { extractJsonArray };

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

  const result = await extractFindingsWithGemini(parsedBody.data?.text);
  if (result.status !== 200) {
    return res.status(result.status).json({
      error: result.error,
      ...(result.detail ? { detail: result.detail } : {}),
    });
  }

  return res.status(200).json({ findings: result.findings });
}
