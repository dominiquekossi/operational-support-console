/**
 * PUT /api/ai/classify/[id]/override
 *
 * Override the AI classification for a support issue.
 * Records the override in the Event_Log for future model improvement.
 *
 * Request Body:
 * - actorId: string (UUID of the user overriding the classification)
 * - category: string (one of: billing, access, fraud, technical, general)
 *
 * Requirements: 10.5, 8.1
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AIClassifierService } from "@/services/ai-classifier.service";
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

const aiClassifierService = new AIClassifierService();

const overrideClassificationSchema = z.object({
  actorId: z.string().min(1, "actorId is required"),
  category: z.enum(["billing", "access", "fraud", "technical", "general"], {
    error:
      "category must be one of: billing, access, fraud, technical, general",
  }),
});

async function handlePut(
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
    const parseResult = overrideClassificationSchema.safeParse(rawBody);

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

    const { actorId, category } = parseResult.data;

    await aiClassifierService.overrideClassification(
      id,
      actorId,
      category,
      correlationId,
    );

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
      method: "PUT",
      path: `/api/ai/classify/${id}/override`,
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const handler = withRequestLogger(() => handlePut(request, context), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
