/**
 * GET /api/iam/policies — List all IAM policies with attached users
 * POST /api/iam/policies — Create a new IAM policy
 *
 * GET returns all policies with their attached user IDs and permission statements.
 * POST validates the policy document structure before saving. Returns 400 with
 * structured validation errors if the document is invalid.
 *
 * POST Request Body:
 * - name: string (policy name)
 * - policyDocument: object (policy document with version and statements)
 *
 * Requirements: 11.1, 11.2, 8.1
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
import type { IAMPolicy } from "@/lib/types/models";
import type { PolicyWithAttachments } from "@/repositories/iam.repository";

const iamService = new IAMService();

const createPolicySchema = z.object({
  name: z.string().min(1, "name is required"),
  policyDocument: z.object({}).passthrough(),
});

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
    const policies = await iamService.listPolicies();

    const body: ApiResponse<PolicyWithAttachments[]> = {
      data: policies,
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
      path: "/api/iam/policies",
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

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
    const parseResult = createPolicySchema.safeParse(rawBody);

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

    const { name, policyDocument } = parseResult.data;

    const policy = await iamService.createPolicy({
      name,
      policyDocument: policyDocument as unknown as IAMPolicy["policyDocument"],
    });

    const body: ApiResponse<IAMPolicy> = {
      data: policy,
      metadata: {
        correlationId,
        timestamp,
      },
      error: null,
    };

    const response = NextResponse.json(body, { status: 201 });
    setCorrelationIdHeader(response, correlationId);
    return response;
  } catch (error: unknown) {
    const { statusCode, body } = handleError(error, correlationId, {
      method: "POST",
      path: "/api/iam/policies",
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

export async function POST(request: NextRequest): Promise<NextResponse> {
  const handler = withRequestLogger(() => handlePost(request), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
