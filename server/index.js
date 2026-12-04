import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import dotenv from 'dotenv';
import { extractFindingsWithGemini } from './extract.js';

// Load .env and .env.local if present (without overwriting real env vars)
for (const envFile of ['.env', '.env.local']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false });
  }
}

export function createApp({ fetchImpl = globalThis.fetch } = {}) {
  const app = express();

  app.use(express.json({ limit: '8kb' }));

  // Handle oversized body or malformed JSON cleanly
  app.use((err, _req, res, next) => {
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body exceeds 8 KB limit.' });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/extract', async (req, res) => {
    const text = req.body?.text;
    const result = await extractFindingsWithGemini(text, {
      apiKey: process.env.GEMINI_API_KEY,
      fetchImpl,
    });

    if (result.status !== 200) {
      return res.status(result.status).json({
        error: result.error,
        ...(result.detail ? { detail: result.detail } : {}),
      });
    }

    return res.status(200).json({ findings: result.findings });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(`BriefReady API proxy listening on http://localhost:${port}`);
  });
}
