/**
 * GET /api/events
 *
 * Retrieve event timeline with optional filters and pagination.
 * Events are returned in reverse chronological order (newest first).
 *
 * Query Parameters:
 * - actor: Filter by actor ID
 * - actionType: Filter by action type (e.g., role_changed, alert_acknowledged)
 * - resourceType: Filter by resource type
 * - resourceId: Filter by resource ID
 * - page: Page number (default 1)
 * - pageSize: Items per page (25, 50, or 100; default 25)
 *
 * Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 7.4, 8.1
 */

import { NextRequest, NextResponse } from "next/server";
import { EventService } from "@/services/event.service";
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
import type { Event } from "@/lib/types/models";
import type { EventFilters } from "@/lib/types/filters";
import type { EventActionType } from "@/lib/types/enums";

const eventService = new EventService();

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
    const filters: EventFilters = {};

    const actor = searchParams.get("actor");
    if (actor) {
      filters.actorId = actor;
    }

    const actionType = searchParams.get("actionType");
    if (actionType) {
      filters.actionType = actionType as EventActionType;
    }

    const resourceType = searchParams.get("resourceType");
    if (resourceType) {
      filters.resourceType = resourceType;
    }

    const resourceId = searchParams.get("resourceId");
    if (resourceId) {
      filters.resourceId = resourceId;
    }

    const page = searchParams.get("page");
    if (page) {
      filters.page = Math.max(1, parseInt(page, 10) || 1);
    }

    const pageSize = searchParams.get("pageSize");
    if (pageSize) {
      const parsed = parseInt(pageSize, 10);
      // Only allow valid page sizes: 25, 50, or 100
      if (parsed === 25 || parsed === 50 || parsed === 100) {
        filters.pageSize = parsed;
      }
    }

    const result = await eventService.getEventTimeline(filters);

    const body: ApiResponse<Event[]> = {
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
      path: "/api/events",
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
