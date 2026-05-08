import { describe, it, expect } from "vitest";
import {
  getCorrelationId,
  setCorrelationIdHeader,
  withCorrelationId,
  CORRELATION_ID_HEADER,
} from "@/lib/middleware/correlation-id";

// UUID v4 regex pattern
const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("Correlation ID Middleware", () => {
  describe("getCorrelationId", () => {
    it("generates a UUID v4 when no header is present", () => {
      const request = new Request("http://localhost/api/test");

      const correlationId = getCorrelationId(request);

      expect(correlationId).toMatch(UUID_V4_REGEX);
    });

    it("passes through existing correlation ID from request header", () => {
      const existingId = "abc-123-existing-id";
      const request = new Request("http://localhost/api/test", {
        headers: { [CORRELATION_ID_HEADER]: existingId },
      });

      const correlationId = getCorrelationId(request);

      expect(correlationId).toBe(existingId);
    });

    it("generates a new ID when header is empty string", () => {
      const request = new Request("http://localhost/api/test", {
        headers: { [CORRELATION_ID_HEADER]: "" },
      });

      const correlationId = getCorrelationId(request);

      expect(correlationId).toMatch(UUID_V4_REGEX);
    });

    it("trims whitespace from existing correlation ID", () => {
      const request = new Request("http://localhost/api/test", {
        headers: { [CORRELATION_ID_HEADER]: "  my-corr-id  " },
      });

      const correlationId = getCorrelationId(request);

      expect(correlationId).toBe("my-corr-id");
    });

    it("generates a new ID when header is only whitespace", () => {
      const request = new Request("http://localhost/api/test", {
        headers: { [CORRELATION_ID_HEADER]: "   " },
      });

      const correlationId = getCorrelationId(request);

      expect(correlationId).toMatch(UUID_V4_REGEX);
    });

    it("generates unique IDs for different requests", () => {
      const request1 = new Request("http://localhost/api/test");
      const request2 = new Request("http://localhost/api/test");

      const id1 = getCorrelationId(request1);
      const id2 = getCorrelationId(request2);

      expect(id1).not.toBe(id2);
    });
  });

  describe("setCorrelationIdHeader", () => {
    it("sets the X-Correlation-ID header on the response", () => {
      const response = new Response(JSON.stringify({ data: "test" }), {
        status: 200,
      });
      const correlationId = "test-corr-456";

      setCorrelationIdHeader(response, correlationId);

      expect(response.headers.get(CORRELATION_ID_HEADER)).toBe(correlationId);
    });

    it("returns the response for chaining", () => {
      const response = new Response(null, { status: 204 });
      const correlationId = "chain-test-id";

      const result = setCorrelationIdHeader(response, correlationId);

      expect(result).toBe(response);
    });

    it("overwrites an existing correlation ID header", () => {
      const response = new Response(null, {
        headers: { [CORRELATION_ID_HEADER]: "old-id" },
      });

      setCorrelationIdHeader(response, "new-id");

      expect(response.headers.get(CORRELATION_ID_HEADER)).toBe("new-id");
    });
  });

  describe("withCorrelationId", () => {
    it("returns an object with the correlation ID", () => {
      const request = new Request("http://localhost/api/test");

      const result = withCorrelationId(request);

      expect(result).toHaveProperty("correlationId");
      expect(result.correlationId).toMatch(UUID_V4_REGEX);
    });

    it("uses existing header when present", () => {
      const existingId = "existing-corr-789";
      const request = new Request("http://localhost/api/test", {
        headers: { [CORRELATION_ID_HEADER]: existingId },
      });

      const result = withCorrelationId(request);

      expect(result.correlationId).toBe(existingId);
    });
  });

  describe("CORRELATION_ID_HEADER constant", () => {
    it("equals X-Correlation-ID", () => {
      expect(CORRELATION_ID_HEADER).toBe("X-Correlation-ID");
    });
  });
});
