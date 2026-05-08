import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  checkRateLimit,
  getRetryAfterSeconds,
  resetRateLimitStore,
  stopCleanup,
  getStoreSize,
  MAX_REQUESTS,
  WINDOW_MS,
} from "@/lib/middleware/rate-limiter";

describe("Rate Limiter Middleware", () => {
  beforeEach(() => {
    resetRateLimitStore();
    vi.useFakeTimers();
  });

  afterEach(() => {
    stopCleanup();
    vi.useRealTimers();
  });

  describe("checkRateLimit", () => {
    it("allows the first request from a user", async () => {
      const result = await checkRateLimit("user-1");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(MAX_REQUESTS - 1);
      expect(result.resetAt).toBeInstanceOf(Date);
    });

    it("decrements remaining count with each request", async () => {
      await checkRateLimit("user-1");
      const result = await checkRateLimit("user-1");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(MAX_REQUESTS - 2);
    });

    it("allows exactly 100 requests within a window", async () => {
      for (let i = 0; i < MAX_REQUESTS; i++) {
        const result = await checkRateLimit("user-1");
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(MAX_REQUESTS - (i + 1));
      }
    });

    it("rejects the 101st request within a window", async () => {
      for (let i = 0; i < MAX_REQUESTS; i++) {
        await checkRateLimit("user-1");
      }

      const result = await checkRateLimit("user-1");

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it("continues to reject after limit is exceeded", async () => {
      for (let i = 0; i < MAX_REQUESTS; i++) {
        await checkRateLimit("user-1");
      }

      // Multiple requests after limit should all be rejected
      const result1 = await checkRateLimit("user-1");
      const result2 = await checkRateLimit("user-1");

      expect(result1.allowed).toBe(false);
      expect(result2.allowed).toBe(false);
    });

    it("tracks users independently", async () => {
      // Exhaust user-1's limit
      for (let i = 0; i < MAX_REQUESTS; i++) {
        await checkRateLimit("user-1");
      }

      // user-2 should still be allowed
      const result = await checkRateLimit("user-2");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(MAX_REQUESTS - 1);
    });

    it("resets the window after 60 seconds", async () => {
      // Use up all requests
      for (let i = 0; i < MAX_REQUESTS; i++) {
        await checkRateLimit("user-1");
      }

      const rejected = await checkRateLimit("user-1");
      expect(rejected.allowed).toBe(false);

      // Advance time past the window
      vi.advanceTimersByTime(WINDOW_MS);

      const result = await checkRateLimit("user-1");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(MAX_REQUESTS - 1);
    });

    it("provides correct resetAt timestamp", async () => {
      const now = Date.now();
      const result = await checkRateLimit("user-1");

      const expectedReset = new Date(now + WINDOW_MS);
      expect(result.resetAt.getTime()).toBe(expectedReset.getTime());
    });

    it("maintains consistent resetAt within the same window", async () => {
      const result1 = await checkRateLimit("user-1");

      // Advance 10 seconds within the window
      vi.advanceTimersByTime(10_000);

      const result2 = await checkRateLimit("user-1");

      expect(result1.resetAt.getTime()).toBe(result2.resetAt.getTime());
    });

    it("returns remaining 0 when limit is exactly reached", async () => {
      for (let i = 0; i < MAX_REQUESTS - 1; i++) {
        await checkRateLimit("user-1");
      }

      const result = await checkRateLimit("user-1");

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(0);
    });
  });

  describe("getRetryAfterSeconds", () => {
    it("returns seconds until reset time", () => {
      const resetAt = new Date(Date.now() + 30_000); // 30 seconds from now

      const seconds = getRetryAfterSeconds(resetAt);

      expect(seconds).toBe(30);
    });

    it("returns at least 1 second even if reset is imminent", () => {
      const resetAt = new Date(Date.now() + 100); // 100ms from now

      const seconds = getRetryAfterSeconds(resetAt);

      expect(seconds).toBe(1);
    });

    it("returns 1 if reset time has already passed", () => {
      const resetAt = new Date(Date.now() - 1000); // 1 second ago

      const seconds = getRetryAfterSeconds(resetAt);

      expect(seconds).toBe(1);
    });

    it("rounds up partial seconds", () => {
      const resetAt = new Date(Date.now() + 1500); // 1.5 seconds

      const seconds = getRetryAfterSeconds(resetAt);

      expect(seconds).toBe(2);
    });
  });

  describe("memory cleanup", () => {
    it("removes expired entries after cleanup runs", async () => {
      await checkRateLimit("user-1");
      await checkRateLimit("user-2");

      expect(getStoreSize()).toBe(2);

      // Advance past the window + cleanup interval
      vi.advanceTimersByTime(WINDOW_MS + 1);

      expect(getStoreSize()).toBe(0);
    });

    it("preserves active entries during cleanup", async () => {
      await checkRateLimit("user-1");

      // Advance halfway through the window
      vi.advanceTimersByTime(WINDOW_MS / 2);

      // user-2 starts a new window
      await checkRateLimit("user-2");

      // Advance to trigger cleanup (user-1's window expires, user-2's doesn't)
      vi.advanceTimersByTime(WINDOW_MS / 2 + 1);

      // user-1 should be cleaned up, user-2 should remain
      expect(getStoreSize()).toBe(1);
    });
  });

  describe("constants", () => {
    it("MAX_REQUESTS is 100", () => {
      expect(MAX_REQUESTS).toBe(100);
    });

    it("WINDOW_MS is 60000 (60 seconds)", () => {
      expect(WINDOW_MS).toBe(60_000);
    });
  });
});
