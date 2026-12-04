import { describe, it, expect, afterEach, vi } from 'vitest';
import { createApp } from '../../../server/index.js';

async function startTestServer(fetchImpl) {
  const app = createApp({ fetchImpl });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl };
}

describe('Express proxy server (server/index.js)', () => {
  const originalKey = process.env.GEMINI_API_KEY;
  let activeServer = null;

  afterEach(async () => {
    process.env.GEMINI_API_KEY = originalKey;
    if (activeServer) {
      await new Promise((resolve) => activeServer.close(resolve));
      activeServer = null;
    }
    vi.restoreAllMocks();
  });

  it('rejects requests exceeding the 8 KB body size limit with 413', async () => {
    const { server, baseUrl } = await startTestServer();
    activeServer = server;

    const res = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(9000) }),
    });
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error).toContain('8 KB');
  });

  it('returns 503 when GEMINI_API_KEY is not configured and never exposes key on /api/health', async () => {
    delete process.env.GEMINI_API_KEY;
    const { server, baseUrl } = await startTestServer();
    activeServer = server;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ ok: true, aiConfigured: false });

    const res = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Need a landing page' }),
    });
    expect(res.status).toBe(503);
  });

  it('forwards extraction to Gemini with server-side key and returns JSON findings', async () => {
    process.env.GEMINI_API_KEY = 'secret-server-key';
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify([
                    { field: 'audience', status: 'Confirmed', quote: 'yoga studio members' },
                  ]),
                },
              ],
            },
          },
        ],
      }),
    });

    const { server, baseUrl } = await startTestServer(mockFetch);
    activeServer = server;

    const res = await fetch(`${baseUrl}/api/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'App for yoga studio members' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.findings).toEqual([
      { field: 'audience', status: 'Confirmed', quote: 'yoga studio members' },
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, opts] = mockFetch.mock.calls[0];
    expect(opts.headers['x-goog-api-key']).toBe('secret-server-key');
  });
});
