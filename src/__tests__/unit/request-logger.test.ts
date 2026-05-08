import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  withRequestLogger,
  SLOW_REQUEST_THRESHOLD_MS,
} from "@/lib/middleware/request-logger";

describe("Request Logger Middleware", () => {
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

  function getLogEntries(spy: any): Record<string, unknown>[] {
    return spy.mock.calls.map((call: any) =>
      JSON.parse((call[0] as string).trim()),
    );
  }

  function getLastLog(spy: any): Record<string, unknown> {
    const calls = spy.mock.calls;
    return JSON.parse((calls[calls.length - 1][0] as string).trim());
  }

  describe("successful requests", () => {
    it("logs method, path, status code, duration, and correlation ID", async () => {
      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "test-corr-1",
      });
      const request = new Request("http://localhost/api/health");

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.method).toBe("GET");
      expect(entry.path).toBe("/api/health");
      expect(entry.statusCode).toBe(200);
      expect(entry.duration).toBeTypeOf("number");
      expect(entry.duration).toBeGreaterThanOrEqual(0);
      expect(entry.correlationId).toBe("test-corr-1");
      expect(entry.level).toBe("info");
    });

    it("returns the original response from the handler", async () => {
      const body = JSON.stringify({ data: "test" });
      const handler = async () =>
        new Response(body, {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-2",
      });
      const request = new Request("http://localhost/api/users", {
        method: "POST",
      });

      const response = await wrapped(request);

      expect(response.status).toBe(201);
      expect(await response.text()).toBe(body);
    });

    it("logs POST method correctly", async () => {
      const handler = async () => new Response(null, { status: 201 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-post",
      });
      const request = new Request("http://localhost/api/transactions", {
        method: "POST",
      });

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.method).toBe("POST");
      expect(entry.path).toBe("/api/transactions");
      expect(entry.statusCode).toBe(201);
    });

    it("measures duration accurately", async () => {
      const handler = async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return new Response("OK", { status: 200 });
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-duration",
      });
      const request = new Request("http://localhost/api/test");

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.duration).toBeGreaterThanOrEqual(40); // allow some timing variance
      expect(entry.duration).toBeLessThan(200);
    });
  });

  describe("slow request warning", () => {
    it("emits warning when duration exceeds 3 seconds", async () => {
      // Mock Date.now to simulate slow request
      const originalDateNow = Date.now;
      let callCount = 0;
      vi.spyOn(Date, "now").mockImplementation(() => {
        callCount++;
        // First call is start time, second call is end time
        if (callCount === 1) return 1000;
        return 1000 + 3500; // 3500ms duration
      });

      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-slow",
      });
      const request = new Request("http://localhost/api/slow-endpoint");

      await wrapped(request);

      const entries = getLogEntries(stdoutSpy);
      // Should have request log + warning
      expect(entries.length).toBe(2);

      const warningEntry = entries.find((e) => e.level === "warn");
      expect(warningEntry).toBeDefined();
      expect(warningEntry!.message).toContain("Slow request");
      expect(warningEntry!.message).toContain("GET");
      expect(warningEntry!.message).toContain("/api/slow-endpoint");
      expect(warningEntry!.message).toContain("3500ms");
      expect(warningEntry!.correlationId).toBe("corr-slow");

      Date.now = originalDateNow;
    });

    it("does not emit warning when duration is exactly 3 seconds", async () => {
      let callCount = 0;
      vi.spyOn(Date, "now").mockImplementation(() => {
        callCount++;
        if (callCount === 1) return 1000;
        return 1000 + 3000; // exactly 3000ms
      });

      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-exact",
      });
      const request = new Request("http://localhost/api/test");

      await wrapped(request);

      const entries = getLogEntries(stdoutSpy);
      // Should only have the request log, no warning
      expect(entries.length).toBe(1);
      expect(entries[0].level).toBe("info");
    });

    it("does not emit warning for fast requests", async () => {
      let callCount = 0;
      vi.spyOn(Date, "now").mockImplementation(() => {
        callCount++;
        if (callCount === 1) return 1000;
        return 1000 + 100; // 100ms
      });

      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-fast",
      });
      const request = new Request("http://localhost/api/test");

      await wrapped(request);

      const entries = getLogEntries(stdoutSpy);
      expect(entries.length).toBe(1);
      expect(entries[0].level).toBe("info");
    });

    it("has threshold set to 3000ms", () => {
      expect(SLOW_REQUEST_THRESHOLD_MS).toBe(3000);
    });
  });

  describe("error handling", () => {
    it("logs error with stack trace, correlation ID, and request context", async () => {
      const testError = new Error("Database connection failed");
      const handler = async () => {
        throw testError;
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-err-1",
      });
      const request = new Request("http://localhost/api/users", {
        method: "POST",
      });

      await expect(wrapped(request)).rejects.toThrow(
        "Database connection failed",
      );

      // Error log should be in stderr
      const errorEntries = getLogEntries(stderrSpy);
      expect(errorEntries.length).toBeGreaterThanOrEqual(1);

      const errorEntry = errorEntries.find((e) => e.level === "error");
      expect(errorEntry).toBeDefined();
      expect(errorEntry!.message).toBe("Database connection failed");
      expect(errorEntry!.correlationId).toBe("corr-err-1");
      expect(errorEntry!.stack).toBeDefined();
      expect(errorEntry!.stack as string).toContain(
        "Database connection failed",
      );
      expect(errorEntry!.requestContext).toEqual({
        method: "POST",
        path: "/api/users",
        correlationId: "corr-err-1",
      });
    });

    it("logs the request as 500 when handler throws", async () => {
      const handler = async () => {
        throw new Error("Unexpected failure");
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-err-2",
      });
      const request = new Request("http://localhost/api/alerts");

      await expect(wrapped(request)).rejects.toThrow("Unexpected failure");

      // Request log (500) should be in stdout
      const stdoutEntries = getLogEntries(stdoutSpy);
      const requestLog = stdoutEntries.find(
        (e) => e.method === "GET" && e.statusCode === 500,
      );
      expect(requestLog).toBeDefined();
      expect(requestLog!.path).toBe("/api/alerts");
      expect(requestLog!.correlationId).toBe("corr-err-2");
    });

    it("re-throws the error for upstream handlers", async () => {
      const originalError = new Error("Should propagate");
      const handler = async () => {
        throw originalError;
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-err-3",
      });
      const request = new Request("http://localhost/api/test");

      await expect(wrapped(request)).rejects.toBe(originalError);
    });

    it("handles non-Error objects thrown by handler", async () => {
      const handler = async () => {
        throw "string error";
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-err-4",
      });
      const request = new Request("http://localhost/api/test");

      await expect(wrapped(request)).rejects.toBe("string error");

      const errorEntries = getLogEntries(stderrSpy);
      expect(errorEntries.length).toBeGreaterThanOrEqual(1);
      const errorEntry = errorEntries.find((e) => e.level === "error");
      expect(errorEntry).toBeDefined();
      expect(errorEntry!.correlationId).toBe("corr-err-4");
    });

    it("emits slow request warning on error when duration exceeds threshold", async () => {
      let callCount = 0;
      vi.spyOn(Date, "now").mockImplementation(() => {
        callCount++;
        if (callCount === 1) return 1000;
        return 1000 + 4000; // 4000ms
      });

      const handler = async () => {
        throw new Error("Slow failure");
      };
      const wrapped = withRequestLogger(handler, {
        correlationId: "corr-slow-err",
      });
      const request = new Request("http://localhost/api/slow");

      await expect(wrapped(request)).rejects.toThrow("Slow failure");

      const stdoutEntries = getLogEntries(stdoutSpy);
      const warningEntry = stdoutEntries.find((e) => e.level === "warn");
      expect(warningEntry).toBeDefined();
      expect(warningEntry!.message).toContain("Slow request");
      expect(warningEntry!.correlationId).toBe("corr-slow-err");
    });
  });

  describe("correlation ID handling", () => {
    it("uses provided correlation ID from options", async () => {
      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler, {
        correlationId: "explicit-corr-id",
      });
      const request = new Request("http://localhost/api/test");

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.correlationId).toBe("explicit-corr-id");
    });

    it("extracts correlation ID from request header when not provided in options", async () => {
      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler);
      const request = new Request("http://localhost/api/test", {
        headers: { "X-Correlation-ID": "header-corr-id" },
      });

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.correlationId).toBe("header-corr-id");
    });

    it("generates a correlation ID when none is provided", async () => {
      const handler = async () => new Response("OK", { status: 200 });
      const wrapped = withRequestLogger(handler);
      const request = new Request("http://localhost/api/test");

      await wrapped(request);

      const entry = getLastLog(stdoutSpy);
      expect(entry.correlationId).toBeDefined();
      expect(entry.correlationId).not.toBe("");
    });
  });
});
