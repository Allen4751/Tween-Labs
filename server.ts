import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dispatchGeminiAction } from './server/geminiService.ts';
import { GEMINI_MAX_BODY_BYTES, validateGeminiRequest } from './server/geminiGuard.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const port = Number(process.env.PORT || 3000);

const app = express();

app.set('trust proxy', 1);

app.use('/api/gemini', (req, res, next) => {
  const action = req.path.replace(/^\/+|\/+$/g, '') || (req.method === 'GET' ? 'status' : '');
  const contentLength = Number(req.headers['content-length'] || '');
  const guard = validateGeminiRequest({
    method: req.method,
    action,
    origin: typeof req.headers.origin === 'string' ? req.headers.origin : null,
    ip: req.ip || req.socket.remoteAddress || 'unknown',
    contentLength: Number.isFinite(contentLength) ? contentLength : null,
    appClientHeader: typeof req.headers['x-tween-client'] === 'string' ? req.headers['x-tween-client'] : null,
  });
  for (const [name, value] of Object.entries(guard.headers)) res.setHeader(name, value);
  if (!guard.ok) {
    res.status(guard.status).json({ ok: false, error: guard.error });
    return;
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: GEMINI_MAX_BODY_BYTES }));

app.get('/api/gemini/status', async (_req, res) => {
  const result = await dispatchGeminiAction('status');
  res.status(result.status).json(result.body);
});

app.post('/api/gemini/:action', async (req, res) => {
  const action = String(req.params.action || '');
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const result = await dispatchGeminiAction(action, body);
  res.status(result.status).json(result.body);
});

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Tween Studio server listening on http://0.0.0.0:${port}`);
});
