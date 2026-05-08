/**
 * GET /api/events/resource/[resourceId]
 *
 * Retrieve all events for a specific resource in chronological order (oldest first).
 * This endpoint supports tracing the full history of any entity by its resource ID.
 *
 * Path Parameters:
 * - resourceId: The ID of the resource to retrieve events for
 *
 * Requirements: 6.5, 6.6, 7.4, 8.1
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

const eventService = new EventService();

async function handleGet(
  request: NextRequest,
  { params }: { params: Promise<{ resourceId: string }> },
): Promise<NextResponse> {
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

  const { resourceId } = await params;

  try {
    const events = await eventService.getEventsByResource(resourceId);

    const body: ApiResponse<Event[]> = {
      data: events,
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
      path: `/api/events/resource/${resourceId}`,
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ resourceId: string }> },
): Promise<NextResponse> {
  const handler = withRequestLogger(() => handleGet(request, context), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
