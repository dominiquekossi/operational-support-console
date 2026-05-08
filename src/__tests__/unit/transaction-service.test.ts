import { describe, it, expect, vi, beforeEach } from "vitest";
import { TransactionService } from "@/services/transaction.service";
import {
  TransactionRepository,
  type PaginatedResult,
} from "@/repositories/transaction.repository";
import type { Transaction } from "@/lib/types/models";
import type { TransactionStatus } from "@/lib/types/enums";
import type { TransactionFilters, DateRange } from "@/lib/types/filters";

// Mock the TransactionRepository
vi.mock("@/repositories/transaction.repository", () => {
  return {
    TransactionRepository: vi.fn().mockImplementation(() => ({
      findById: vi.fn(),
      findByFilters: vi.fn(),
      findByUserInTimeWindow: vi.fn(),
    })),
  };
});

describe("TransactionService", () => {
  let service: TransactionService;
  let mockRepository: {
    findById: ReturnType<typeof vi.fn>;
    findByFilters: ReturnType<typeof vi.fn>;
    findByUserInTimeWindow: ReturnType<typeof vi.fn>;
  };

  const sampleTransaction: Transaction = {
    id: "txn-001",
    amount: 150.0,
    currency: "USD",
    status: "completed" as TransactionStatus,
    createdAt: new Date("2024-01-15T10:30:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: { source: "web" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockRepository = {
      findById: vi.fn(),
      findByFilters: vi.fn(),
      findByUserInTimeWindow: vi.fn(),
    };
    service = new TransactionService(
      mockRepository as unknown as TransactionRepository,
    );
  });

  describe("searchById", () => {
    it("returns a transaction when found", async () => {
      mockRepository.findById.mockResolvedValueOnce(sampleTransaction);

      const result = await service.searchById("txn-001");

      expect(mockRepository.findById).toHaveBeenCalledWith("txn-001");
      expect(result).toEqual(sampleTransaction);
    });

    it("returns null when transaction is not found", async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      const result = await service.searchById("nonexistent-id");

      expect(mockRepository.findById).toHaveBeenCalledWith("nonexistent-id");
      expect(result).toBeNull();
    });

    it("delegates directly to repository findById", async () => {
      mockRepository.findById.mockResolvedValueOnce(sampleTransaction);

      await service.searchById("txn-001");

      expect(mockRepository.findById).toHaveBeenCalledTimes(1);
      expect(mockRepository.findById).toHaveBeenCalledWith("txn-001");
    });
  });

  describe("searchByFilters", () => {
    const paginatedResult: PaginatedResult<Transaction> = {
      data: [sampleTransaction],
      total: 50,
      page: 1,
      pageSize: 20,
      totalPages: 3,
    };

    it("returns paginated results for valid filters", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        status: "completed",
        page: 1,
        pageSize: 20,
      };

      const result = await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(50);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(20);
      expect(result.totalPages).toBe(3);
    });

    it("supports date range filtering", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        dateRange: {
          from: new Date("2024-01-01T00:00:00.000Z"),
          to: new Date("2024-01-31T23:59:59.000Z"),
        },
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });

    it("supports amount range filtering", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        amountRange: { min: 100, max: 500 },
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });

    it("supports sorting by date", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        sortBy: "date",
        sortDirection: "desc",
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });

    it("supports sorting by amount", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        sortBy: "amount",
        sortDirection: "asc",
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });

    it("supports sorting by status", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        sortBy: "status",
        sortDirection: "asc",
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });

    it("returns empty results when no transactions match", async () => {
      const emptyResult: PaginatedResult<Transaction> = {
        data: [],
        total: 0,
        page: 1,
        pageSize: 20,
        totalPages: 0,
      };
      mockRepository.findByFilters.mockResolvedValueOnce(emptyResult);

      const filters: TransactionFilters = {
        status: "failed",
      };

      const result = await service.searchByFilters(filters);

      expect(result.data).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    it("supports combined filters", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters: TransactionFilters = {
        dateRange: {
          from: new Date("2024-01-01T00:00:00.000Z"),
          to: new Date("2024-01-31T23:59:59.000Z"),
        },
        status: "completed",
        amountRange: { min: 50, max: 200 },
        sortBy: "date",
        sortDirection: "desc",
        page: 2,
        pageSize: 20,
      };

      await service.searchByFilters(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });
  });

  describe("getRelatedTransactions", () => {
    it("returns related transactions for a user within time window", async () => {
      const relatedTransactions: Transaction[] = [
        sampleTransaction,
        {
          ...sampleTransaction,
          id: "txn-002",
          amount: 75.0,
          createdAt: new Date("2024-01-15T08:00:00.000Z"),
        },
      ];
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce(
        relatedTransactions,
      );

      const timeWindow: DateRange = {
        from: new Date("2024-01-14T10:30:00.000Z"),
        to: new Date("2024-01-15T10:30:00.000Z"),
      };

      const result = await service.getRelatedTransactions(
        "user-123",
        timeWindow,
      );

      expect(mockRepository.findByUserInTimeWindow).toHaveBeenCalledWith(
        "user-123",
        timeWindow,
      );
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("txn-001");
      expect(result[1].id).toBe("txn-002");
    });

    it("returns empty array when no related transactions exist", async () => {
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);

      const timeWindow: DateRange = {
        from: new Date("2024-01-14T10:30:00.000Z"),
        to: new Date("2024-01-15T10:30:00.000Z"),
      };

      const result = await service.getRelatedTransactions(
        "user-999",
        timeWindow,
      );

      expect(result).toEqual([]);
    });

    it("delegates to repository with correct userId and time window", async () => {
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);

      const timeWindow: DateRange = {
        from: new Date("2024-01-14T00:00:00.000Z"),
        to: new Date("2024-01-15T00:00:00.000Z"),
      };

      await service.getRelatedTransactions("user-abc", timeWindow);

      expect(mockRepository.findByUserInTimeWindow).toHaveBeenCalledTimes(1);
      expect(mockRepository.findByUserInTimeWindow).toHaveBeenCalledWith(
        "user-abc",
        timeWindow,
      );
    });
  });
});
