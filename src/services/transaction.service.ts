import {
  TransactionRepository,
  type PaginatedResult,
} from "@/repositories/transaction.repository";
import type { Transaction } from "@/lib/types/models";
import type { TransactionFilters, DateRange } from "@/lib/types/filters";

export class TransactionService {
  private repository: TransactionRepository;

  constructor(repository?: TransactionRepository) {
    this.repository = repository ?? new TransactionRepository();
  }
  async searchById(id: string): Promise<Transaction | null> {
    return this.repository.findById(id);
  }

  /**
   * Search transactions by filter criteria with pagination and sorting.
   *
   * Supports filtering by date range, status, amount range, payer, and payee.
   * Returns paginated results with sorting by date, amount, or status.
   *
   */
  async searchByFilters(
    filters: TransactionFilters,
  ): Promise<PaginatedResult<Transaction>> {
    return this.repository.findByFilters(filters);
  }
  async getRelatedTransactions(
    userId: string,
    timeWindow: DateRange,
  ): Promise<Transaction[]> {
    return this.repository.findByUserInTimeWindow(userId, timeWindow);
  }
}
