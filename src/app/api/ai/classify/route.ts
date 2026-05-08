/**
 * POST /api/ai/classify
 *
 * Classify a support issue into a category using the AI Classifier.
 *
 * Request Body:
 * - id: string (the issue ID)
 * - description: string (the issue description text)
 * - transactionId?: string (optional associated transaction ID)
 *
 * Requirements: 10.1, 8.1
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
import type { ClassificationResult } from "@/lib/types/models";

const aiClassifierService = new AIClassifierService();

const classifyIssueSchema = z.object({
  id: z.string().min(1, "id is required"),
  description: z.string().min(1, "description is required"),
  transactionId: z.string().optional(),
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
    const parseResult = classifyIssueSchema.safeParse(rawBody);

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

    const { id, description, transactionId } = parseResult.data;

    const result = await aiClassifierService.classifyIssue(
      { id, description, transactionId },
      correlationId,
    );

    const body: ApiResponse<ClassificationResult> = {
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
      path: "/api/ai/classify",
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
