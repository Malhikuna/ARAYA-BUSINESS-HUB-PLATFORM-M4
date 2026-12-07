export interface RateLimitOptions {
  windowMs?: number;
  maxRequests?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 20;
const requestHits = new Map<string, number[]>();

/**
 * Rate limiter sliding-window in-memory untuk melindungi endpoint /track/[kode] dari brute-force (NFR-02).
 */
export function checkRateLimit(key: string, options: RateLimitOptions = {}): RateLimitResult {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const now = Date.now();
  const windowStart = now - windowMs;

  const existing = (requestHits.get(key) ?? []).filter((ts) => ts > windowStart);
  if (existing.length >= maxRequests) {
    const oldestInWindow = existing[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
    requestHits.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.push(now);
  requestHits.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Membentuk kunci rate-limit berbasis IP klien akhir (X-Forwarded-For) + tracking_code
 * agar tetap akurat di balik panggilan X-Service-Key Modul 5.
 */
export function extractTrackingRateLimitKey(request: Request, trackingCode: string, scope: string): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const firstIp = forwarded?.split(',')[0]?.trim();
  const realIp = request.headers.get('x-real-ip')?.trim();
  const clientKey = firstIp || realIp || 'local-client';
  return `track:${scope}:${clientKey}:${trackingCode.trim()}`;
}

export function resetRateLimitStore(): void {
  requestHits.clear();
}
