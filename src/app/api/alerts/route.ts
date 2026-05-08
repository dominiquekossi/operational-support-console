/**
 * GET /api/alerts
 *
 * Retrieve active alerts with optional filters for severity, source system, and time range.
 * Alerts are returned sorted by severity (critical > warning > info).
 *
 * Query Parameters:
 * - severity: Filter by alert severity (critical, warning, info)
 * - sourceSystem: Filter by source system name
 * - timeFrom: Filter by start time (ISO string)
 * - timeTo: Filter by end time (ISO string)
 *
 * Requirements: 4.1, 4.3, 4.6, 8.1
 */

import { NextRequest, NextResponse } from "next/server";
import { AlertService } from "@/services/alert.service";
import {
  getCorrelationId,
  setCorrelationIdHeader,
} from "@/lib/middleware/correlation-id";
import {
  checkRateLimit,
  getRetryAfterSeconds,
} from "@/lib/middleware/rate-limiter";
import { handleError } from "@/lib/middleware/error-handler";
import { withRequestLogger } from "@/lib/middleware/request-logger";
import type { ApiResponse } from "@/lib/types/api";
import type { Alert } from "@/lib/types/models";
import type { AlertFilters } from "@/lib/types/filters";
import type { AlertSeverity } from "@/lib/types/enums";

const alertService = new AlertService();

async function handleGet(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  const timestamp = new Date().toISOString();

  // Rate limiting
  const rateLimitResult = await checkRateLimit("default-user");
  if (!rateLimitResult.allowed) {
    const retryAfter = getRetryAfterSeconds(rateLimitResult.resetAt);
    const body: ApiResponse<null> = {
      data: null,
      metadata: { correlationId, timestamp },
      error: {
        code: "RATE_LIMITED",
        message: "Rate limit exceeded",
      },
    };
    const response = NextResponse.json(body, { status: 429 });
    response.headers.set("Retry-After", String(retryAfter));
    setCorrelationIdHeader(response, correlationId);
    return response;
  }

  try {
    const searchParams = request.nextUrl.searchParams;

    // Build filters from query params
    const filters: AlertFilters = {};

    const severity = searchParams.get("severity");
    if (severity) {
      filters.severity = severity as AlertSeverity;
    }

    const sourceSystem = searchParams.get("sourceSystem");
    if (sourceSystem) {
      filters.sourceSystem = sourceSystem;
    }

    const timeFrom = searchParams.get("timeFrom");
    const timeTo = searchParams.get("timeTo");
    if (timeFrom || timeTo) {
      filters.timeRange = {
        from: timeFrom ? new Date(timeFrom) : new Date(0),
        to: timeTo ? new Date(timeTo) : new Date(),
      };
    }

    const alerts = await alertService.getActiveAlerts(filters);

    const body: ApiResponse<Alert[]> = {
      data: alerts,
      metadata: {
        correlationId,
        timestamp,
      },
      error: null,
    };

    const response = NextResponse.json(body, { status: 200 });
    setCorrelationIdHeader(response, correlationId);
    return response;
  } catch (error: unknown) {
    const { statusCode, body } = handleError(error, correlationId, {
      method: "GET",
      path: "/api/alerts",
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const handler = withRequestLogger(() => handleGet(request), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
