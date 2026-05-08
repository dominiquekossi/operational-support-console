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

import { IncidentRepository } from "@/repositories/incident.repository";
import type { IncidentFilters } from "@/lib/types/filters";

describe("IncidentRepository", () => {
  let repository: IncidentRepository;

  const sampleIncidentRow = {
    id: "incident-001",
    title: "Payment Gateway Outage",
    status: "active",
    severity: "critical",
    started_at: "2024-01-15T10:00:00.000Z",
    resolved_at: null,
    affected_transaction_count: 42,
  };

  const resolvedIncidentRow = {
    id: "incident-002",
    title: "Database Slowdown",
    status: "resolved",
    severity: "warning",
    started_at: "2024-01-14T08:00:00.000Z",
    resolved_at: "2024-01-14T12:00:00.000Z",
    affected_transaction_count: 15,
  };

  const sampleUpdateRow = {
    id: "update-001",
    incident_id: "incident-001",
    actor_id: "user-123",
    content: "Investigating root cause",
    status_change: "investigating",
    created_at: "2024-01-15T10:15:00.000Z",
  };

  const sampleUpdateRow2 = {
    id: "update-002",
    incident_id: "incident-001",
    actor_id: "user-456",
    content: "Fix deployed",
    status_change: "resolved",
    created_at: "2024-01-15T11:00:00.000Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new IncidentRepository();
  });

  describe("findAll", () => {
    it("returns paginated incidents with correct metadata", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "50" });
      mockQueryRows.mockResolvedValueOnce([
        sampleIncidentRow,
        resolvedIncidentRow,
      ]);

      const result = await repository.findAll({ page: 1, pageSize: 25 });

      expect(result.total).toBe(50);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(2);
      expect(result.data).toHaveLength(2);
    });

    it("maps database rows to Incident domain model correctly", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([sampleIncidentRow]);

      const result = await repository.findAll();

      expect(result.data[0]).toEqual({
        id: "incident-001",
        title: "Payment Gateway Outage",
        status: "active",
        severity: "critical",
        startedAt: new Date("2024-01-15T10:00:00.000Z"),
        resolvedAt: undefined,
        affectedTransactionCount: 42,
      });
    });

    it("maps resolved incident correctly", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([resolvedIncidentRow]);

      const result = await repository.findAll();

      expect(result.data[0].resolvedAt).toEqual(
        new Date("2024-01-14T12:00:00.000Z"),
      );
      expect(result.data[0].status).toBe("resolved");
    });

    it("filters by severity", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "3" });
      mockQueryRows.mockResolvedValueOnce([]);

      const filters: IncidentFilters = { severity: "critical" };
      await repository.findAll(filters);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("severity = $1"),
        ["critical"],
      );
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("severity = $1"),
        expect.arrayContaining(["critical"]),
      );
    });

    it("filters by status (resolution status)", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "2" });
      mockQueryRows.mockResolvedValueOnce([]);

      const filters: IncidentFilters = { status: "resolved" };
      await repository.findAll(filters);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("status = $1"),
        ["resolved"],
      );
    });

    it("filters by date range", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "5" });
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-01T00:00:00.000Z");
      const to = new Date("2024-01-31T23:59:59.000Z");
      const filters: IncidentFilters = { dateRange: { from, to } };
      await repository.findAll(filters);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("started_at >= $1"),
        expect.arrayContaining([from, to]),
      );
      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("started_at <= $2"),
        expect.arrayContaining([from, to]),
      );
    });

    it("combines multiple filters", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-01T00:00:00.000Z");
      const to = new Date("2024-01-31T23:59:59.000Z");
      const filters: IncidentFilters = {
        severity: "critical",
        status: "active",
        dateRange: { from, to },
      };
      await repository.findAll(filters);

      const countQuery = mockQueryOne.mock.calls[0][0];
      expect(countQuery).toContain("severity = $1");
      expect(countQuery).toContain("status = $2");
      expect(countQuery).toContain("started_at >= $3");
      expect(countQuery).toContain("started_at <= $4");

      const params = mockQueryOne.mock.calls[0][1];
      expect(params).toEqual(["critical", "active", from, to]);
    });

    it("defaults to page 1 and pageSize 25 when not specified", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "100" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findAll();

      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(4);

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(25); // LIMIT
      expect(params[params.length - 1]).toBe(0); // OFFSET
    });

    it("calculates correct offset for page 2", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "100" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findAll({ page: 2, pageSize: 25 });

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(25); // LIMIT
      expect(params[params.length - 1]).toBe(25); // OFFSET = (2-1) * 25
    });

    it("calculates correct offset for page 3 with pageSize 50", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "200" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findAll({ page: 3, pageSize: 50 });

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(50); // LIMIT
      expect(params[params.length - 1]).toBe(100); // OFFSET = (3-1) * 50
    });

    it("treats page < 1 as page 1", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "50" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findAll({ page: 0 });

      expect(result.page).toBe(1);
      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 1]).toBe(0); // OFFSET = 0
    });

    it("handles zero total count", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "0" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findAll();

      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
      expect(result.data).toEqual([]);
    });

    it("orders results by started_at descending", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findAll();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY started_at DESC"),
        expect.any(Array),
      );
    });
  });

  describe("findById", () => {
    it("returns incident with timeline of updates", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([sampleUpdateRow, sampleUpdateRow2]);

      const result = await repository.findById("incident-001");

      expect(result).not.toBeNull();
      expect(result!.id).toBe("incident-001");
      expect(result!.title).toBe("Payment Gateway Outage");
      expect(result!.status).toBe("active");
      expect(result!.severity).toBe("critical");
      expect(result!.startedAt).toEqual(new Date("2024-01-15T10:00:00.000Z"));
      expect(result!.resolvedAt).toBeUndefined();
      expect(result!.affectedTransactionCount).toBe(42);
      expect(result!.updates).toHaveLength(2);
    });

    it("maps incident updates correctly", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([sampleUpdateRow]);

      const result = await repository.findById("incident-001");

      expect(result!.updates[0]).toEqual({
        id: "update-001",
        incidentId: "incident-001",
        actorId: "user-123",
        content: "Investigating root cause",
        statusChange: "investigating",
        createdAt: new Date("2024-01-15T10:15:00.000Z"),
      });
    });

    it("returns null when incident does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.findById("nonexistent");

      expect(result).toBeNull();
      // Should not query for updates if incident doesn't exist
      expect(mockQueryRows).not.toHaveBeenCalled();
    });

    it("queries incident by id parameter", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findById("incident-abc");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("WHERE id = $1"),
        ["incident-abc"],
      );
    });

    it("queries updates ordered by created_at ascending", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findById("incident-001");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at ASC"),
        ["incident-001"],
      );
    });

    it("queries updates filtered by incident_id", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findById("incident-001");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("WHERE incident_id = $1"),
        ["incident-001"],
      );
    });

    it("returns empty updates array when incident has no updates", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findById("incident-001");

      expect(result!.updates).toEqual([]);
    });

    it("maps resolved incident with resolvedAt date", async () => {
      mockQueryOne.mockResolvedValueOnce(resolvedIncidentRow);
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findById("incident-002");

      expect(result!.resolvedAt).toEqual(new Date("2024-01-14T12:00:00.000Z"));
    });

    it("handles update with null actor_id", async () => {
      const updateWithNullActor = {
        ...sampleUpdateRow,
        actor_id: null,
      };
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([updateWithNullActor]);

      const result = await repository.findById("incident-001");

      expect(result!.updates[0].actorId).toBeNull();
    });

    it("handles update with null status_change", async () => {
      const updateWithNullStatus = {
        ...sampleUpdateRow,
        status_change: null,
      };
      mockQueryOne.mockResolvedValueOnce(sampleIncidentRow);
      mockQueryRows.mockResolvedValueOnce([updateWithNullStatus]);

      const result = await repository.findById("incident-001");

      expect(result!.updates[0].statusChange).toBeNull();
    });
  });

  describe("addUpdate", () => {
    it("inserts a new update and returns the mapped domain model", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUpdateRow);

      const result = await repository.addUpdate("incident-001", {
        actorId: "user-123",
        content: "Investigating root cause",
        statusChange: "investigating",
      });

      expect(result).not.toBeNull();
      expect(result!.id).toBe("update-001");
      expect(result!.incidentId).toBe("incident-001");
      expect(result!.actorId).toBe("user-123");
      expect(result!.content).toBe("Investigating root cause");
      expect(result!.statusChange).toBe("investigating");
      expect(result!.createdAt).toEqual(new Date("2024-01-15T10:15:00.000Z"));
    });

    it("passes correct parameters to INSERT query", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUpdateRow);

      await repository.addUpdate("incident-001", {
        actorId: "user-123",
        content: "Fix deployed",
        statusChange: "resolved",
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO incident_updates"),
        ["incident-001", "user-123", "Fix deployed", "resolved"],
      );
    });

    it("uses RETURNING * to get the inserted row", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUpdateRow);

      await repository.addUpdate("incident-001", {
        actorId: "user-123",
        content: "Update",
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });

    it("handles update without statusChange (defaults to null)", async () => {
      const updateWithoutStatus = {
        ...sampleUpdateRow,
        status_change: null,
      };
      mockQueryOne.mockResolvedValueOnce(updateWithoutStatus);

      await repository.addUpdate("incident-001", {
        actorId: "user-123",
        content: "Just a comment",
      });

      const params = mockQueryOne.mock.calls[0][1];
      expect(params[3]).toBeNull(); // statusChange should be null
    });

    it("returns null when insert fails", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.addUpdate("incident-001", {
        actorId: "user-123",
        content: "Update",
      });

      expect(result).toBeNull();
    });
  });

  describe("getAffectedTransactionCount", () => {
    it("returns the affected transaction count for an incident", async () => {
      mockQueryOne.mockResolvedValueOnce({ affected_transaction_count: 42 });

      const result =
        await repository.getAffectedTransactionCount("incident-001");

      expect(result).toBe(42);
    });

    it("queries by incident id", async () => {
      mockQueryOne.mockResolvedValueOnce({ affected_transaction_count: 10 });

      await repository.getAffectedTransactionCount("incident-abc");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("WHERE id = $1"),
        ["incident-abc"],
      );
    });

    it("selects affected_transaction_count from incidents table", async () => {
      mockQueryOne.mockResolvedValueOnce({ affected_transaction_count: 5 });

      await repository.getAffectedTransactionCount("incident-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining(
          "SELECT affected_transaction_count FROM incidents",
        ),
        expect.any(Array),
      );
    });

    it("returns 0 when incident does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result =
        await repository.getAffectedTransactionCount("nonexistent");

      expect(result).toBe(0);
    });

    it("returns 0 when affected_transaction_count is 0", async () => {
      mockQueryOne.mockResolvedValueOnce({ affected_transaction_count: 0 });

      const result =
        await repository.getAffectedTransactionCount("incident-001");

      expect(result).toBe(0);
    });
  });
});
