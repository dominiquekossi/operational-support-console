/**
 * PUT /api/users/[id]/role
 *
 * Assign a new role to a user. Validates that the actor has sufficient
 * permissions and that the role is valid.
 *
 * Request Body:
 * - role: string (one of: admin, support_engineer, viewer, auditor)
 * - actorId: string (UUID of the user performing the action)
 *
 * Requirements: 3.2, 3.3, 3.4, 3.5, 8.1, 8.3
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RoleService } from "@/services/role.service";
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
import type { RoleChangeResult } from "@/services/role.service";

const roleService = new RoleService();

const assignRoleSchema = z.object({
  role: z.enum(["admin", "support_engineer", "viewer", "auditor"], {
    message: "Role must be one of: admin, support_engineer, viewer, auditor",
  }),
  actorId: z.string().min(1, "actorId is required"),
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
    const parseResult = assignRoleSchema.safeParse(rawBody);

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

    const { role, actorId } = parseResult.data;
    const result = await roleService.assignRole(actorId, id, role);

    const body: ApiResponse<RoleChangeResult> = {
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
      method: "PUT",
      path: `/api/users/${id}/role`,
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
