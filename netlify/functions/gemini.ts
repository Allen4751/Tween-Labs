import { dispatchGeminiAction } from '../../server/geminiService.ts';
import { clientIpFromHeaders, validateGeminiRequest } from '../../server/geminiGuard.ts';

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const pathPart = url.pathname
    .replace(/^\/\.netlify\/functions\/gemini\/?/, '')
    .replace(/^\/api\/gemini\/?/, '');
  const action = pathPart || (req.method === 'GET' ? 'status' : '');
  const contentLength = Number(req.headers.get('content-length') || '');
  const guard = validateGeminiRequest({
    method: req.method,
    action,
    origin: req.headers.get('origin'),
    ip: clientIpFromHeaders(req.headers),
    contentLength: Number.isFinite(contentLength) ? contentLength : null,
    appClientHeader: req.headers.get('x-tween-client'),
  });
  if (!guard.ok) {
    return new Response(JSON.stringify({ ok: false, error: guard.error }), {
      status: guard.status,
      headers: { ...guard.headers, 'Content-Type': 'application/json' },
    });
  }
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: guard.headers });
  }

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
        headers: { ...guard.headers, 'Content-Type': 'application/json' },
      });
    }
  }

  const result = await dispatchGeminiAction(action, body);
  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: { ...guard.headers, 'Content-Type': 'application/json' },
  });
}
