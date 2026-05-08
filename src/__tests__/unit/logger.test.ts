import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createLogger, type LogLevel } from "@/lib/logger";

describe("Structured Logger", () => {
  let stdoutSpy: any;
  let stderrSpy: any;

  beforeEach(() => {
    stdoutSpy = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);
    stderrSpy = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function getLastLog(spy: any): Record<string, unknown> {
    const lastCall = spy.mock.calls[spy.mock.calls.length - 1];
    const raw = lastCall[0] as string;
    return JSON.parse(raw.trim());
  }

  describe("basic log levels", () => {
    const levels: LogLevel[] = ["debug", "info", "warn", "error"];

    it.each(levels)("outputs valid JSON for %s level", (level) => {
      const logger = createLogger();
      const correlationId = "test-corr-123";
      const message = `Test ${level} message`;

      logger[level](message, correlationId);

      const spy = level === "error" ? stderrSpy : stdoutSpy;
      expect(spy).toHaveBeenCalledOnce();

      const entry = getLastLog(spy);
      expect(entry.level).toBe(level);
      expect(entry.message).toBe(message);
      expect(entry.correlationId).toBe(correlationId);
      expect(entry.timestamp).toBeDefined();
      // Verify ISO 8601 format
      expect(new Date(entry.timestamp as string).toISOString()).toBe(
        entry.timestamp,
      );
    });

    it("writes error-level logs to stderr", () => {
      const logger = createLogger();
      logger.error("something broke", "corr-1");

      expect(stderrSpy).toHaveBeenCalledOnce();
      expect(stdoutSpy).not.toHaveBeenCalled();
    });

    it("writes non-error logs to stdout", () => {
      const logger = createLogger();
      logger.info("all good", "corr-2");

      expect(stdoutSpy).toHaveBeenCalledOnce();
      expect(stderrSpy).not.toHaveBeenCalled();
    });
  });

  describe("logRequest", () => {
    it("includes method, path, statusCode, and duration", () => {
      const logger = createLogger();
      logger.logRequest("GET", "/api/health", 200, 42, "req-corr-1");

      const entry = getLastLog(stdoutSpy);
      expect(entry.level).toBe("info");
      expect(entry.method).toBe("GET");
      expect(entry.path).toBe("/api/health");
      expect(entry.statusCode).toBe(200);
      expect(entry.duration).toBe(42);
      expect(entry.correlationId).toBe("req-corr-1");
      expect(entry.timestamp).toBeDefined();
      expect(entry.message).toContain("GET");
      expect(entry.message).toContain("/api/health");
    });

    it("outputs valid JSON", () => {
      const logger = createLogger();
      logger.logRequest("POST", "/api/transactions", 201, 150, "req-corr-2");

      const raw = (stdoutSpy.mock.calls[0][0] as string).trim();
      expect(() => JSON.parse(raw)).not.toThrow();
    });
  });

  describe("logError", () => {
    it("includes stack trace and request context", () => {
      const logger = createLogger();
      const error = new Error("Database connection failed");
      const context = {
        method: "POST",
        path: "/api/users",
        correlationId: "err-corr-1",
      };

      logger.logError(error, "err-corr-1", context);

      const entry = getLastLog(stderrSpy);
      expect(entry.level).toBe("error");
      expect(entry.message).toBe("Database connection failed");
      expect(entry.correlationId).toBe("err-corr-1");
      expect(entry.stack).toBeDefined();
      expect(typeof entry.stack).toBe("string");
      expect(entry.stack as string).toContain(
        "Error: Database connection failed",
      );
      expect(entry.requestContext).toEqual(context);
      expect(entry.timestamp).toBeDefined();
    });

    it("handles non-Error objects gracefully", () => {
      const logger = createLogger();
      const context = {
        method: "GET",
        path: "/api/alerts",
        correlationId: "err-corr-2",
      };

      logger.logError("string error", "err-corr-2", context);

      const entry = getLastLog(stderrSpy);
      expect(entry.level).toBe("error");
      expect(entry.message).toBe("string error");
      expect(entry.requestContext).toEqual(context);
    });

    it("writes to stderr", () => {
      const logger = createLogger();
      const context = {
        method: "GET",
        path: "/api/test",
        correlationId: "err-corr-3",
      };

      logger.logError(new Error("test"), "err-corr-3", context);

      expect(stderrSpy).toHaveBeenCalledOnce();
      expect(stdoutSpy).not.toHaveBeenCalled();
    });
  });

  describe("output format consistency", () => {
    it("always includes timestamp, level, correlationId, and message", () => {
      const logger = createLogger();
      const requiredFields = ["timestamp", "level", "correlationId", "message"];

      logger.debug("d", "c1");
      logger.info("i", "c2");
      logger.warn("w", "c3");
      logger.error("e", "c4");

      const allCalls = [
        ...stdoutSpy.mock.calls.map((c: any) =>
          JSON.parse((c[0] as string).trim()),
        ),
        ...stderrSpy.mock.calls.map((c: any) =>
          JSON.parse((c[0] as string).trim()),
        ),
      ];

      expect(allCalls).toHaveLength(4);
      for (const entry of allCalls) {
        for (const field of requiredFields) {
          expect(entry).toHaveProperty(field);
          expect(entry[field]).toBeDefined();
          expect(entry[field]).not.toBe("");
        }
      }
    });

    it("each log line is terminated with a newline", () => {
      const logger = createLogger();
      logger.info("test", "corr-1");

      const raw = stdoutSpy.mock.calls[0][0] as string;
      expect(raw.endsWith("\n")).toBe(true);
    });
  });
});
