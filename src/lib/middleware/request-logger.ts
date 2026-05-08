import { logger } from "@/lib/logger";
import type { RequestContext } from "@/lib/logger";
import { getCorrelationId } from "@/lib/middleware/correlation-id";
const SLOW_REQUEST_THRESHOLD_MS = 3000;

export interface RequestLoggerOptions {
  correlationId?: string;
}
export function withRequestLogger(
  handler: (request: Request) => Promise<Response> | Response,
  options?: RequestLoggerOptions,
): (request: Request) => Promise<Response> {
  return async (request: Request): Promise<Response> => {
    const startTime = Date.now();
    const url = new URL(request.url);
    const method = request.method;
    const path = url.pathname;
    const correlationId = options?.correlationId ?? getCorrelationId(request);

    const requestContext: RequestContext = {
      method,
      path,
      correlationId,
    };

    try {
      const response = await handler(request);
      const duration = Date.now() - startTime;
      const statusCode = response.status;

      // Log the request
      logger.logRequest(method, path, statusCode, duration, correlationId);

      // Emit warning if request was slow
      if (duration > SLOW_REQUEST_THRESHOLD_MS) {
        logger.warn(
          `Slow request: ${method} ${path} took ${duration}ms`,
          correlationId,
        );
      }

      return response;
    } catch (error: unknown) {
      const duration = Date.now() - startTime;

      // Log the error with full context
      logger.logError(error, correlationId, requestContext);

      // Also log the request as a 500
      logger.logRequest(method, path, 500, duration, correlationId);

      // Emit warning if request was slow (even on error)
      if (duration > SLOW_REQUEST_THRESHOLD_MS) {
        logger.warn(
          `Slow request: ${method} ${path} took ${duration}ms`,
          correlationId,
        );
      }

      // Re-throw so upstream error handlers can process it
      throw error;
    }
  };
}

export { SLOW_REQUEST_THRESHOLD_MS };
