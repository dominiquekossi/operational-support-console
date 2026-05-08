import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  PaymentInvestigatorService,
  type IncidentLookup,
} from "@/services/payment-investigator.service";
import { TransactionRepository } from "@/repositories/transaction.repository";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type {
  Transaction,
  TransactionStep,
  Incident,
} from "@/lib/types/models";
import type { TransactionStatus } from "@/lib/types/enums";

vi.mock("@/repositories/transaction.repository", () => {
  return {
    TransactionRepository: vi.fn().mockImplementation(() => ({
      findById: vi.fn(),
      getTransactionSteps: vi.fn(),
      findByUserInTimeWindow: vi.fn(),
    })),
  };
});

describe("PaymentInvestigatorService", () => {
  let service: PaymentInvestigatorService;
  let mockRepository: {
    findById: ReturnType<typeof vi.fn>;
    getTransactionSteps: ReturnType<typeof vi.fn>;
    findByUserInTimeWindow: ReturnType<typeof vi.fn>;
  };
  let mockIncidentLookup: {
    findActiveByTimeRange: ReturnType<typeof vi.fn>;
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

  const successSteps: TransactionStep[] = [
    {
      id: "step-1",
      transactionId: "txn-fail-001",
      stepName: "validation",
      status: "success",
      startedAt: new Date("2024-01-15T12:00:01.000Z"),
      completedAt: new Date("2024-01-15T12:00:02.000Z"),
      sequenceOrder: 1,
    },
    {
      id: "step-2",
      transactionId: "txn-fail-001",
      stepName: "authorization",
      status: "success",
      startedAt: new Date("2024-01-15T12:00:02.000Z"),
      completedAt: new Date("2024-01-15T12:00:03.000Z"),
      sequenceOrder: 2,
    },
  ];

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

  beforeEach(() => {
    vi.clearAllMocks();
    mockRepository = {
      findById: vi.fn(),
      getTransactionSteps: vi.fn(),
      findByUserInTimeWindow: vi.fn(),
    };
    mockIncidentLookup = {
      findActiveByTimeRange: vi.fn(),
    };
    service = new PaymentInvestigatorService(
      mockRepository as unknown as TransactionRepository,
      mockIncidentLookup as IncidentLookup,
    );
  });

  describe("getPaymentLifecycle", () => {
    it("returns transaction with all processing steps", async () => {
      const allSteps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(allSteps);

      const result = await service.getPaymentLifecycle("txn-fail-001");

      expect(result.transaction).toEqual(failedTransaction);
      expect(result.steps).toEqual(allSteps);
      expect(result.steps).toHaveLength(3);
    });

    it("throws NotFoundError when transaction does not exist", async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      await expect(service.getPaymentLifecycle("nonexistent")).rejects.toThrow(
        NotFoundError,
      );
    });

    it("returns empty steps array when transaction has no steps", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce([]);

      const result = await service.getPaymentLifecycle("txn-fail-001");

      expect(result.transaction).toEqual(failedTransaction);
      expect(result.steps).toEqual([]);
    });
  });

  describe("getFailureAnalysis", () => {
    it("categorizes network failure correctly", async () => {
      const steps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("network");
      expect(result.transactionId).toBe("txn-fail-001");
      expect(result.failedSteps).toHaveLength(1);
      expect(result.failedSteps[0].stepName).toBe("payment_processing");
    });

    it("categorizes validation failure correctly", async () => {
      const validationFailedStep: TransactionStep = {
        ...failedStep,
        errorCode: "INVALID_FORMAT",
        errorMessage: "Invalid card number format",
      };
      const steps = [...successSteps, validationFailedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("validation");
    });

    it("categorizes provider failure correctly", async () => {
      const providerFailedStep: TransactionStep = {
        ...failedStep,
        errorCode: "GATEWAY_ERROR",
        errorMessage: "Payment gateway returned 503",
      };
      const steps = [...successSteps, providerFailedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("provider");
    });

    it("categorizes insufficient_funds failure correctly", async () => {
      const fundsFailedStep: TransactionStep = {
        ...failedStep,
        errorCode: "INSUFFICIENT_BALANCE",
        errorMessage: "Insufficient funds in account",
      };
      const steps = [...successSteps, fundsFailedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("insufficient_funds");
    });

    it("categorizes fraud failure correctly", async () => {
      const fraudFailedStep: TransactionStep = {
        ...failedStep,
        errorCode: "FRAUD_DETECTED",
        errorMessage: "Suspicious activity blocked",
      };
      const steps = [...successSteps, fraudFailedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("fraud");
    });

    it("defaults to network when no keywords match", async () => {
      const unknownFailedStep: TransactionStep = {
        ...failedStep,
        errorCode: "UNKNOWN_ERROR",
        errorMessage: "Something went wrong",
      };
      const steps = [...successSteps, unknownFailedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.failureType).toBe("network");
    });

    it("includes related transactions from same user within 24-hour window", async () => {
      const relatedTxn: Transaction = {
        id: "txn-related-001",
        amount: 100.0,
        currency: "USD",
        status: "completed" as TransactionStatus,
        createdAt: new Date("2024-01-15T08:00:00.000Z"),
        payerId: "user-123",
        payeeId: "user-789",
        metadata: {},
      };
      const steps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([
        failedTransaction,
        relatedTxn,
      ]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      // Should exclude the failed transaction itself
      expect(result.relatedTransactions).toHaveLength(1);
      expect(result.relatedTransactions[0].id).toBe("txn-related-001");
    });

    it("includes related incident when one exists", async () => {
      const steps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([
        sampleIncident,
      ]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.relatedIncident).toEqual(sampleIncident);
    });

    it("throws NotFoundError when transaction does not exist", async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      await expect(service.getFailureAnalysis("nonexistent")).rejects.toThrow(
        NotFoundError,
      );
    });

    it("generates a summary with failure type and failed step names", async () => {
      const steps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getFailureAnalysis("txn-fail-001");

      expect(result.summary).toContain("txn-fail-001");
      expect(result.summary).toContain("network");
      expect(result.summary).toContain("payment_processing");
    });

    it("queries related transactions with correct 24-hour window", async () => {
      const steps = [...successSteps, failedStep];
      mockRepository.findById.mockResolvedValue(failedTransaction);
      mockRepository.getTransactionSteps.mockResolvedValueOnce(steps);
      mockRepository.findByUserInTimeWindow.mockResolvedValueOnce([]);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      await service.getFailureAnalysis("txn-fail-001");

      expect(mockRepository.findByUserInTimeWindow).toHaveBeenCalledWith(
        "user-123",
        {
          from: new Date("2024-01-14T12:00:00.000Z"),
          to: new Date("2024-01-15T12:00:00.000Z"),
        },
      );
    });
  });

  describe("getRelatedIncident", () => {
    it("returns null when no incident lookup is configured", async () => {
      const serviceWithoutIncidents = new PaymentInvestigatorService(
        mockRepository as unknown as TransactionRepository,
        null,
      );
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);

      const result =
        await serviceWithoutIncidents.getRelatedIncident("txn-fail-001");

      expect(result).toBeNull();
    });

    it("returns null when transaction does not exist", async () => {
      mockRepository.findById.mockResolvedValueOnce(null);

      const result = await service.getRelatedIncident("nonexistent");

      expect(result).toBeNull();
    });

    it("returns null when no incidents match the time window", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      const result = await service.getRelatedIncident("txn-fail-001");

      expect(result).toBeNull();
    });

    it("returns the first matching incident", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([
        sampleIncident,
      ]);

      const result = await service.getRelatedIncident("txn-fail-001");

      expect(result).toEqual(sampleIncident);
    });

    it("queries incidents within 1-hour window around transaction time", async () => {
      mockRepository.findById.mockResolvedValueOnce(failedTransaction);
      mockIncidentLookup.findActiveByTimeRange.mockResolvedValueOnce([]);

      await service.getRelatedIncident("txn-fail-001");

      expect(mockIncidentLookup.findActiveByTimeRange).toHaveBeenCalledWith(
        new Date("2024-01-15T11:00:00.000Z"),
        new Date("2024-01-15T13:00:00.000Z"),
      );
    });
  });
});
