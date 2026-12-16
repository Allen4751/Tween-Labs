import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dispatchGeminiAction } from './server/geminiService.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const port = Number(process.env.PORT || 3000);

const app = express();

app.use(express.json({ limit: '16mb' }));

app.use('/api/gemini', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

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
