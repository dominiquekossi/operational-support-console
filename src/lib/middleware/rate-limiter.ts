const MAX_REQUESTS = 100;
const WINDOW_MS = 60 * 1000; // 60 seconds

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

interface WindowEntry {
  count: number;
  windowStart: number;
}
const store = new Map<string, WindowEntry>();
let cleanupInterval: ReturnType<typeof setInterval> | null = null;
function startCleanup(): void {
  if (cleanupInterval !== null) return;
  cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [userId, entry] of store) {
      if (now - entry.windowStart >= WINDOW_MS) {
        store.delete(userId);
      }
    }
  }, WINDOW_MS);
  // Allow the process to exit without waiting for this interval
  if (
    cleanupInterval &&
    typeof cleanupInterval === "object" &&
    "unref" in cleanupInterval
  ) {
    cleanupInterval.unref();
  }
}
export async function checkRateLimit(userId: string): Promise<RateLimitResult> {
  startCleanup();

  const now = Date.now();
  const entry = store.get(userId);

  // No existing entry or window expired Ã¢â‚¬â€ start a new window
  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    const windowStart = now;
    store.set(userId, { count: 1, windowStart });
    return {
      allowed: true,
      remaining: MAX_REQUESTS - 1,
      resetAt: new Date(windowStart + WINDOW_MS),
    };
  }

  // Within current window
  const resetAt = new Date(entry.windowStart + WINDOW_MS);

  if (entry.count >= MAX_REQUESTS) {
    // Limit exceeded
    return {
      allowed: false,
      remaining: 0,
      resetAt,
    };
  }

  // Increment and allow
  entry.count += 1;
  return {
    allowed: true,
    remaining: MAX_REQUESTS - entry.count,
    resetAt,
  };
}
export function getRetryAfterSeconds(resetAt: Date): number {
  const seconds = Math.ceil((resetAt.getTime() - Date.now()) / 1000);
  return Math.max(seconds, 1);
}
export function resetRateLimitStore(): void {
  store.clear();
}
export function stopCleanup(): void {
  if (cleanupInterval !== null) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
}
export function getStoreSize(): number {
  return store.size;
}

export { MAX_REQUESTS, WINDOW_MS };
