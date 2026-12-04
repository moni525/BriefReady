import { describe, it, expect, vi, afterEach } from 'vitest';
import handler, { parseBodySafely, extractJsonArray } from '../../../api/extract.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('api/extract serverless handler', () => {
  const originalEnv = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalEnv;
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects non-POST methods with 405', async () => {
    const req = { method: 'GET', headers: {} };
    const res = createMockRes();
    await handler(req, res);
    expect(res.statusCode).toBe(405);
    expect(res.body.error).toContain('POST');
  });

  it('rejects payloads larger than 8 KB with 413', async () => {
    const huge = 'a'.repeat(9000);
    const req = { method: 'POST', headers: {}, body: { text: huge } };
    const res = createMockRes();
    await handler(req, res);
    expect(res.statusCode).toBe(413);
  });

  it('validates empty text input with 400', async () => {
    const req = { method: 'POST', headers: {}, body: { text: '   ' } };
    const res = createMockRes();
    await handler(req, res);
    expect(res.statusCode).toBe(400);
  });

  it('returns 503 when GEMINI_API_KEY is missing', async () => {
    delete process.env.GEMINI_API_KEY;
    const req = { method: 'POST', headers: {}, body: { text: 'Build a website' } };
    const res = createMockRes();
    await handler(req, res);
    expect(res.statusCode).toBe(503);
    expect(res.body.error).toContain('GEMINI_API_KEY');
  });

  it('calls Gemini API with key in header and returns parsed findings array', async () => {
    process.env.GEMINI_API_KEY = 'test-secret-key';
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    { field: 'audience', status: 'Confirmed', quote: 'bakery customers' },
                  ]),
                },
              ],
            },
          },
        ],
      }),
    });

    const req = {
      method: 'POST',
      headers: {},
      body: { text: 'Need a site for bakery customers' },
    };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.findings).toEqual([
      { field: 'audience', status: 'Confirmed', quote: 'bakery customers' },
    ]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [, fetchOpts] = global.fetch.mock.calls[0];
    expect(fetchOpts.headers['x-goog-api-key']).toBe('test-secret-key');
  });

  it('handles AbortError timeout cleanly with 504', async () => {
    process.env.GEMINI_API_KEY = 'test-secret-key';
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    global.fetch = vi.fn().mockRejectedValue(abortErr);

    const req = { method: 'POST', headers: {}, body: { text: 'Build a website' } };
    const res = createMockRes();
    await handler(req, res);

    expect(res.statusCode).toBe(504);
    expect(res.body.error).toContain('timed out');
  });

  it('extractJsonArray strips markdown code fences and validates array', () => {
    const parsed = extractJsonArray('```json\n[{"field":"budget","status":"Confirmed","quote":"20k"}]\n```');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].quote).toBe('20k');
    expect(() => parseBodySafely('{bad json')).not.toThrow();
  });
});
