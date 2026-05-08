import { describe, it, expect, vi, beforeEach } from "vitest";
import { IncidentService } from "@/services/incident.service";
import { IncidentRepository } from "@/repositories/incident.repository";
import { EventService } from "@/services/event.service";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type { Incident } from "@/lib/types/models";
import type { IncidentFilters } from "@/lib/types/filters";
import type {
  IncidentDetail,
  IncidentUpdate,
  NewIncidentUpdate,
  PaginatedResult,
} from "@/repositories/incident.repository";

vi.mock("@/repositories/incident.repository", () => {
  return {
    IncidentRepository: vi.fn().mockImplementation(() => ({
      findAll: vi.fn(),
      findById: vi.fn(),
      addUpdate: vi.fn(),
      getAffectedTransactionCount: vi.fn(),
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

describe("IncidentService", () => {
  let service: IncidentService;
  let mockIncidentRepo: {
    findAll: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    addUpdate: ReturnType<typeof vi.fn>;
    getAffectedTransactionCount: ReturnType<typeof vi.fn>;
  };
  let mockEventService: {
    recordEvent: ReturnType<typeof vi.fn>;
  };

  const activeIncident: Incident = {
    id: "incident-1",
    title: "Payment gateway outage",
    status: "active",
    severity: "critical",
    startedAt: new Date("2024-01-15T10:00:00.000Z"),
    affectedTransactionCount: 150,
  };

  const investigatingIncident: Incident = {
    id: "incident-2",
    title: "Elevated error rates",
    status: "investigating",
    severity: "warning",
    startedAt: new Date("2024-01-15T09:00:00.000Z"),
    affectedTransactionCount: 42,
  };

  const resolvedIncident: Incident = {
    id: "incident-3",
    title: "Database failover completed",
    status: "resolved",
    severity: "critical",
    startedAt: new Date("2024-01-14T08:00:00.000Z"),
    resolvedAt: new Date("2024-01-14T09:30:00.000Z"),
    affectedTransactionCount: 320,
  };

  const incidentDetailWithUpdates: IncidentDetail = {
    id: "incident-1",
    title: "Payment gateway outage",
    status: "active",
    severity: "critical",
    startedAt: new Date("2024-01-15T10:00:00.000Z"),
    affectedTransactionCount: 150,
    updates: [
      {
        id: "update-1",
        incidentId: "incident-1",
        actorId: "user-100",
        content: "Incident detected, investigating root cause",
        statusChange: "active",
        createdAt: new Date("2024-01-15T10:00:00.000Z"),
      },
      {
        id: "update-2",
        incidentId: "incident-1",
        actorId: "user-101",
        content: "Root cause identified: upstream provider issue",
        statusChange: "investigating",
        createdAt: new Date("2024-01-15T10:15:00.000Z"),
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIncidentRepo = {
      findAll: vi.fn(),
      findById: vi.fn(),
      addUpdate: vi.fn(),
      getAffectedTransactionCount: vi.fn(),
    };
    mockEventService = {
      recordEvent: vi.fn(),
    };
    service = new IncidentService(
      mockIncidentRepo as unknown as IncidentRepository,
      mockEventService as unknown as EventService,
    );
  });

  describe("listIncidents", () => {
    it("returns paginated incidents from repository", async () => {
      const paginatedResult: PaginatedResult<Incident> = {
        data: [activeIncident, investigatingIncident],
        total: 2,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      };
      mockIncidentRepo.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await service.listIncidents();

      expect(mockIncidentRepo.findAll).toHaveBeenCalledWith(undefined);
      expect(result.data).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
    });

    it("passes filters to repository", async () => {
      const filters: IncidentFilters = {
        severity: "critical",
        status: "active",
        page: 1,
        pageSize: 25,
      };
      const paginatedResult: PaginatedResult<Incident> = {
        data: [activeIncident],
        total: 1,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      };
      mockIncidentRepo.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await service.listIncidents(filters);

      expect(mockIncidentRepo.findAll).toHaveBeenCalledWith(filters);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].severity).toBe("critical");
    });

    it("passes date range filter to repository", async () => {
      const filters: IncidentFilters = {
        dateRange: {
          from: new Date("2024-01-14T00:00:00.000Z"),
          to: new Date("2024-01-16T00:00:00.000Z"),
        },
      };
      const paginatedResult: PaginatedResult<Incident> = {
        data: [activeIncident, investigatingIncident, resolvedIncident],
        total: 3,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      };
      mockIncidentRepo.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await service.listIncidents(filters);

      expect(mockIncidentRepo.findAll).toHaveBeenCalledWith(filters);
      expect(result.data).toHaveLength(3);
    });

    it("returns empty result when no incidents match", async () => {
      const paginatedResult: PaginatedResult<Incident> = {
        data: [],
        total: 0,
        page: 1,
        pageSize: 25,
        totalPages: 0,
      };
      mockIncidentRepo.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await service.listIncidents();

      expect(result.data).toEqual([]);
      expect(result.total).toBe(0);
    });

    it("delegates directly to repository without modification", async () => {
      const paginatedResult: PaginatedResult<Incident> = {
        data: [activeIncident],
        total: 1,
        page: 1,
        pageSize: 25,
        totalPages: 1,
      };
      mockIncidentRepo.findAll.mockResolvedValueOnce(paginatedResult);

      const result = await service.listIncidents();

      expect(result).toBe(paginatedResult);
    });
  });

  describe("getIncidentDetail", () => {
    it("returns incident detail with timeline from repository", async () => {
      mockIncidentRepo.findById.mockResolvedValueOnce(
        incidentDetailWithUpdates,
      );

      const result = await service.getIncidentDetail("incident-1");

      expect(mockIncidentRepo.findById).toHaveBeenCalledWith("incident-1");
      expect(result.id).toBe("incident-1");
      expect(result.title).toBe("Payment gateway outage");
      expect(result.updates).toHaveLength(2);
    });

    it("throws NotFoundError when incident does not exist", async () => {
      mockIncidentRepo.findById.mockResolvedValueOnce(null);

      await expect(service.getIncidentDetail("nonexistent")).rejects.toThrow(
        NotFoundError,
      );
      await expect(service.getIncidentDetail("nonexistent")).rejects.toThrow(
        "Incident not found: nonexistent",
      );
    });

    it("returns incident with empty updates timeline", async () => {
      const detailNoUpdates: IncidentDetail = {
        id: "incident-3",
        title: "Database failover completed",
        status: "resolved",
        severity: "critical",
        startedAt: new Date("2024-01-14T08:00:00.000Z"),
        resolvedAt: new Date("2024-01-14T09:30:00.000Z"),
        affectedTransactionCount: 320,
        updates: [],
      };
      mockIncidentRepo.findById.mockResolvedValueOnce(detailNoUpdates);

      const result = await service.getIncidentDetail("incident-3");

      expect(result.updates).toEqual([]);
      expect(result.resolvedAt).toEqual(new Date("2024-01-14T09:30:00.000Z"));
    });

    it("returns full incident detail fields", async () => {
      mockIncidentRepo.findById.mockResolvedValueOnce(
        incidentDetailWithUpdates,
      );

      const result = await service.getIncidentDetail("incident-1");

      expect(result.status).toBe("active");
      expect(result.severity).toBe("critical");
      expect(result.affectedTransactionCount).toBe(150);
      expect(result.startedAt).toEqual(new Date("2024-01-15T10:00:00.000Z"));
    });
  });

  describe("addUpdate", () => {
    it("adds update to incident and records event in Event_Log", async () => {
      const newUpdate: NewIncidentUpdate = {
        actorId: "user-200",
        content: "Mitigation applied, monitoring recovery",
        statusChange: "investigating",
      };
      const savedUpdate: IncidentUpdate = {
        id: "update-3",
        incidentId: "incident-1",
        actorId: "user-200",
        content: "Mitigation applied, monitoring recovery",
        statusChange: "investigating",
        createdAt: new Date("2024-01-15T10:30:00.000Z"),
      };
      mockIncidentRepo.addUpdate.mockResolvedValueOnce(savedUpdate);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.addUpdate("incident-1", "user-200", newUpdate);

      expect(mockIncidentRepo.addUpdate).toHaveBeenCalledWith(
        "incident-1",
        newUpdate,
      );
      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "user-200",
          actionType: "incident_updated",
          resourceType: "incident",
          resourceId: "incident-1",
          payload: expect.objectContaining({
            actor: "user-200",
            incidentId: "incident-1",
            content: "Mitigation applied, monitoring recovery",
            statusChange: "investigating",
          }),
          afterState: expect.objectContaining({
            updateId: "update-3",
            content: "Mitigation applied, monitoring recovery",
            statusChange: "investigating",
          }),
        }),
      );
    });

    it("throws NotFoundError when incident does not exist", async () => {
      const newUpdate: NewIncidentUpdate = {
        actorId: "user-200",
        content: "Some update",
      };
      mockIncidentRepo.addUpdate.mockResolvedValueOnce(null);

      await expect(
        service.addUpdate("nonexistent", "user-200", newUpdate),
      ).rejects.toThrow(NotFoundError);
      await expect(
        service.addUpdate("nonexistent", "user-200", newUpdate),
      ).rejects.toThrow("Incident not found: nonexistent");
    });

    it("does not record event when update fails", async () => {
      const newUpdate: NewIncidentUpdate = {
        actorId: "user-200",
        content: "Some update",
      };
      mockIncidentRepo.addUpdate.mockResolvedValueOnce(null);

      try {
        await service.addUpdate("nonexistent", "user-200", newUpdate);
      } catch {
        // expected
      }

      expect(mockEventService.recordEvent).not.toHaveBeenCalled();
    });

    it("records event with null statusChange when not provided", async () => {
      const newUpdate: NewIncidentUpdate = {
        actorId: "user-300",
        content: "Added monitoring dashboard link",
      };
      const savedUpdate: IncidentUpdate = {
        id: "update-4",
        incidentId: "incident-2",
        actorId: "user-300",
        content: "Added monitoring dashboard link",
        statusChange: null,
        createdAt: new Date("2024-01-15T11:00:00.000Z"),
      };
      mockIncidentRepo.addUpdate.mockResolvedValueOnce(savedUpdate);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.addUpdate("incident-2", "user-300", newUpdate);

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            statusChange: null,
          }),
          afterState: expect.objectContaining({
            statusChange: null,
          }),
        }),
      );
    });

    it("includes idempotency key in event", async () => {
      const newUpdate: NewIncidentUpdate = {
        actorId: "user-200",
        content: "Test update",
      };
      const savedUpdate: IncidentUpdate = {
        id: "update-5",
        incidentId: "incident-1",
        actorId: "user-200",
        content: "Test update",
        statusChange: null,
        createdAt: new Date("2024-01-15T12:00:00.000Z"),
      };
      mockIncidentRepo.addUpdate.mockResolvedValueOnce(savedUpdate);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.addUpdate("incident-1", "user-200", newUpdate);

      const eventCall = mockEventService.recordEvent.mock.calls[0][0];
      expect(eventCall.idempotencyKey).toMatch(
        /^incident-update-incident-1-user-200-\d+$/,
      );
    });
  });

  describe("getAffectedTransactionCount", () => {
    it("returns affected transaction count from repository", async () => {
      mockIncidentRepo.getAffectedTransactionCount.mockResolvedValueOnce(150);

      const result = await service.getAffectedTransactionCount("incident-1");

      expect(mockIncidentRepo.getAffectedTransactionCount).toHaveBeenCalledWith(
        "incident-1",
      );
      expect(result).toBe(150);
    });

    it("returns zero when incident has no affected transactions", async () => {
      mockIncidentRepo.getAffectedTransactionCount.mockResolvedValueOnce(0);

      const result = await service.getAffectedTransactionCount("incident-new");

      expect(result).toBe(0);
    });

    it("delegates directly to repository", async () => {
      mockIncidentRepo.getAffectedTransactionCount.mockResolvedValueOnce(42);

      const result = await service.getAffectedTransactionCount("incident-2");

      expect(
        mockIncidentRepo.getAffectedTransactionCount,
      ).toHaveBeenCalledTimes(1);
      expect(result).toBe(42);
    });
  });
});
