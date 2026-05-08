/**
 * GET /api/transactions
 *
 * Search and filter transactions with pagination and sorting.
 *
 * Query Parameters:
 * - id: Search by transaction ID
 * - status: Filter by transaction status
 * - dateFrom: Filter by start date (ISO string)
 * - dateTo: Filter by end date (ISO string)
 * - amountMin: Filter by minimum amount
 * - amountMax: Filter by maximum amount
 * - page: Page number (default: 1)
 * - pageSize: Items per page (default: 25)
 * - sortBy: Sort field (date, amount, status)
 * - sortDirection: Sort direction (asc, desc)
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 8.1, 8.2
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
import { handleError } from "@/lib/middleware/error-handler";
import { withRequestLogger } from "@/lib/middleware/request-logger";
import type { ApiResponse, PaginationMetadata } from "@/lib/types/api";
import type { Transaction } from "@/lib/types/models";
import type { TransactionFilters } from "@/lib/types/filters";
import type { TransactionStatus } from "@/lib/types/enums";

const transactionService = new TransactionService();

async function handleGet(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  const timestamp = new Date().toISOString();

  // Rate limiting (using a default user for now)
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
    const id = searchParams.get("id");

    // If searching by ID, return single result
    if (id) {
      const transaction = await transactionService.searchById(id);
      const body: ApiResponse<Transaction[]> = {
        data: transaction ? [transaction] : [],
        metadata: {
          correlationId,
          timestamp,
          pagination: {
            page: 1,
            pageSize: 1,
            totalCount: transaction ? 1 : 0,
            totalPages: transaction ? 1 : 0,
          },
        },
        error: null,
      };
      const response = NextResponse.json(body, { status: 200 });
      setCorrelationIdHeader(response, correlationId);
      return response;
    }

    // Build filters from query params
    const filters: TransactionFilters = {};

    const status = searchParams.get("status");
    if (status) {
      filters.status = status as TransactionStatus;
    }

    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");
    if (dateFrom || dateTo) {
      filters.dateRange = {
        from: dateFrom ? new Date(dateFrom) : new Date(0),
        to: dateTo ? new Date(dateTo) : new Date(),
      };
    }

    const amountMin = searchParams.get("amountMin");
    const amountMax = searchParams.get("amountMax");
    if (amountMin || amountMax) {
      filters.amountRange = {
        min: amountMin ? Number(amountMin) : 0,
        max: amountMax ? Number(amountMax) : Number.MAX_SAFE_INTEGER,
      };
    }

    const page = searchParams.get("page");
    if (page) {
      filters.page = Number(page);
    }

    const pageSize = searchParams.get("pageSize");
    if (pageSize) {
      filters.pageSize = Number(pageSize);
    }

    const sortBy = searchParams.get("sortBy");
    if (sortBy) {
      filters.sortBy = sortBy;
    }

    const sortDirection = searchParams.get("sortDirection");
    if (sortDirection === "asc" || sortDirection === "desc") {
      filters.sortDirection = sortDirection;
    }

    const result = await transactionService.searchByFilters(filters);

    const pagination: PaginationMetadata = {
      page: result.page,
      pageSize: result.pageSize,
      totalCount: result.total,
      totalPages: result.totalPages,
    };

    const body: ApiResponse<Transaction[]> = {
      data: result.data,
      metadata: {
        correlationId,
        timestamp,
        pagination,
      },
      error: null,
    };

    const response = NextResponse.json(body, { status: 200 });
    setCorrelationIdHeader(response, correlationId);
    return response;
  } catch (error: unknown) {
    const { statusCode, body } = handleError(error, correlationId, {
      method: "GET",
      path: "/api/transactions",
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
