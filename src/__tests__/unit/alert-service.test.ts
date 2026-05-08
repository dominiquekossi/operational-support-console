import { describe, it, expect, vi, beforeEach } from "vitest";
import { AlertService } from "@/services/alert.service";
import { AlertRepository } from "@/repositories/alert.repository";
import { EventService } from "@/services/event.service";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type { Alert } from "@/lib/types/models";
import type { AlertFilters } from "@/lib/types/filters";

vi.mock("@/repositories/alert.repository", () => {
  return {
    AlertRepository: vi.fn().mockImplementation(() => ({
      findActive: vi.fn(),
      findEscalated: vi.fn(),
      acknowledge: vi.fn(),
      updateEscalationStatus: vi.fn(),
    })),
  };
});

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
    logError: vi.fn(),
  },
}));

describe("AlertService", () => {
  let service: AlertService;
  let mockAlertRepo: {
    findActive: ReturnType<typeof vi.fn>;
    findEscalated: ReturnType<typeof vi.fn>;
    acknowledge: ReturnType<typeof vi.fn>;
    updateEscalationStatus: ReturnType<typeof vi.fn>;
  };
  let mockEventService: {
    recordEvent: ReturnType<typeof vi.fn>;
  };

  const criticalAlert: Alert = {
    id: "alert-1",
    title: "Database connection pool exhausted",
    severity: "critical",
    sourceSystem: "payment-gateway",
    description: "Connection pool at 100% capacity",
    createdAt: new Date("2024-01-15T10:00:00.000Z"),
    isEscalated: false,
  };

  const warningAlert: Alert = {
    id: "alert-2",
    title: "High latency detected",
    severity: "warning",
    sourceSystem: "api-gateway",
    description: "P99 latency above 2s",
    createdAt: new Date("2024-01-15T09:30:00.000Z"),
    isEscalated: false,
  };

  const infoAlert: Alert = {
    id: "alert-3",
    title: "Deployment completed",
    severity: "info",
    sourceSystem: "ci-cd",
    description: "Version 2.1.0 deployed successfully",
    createdAt: new Date("2024-01-15T09:00:00.000Z"),
    isEscalated: false,
  };

  const escalatedAlert: Alert = {
    id: "alert-4",
    title: "Unacknowledged critical alert",
    severity: "critical",
    sourceSystem: "payment-gateway",
    description: "Payment failures increasing",
    createdAt: new Date("2024-01-15T08:00:00.000Z"),
    isEscalated: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAlertRepo = {
      findActive: vi.fn(),
      findEscalated: vi.fn(),
      acknowledge: vi.fn(),
      updateEscalationStatus: vi.fn(),
    };
    mockEventService = {
      recordEvent: vi.fn(),
    };
    service = new AlertService(
      mockAlertRepo as unknown as AlertRepository,
      mockEventService as unknown as EventService,
    );
  });

  describe("getActiveAlerts", () => {
    it("returns alerts sorted by severity from repository", async () => {
      const sortedAlerts = [criticalAlert, warningAlert, infoAlert];
      mockAlertRepo.findActive.mockResolvedValueOnce(sortedAlerts);

      const result = await service.getActiveAlerts();

      expect(mockAlertRepo.findActive).toHaveBeenCalledWith(undefined);
      expect(result).toHaveLength(3);
      expect(result[0].severity).toBe("critical");
      expect(result[1].severity).toBe("warning");
      expect(result[2].severity).toBe("info");
    });

    it("passes filters to repository", async () => {
      const filters: AlertFilters = {
        severity: "critical",
        sourceSystem: "payment-gateway",
      };
      mockAlertRepo.findActive.mockResolvedValueOnce([criticalAlert]);

      const result = await service.getActiveAlerts(filters);

      expect(mockAlertRepo.findActive).toHaveBeenCalledWith(filters);
      expect(result).toHaveLength(1);
      expect(result[0].severity).toBe("critical");
    });

    it("passes time range filter to repository", async () => {
      const filters: AlertFilters = {
        timeRange: {
          from: new Date("2024-01-15T08:00:00.000Z"),
          to: new Date("2024-01-15T12:00:00.000Z"),
        },
      };
      mockAlertRepo.findActive.mockResolvedValueOnce([
        criticalAlert,
        warningAlert,
      ]);

      const result = await service.getActiveAlerts(filters);

      expect(mockAlertRepo.findActive).toHaveBeenCalledWith(filters);
      expect(result).toHaveLength(2);
    });

    it("returns empty array when no active alerts exist", async () => {
      mockAlertRepo.findActive.mockResolvedValueOnce([]);

      const result = await service.getActiveAlerts();

      expect(result).toEqual([]);
    });

    it("delegates directly to repository without modification", async () => {
      const alerts = [criticalAlert, warningAlert];
      mockAlertRepo.findActive.mockResolvedValueOnce(alerts);

      const result = await service.getActiveAlerts();

      expect(result).toBe(alerts);
    });
  });

  describe("acknowledgeAlert", () => {
    it("acknowledges an alert and records event in Event_Log", async () => {
      const acknowledgedAlert: Alert = {
        ...criticalAlert,
        acknowledgedAt: new Date("2024-01-15T10:05:00.000Z"),
        acknowledgedBy: "user-123",
      };
      mockAlertRepo.acknowledge.mockResolvedValueOnce(acknowledgedAlert);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.acknowledgeAlert("alert-1", "user-123");

      expect(mockAlertRepo.acknowledge).toHaveBeenCalledWith(
        "alert-1",
        "user-123",
      );
      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "user-123",
          actionType: "alert_acknowledged",
          resourceType: "alert",
          resourceId: "alert-1",
          payload: expect.objectContaining({
            actor: "user-123",
            alertId: "alert-1",
            alertTitle: "Database connection pool exhausted",
            alertSeverity: "critical",
          }),
          beforeState: { acknowledgedAt: null, acknowledgedBy: null },
          afterState: expect.objectContaining({
            acknowledgedBy: "user-123",
          }),
        }),
      );
    });

    it("throws NotFoundError when alert does not exist", async () => {
      mockAlertRepo.acknowledge.mockResolvedValueOnce(null);

      await expect(
        service.acknowledgeAlert("nonexistent", "user-123"),
      ).rejects.toThrow(NotFoundError);
      await expect(
        service.acknowledgeAlert("nonexistent", "user-123"),
      ).rejects.toThrow("Alert not found: nonexistent");
      expect(mockEventService.recordEvent).not.toHaveBeenCalled();
    });

    it("does not record event when alert is not found", async () => {
      mockAlertRepo.acknowledge.mockResolvedValueOnce(null);

      try {
        await service.acknowledgeAlert("nonexistent", "user-123");
      } catch {
        // expected
      }

      expect(mockEventService.recordEvent).not.toHaveBeenCalled();
    });

    it("records event with correct before/after state", async () => {
      const ackTime = new Date("2024-01-15T10:05:00.000Z");
      const acknowledgedAlert: Alert = {
        ...warningAlert,
        acknowledgedAt: ackTime,
        acknowledgedBy: "user-456",
      };
      mockAlertRepo.acknowledge.mockResolvedValueOnce(acknowledgedAlert);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.acknowledgeAlert("alert-2", "user-456");

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          beforeState: { acknowledgedAt: null, acknowledgedBy: null },
          afterState: {
            acknowledgedAt: ackTime.toISOString(),
            acknowledgedBy: "user-456",
          },
        }),
      );
    });

    it("includes idempotency key in event", async () => {
      const acknowledgedAlert: Alert = {
        ...criticalAlert,
        acknowledgedAt: new Date("2024-01-15T10:05:00.000Z"),
        acknowledgedBy: "user-123",
      };
      mockAlertRepo.acknowledge.mockResolvedValueOnce(acknowledgedAlert);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.acknowledgeAlert("alert-1", "user-123");

      const eventCall = mockEventService.recordEvent.mock.calls[0][0];
      expect(eventCall.idempotencyKey).toMatch(
        /^alert-ack-alert-1-user-123-\d+$/,
      );
    });
  });

  describe("getEscalatedAlerts", () => {
    it("returns escalated alerts from repository", async () => {
      mockAlertRepo.findEscalated.mockResolvedValueOnce([escalatedAlert]);

      const result = await service.getEscalatedAlerts();

      expect(mockAlertRepo.findEscalated).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("alert-4");
      expect(result[0].isEscalated).toBe(true);
    });

    it("returns empty array when no escalated alerts exist", async () => {
      mockAlertRepo.findEscalated.mockResolvedValueOnce([]);

      const result = await service.getEscalatedAlerts();

      expect(result).toEqual([]);
    });

    it("delegates directly to repository findEscalated", async () => {
      const escalatedAlerts = [escalatedAlert];
      mockAlertRepo.findEscalated.mockResolvedValueOnce(escalatedAlerts);

      const result = await service.getEscalatedAlerts();

      expect(mockAlertRepo.findEscalated).toHaveBeenCalledTimes(1);
      expect(result).toBe(escalatedAlerts);
    });

    it("returns multiple escalated alerts", async () => {
      const anotherEscalated: Alert = {
        id: "alert-5",
        title: "Another unacknowledged alert",
        severity: "warning",
        sourceSystem: "monitoring",
        description: "Disk usage above 90%",
        createdAt: new Date("2024-01-15T07:30:00.000Z"),
        isEscalated: true,
      };
      mockAlertRepo.findEscalated.mockResolvedValueOnce([
        escalatedAlert,
        anotherEscalated,
      ]);

      const result = await service.getEscalatedAlerts();

      expect(result).toHaveLength(2);
    });
  });
});
