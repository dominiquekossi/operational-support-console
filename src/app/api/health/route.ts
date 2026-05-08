/**
 * GET /api/health
 *
 * Health check endpoint that returns system status including
 * database connectivity and uptime.
 *
 * Returns 200 if healthy, 503 if database is not connected.
 *
 * Requirements: 15.4
 */

import { NextRequest, NextResponse } from "next/server";
import { healthCheck } from "@/lib/db";
import {
  getCorrelationId,
  setCorrelationIdHeader,
} from "@/lib/middleware/correlation-id";
import type { ApiResponse } from "@/lib/types/api";

interface HealthStatus {
  status: "healthy" | "unhealthy";
  timestamp: string;
  uptime: number;
  database: {
    connected: boolean;
    latencyMs?: number;
    error?: string;
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const correlationId = getCorrelationId(request);
  const timestamp = new Date().toISOString();

  const dbHealth = await healthCheck();

  const status: "healthy" | "unhealthy" = dbHealth.healthy
    ? "healthy"
    : "unhealthy";

  const healthStatus: HealthStatus = {
    status,
    timestamp,
    uptime: process.uptime(),
    database: {
      connected: dbHealth.healthy,
      latencyMs: dbHealth.latencyMs,
      ...(dbHealth.error ? { error: dbHealth.error } : {}),
    },
  };

  const body: ApiResponse<HealthStatus> = {
    data: healthStatus,
    metadata: {
      correlationId,
      timestamp,
    },
    error: null,
  };

  const httpStatus = dbHealth.healthy ? 200 : 503;
  const response = NextResponse.json(body, { status: httpStatus });
  setCorrelationIdHeader(response, correlationId);
  return response;
}
