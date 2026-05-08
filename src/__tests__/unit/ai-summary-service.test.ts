import { describe, it, expect, vi, beforeEach } from "vitest";
import { AISummaryService } from "@/services/ai-summary.service";
import { TransactionRepository } from "@/repositories/transaction.repository";
import { PaymentInvestigatorService } from "@/services/payment-investigator.service";
import type {
  Transaction,
  FailureAnalysis,
  Incident,
  TransactionStep,
} from "@/lib/types/models";
import type { TransactionStatus } from "@/lib/types/enums";

vi.mock("@/repositories/transaction.repository", () => {
  return {
    TransactionRepository: vi.fn().mockImplementation(() => ({
      findById: vi.fn(),
    })),
  };
});

vi.mock("@/services/payment-investigator.service", () => {
  return {
    PaymentInvestigatorService: vi.fn().mockImplementation(() => ({
      getFailureAnalysis: vi.fn(),
    })),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    logRequest: vi.fn(),
    logError: vi.fn(),
  },
}));

describe("AISummaryService", () => {
  let service: AISummaryService;
  let mockRepository: {
    findById: ReturnType<typeof vi.fn>;
  };
  let mockInvestigator: {
    getFailureAnalysis: ReturnType<typeof vi.fn>;
  };

  const completedTransaction: Transaction = {
    id: "txn-001",
    amount: 150.0,
    currency: "USD",
    status: "completed" as TransactionStatus,
    createdAt: new Date("2024-01-15T12:00:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: {},
  };

  const failedTransaction: Transaction = {
    id: "txn-fail-001",
    amount: 250.0,
    currency: "USD",
    status: "failed" as TransactionStatus,
    createdAt: new Date("2024-01-15T12:00:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: {},
  };

  const pendingTransaction: Transaction = {
    id: "txn-pending-001",
    amount: 75.0,
    currency: "EUR",
    status: "pending" as TransactionStatus,
    createdAt: new Date("2024-01-15T12:00:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: {},
  };

  const processingTransaction: Transaction = {
    id: "txn-processing-001",
    amount: 300.0,
    currency: "GBP",
    status: "processing" as TransactionStatus,
    createdAt: new Date("2024-01-15T12:00:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: {},
  };

  const refundedTransaction: Transaction = {
    id: "txn-refund-001",
    amount: 200.0,
    currency: "USD",
    status: "refunded" as TransactionStatus,
    createdAt: new Date("2024-01-15T12:00:00.000Z"),
    payerId: "user-123",
    payeeId: "user-456",
    metadata: {},
  };

  const failedStep: TransactionStep = {
    id: "step-3",
    transactionId: "txn-fail-001",
    stepName: "payment_processing",
    status: "failed",
    errorCode: "NETWORK_TIMEOUT",
    errorMessage: "Network connection timeout occurred",
    startedAt: new Date("2024-01-15T12:00:03.000Z"),
    completedAt: new Date("2024-01-15T12:00:08.000Z"),
    sequenceOrder: 3,
  };

  const sampleIncident: Incident = {
    id: "inc-001",
    title: "Payment Gateway Outage",
    status: "active",
    severity: "critical",
    startedAt: new Date("2024-01-15T11:00:00.000Z"),
    affectedTransactionCount: 42,
  };

  const sampleFailureAnalysis: FailureAnalysis = {
    transactionId: "txn-fail-001",
    failureType: "network",
    summary:
      "Transaction txn-fail-001 failed due to network error at step(s): payment_processing",
    failedSteps: [failedStep],
    relatedTransactions: [completedTransaction],
    relatedIncident: sampleIncident,
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockRepository = {
      findById: vi.fn(),
    };
    mockInvestigator = {
      getFailureAnalysis: vi.fn(),
    };
    // Use a generous timeout for non-timeout tests so they don't race
    service = new AISummaryService(
      mockRepository as unknown as TransactionRepository,
      mockInvestigator as unknown as PaymentInvestigatorService,
      5000,
    );
  });

  describe("generateSummary", () => {
    it("returns a summary with isAIGenerated: true for a completed transaction", async () => {
      mockRepository.findById.mockResolvedValueOnce(completedTransaction);

      const result = await service.generateSummary("txn-001", "corr-123");

      expect(result.transactionId).toBe("txn-001");
      expect(result.isAIGenerated).toBe(true);
      expect(result.generatedAt).toBeInstanceOf(Date);
      expect(result.summary).toContain("txn-001");
      expect(result.summary).toContain("completed");
      expect(result.summary).toContain("150");
      expect(result.summary).toContain("USD");
    });

    it("includes failure reasons and next steps for a failed transaction", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(
        sampleFailureAnalysis,
      );

      const result = await service.generateSummary("txn-fail-001", "corr-456");

      expect(result.transactionId).toBe("txn-fail-001");
      expect(result.isAIGenerated).toBe(true);
      expect(result.summary).toContain("failed");
      expect(result.summary).toContain("network");
      expect(result.summary).toContain("payment_processing");
      expect(result.summary).toContain("Suggested next steps");
    });

    it("includes related incident information in the summary", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(
        sampleFailureAnalysis,
      );

      const result = await service.generateSummary("txn-fail-001", "corr-789");

      expect(result.summary).toContain("Payment Gateway Outage");
      expect(result.summary).toContain("active");
      expect(result.summary).toContain("critical");
    });

    it("includes related transactions count in the summary", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(
        sampleFailureAnalysis,
      );

      const result = await service.generateSummary("txn-fail-001", "corr-101");

      expect(result.summary).toContain("1 related transaction(s)");
    });

    it("returns not-found message when transaction does not exist", async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      const result = await service.generateSummary(
        "txn-nonexistent",
        "corr-202",
      );

      expect(result.transactionId).toBe("txn-nonexistent");
      expect(result.isAIGenerated).toBe(true);
      expect(result.summary).toContain("not found");
    });

    it("returns fallback message on timeout", async () => {
      // Use a very short timeout to trigger the timeout path
      const shortTimeoutService = new AISummaryService(
        mockRepository as unknown as TransactionRepository,
        mockInvestigator as unknown as PaymentInvestigatorService,
        1, // 1ms timeout
      );

      // Simulate a slow operation that takes longer than the timeout
      mockRepository.findById.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(() => resolve(completedTransaction), 50),
          ),
      );

      const result = await shortTimeoutService.generateSummary(
        "txn-001",
        "corr-timeout",
      );

      expect(result.transactionId).toBe("txn-001");
      expect(result.isAIGenerated).toBe(true);
      expect(result.summary).toContain(
        "Unable to generate AI summary at this time",
      );
    });

    it("logs failure with correlation ID on timeout", async () => {
      const { logger } = await import("@/lib/logger");

      const shortTimeoutService = new AISummaryService(
        mockRepository as unknown as TransactionRepository,
        mockInvestigator as unknown as PaymentInvestigatorService,
        1, // 1ms timeout
      );

      mockRepository.findById.mockImplementation(
        () =>
          new Promise((resolve) =>
            setTimeout(() => resolve(completedTransaction), 50),
          ),
      );

      await shortTimeoutService.generateSummary("txn-001", "corr-log-test");

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("AI summary generation failed"),
        "corr-log-test",
      );
    });

    it("logs failure with correlation ID on error", async () => {
      const { logger } = await import("@/lib/logger");
      mockRepository.findById.mockRejectedValueOnce(
        new Error("Database connection failed"),
      );

      const result = await service.generateSummary("txn-001", "corr-err-test");

      expect(result.isAIGenerated).toBe(true);
      expect(result.summary).toContain(
        "Unable to generate AI summary at this time",
      );
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("Database connection failed"),
        "corr-err-test",
      );
    });

    it("handles failure analysis error gracefully", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockRejectedValueOnce(
        new Error("Analysis service unavailable"),
      );

      const result = await service.generateSummary("txn-fail-001", "corr-303");

      // Should still return a summary with transaction info, just without failure analysis
      expect(result.transactionId).toBe("txn-fail-001");
      expect(result.isAIGenerated).toBe(true);
      expect(result.summary).toContain("txn-fail-001");
      expect(result.summary).toContain("failed");
    });

    it("generates appropriate summary for pending transaction", async () => {
      mockRepository.findById.mockResolvedValueOnce(pendingTransaction);

      const result = await service.generateSummary(
        "txn-pending-001",
        "corr-404",
      );

      expect(result.summary).toContain("pending");
      expect(result.summary).toContain("Monitor for status changes");
    });

    it("generates appropriate summary for processing transaction", async () => {
      mockRepository.findById.mockResolvedValueOnce(processingTransaction);

      const result = await service.generateSummary(
        "txn-processing-001",
        "corr-505",
      );

      expect(result.summary).toContain("processing");
      expect(result.summary).toContain("Check back shortly");
    });

    it("generates appropriate summary for refunded transaction", async () => {
      mockRepository.findById.mockResolvedValueOnce(refundedTransaction);

      const result = await service.generateSummary(
        "txn-refund-001",
        "corr-606",
      );

      expect(result.summary).toContain("refunded");
      expect(result.summary).toContain("Verify the refund");
    });

    it("provides validation-specific next steps for validation failures", async () => {
      const validationAnalysis: FailureAnalysis = {
        ...sampleFailureAnalysis,
        failureType: "validation",
        relatedIncident: undefined,
        relatedTransactions: [],
      };
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(
        validationAnalysis,
      );

      const result = await service.generateSummary("txn-fail-001", "corr-707");

      expect(result.summary).toContain("formatting errors");
    });

    it("provides provider-specific next steps for provider failures", async () => {
      const providerAnalysis: FailureAnalysis = {
        ...sampleFailureAnalysis,
        failureType: "provider",
        relatedIncident: undefined,
        relatedTransactions: [],
      };
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(
        providerAnalysis,
      );

      const result = await service.generateSummary("txn-fail-001", "corr-808");

      expect(result.summary).toContain("payment provider status");
    });

    it("provides insufficient_funds-specific next steps", async () => {
      const fundsAnalysis: FailureAnalysis = {
        ...sampleFailureAnalysis,
        failureType: "insufficient_funds",
        relatedIncident: undefined,
        relatedTransactions: [],
      };
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(fundsAnalysis);

      const result = await service.generateSummary("txn-fail-001", "corr-909");

      expect(result.summary).toContain("sufficient funds");
    });

    it("provides fraud-specific next steps", async () => {
      const fraudAnalysis: FailureAnalysis = {
        ...sampleFailureAnalysis,
        failureType: "fraud",
        relatedIncident: undefined,
        relatedTransactions: [],
      };
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockInvestigator.getFailureAnalysis.mockResolvedValueOnce(fraudAnalysis);

      const result = await service.generateSummary("txn-fail-001", "corr-010");

      expect(result.summary).toContain("fraud team");
    });

    it("uses default correlation ID when none provided", async () => {
      const { logger } = await import("@/lib/logger");
      mockRepository.findById.mockRejectedValueOnce(new Error("Some error"));

      await service.generateSummary("txn-001");

      expect(logger.error).toHaveBeenCalledWith(expect.any(String), "unknown");
    });
  });
});
