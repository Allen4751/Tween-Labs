import { dispatchGeminiAction } from '../../server/geminiService.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const pathPart = url.pathname
    .replace(/^\/\.netlify\/functions\/gemini\/?/, '')
    .replace(/^\/api\/gemini\/?/, '');
  const action = pathPart || (req.method === 'GET' ? 'status' : '');

  let body: Record<string, unknown> = {};
  if (req.method === 'POST') {
    try {
      const parsed = (await req.json()) as unknown;
      if (parsed && typeof parsed === 'object') {
        body = parsed as Record<string, unknown>;
      }
    } catch {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }), {
        status: 400,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
      });
    }
  }

  const result = await dispatchGeminiAction(action, body);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}
