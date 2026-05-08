/**
 * POST /api/incidents/[id]/updates
 *
 * Add an update to an incident's timeline. Validates the request body with Zod,
 * then delegates to IncidentService.addUpdate which also records the action in the Event_Log.
 *
 * Request Body:
 * - actorId: string (UUID of the user adding the update)
 * - content: string (the update text content)
 * - statusChange?: string (optional new status for the incident)
 *
 * Requirements: 5.5, 8.1, 8.3
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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

const incidentService = new IncidentService();

const addUpdateSchema = z.object({
  actorId: z.string().min(1, "actorId is required"),
  content: z.string().min(1, "content is required"),
  statusChange: z.string().optional(),
});

async function handlePost(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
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

  const { id } = await params;

  try {
    const rawBody = await request.json();
    const parseResult = addUpdateSchema.safeParse(rawBody);

    if (!parseResult.success) {
      const details = parseResult.error.issues.map((issue) => ({
        field: issue.path.join(".") || "unknown",
        message: issue.message,
      }));

      const body: ApiResponse<null> = {
        data: null,
        metadata: { correlationId, timestamp },
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details,
        },
      };
      const response = NextResponse.json(body, { status: 400 });
      setCorrelationIdHeader(response, correlationId);
      return response;
    }

    const { actorId, content, statusChange } = parseResult.data;

    await incidentService.addUpdate(id, actorId, {
      actorId,
      content,
      statusChange,
    });

    const body: ApiResponse<{ success: true }> = {
      data: { success: true },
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
      method: "POST",
      path: `/api/incidents/${id}/updates`,
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const handler = withRequestLogger(() => handlePost(request, context), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
