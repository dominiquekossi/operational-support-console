import { logger } from "@/lib/logger";
import type { ApiResponse, ValidationError } from "@/lib/types/api";
import type { RequestContext } from "@/lib/logger";
export abstract class BusinessError extends Error {
  abstract readonly statusCode: number;
  abstract readonly code: string;
  readonly details?: ValidationError[];

  constructor(message: string, details?: ValidationError[]) {
    super(message);
    this.name = this.constructor.name;
    this.details = details;
  }
}
export class ValidationBusinessError extends BusinessError {
  readonly statusCode = 400;
  readonly code = "VALIDATION_ERROR";

  constructor(message: string, details?: ValidationError[]) {
    super(message, details);
  }
}
export class AuthenticationError extends BusinessError {
  readonly statusCode = 401;
  readonly code = "AUTHENTICATION_ERROR";

  constructor(message: string = "Authentication required") {
    super(message);
  }
}
export class AuthorizationError extends BusinessError {
  readonly statusCode = 403;
  readonly code = "AUTHORIZATION_ERROR";

  constructor(message: string = "Permission denied") {
    super(message);
  }
}
export class NotFoundError extends BusinessError {
  readonly statusCode = 404;
  readonly code = "NOT_FOUND";

  constructor(message: string = "Resource not found") {
    super(message);
  }
}
export class RateLimitError extends BusinessError {
  readonly statusCode = 429;
  readonly code = "RATE_LIMITED";

  constructor(message: string = "Rate limit exceeded") {
    super(message);
  }
}
export class TimeoutError extends BusinessError {
  readonly statusCode = 504;
  readonly code = "TIMEOUT";

  constructor(message: string = "Request timed out") {
    super(message);
  }
}
export interface ErrorHandlerResult {
  statusCode: number;
  body: ApiResponse<null>;
}
export function handleError(
  error: unknown,
  correlationId: string,
  requestContext?: RequestContext,
): ErrorHandlerResult {
  const timestamp = new Date().toISOString();

  // Log full error details server-side
  const context: RequestContext = requestContext ?? {
    method: "UNKNOWN",
    path: "UNKNOWN",
    correlationId,
  };
  logger.logError(error, correlationId, context);

  // Handle known business errors
  if (error instanceof BusinessError) {
    return {
      statusCode: error.statusCode,
      body: {
        data: null,
        metadata: {
          correlationId,
          timestamp,
        },
        error: {
          code: error.code,
          message: error.message,
          ...(error.details && error.details.length > 0
            ? { details: error.details }
            : {}),
        },
      },
    };
  }

  // Unhandled/unknown errors ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â return 500 with no internal details exposed
  return {
    statusCode: 500,
    body: {
      data: null,
      metadata: {
        correlationId,
        timestamp,
      },
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred",
      },
    },
  };
}
