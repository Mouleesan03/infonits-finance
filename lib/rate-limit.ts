import 'server-only';

// A small per-user limiter for costly endpoints (AI calls). It lives in memory, so on
// serverless hosting each instance counts separately; it still stops a single client
// from looping requests and running up the AI bill.
const windows = new Map<string, number[]>();

export class RateLimitError extends Error {
  constructor() {
    super('RATE_LIMITED');
  }
}

export function enforceRateLimit(key: string, limit = 20, windowMs = 60_000) {
  const now = Date.now();
  const recent = (windows.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= limit) throw new RateLimitError();
  recent.push(now);
  windows.set(key, recent);
  if (windows.size > 5_000) {
    for (const [entry, times] of windows) {
      if (times.every((time) => now - time >= windowMs)) windows.delete(entry);
    }
  }
}

export const rateLimitResponse = () =>
  Response.json(
    { error: 'Too many requests. Wait a minute and try again.' },
    { status: 429, headers: { 'Retry-After': '60' } },
  );
