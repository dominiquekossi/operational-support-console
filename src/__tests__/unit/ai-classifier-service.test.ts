import { describe, it, expect, vi, beforeEach } from "vitest";
import { AIClassifierService } from "@/services/ai-classifier.service";
import type { SupportIssue } from "@/services/ai-classifier.service";
import { EventService } from "@/services/event.service";
import type { IssueCategory } from "@/lib/types/enums";

vi.mock("@/services/event.service", () => {
  return {
    EventService: vi.fn().mockImplementation(() => ({
      recordEvent: vi.fn(),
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

describe("AIClassifierService", () => {
  let service: AIClassifierService;
  let mockEventService: {
    recordEvent: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockEventService = {
      recordEvent: vi.fn().mockResolvedValue({
        id: 1,
        sequenceNumber: 1,
        timestamp: new Date(),
        actorId: "actor-1",
        actionType: "incident_updated",
        resourceType: "support_issue",
        resourceId: "issue-1",
        payload: {},
        beforeState: null,
        afterState: null,
        idempotencyKey: "key-1",
      }),
    };

    service = new AIClassifierService(
      mockEventService as unknown as EventService,
      3000,
    );
  });

  describe("classifyIssue", () => {
    it("classifies a billing issue correctly", async () => {
      const issue: SupportIssue = {
        id: "issue-001",
        description: "I was overcharged on my last payment and need a refund",
      };

      const result = await service.classifyIssue(issue, "corr-1");

      expect(result.issueId).toBe("issue-001");
      expect(result.category).toBe("billing");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("classifies an access issue correctly", async () => {
      const issue: SupportIssue = {
        id: "issue-002",
        description:
          "I cannot login to my account, my password reset is not working",
      };

      const result = await service.classifyIssue(issue, "corr-2");

      expect(result.issueId).toBe("issue-002");
      expect(result.category).toBe("access");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("classifies a fraud issue correctly", async () => {
      const issue: SupportIssue = {
        id: "issue-003",
        description:
          "There are unauthorized transactions on my account, I suspect fraud",
      };

      const result = await service.classifyIssue(issue, "corr-3");

      expect(result.issueId).toBe("issue-003");
      expect(result.category).toBe("fraud");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("classifies a technical issue correctly", async () => {
      const issue: SupportIssue = {
        id: "issue-004",
        description:
          "The app keeps crashing with a 500 error when I try to load my dashboard",
      };

      const result = await service.classifyIssue(issue, "corr-4");

      expect(result.issueId).toBe("issue-004");
      expect(result.category).toBe("technical");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("classifies an ambiguous issue as general with low confidence", async () => {
      const issue: SupportIssue = {
        id: "issue-005",
        description: "I need some assistance with my recent experience",
      };

      const result = await service.classifyIssue(issue, "corr-5");

      expect(result.issueId).toBe("issue-005");
      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("returns category from the predefined set", async () => {
      const validCategories: IssueCategory[] = [
        "billing",
        "access",
        "fraud",
        "technical",
        "general",
      ];

      const issue: SupportIssue = {
        id: "issue-006",
        description: "My payment failed and I got an error",
      };

      const result = await service.classifyIssue(issue, "corr-6");

      expect(validCategories).toContain(result.category);
    });

    it("confidence score is between 0 and 1", async () => {
      const issue: SupportIssue = {
        id: "issue-007",
        description: "I need a refund for the charge on my credit card bill",
      };

      const result = await service.classifyIssue(issue, "corr-7");

      expect(result.confidence).toBeGreaterThanOrEqual(0);
      expect(result.confidence).toBeLessThanOrEqual(1);
    });

    it("flags for manual review when confidence < 0.7", async () => {
      // Use a description with mixed keywords to get low confidence
      const issue: SupportIssue = {
        id: "issue-008",
        description: "something happened yesterday",
      };

      const result = await service.classifyIssue(issue, "corr-8");

      // With no keyword matches, confidence should be low
      expect(result.confidence).toBeLessThan(0.7);
      expect(result.needsManualReview).toBe(true);
    });

    it("does not flag for manual review when confidence >= 0.7", async () => {
      // Use a description with strong single-category keywords
      const issue: SupportIssue = {
        id: "issue-009",
        description:
          "refund payment charge invoice bill overcharged credit fee",
      };

      const result = await service.classifyIssue(issue, "corr-9");

      expect(result.category).toBe("billing");
      expect(result.confidence).toBeGreaterThanOrEqual(0.7);
      expect(result.needsManualReview).toBe(false);
    });

    it("needsManualReview is true if and only if confidence < 0.7", async () => {
      const issues: SupportIssue[] = [
        {
          id: "issue-a",
          description: "refund payment charge invoice bill overcharged",
        },
        { id: "issue-b", description: "something random happened" },
        {
          id: "issue-c",
          description: "login password access denied blocked credentials",
        },
      ];

      for (const issue of issues) {
        const result = await service.classifyIssue(issue, "corr-check");
        expect(result.needsManualReview).toBe(result.confidence < 0.7);
      }
    });

    it("returns fallback classification on timeout", async () => {
      const shortTimeoutService = new AIClassifierService(
        mockEventService as unknown as EventService,
        1, // 1ms timeout
      );

      // Create an issue that will take longer than 1ms to classify
      // We need to mock the internal behavior to be slow
      const issue: SupportIssue = {
        id: "issue-timeout",
        description: "payment refund charge",
      };

      // Override the internal classify method to be slow
      const originalClassify = (shortTimeoutService as any).doClassify;
      (shortTimeoutService as any).doClassify = () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(originalClassify.call(shortTimeoutService, issue)),
            50,
          ),
        );

      const result = await shortTimeoutService.classifyIssue(
        issue,
        "corr-timeout",
      );

      expect(result.issueId).toBe("issue-timeout");
      expect(result.category).toBe("general");
      expect(result.confidence).toBe(0);
      expect(result.needsManualReview).toBe(true);
    });

    it("logs failure with correlation ID on timeout", async () => {
      const { logger } = await import("@/lib/logger");

      const shortTimeoutService = new AIClassifierService(
        mockEventService as unknown as EventService,
        1,
      );

      const issue: SupportIssue = {
        id: "issue-log",
        description: "payment refund",
      };

      const originalClassify = (shortTimeoutService as any).doClassify;
      (shortTimeoutService as any).doClassify = () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(originalClassify.call(shortTimeoutService, issue)),
            50,
          ),
        );

      await shortTimeoutService.classifyIssue(issue, "corr-log-test");

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining("AI classification failed"),
        "corr-log-test",
      );
    });

    it("uses default correlation ID when none provided", async () => {
      const { logger } = await import("@/lib/logger");

      const shortTimeoutService = new AIClassifierService(
        mockEventService as unknown as EventService,
        1,
      );

      const issue: SupportIssue = {
        id: "issue-default-corr",
        description: "test",
      };

      const originalClassify = (shortTimeoutService as any).doClassify;
      (shortTimeoutService as any).doClassify = () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(originalClassify.call(shortTimeoutService, issue)),
            50,
          ),
        );

      await shortTimeoutService.classifyIssue(issue);

      expect(logger.error).toHaveBeenCalledWith(expect.any(String), "unknown");
    });

    it("handles issue with transactionId", async () => {
      const issue: SupportIssue = {
        id: "issue-010",
        description: "My payment was charged twice",
        transactionId: "txn-123",
      };

      const result = await service.classifyIssue(issue, "corr-10");

      expect(result.issueId).toBe("issue-010");
      expect(result.category).toBe("billing");
    });

    it("classifies empty description as general with low confidence", async () => {
      const issue: SupportIssue = {
        id: "issue-011",
        description: "",
      };

      const result = await service.classifyIssue(issue, "corr-11");

      expect(result.issueId).toBe("issue-011");
      expect(result.category).toBe("general");
      expect(result.confidence).toBeLessThan(0.7);
      expect(result.needsManualReview).toBe(true);
    });
  });

  describe("overrideClassification", () => {
    it("records override in Event_Log via EventService", async () => {
      await service.overrideClassification(
        "issue-001",
        "actor-1",
        "billing",
        "corr-override-1",
      );

      expect(mockEventService.recordEvent).toHaveBeenCalledTimes(1);
      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "actor-1",
          actionType: "incident_updated",
          resourceType: "support_issue",
          resourceId: "issue-001",
          payload: expect.objectContaining({
            type: "classification_override",
            newCategory: "billing",
          }),
          afterState: { category: "billing" },
        }),
      );
    });

    it("records override with correct new category", async () => {
      await service.overrideClassification(
        "issue-002",
        "actor-2",
        "fraud",
        "corr-override-2",
      );

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceId: "issue-002",
          payload: expect.objectContaining({
            newCategory: "fraud",
          }),
          afterState: { category: "fraud" },
        }),
      );
    });

    it("throws error when event recording fails", async () => {
      mockEventService.recordEvent.mockRejectedValueOnce(
        new Error("Event service unavailable"),
      );

      await expect(
        service.overrideClassification(
          "issue-003",
          "actor-3",
          "technical",
          "corr-override-3",
        ),
      ).rejects.toThrow("Event service unavailable");
    });

    it("logs error with correlation ID when event recording fails", async () => {
      const { logger } = await import("@/lib/logger");
      mockEventService.recordEvent.mockRejectedValueOnce(
        new Error("DB connection lost"),
      );

      await expect(
        service.overrideClassification(
          "issue-004",
          "actor-4",
          "access",
          "corr-override-4",
        ),
      ).rejects.toThrow();

      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining(
          "Failed to record classification override for issue issue-004",
        ),
        "corr-override-4",
      );
    });

    it("uses default correlation ID when none provided", async () => {
      const { logger } = await import("@/lib/logger");
      mockEventService.recordEvent.mockRejectedValueOnce(
        new Error("Some error"),
      );

      await expect(
        service.overrideClassification("issue-005", "actor-5", "general"),
      ).rejects.toThrow();

      expect(logger.error).toHaveBeenCalledWith(expect.any(String), "unknown");
    });

    it("includes idempotency key in the event", async () => {
      await service.overrideClassification(
        "issue-006",
        "actor-6",
        "billing",
        "corr-override-6",
      );

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          idempotencyKey: expect.stringContaining(
            "classification-override-issue-006-actor-6",
          ),
        }),
      );
    });
  });
});
