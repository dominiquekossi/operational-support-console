import { queryOne, queryRows } from "@/lib/db";
import type { Transaction, TransactionStep } from "@/lib/types/models";
import type { TransactionFilters, DateRange } from "@/lib/types/filters";
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
interface TransactionRow {
  id: string;
  amount: string;
  currency: string;
  status: string;
  created_at: string;
  payer_id: string;
  payee_id: string;
  metadata: Record<string, unknown>;
}
interface TransactionStepRow {
  id: string;
  transaction_id: string;
  step_name: string;
  status: string;
  error_code: string | null;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  sequence_order: number;
}
const DEFAULT_PAGE_SIZE = 20;
const SORT_COLUMN_MAP: Record<string, string> = {
  date: "created_at",
  amount: "amount",
  status: "status",
};
function mapRowToTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    amount: Number(row.amount),
    currency: row.currency,
    status: row.status as Transaction["status"],
    createdAt: new Date(row.created_at),
    payerId: row.payer_id,
    payeeId: row.payee_id,
    metadata: row.metadata ?? {},
  };
}
function mapRowToTransactionStep(row: TransactionStepRow): TransactionStep {
  return {
    id: row.id,
    transactionId: row.transaction_id,
    stepName: row.step_name,
    status: row.status as TransactionStep["status"],
    errorCode: row.error_code ?? undefined,
    errorMessage: row.error_message ?? undefined,
    startedAt: new Date(row.started_at),
    completedAt: row.completed_at ? new Date(row.completed_at) : undefined,
    sequenceOrder: row.sequence_order,
  };
}

export class TransactionRepository {
  async findById(id: string): Promise<Transaction | null> {
    const row = await queryOne<TransactionRow>(
      `SELECT * FROM transactions WHERE id = $1`,
      [id],
    );

    if (!row) {
      return null;
    }

    return mapRowToTransaction(row);
  }
  async findByFilters(
    filters: TransactionFilters,
  ): Promise<PaginatedResult<Transaction>> {
    const pageSize = filters.pageSize ?? DEFAULT_PAGE_SIZE;
    const page = Math.max(1, filters.page ?? 1);
    const offset = (page - 1) * pageSize;

    const { whereClause, params } = this.buildWhereClause(filters);

    // Get total count for pagination metadata
    const countResult = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count FROM transactions${whereClause}`,
      params,
    );
    const total = Number(countResult?.count ?? 0);

    // Build ORDER BY clause
    const orderBy = this.buildOrderByClause(
      filters.sortBy,
      filters.sortDirection,
    );

    // Get paginated results
    const paramIndex = params.length;
    const rows = await queryRows<TransactionRow>(
      `SELECT * FROM transactions${whereClause} ${orderBy} LIMIT $${paramIndex + 1} OFFSET $${paramIndex + 2}`,
      [...params, pageSize, offset],
    );

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: rows.map(mapRowToTransaction),
      total,
      page,
      pageSize,
      totalPages,
    };
  }
  async findByUserInTimeWindow(
    userId: string,
    dateRange: DateRange,
  ): Promise<Transaction[]> {
    const rows = await queryRows<TransactionRow>(
      `SELECT * FROM transactions
       WHERE (payer_id = $1 OR payee_id = $1)
         AND created_at >= $2
         AND created_at <= $3
       ORDER BY created_at DESC`,
      [userId, dateRange.from, dateRange.to],
    );

    return rows.map(mapRowToTransaction);
  }
  async getTransactionSteps(transactionId: string): Promise<TransactionStep[]> {
    const rows = await queryRows<TransactionStepRow>(
      `SELECT * FROM transaction_steps WHERE transaction_id = $1 ORDER BY sequence_order ASC`,
      [transactionId],
    );

    return rows.map(mapRowToTransactionStep);
  }
  private buildWhereClause(filters: TransactionFilters): {
    whereClause: string;
    params: unknown[];
  } {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.dateRange) {
      params.push(filters.dateRange.from);
      conditions.push(`created_at >= $${params.length}`);
      params.push(filters.dateRange.to);
      conditions.push(`created_at <= $${params.length}`);
    }

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }

    if (filters.amountRange) {
      if (filters.amountRange.min !== undefined) {
        params.push(filters.amountRange.min);
        conditions.push(`amount >= $${params.length}`);
      }
      if (filters.amountRange.max !== undefined) {
        params.push(filters.amountRange.max);
        conditions.push(`amount <= $${params.length}`);
      }
    }

    if (filters.payerId) {
      params.push(filters.payerId);
      conditions.push(`payer_id = $${params.length}`);
    }

    if (filters.payeeId) {
      params.push(filters.payeeId);
      conditions.push(`payee_id = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";

    return { whereClause, params };
  }
  private buildOrderByClause(
    sortBy?: string,
    sortDirection?: "asc" | "desc",
  ): string {
    const column = SORT_COLUMN_MAP[sortBy ?? ""] ?? "created_at";
    const direction = sortDirection === "asc" ? "ASC" : "DESC";
    return `ORDER BY ${column} ${direction}`;
  }
}
