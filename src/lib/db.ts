import { Pool, type PoolConfig, type QueryResult } from "pg";
import { logger } from "./logger";

const STATEMENT_TIMEOUT_MS = 10_000;
const CORRELATION_ID = "db-module";

export function buildPoolConfig(): PoolConfig {
  const baseConfig: PoolConfig = {
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 2_000,
    statement_timeout: STATEMENT_TIMEOUT_MS,
  };

  if (process.env.DATABASE_URL) {
    return {
      ...baseConfig,
      connectionString: process.env.DATABASE_URL,
    };
  }

  return {
    ...baseConfig,
    host: process.env.PG_HOST || "localhost",
    port: parseInt(process.env.PG_PORT || "5432", 10),
    database: process.env.PG_DATABASE || "ops_console",
    user: process.env.PG_USER || "postgres",
    password: process.env.PG_PASSWORD || "",
  };
}

export const pool = new Pool(buildPoolConfig());

// Log pool-level errors so they don't crash the process
pool.on("error", (err: Error) => {
  logger.error(`Unexpected pool error: ${err.message}`, CORRELATION_ID);
});

export async function query<T extends object = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<QueryResult<T>> {
  try {
    const result = await pool.query<T>(text, params);
    return result;
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logger.error(`Query failed: ${err.message}`, CORRELATION_ID);
    throw error;
  }
}

export async function queryRows<T extends object = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T[]> {
  const result = await query<T>(text, params);
  return result.rows;
}

export async function queryOne<T extends object = Record<string, unknown>>(
  text: string,
  params?: unknown[],
): Promise<T | null> {
  const result = await query<T>(text, params);
  return result.rows[0] ?? null;
}

export interface HealthCheckResult {
  healthy: boolean;
  latencyMs: number;
  error?: string;
}

export async function healthCheck(): Promise<HealthCheckResult> {
  const start = Date.now();
  try {
    await pool.query("SELECT 1");
    const latencyMs = Date.now() - start;
    return { healthy: true, latencyMs };
  } catch (error) {
    const latencyMs = Date.now() - start;
    const err = error instanceof Error ? error : new Error(String(error));
    logger.error(`Health check failed: ${err.message}`, CORRELATION_ID);
    return { healthy: false, latencyMs, error: err.message };
  }
}

export default pool;
