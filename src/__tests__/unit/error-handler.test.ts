import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  BusinessError,
  ValidationBusinessError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  RateLimitError,
  TimeoutError,
  handleError,
} from "@/lib/middleware/error-handler";
import type { ErrorHandlerResult } from "@/lib/middleware/error-handler";

// Mock the logger to verify logging behavior without writing to stdout/stderr
vi.mock("@/lib/logger", () => ({
  logger: {
    logError: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    logRequest: vi.fn(),
  },
}));

import { logger } from "@/lib/logger";

describe("Error Handling Middleware", () => {
  const correlationId = "test-correlation-id-123";
  const requestContext = {
    method: "GET",
    path: "/api/transactions",
    correlationId,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("Business Error Classes", () => {
    it("ValidationBusinessError has status 400 and VALIDATION_ERROR code", () => {
      const error = new ValidationBusinessError("Invalid input");
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe("VALIDATION_ERROR");
      expect(error.message).toBe("Invalid input");
      expect(error.name).toBe("ValidationBusinessError");
    });

    it("ValidationBusinessError supports validation details", () => {
      const details = [
        { field: "email", message: "Invalid email format" },
        { field: "name", message: "Name is required" },
      ];
      const error = new ValidationBusinessError("Validation failed", details);
      expect(error.details).toEqual(details);
    });

    it("AuthenticationError has status 401 and AUTHENTICATION_ERROR code", () => {
      const error = new AuthenticationError();
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe("AUTHENTICATION_ERROR");
      expect(error.message).toBe("Authentication required");
    });

    it("AuthenticationError accepts custom message", () => {
      const error = new AuthenticationError("Token expired");
      expect(error.message).toBe("Token expired");
    });

    it("AuthorizationError has status 403 and AUTHORIZATION_ERROR code", () => {
      const error = new AuthorizationError();
      expect(error.statusCode).toBe(403);
      expect(error.code).toBe("AUTHORIZATION_ERROR");
      expect(error.message).toBe("Permission denied");
    });

    it("AuthorizationError accepts custom message", () => {
      const error = new AuthorizationError("Admin role required");
      expect(error.message).toBe("Admin role required");
    });

    it("NotFoundError has status 404 and NOT_FOUND code", () => {
      const error = new NotFoundError();
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe("NOT_FOUND");
      expect(error.message).toBe("Resource not found");
    });

    it("NotFoundError accepts custom message", () => {
      const error = new NotFoundError("Transaction abc-123 not found");
      expect(error.message).toBe("Transaction abc-123 not found");
    });

    it("RateLimitError has status 429 and RATE_LIMITED code", () => {
      const error = new RateLimitError();
      expect(error.statusCode).toBe(429);
      expect(error.code).toBe("RATE_LIMITED");
      expect(error.message).toBe("Rate limit exceeded");
    });

    it("TimeoutError has status 504 and TIMEOUT code", () => {
      const error = new TimeoutError();
      expect(error.statusCode).toBe(504);
      expect(error.code).toBe("TIMEOUT");
      expect(error.message).toBe("Request timed out");
    });

    it("all business errors extend BusinessError", () => {
      expect(new ValidationBusinessError("x")).toBeInstanceOf(BusinessError);
      expect(new AuthenticationError()).toBeInstanceOf(BusinessError);
      expect(new AuthorizationError()).toBeInstanceOf(BusinessError);
      expect(new NotFoundError()).toBeInstanceOf(BusinessError);
      expect(new RateLimitError()).toBeInstanceOf(BusinessError);
      expect(new TimeoutError()).toBeInstanceOf(BusinessError);
    });

    it("all business errors extend Error", () => {
      expect(new ValidationBusinessError("x")).toBeInstanceOf(Error);
      expect(new AuthenticationError()).toBeInstanceOf(Error);
      expect(new AuthorizationError()).toBeInstanceOf(Error);
      expect(new NotFoundError()).toBeInstanceOf(Error);
      expect(new RateLimitError()).toBeInstanceOf(Error);
      expect(new TimeoutError()).toBeInstanceOf(Error);
    });
  });

  describe("handleError", () => {
    describe("known business errors", () => {
      it("maps ValidationBusinessError to 400 with details", () => {
        const details = [
          { field: "amount", message: "Must be positive" },
          { field: "currency", message: "Invalid currency code" },
        ];
        const error = new ValidationBusinessError("Validation failed", details);

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(400);
        expect(result.body.data).toBeNull();
        expect(result.body.metadata.correlationId).toBe(correlationId);
        expect(result.body.metadata.timestamp).toBeDefined();
        expect(result.body.error).toEqual({
          code: "VALIDATION_ERROR",
          message: "Validation failed",
          details,
        });
      });

      it("maps ValidationBusinessError without details omits details field", () => {
        const error = new ValidationBusinessError("Invalid input");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(400);
        expect(result.body.error).toEqual({
          code: "VALIDATION_ERROR",
          message: "Invalid input",
        });
        expect(result.body.error!.details).toBeUndefined();
      });

      it("maps AuthenticationError to 401", () => {
        const error = new AuthenticationError("Token expired");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(401);
        expect(result.body.error).toEqual({
          code: "AUTHENTICATION_ERROR",
          message: "Token expired",
        });
      });

      it("maps AuthorizationError to 403", () => {
        const error = new AuthorizationError("Admin role required");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(403);
        expect(result.body.error).toEqual({
          code: "AUTHORIZATION_ERROR",
          message: "Admin role required",
        });
      });

      it("maps NotFoundError to 404", () => {
        const error = new NotFoundError("User not found");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(404);
        expect(result.body.error).toEqual({
          code: "NOT_FOUND",
          message: "User not found",
        });
      });

      it("maps RateLimitError to 429", () => {
        const error = new RateLimitError();

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(429);
        expect(result.body.error).toEqual({
          code: "RATE_LIMITED",
          message: "Rate limit exceeded",
        });
      });

      it("maps TimeoutError to 504", () => {
        const error = new TimeoutError("Query timed out");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(504);
        expect(result.body.error).toEqual({
          code: "TIMEOUT",
          message: "Query timed out",
        });
      });
    });

    describe("unknown/unhandled errors", () => {
      it("returns 500 for generic Error instances", () => {
        const error = new Error("Something went wrong");

        const result = handleError(error, correlationId, requestContext);

        expect(result.statusCode).toBe(500);
        expect(result.body.data).toBeNull();
        expect(result.body.metadata.correlationId).toBe(correlationId);
        expect(result.body.error).toEqual({
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
        });
      });

      it("returns 500 for non-Error thrown values (string)", () => {
        const result = handleError(
          "unexpected string error",
          correlationId,
          requestContext,
        );

        expect(result.statusCode).toBe(500);
        expect(result.body.error).toEqual({
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
        });
      });

      it("returns 500 for null thrown value", () => {
        const result = handleError(null, correlationId, requestContext);

        expect(result.statusCode).toBe(500);
        expect(result.body.error!.code).toBe("INTERNAL_ERROR");
      });

      it("returns 500 for undefined thrown value", () => {
        const result = handleError(undefined, correlationId, requestContext);

        expect(result.statusCode).toBe(500);
        expect(result.body.error!.code).toBe("INTERNAL_ERROR");
      });

      it("does not expose internal error details to client", () => {
        const error = new Error("Database connection failed: password invalid");

        const result = handleError(error, correlationId, requestContext);

        expect(result.body.error!.message).toBe("An unexpected error occurred");
        expect(
          JSON.stringify(result.body).includes("Database connection failed"),
        ).toBe(false);
      });
    });

    describe("response envelope structure", () => {
      it("always includes data as null", () => {
        const result = handleError(
          new Error("test"),
          correlationId,
          requestContext,
        );
        expect(result.body.data).toBeNull();
      });

      it("always includes correlationId in metadata", () => {
        const result = handleError(
          new Error("test"),
          correlationId,
          requestContext,
        );
        expect(result.body.metadata.correlationId).toBe(correlationId);
      });

      it("always includes timestamp in metadata", () => {
        const result = handleError(
          new Error("test"),
          correlationId,
          requestContext,
        );
        expect(result.body.metadata.timestamp).toBeDefined();
        // Verify it's a valid ISO timestamp
        expect(new Date(result.body.metadata.timestamp).toISOString()).toBe(
          result.body.metadata.timestamp,
        );
      });

      it("always includes error object with code and message", () => {
        const result = handleError(
          new Error("test"),
          correlationId,
          requestContext,
        );
        expect(result.body.error).toBeDefined();
        expect(result.body.error!.code).toBeDefined();
        expect(result.body.error!.message).toBeDefined();
      });
    });

    describe("server-side logging", () => {
      it("logs full error details for business errors", () => {
        const error = new NotFoundError("Transaction not found");

        handleError(error, correlationId, requestContext);

        expect(logger.logError).toHaveBeenCalledWith(
          error,
          correlationId,
          requestContext,
        );
      });

      it("logs full error details for unknown errors", () => {
        const error = new Error("Unexpected failure");

        handleError(error, correlationId, requestContext);

        expect(logger.logError).toHaveBeenCalledWith(
          error,
          correlationId,
          requestContext,
        );
      });

      it("logs non-Error thrown values", () => {
        handleError("string error", correlationId, requestContext);

        expect(logger.logError).toHaveBeenCalledWith(
          "string error",
          correlationId,
          requestContext,
        );
      });

      it("uses default request context when none provided", () => {
        const error = new Error("test");

        handleError(error, correlationId);

        expect(logger.logError).toHaveBeenCalledWith(error, correlationId, {
          method: "UNKNOWN",
          path: "UNKNOWN",
          correlationId,
        });
      });
    });
  });
});
