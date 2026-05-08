import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the database module
const mockQueryOne = vi.fn();
const mockQueryRows = vi.fn();

vi.mock("@/lib/db", () => ({
  query: vi.fn(),
  queryOne: (...args: unknown[]) => mockQueryOne(...args),
  queryRows: (...args: unknown[]) => mockQueryRows(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import { TransactionRepository } from "@/repositories/transaction.repository";
import type { TransactionFilters } from "@/lib/types/filters";

describe("TransactionRepository", () => {
  let repository: TransactionRepository;

  const sampleTransactionRow = {
    id: "txn-001",
    amount: "150.50",
    currency: "USD",
    status: "completed",
    created_at: "2024-01-15T10:30:00.000Z",
    payer_id: "user-123",
    payee_id: "user-456",
    metadata: { reference: "INV-001" },
  };

  const sampleStepRow = {
    id: "step-001",
    transaction_id: "txn-001",
    step_name: "validation",
    status: "success",
    error_code: null,
    error_message: null,
    started_at: "2024-01-15T10:30:00.000Z",
    completed_at: "2024-01-15T10:30:01.000Z",
    sequence_order: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new TransactionRepository();
  });

  describe("findById", () => {
    it("returns a mapped transaction when found", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleTransactionRow);

      const result = await repository.findById("txn-001");

      expect(result).toEqual({
        id: "txn-001",
        amount: 150.5,
        currency: "USD",
        status: "completed",
        createdAt: new Date("2024-01-15T10:30:00.000Z"),
        payerId: "user-123",
        payeeId: "user-456",
        metadata: { reference: "INV-001" },
      });
    });

    it("returns null when transaction is not found", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.findById("nonexistent");

      expect(result).toBeNull();
    });

    it("queries by id parameter", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.findById("txn-abc");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("WHERE id = $1"),
        ["txn-abc"],
      );
    });
  });

  describe("findByFilters", () => {
    it("returns paginated results with correct metadata", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "45" });
      mockQueryRows.mockResolvedValueOnce([sampleTransactionRow]);

      const result = await repository.findByFilters({
        page: 1,
        pageSize: 20,
      });

      expect(result.total).toBe(45);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.totalPages).toBe(3);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe("txn-001");
    });

    it("filters by date range", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-01");
      const to = new Date("2024-01-31");

      await repository.findByFilters({
        dateRange: { from, to },
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("created_at >= $1"),
        expect.arrayContaining([from, to]),
      );
      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("created_at <= $2"),
        expect.arrayContaining([from, to]),
      );
    });

    it("filters by status", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "5" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ status: "failed" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("status = $"),
        expect.arrayContaining(["failed"]),
      );
    });

    it("filters by amount range", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "3" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        amountRange: { min: 100, max: 500 },
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("amount >= $"),
        expect.arrayContaining([100, 500]),
      );
      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("amount <= $"),
        expect.arrayContaining([100, 500]),
      );
    });

    it("filters by payerId", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "2" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ payerId: "user-123" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("payer_id = $"),
        expect.arrayContaining(["user-123"]),
      );
    });

    it("filters by payeeId", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "2" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ payeeId: "user-456" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("payee_id = $"),
        expect.arrayContaining(["user-456"]),
      );
    });

    it("combines multiple filters", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        status: "failed",
        amountRange: { min: 50, max: 200 },
        payerId: "user-123",
      });

      const countQuery = mockQueryOne.mock.calls[0][0];
      expect(countQuery).toContain("status = $");
      expect(countQuery).toContain("amount >= $");
      expect(countQuery).toContain("amount <= $");
      expect(countQuery).toContain("payer_id = $");
    });

    it("sorts by date ascending", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        sortBy: "date",
        sortDirection: "asc",
      });

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at ASC"),
        expect.any(Array),
      );
    });

    it("sorts by amount descending", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        sortBy: "amount",
        sortDirection: "desc",
      });

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY amount DESC"),
        expect.any(Array),
      );
    });

    it("sorts by status", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        sortBy: "status",
        sortDirection: "asc",
      });

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY status ASC"),
        expect.any(Array),
      );
    });

    it("defaults to created_at DESC when no sort specified", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({});

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at DESC"),
        expect.any(Array),
      );
    });

    it("defaults to page 1 and pageSize 20 when not specified", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "50" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({});

      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.totalPages).toBe(3);

      // Verify LIMIT and OFFSET params
      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(20); // LIMIT
      expect(params[params.length - 1]).toBe(0); // OFFSET
    });

    it("calculates correct offset for page 2", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "100" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ page: 2, pageSize: 20 });

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(20); // LIMIT
      expect(params[params.length - 1]).toBe(20); // OFFSET = (2-1) * 20
    });

    it("treats page < 1 as page 1", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "50" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({ page: 0 });

      expect(result.page).toBe(1);
      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 1]).toBe(0); // OFFSET = 0
    });

    it("handles zero total count", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "0" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({});

      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
      expect(result.data).toEqual([]);
    });

    it("returns no results with empty WHERE when no filters provided", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "100" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({});

      const countQuery = mockQueryOne.mock.calls[0][0];
      expect(countQuery).not.toContain("WHERE");
    });
  });

  describe("findByUserInTimeWindow", () => {
    it("returns transactions for user as payer or payee within date range", async () => {
      mockQueryRows.mockResolvedValueOnce([
        sampleTransactionRow,
        { ...sampleTransactionRow, id: "txn-002", payee_id: "user-123" },
      ]);

      const from = new Date("2024-01-14T10:30:00.000Z");
      const to = new Date("2024-01-15T10:30:00.000Z");

      const result = await repository.findByUserInTimeWindow("user-123", {
        from,
        to,
      });

      expect(result).toHaveLength(2);
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("payer_id = $1 OR payee_id = $1"),
        ["user-123", from, to],
      );
    });

    it("filters by date range", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-01");
      const to = new Date("2024-01-31");

      await repository.findByUserInTimeWindow("user-123", { from, to });

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("created_at >= $2"),
        expect.arrayContaining([from]),
      );
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("created_at <= $3"),
        expect.arrayContaining([to]),
      );
    });

    it("returns results ordered by created_at DESC", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByUserInTimeWindow("user-123", {
        from: new Date(),
        to: new Date(),
      });

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at DESC"),
        expect.any(Array),
      );
    });

    it("returns empty array when no transactions found", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByUserInTimeWindow("user-999", {
        from: new Date(),
        to: new Date(),
      });

      expect(result).toEqual([]);
    });
  });

  describe("getTransactionSteps", () => {
    it("returns steps ordered by sequence_order ASC", async () => {
      const steps = [
        { ...sampleStepRow, sequence_order: 1, step_name: "validation" },
        {
          ...sampleStepRow,
          id: "step-002",
          sequence_order: 2,
          step_name: "authorization",
        },
        {
          ...sampleStepRow,
          id: "step-003",
          sequence_order: 3,
          step_name: "settlement",
        },
      ];
      mockQueryRows.mockResolvedValueOnce(steps);

      const result = await repository.getTransactionSteps("txn-001");

      expect(result).toHaveLength(3);
      expect(result[0].stepName).toBe("validation");
      expect(result[0].sequenceOrder).toBe(1);
      expect(result[1].stepName).toBe("authorization");
      expect(result[1].sequenceOrder).toBe(2);
      expect(result[2].stepName).toBe("settlement");
      expect(result[2].sequenceOrder).toBe(3);

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY sequence_order ASC"),
        ["txn-001"],
      );
    });

    it("maps step fields correctly including error fields", async () => {
      const failedStep = {
        ...sampleStepRow,
        status: "failed",
        error_code: "TIMEOUT",
        error_message: "Connection timed out",
        completed_at: null,
      };
      mockQueryRows.mockResolvedValueOnce([failedStep]);

      const result = await repository.getTransactionSteps("txn-001");

      expect(result[0]).toEqual({
        id: "step-001",
        transactionId: "txn-001",
        stepName: "validation",
        status: "failed",
        errorCode: "TIMEOUT",
        errorMessage: "Connection timed out",
        startedAt: new Date("2024-01-15T10:30:00.000Z"),
        completedAt: undefined,
        sequenceOrder: 1,
      });
    });

    it("maps successful step with completedAt", async () => {
      mockQueryRows.mockResolvedValueOnce([sampleStepRow]);

      const result = await repository.getTransactionSteps("txn-001");

      expect(result[0].completedAt).toEqual(
        new Date("2024-01-15T10:30:01.000Z"),
      );
      expect(result[0].errorCode).toBeUndefined();
      expect(result[0].errorMessage).toBeUndefined();
    });

    it("returns empty array when no steps exist", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.getTransactionSteps("txn-no-steps");

      expect(result).toEqual([]);
    });

    it("queries by transaction_id parameter", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.getTransactionSteps("txn-abc");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("WHERE transaction_id = $1"),
        ["txn-abc"],
      );
    });
  });
});
