/**
 * POST /api/iam/simulate
 *
 * Simulate IAM access for a user performing an action on a resource.
 * Evaluates all attached policies and returns whether access is allowed or denied.
 *
 * Request Body:
 * - userId: string (UUID of the user to simulate access for)
 * - action: string (the action to simulate, e.g. "s3:GetObject")
 * - resource: string (the resource ARN to simulate access on)
 *
 * Requirements: 11.4, 8.1
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { IAMService } from "@/services/iam.service";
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
import type { SimulationResult } from "@/lib/types/models";

const iamService = new IAMService();

const simulateAccessSchema = z.object({
  userId: z.string().min(1, "userId is required"),
  action: z.string().min(1, "action is required"),
  resource: z.string().min(1, "resource is required"),
});

async function handlePost(request: NextRequest): Promise<NextResponse> {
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
    const rawBody = await request.json();
    const parseResult = simulateAccessSchema.safeParse(rawBody);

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

    const { userId, action, resource } = parseResult.data;

    const result = await iamService.simulateAccess(userId, action, resource);

    const body: ApiResponse<SimulationResult> = {
      data: result,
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
      path: "/api/iam/simulate",
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const handler = withRequestLogger(() => handlePost(request), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
