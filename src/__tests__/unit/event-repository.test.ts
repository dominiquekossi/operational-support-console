import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the database module
const mockQuery = vi.fn();
const mockQueryOne = vi.fn();
const mockQueryRows = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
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

import {
  EventRepository,
  type NewEvent,
} from "@/repositories/event.repository";
import type { EventActionType } from "@/lib/types/enums";

describe("EventRepository", () => {
  let repository: EventRepository;

  const sampleEventRow = {
    id: "1",
    sequence_number: "100",
    timestamp: "2024-01-15T10:30:00.000Z",
    actor_id: "user-123",
    action_type: "role_changed",
    resource_type: "user",
    resource_id: "user-456",
    payload: { detail: "role change" },
    before_state: { role: "viewer" },
    after_state: { role: "admin" },
    idempotency_key: "idem-key-001",
  };

  const sampleNewEvent: NewEvent = {
    timestamp: new Date("2024-01-15T10:30:00.000Z"),
    actorId: "user-123",
    actionType: "role_changed" as EventActionType,
    resourceType: "user",
    resourceId: "user-456",
    payload: { detail: "role change" },
    beforeState: { role: "viewer" },
    afterState: { role: "admin" },
    idempotencyKey: "idem-key-001",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new EventRepository();
  });

  describe("insert", () => {
    it("inserts a new event and returns the mapped domain model", async () => {
      // No existing event with this idempotency key
      mockQueryOne.mockResolvedValueOnce(null);
      // Insert returns the new row
      mockQueryOne.mockResolvedValueOnce(sampleEventRow);

      const result = await repository.insert(sampleNewEvent);

      expect(result).toEqual({
        id: 1,
        sequenceNumber: 100,
        timestamp: new Date("2024-01-15T10:30:00.000Z"),
        actorId: "user-123",
        actionType: "role_changed",
        resourceType: "user",
        resourceId: "user-456",
        payload: { detail: "role change" },
        beforeState: { role: "viewer" },
        afterState: { role: "admin" },
        idempotencyKey: "idem-key-001",
      });
    });

    it("returns existing event when idempotency key already exists", async () => {
      // Existing event found
      mockQueryOne.mockResolvedValueOnce(sampleEventRow);

      const result = await repository.insert(sampleNewEvent);

      // Should not have called insert (only the idempotency check query)
      expect(mockQueryOne).toHaveBeenCalledTimes(1);
      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("WHERE idempotency_key"),
        ["idem-key-001"],
      );

      expect(result.id).toBe(1);
      expect(result.idempotencyKey).toBe("idem-key-001");
    });

    it("stores complete before and after state", async () => {
      mockQueryOne.mockResolvedValueOnce(null); // no existing
      mockQueryOne.mockResolvedValueOnce(sampleEventRow); // insert result

      await repository.insert(sampleNewEvent);

      // Verify the INSERT call includes before_state and after_state
      const insertCall = mockQueryOne.mock.calls[1];
      const insertParams = insertCall[1];

      expect(insertParams).toContain(JSON.stringify({ role: "viewer" }));
      expect(insertParams).toContain(JSON.stringify({ role: "admin" }));
    });

    it("handles null before_state and after_state", async () => {
      const eventWithNullStates: NewEvent = {
        ...sampleNewEvent,
        beforeState: null,
        afterState: null,
        idempotencyKey: "idem-key-002",
      };

      mockQueryOne.mockResolvedValueOnce(null); // no existing
      mockQueryOne.mockResolvedValueOnce({
        ...sampleEventRow,
        before_state: null,
        after_state: null,
        idempotency_key: "idem-key-002",
      });

      const result = await repository.insert(eventWithNullStates);

      expect(result.beforeState).toBeNull();
      expect(result.afterState).toBeNull();

      // Verify null is passed for before_state and after_state
      const insertCall = mockQueryOne.mock.calls[1];
      const insertParams = insertCall[1];
      expect(insertParams[6]).toBeNull(); // before_state
      expect(insertParams[7]).toBeNull(); // after_state
    });

    it("throws error when insert returns no row", async () => {
      mockQueryOne.mockResolvedValueOnce(null); // no existing
      mockQueryOne.mockResolvedValueOnce(null); // insert returns nothing

      await expect(repository.insert(sampleNewEvent)).rejects.toThrow(
        "Failed to insert event: no row returned",
      );
    });

    it("passes all event fields to the INSERT query", async () => {
      mockQueryOne.mockResolvedValueOnce(null); // no existing
      mockQueryOne.mockResolvedValueOnce(sampleEventRow);

      await repository.insert(sampleNewEvent);

      const insertCall = mockQueryOne.mock.calls[1];
      const sql = insertCall[0];
      const params = insertCall[1];

      expect(sql).toContain("INSERT INTO events");
      expect(sql).toContain("RETURNING *");
      expect(params[0]).toEqual(sampleNewEvent.timestamp);
      expect(params[1]).toBe("user-123");
      expect(params[2]).toBe("role_changed");
      expect(params[3]).toBe("user");
      expect(params[4]).toBe("user-456");
      expect(params[5]).toBe(JSON.stringify({ detail: "role change" }));
      expect(params[8]).toBe("idem-key-001");
    });
  });

  describe("findByResourceId", () => {
    it("returns events in chronological order (ASC)", async () => {
      const rows = [
        {
          ...sampleEventRow,
          id: "1",
          sequence_number: "1",
          timestamp: "2024-01-15T08:00:00.000Z",
        },
        {
          ...sampleEventRow,
          id: "2",
          sequence_number: "2",
          timestamp: "2024-01-15T09:00:00.000Z",
        },
        {
          ...sampleEventRow,
          id: "3",
          sequence_number: "3",
          timestamp: "2024-01-15T10:00:00.000Z",
        },
      ];
      mockQueryRows.mockResolvedValueOnce(rows);

      const result = await repository.findByResourceId("user-456");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY timestamp ASC"),
        ["user-456"],
      );
      expect(result).toHaveLength(3);
      expect(result[0].id).toBe(1);
      expect(result[1].id).toBe(2);
      expect(result[2].id).toBe(3);
    });

    it("returns empty array when no events exist for resource", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByResourceId("nonexistent-resource");

      expect(result).toEqual([]);
    });

    it("queries by resource_id parameter", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByResourceId("resource-abc");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("WHERE resource_id = $1"),
        ["resource-abc"],
      );
    });
  });

  describe("findByFilters", () => {
    it("returns paginated results with correct metadata", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "75" }); // total count
      mockQueryRows.mockResolvedValueOnce([sampleEventRow]); // page data

      const result = await repository.findByFilters({ page: 1, pageSize: 25 });

      expect(result.total).toBe(75);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(3);
      expect(result.data).toHaveLength(1);
    });

    it("returns results in reverse chronological order (DESC)", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({});

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY timestamp DESC"),
        expect.any(Array),
      );
    });

    it("filters by actorId", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "5" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ actorId: "user-123" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("actor_id = $1"),
        ["user-123"],
      );
      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("actor_id = $1"),
        expect.arrayContaining(["user-123"]),
      );
    });

    it("filters by actionType", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "3" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        actionType: "role_changed" as EventActionType,
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("action_type = $"),
        expect.arrayContaining(["role_changed"]),
      );
    });

    it("filters by resourceType", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "2" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ resourceType: "user" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("resource_type = $"),
        expect.arrayContaining(["user"]),
      );
    });

    it("filters by resourceId", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ resourceId: "user-456" });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("resource_id = $"),
        expect.arrayContaining(["user-456"]),
      );
    });

    it("combines multiple filters", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "1" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({
        actorId: "user-123",
        actionType: "role_changed" as EventActionType,
        resourceType: "user",
      });

      const countQuery = mockQueryOne.mock.calls[0][0];
      expect(countQuery).toContain("actor_id = $1");
      expect(countQuery).toContain("action_type = $2");
      expect(countQuery).toContain("resource_type = $3");
    });

    it("defaults to page 1 and pageSize 25 when not specified", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "50" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({});

      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(2);

      // Verify LIMIT and OFFSET
      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(25); // LIMIT
      expect(params[params.length - 1]).toBe(0); // OFFSET
    });

    it("accepts valid page sizes: 25, 50, 100", async () => {
      for (const size of [25, 50, 100] as const) {
        vi.clearAllMocks();
        mockQueryOne.mockResolvedValueOnce({ count: "200" });
        mockQueryRows.mockResolvedValueOnce([]);

        const result = await repository.findByFilters({ pageSize: size });

        expect(result.pageSize).toBe(size);
      }
    });

    it("defaults to 25 for invalid page sizes", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "10" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({
        pageSize: 30 as unknown as 25 | 50 | 100,
      });

      expect(result.pageSize).toBe(25);
    });

    it("calculates correct offset for page 2", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "100" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ page: 2, pageSize: 25 });

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(25); // LIMIT
      expect(params[params.length - 1]).toBe(25); // OFFSET = (2-1) * 25
    });

    it("calculates correct offset for page 3 with pageSize 50", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "200" });
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findByFilters({ page: 3, pageSize: 50 });

      const dataQuery = mockQueryRows.mock.calls[0];
      const params = dataQuery[1];
      expect(params[params.length - 2]).toBe(50); // LIMIT
      expect(params[params.length - 1]).toBe(100); // OFFSET = (3-1) * 50
    });

    it("handles zero total count", async () => {
      mockQueryOne.mockResolvedValueOnce({ count: "0" });
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findByFilters({});

      expect(result.total).toBe(0);
      expect(result.totalPages).toBe(0);
      expect(result.data).toEqual([]);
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
  });
});
