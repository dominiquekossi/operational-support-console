/**
 * GET /api/transactions/[id]
 *
 * Retrieve a single transaction by its ID.
 * Returns 404 if the transaction is not found.
 *
 * Requirements: 1.1, 1.4, 8.1, 8.2
 */

import { NextRequest, NextResponse } from "next/server";
import { TransactionService } from "@/services/transaction.service";
import {
  getCorrelationId,
  setCorrelationIdHeader,
} from "@/lib/middleware/correlation-id";
import {
  checkRateLimit,
  getRetryAfterSeconds,
} from "@/lib/middleware/rate-limiter";
import { handleError, NotFoundError } from "@/lib/middleware/error-handler";
import { withRequestLogger } from "@/lib/middleware/request-logger";
import type { ApiResponse } from "@/lib/types/api";
import type { Transaction } from "@/lib/types/models";

const transactionService = new TransactionService();

async function handleGet(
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
    const transaction = await transactionService.searchById(id);

    if (!transaction) {
      throw new NotFoundError(`Transaction not found: ${id}`);
    }

    const body: ApiResponse<Transaction> = {
      data: transaction,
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
      path: `/api/transactions/${id}`,
      correlationId,
    });
    const response = NextResponse.json(body, { status: statusCode });
    setCorrelationIdHeader(response, correlationId);
    return response;
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const handler = withRequestLogger(() => handleGet(request, context), {
    correlationId: getCorrelationId(request),
  });
  return (await handler(request)) as NextResponse;
}
