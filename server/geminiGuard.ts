export const GEMINI_MAX_BODY_BYTES = 16 * 1024 * 1024;

const DEFAULT_ALLOWED_ORIGINS = [
  'https://tweenlab.netlify.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
];

export function allowedGeminiOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const configured = (env.GEMINI_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim().replace(/\/$/, ''))
    .filter(Boolean);
  return configured.length ? configured : DEFAULT_ALLOWED_ORIGINS;
}

export function isAllowedGeminiOrigin(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/$/, '');
  return allowedGeminiOrigins(env).includes(normalized);
}

export function geminiCorsHeaders(
  origin: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Tween-Client',
    Vary: 'Origin',
  };
  if (origin && isAllowedGeminiOrigin(origin, env)) {
    headers['Access-Control-Allow-Origin'] = origin.trim().replace(/\/$/, '');
  }
  return headers;
}

export function clientIpFromHeaders(headers: {
  get(name: string): string | null;
}): string {
  const direct =
    headers.get('x-nf-client-connection-ip') ||
    headers.get('cf-connecting-ip') ||
    headers.get('x-real-ip');
  if (direct?.trim()) return direct.trim();
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded?.trim()) return forwarded.split(',')[0].trim();
  return 'unknown';
}

type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();

function limitForAction(action: string, env: Record<string, string | undefined>): number {
  const configured = Number(env.GEMINI_RATE_LIMIT_PER_MINUTE);
  if (Number.isFinite(configured) && configured > 0) return Math.floor(configured);
  if (action === 'status') return 120;
  if (action === 'tts' || action === 'transcribe' || action === 'skit') return 10;
  if (action === 'critique') return 15;
  return 20;
}

export function checkGeminiRateLimit(
  ip: string,
  action: string,
  now = Date.now(),
  env: Record<string, string | undefined> = process.env,
): { ok: true } | { ok: false; retryAfterSec: number; limit: number } {
  const limit = limitForAction(action, env);
  const key = `${ip || 'unknown'}:${action}`;
  const windowStart = now - 60_000;
  const bucket = buckets.get(key) || { hits: [] };
  bucket.hits = bucket.hits.filter((hit) => hit > windowStart);
  if (bucket.hits.length >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((bucket.hits[0] + 60_000 - now) / 1000));
    buckets.set(key, bucket);
    return { ok: false, retryAfterSec, limit };
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);

  // Keep the in-memory map bounded in long-lived server processes.
  if (buckets.size > 5000) {
    for (const [bucketKey, value] of buckets) {
      if (!value.hits.some((hit) => hit > windowStart)) buckets.delete(bucketKey);
      if (buckets.size <= 4000) break;
    }
  }
  return { ok: true };
}

export function resetGeminiRateLimitsForTests(): void {
  buckets.clear();
}

export function validateGeminiRequest(opts: {
  method: string;
  action: string;
  origin: string | null | undefined;
  ip: string;
  contentLength?: number | null;
  appClientHeader?: string | null;
  env?: Record<string, string | undefined>;
}): { ok: true; headers: Record<string, string> } | { ok: false; status: number; error: string; headers: Record<string, string> } {
  const env = opts.env || process.env;
  const headers = geminiCorsHeaders(opts.origin, env);
  const method = opts.method.toUpperCase();

  if (method !== 'GET' && method !== 'POST' && method !== 'OPTIONS') {
    return { ok: false, status: 405, error: 'Method not allowed.', headers };
  }
  if (opts.contentLength != null && opts.contentLength > GEMINI_MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload too large.', headers };
  }

  // Browser and native-shell requests must come from an allowlisted origin.
  // This does not authenticate users, but it stops casual cross-site quota
  // abuse; the per-IP rate limit below is the second layer.
  const isBundledShell = (!opts.origin || opts.origin === 'null') && opts.appClientHeader === 'tween-studio';
  if (isBundledShell) headers['Access-Control-Allow-Origin'] = '*';
  if (!isBundledShell && !isAllowedGeminiOrigin(opts.origin, env)) {
    return { ok: false, status: 403, error: 'Origin is not allowed for the AI service.', headers };
  }

  if (method !== 'OPTIONS') {
    const rate = checkGeminiRateLimit(opts.ip, opts.action || 'unknown', Date.now(), env);
    if (!rate.ok) {
      return {
        ok: false,
        status: 429,
        error: 'AI rate limit reached. Wait a moment and try again.',
        headers: { ...headers, 'Retry-After': String(rate.retryAfterSec) },
      };
    }
  }
  return { ok: true, headers };
}
