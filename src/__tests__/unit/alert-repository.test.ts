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

import { AlertRepository } from "@/repositories/alert.repository";
import type { AlertFilters } from "@/lib/types/filters";

describe("AlertRepository", () => {
  let repository: AlertRepository;

  const sampleAlertRow = {
    id: "alert-001",
    title: "High CPU Usage",
    severity: "critical",
    source_system: "monitoring",
    description: "CPU usage exceeded 90%",
    created_at: "2024-01-15T10:00:00.000Z",
    acknowledged_at: null,
    acknowledged_by: null,
    is_escalated: false,
  };

  const acknowledgedAlertRow = {
    ...sampleAlertRow,
    id: "alert-002",
    title: "Disk Space Low",
    severity: "warning",
    acknowledged_at: "2024-01-15T10:45:00.000Z",
    acknowledged_by: "user-123",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new AlertRepository();
  });

  describe("findActive", () => {
    it("returns all alerts sorted by severity when no filters provided", async () => {
      mockQueryRows.mockResolvedValueOnce([
        sampleAlertRow,
        acknowledgedAlertRow,
      ]);

      const result = await repository.findActive();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY CASE severity"),
        [],
      );
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("alert-001");
      expect(result[0].severity).toBe("critical");
    });

    it("maps database rows to Alert domain model correctly", async () => {
      mockQueryRows.mockResolvedValueOnce([sampleAlertRow]);

      const result = await repository.findActive();

      expect(result[0]).toEqual({
        id: "alert-001",
        title: "High CPU Usage",
        severity: "critical",
        sourceSystem: "monitoring",
        description: "CPU usage exceeded 90%",
        createdAt: new Date("2024-01-15T10:00:00.000Z"),
        acknowledgedAt: undefined,
        acknowledgedBy: undefined,
        isEscalated: false,
      });
    });

    it("maps acknowledged alert correctly", async () => {
      mockQueryRows.mockResolvedValueOnce([acknowledgedAlertRow]);

      const result = await repository.findActive();

      expect(result[0].acknowledgedAt).toEqual(
        new Date("2024-01-15T10:45:00.000Z"),
      );
      expect(result[0].acknowledgedBy).toBe("user-123");
    });

    it("filters by severity", async () => {
      mockQueryRows.mockResolvedValueOnce([sampleAlertRow]);

      const filters: AlertFilters = { severity: "critical" };
      await repository.findActive(filters);

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("severity = $1"),
        ["critical"],
      );
    });

    it("filters by source system", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const filters: AlertFilters = { sourceSystem: "payment-gateway" };
      await repository.findActive(filters);

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("source_system = $1"),
        ["payment-gateway"],
      );
    });

    it("filters by time range", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-15T00:00:00.000Z");
      const to = new Date("2024-01-15T23:59:59.000Z");
      const filters: AlertFilters = { timeRange: { from, to } };
      await repository.findActive(filters);

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("created_at >= $1"),
        expect.arrayContaining([from, to]),
      );
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("created_at <= $2"),
        expect.arrayContaining([from, to]),
      );
    });

    it("combines multiple filters", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const from = new Date("2024-01-15T00:00:00.000Z");
      const to = new Date("2024-01-15T23:59:59.000Z");
      const filters: AlertFilters = {
        severity: "warning",
        sourceSystem: "monitoring",
        timeRange: { from, to },
      };
      await repository.findActive(filters);

      const query = mockQueryRows.mock.calls[0][0];
      expect(query).toContain("severity = $1");
      expect(query).toContain("source_system = $2");
      expect(query).toContain("created_at >= $3");
      expect(query).toContain("created_at <= $4");

      const params = mockQueryRows.mock.calls[0][1];
      expect(params).toEqual(["warning", "monitoring", from, to]);
    });

    it("returns empty array when no alerts match", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findActive({ severity: "info" });

      expect(result).toEqual([]);
    });

    it("handles null description gracefully", async () => {
      mockQueryRows.mockResolvedValueOnce([
        { ...sampleAlertRow, description: null },
      ]);

      const result = await repository.findActive();

      expect(result[0].description).toBe("");
    });
  });

  describe("findEscalated", () => {
    it("queries for unacknowledged alerts older than 30 minutes", async () => {
      mockQueryRows.mockResolvedValueOnce([sampleAlertRow]);

      const result = await repository.findEscalated();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("acknowledged_at IS NULL"),
        [],
      );
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("NOW() - INTERVAL '30 minutes'"),
        [],
      );
      expect(result).toHaveLength(1);
    });

    it("returns empty array when no escalated alerts exist", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findEscalated();

      expect(result).toEqual([]);
    });

    it("orders results by created_at ascending", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findEscalated();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at ASC"),
        [],
      );
    });
  });

  describe("acknowledge", () => {
    it("sets acknowledged_at and acknowledged_by and returns updated alert", async () => {
      const acknowledgedRow = {
        ...sampleAlertRow,
        acknowledged_at: "2024-01-15T11:00:00.000Z",
        acknowledged_by: "user-789",
      };
      mockQueryOne.mockResolvedValueOnce(acknowledgedRow);

      const result = await repository.acknowledge("alert-001", "user-789");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE alerts SET acknowledged_at = NOW()"),
        ["alert-001", "user-789"],
      );
      expect(result).not.toBeNull();
      expect(result!.acknowledgedAt).toEqual(
        new Date("2024-01-15T11:00:00.000Z"),
      );
      expect(result!.acknowledgedBy).toBe("user-789");
    });

    it("returns null when alert does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.acknowledge("nonexistent", "user-789");

      expect(result).toBeNull();
    });

    it("passes alertId as $1 and actorId as $2", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.acknowledge("alert-abc", "actor-xyz");

      const params = mockQueryOne.mock.calls[0][1];
      expect(params[0]).toBe("alert-abc");
      expect(params[1]).toBe("actor-xyz");
    });

    it("uses RETURNING * to get the updated row", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.acknowledge("alert-001", "user-789");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });

  describe("updateEscalationStatus", () => {
    it("sets is_escalated to true and returns updated alert", async () => {
      const escalatedRow = { ...sampleAlertRow, is_escalated: true };
      mockQueryOne.mockResolvedValueOnce(escalatedRow);

      const result = await repository.updateEscalationStatus("alert-001", true);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE alerts SET is_escalated = $2"),
        ["alert-001", true],
      );
      expect(result).not.toBeNull();
      expect(result!.isEscalated).toBe(true);
    });

    it("sets is_escalated to false and returns updated alert", async () => {
      const deescalatedRow = { ...sampleAlertRow, is_escalated: false };
      mockQueryOne.mockResolvedValueOnce(deescalatedRow);

      const result = await repository.updateEscalationStatus(
        "alert-001",
        false,
      );

      expect(result).not.toBeNull();
      expect(result!.isEscalated).toBe(false);
    });

    it("returns null when alert does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.updateEscalationStatus(
        "nonexistent",
        true,
      );

      expect(result).toBeNull();
    });

    it("passes alertId as $1 and isEscalated as $2", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.updateEscalationStatus("alert-xyz", true);

      const params = mockQueryOne.mock.calls[0][1];
      expect(params[0]).toBe("alert-xyz");
      expect(params[1]).toBe(true);
    });

    it("uses RETURNING * to get the updated row", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.updateEscalationStatus("alert-001", true);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });
});
