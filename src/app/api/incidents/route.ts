/**
 * GET /api/incidents
 *
 * Retrieve incidents with optional filters for severity, status, and date range.
 * Returns paginated results sorted by started_at descending.
 *
 * Query Parameters:
 * - severity: Filter by incident severity (critical, warning, info)
 * - status: Filter by incident status (active, investigating, resolved)
 * - dateFrom: Filter by start date (ISO string)
 * - dateTo: Filter by end date (ISO string)
 * - page: Page number (default 1)
 * - pageSize: Items per page (default 25)
 *
 * Requirements: 5.1, 5.6, 8.1
 */

import { NextRequest, NextResponse } from "next/server";
import { IncidentService } from "@/services/incident.service";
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
import type { Incident } from "@/lib/types/models";
import type { IncidentFilters } from "@/lib/types/filters";
import type { AlertSeverity, IncidentStatus } from "@/lib/types/enums";

const incidentService = new IncidentService();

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
    const filters: IncidentFilters = {};

    const severity = searchParams.get("severity");
    if (severity) {
      filters.severity = severity as AlertSeverity;
    }

    const status = searchParams.get("status");
    if (status) {
      filters.status = status as IncidentStatus;
    }

    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    if (dateFrom || dateTo) {
      filters.dateRange = {
        from: dateFrom ? new Date(dateFrom) : new Date(0),
        to: dateTo ? new Date(dateTo) : new Date(),
      };
    }

    const page = searchParams.get("page");
    if (page) {
      filters.page = Math.max(1, parseInt(page, 10) || 1);
    }

    const pageSize = searchParams.get("pageSize");
    if (pageSize) {
      filters.pageSize = Math.max(1, parseInt(pageSize, 10) || 25);
    }

    const result = await incidentService.listIncidents(filters);

    const body: ApiResponse<Incident[]> = {
      data: result.data,
      metadata: {
        correlationId,
        timestamp,
        pagination: {
          page: result.page,
          pageSize: result.pageSize,
          totalCount: result.total,
          totalPages: result.totalPages,
        },
      },
      error: null,
    };

    const response = NextResponse.json(body, { status: 200 });
    setCorrelationIdHeader(response, correlationId);
    return response;
  } catch (error: unknown) {
    const { statusCode, body } = handleError(error, correlationId, {
      method: "GET",
      path: "/api/incidents",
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
