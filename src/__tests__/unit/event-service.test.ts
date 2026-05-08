import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventService } from "@/services/event.service";
import {
  EventRepository,
  type NewEvent,
  type PaginatedResult,
} from "@/repositories/event.repository";
import type { Event } from "@/lib/types/models";
import type { EventActionType } from "@/lib/types/enums";
import { ValidationBusinessError } from "@/lib/middleware/error-handler";

// Mock the EventRepository
vi.mock("@/repositories/event.repository", () => {
  return {
    EventRepository: vi.fn().mockImplementation(() => ({
      insert: vi.fn(),
      findByResourceId: vi.fn(),
      findByFilters: vi.fn(),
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

describe("EventService", () => {
  let service: EventService;
  let mockRepository: {
    insert: ReturnType<typeof vi.fn>;
    findByResourceId: ReturnType<typeof vi.fn>;
    findByFilters: ReturnType<typeof vi.fn>;
  };

  const sampleEvent: Event = {
    id: 1,
    sequenceNumber: 100,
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
    mockRepository = {
      insert: vi.fn(),
      findByResourceId: vi.fn(),
      findByFilters: vi.fn(),
    };
    service = new EventService(mockRepository as unknown as EventRepository);
  });

  describe("recordEvent", () => {
    it("validates and inserts a valid event", async () => {
      mockRepository.insert.mockResolvedValueOnce(sampleEvent);

      const result = await service.recordEvent(sampleNewEvent);

      expect(mockRepository.insert).toHaveBeenCalledWith(sampleNewEvent);
      expect(result).toEqual(sampleEvent);
    });

    it("throws ValidationBusinessError when actorId is missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        actorId: "",
      };

      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        ValidationBusinessError,
      );
      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        "Event validation failed",
      );
      expect(mockRepository.insert).not.toHaveBeenCalled();
    });

    it("throws ValidationBusinessError when actionType is missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        actionType: "" as EventActionType,
      };

      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        ValidationBusinessError,
      );
      expect(mockRepository.insert).not.toHaveBeenCalled();
    });

    it("throws ValidationBusinessError when resourceType is missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        resourceType: "",
      };

      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        ValidationBusinessError,
      );
      expect(mockRepository.insert).not.toHaveBeenCalled();
    });

    it("throws ValidationBusinessError when resourceId is missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        resourceId: "",
      };

      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        ValidationBusinessError,
      );
      expect(mockRepository.insert).not.toHaveBeenCalled();
    });

    it("throws ValidationBusinessError when idempotencyKey is missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        idempotencyKey: "",
      };

      await expect(service.recordEvent(invalidEvent)).rejects.toThrow(
        ValidationBusinessError,
      );
      expect(mockRepository.insert).not.toHaveBeenCalled();
    });

    it("includes all validation errors when multiple fields are missing", async () => {
      const invalidEvent: NewEvent = {
        ...sampleNewEvent,
        actorId: "",
        actionType: "" as EventActionType,
        resourceId: "",
      };

      try {
        await service.recordEvent(invalidEvent);
        expect.fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationBusinessError);
        const validationError = error as ValidationBusinessError;
        expect(validationError.details).toHaveLength(3);
        expect(validationError.details?.map((d) => d.field)).toContain(
          "actorId",
        );
        expect(validationError.details?.map((d) => d.field)).toContain(
          "actionType",
        );
        expect(validationError.details?.map((d) => d.field)).toContain(
          "resourceId",
        );
      }
    });

    it("delegates to repository insert for idempotency handling", async () => {
      // The repository handles idempotency - if the key exists, it returns the existing event
      mockRepository.insert.mockResolvedValueOnce(sampleEvent);

      const result = await service.recordEvent(sampleNewEvent);

      expect(mockRepository.insert).toHaveBeenCalledTimes(1);
      expect(result).toEqual(sampleEvent);
    });

    it("allows null beforeState and afterState", async () => {
      const eventWithNullStates: NewEvent = {
        ...sampleNewEvent,
        beforeState: null,
        afterState: null,
      };
      const expectedResult: Event = {
        ...sampleEvent,
        beforeState: null,
        afterState: null,
      };
      mockRepository.insert.mockResolvedValueOnce(expectedResult);

      const result = await service.recordEvent(eventWithNullStates);

      expect(mockRepository.insert).toHaveBeenCalledWith(eventWithNullStates);
      expect(result.beforeState).toBeNull();
      expect(result.afterState).toBeNull();
    });
  });

  describe("getEventsByResource", () => {
    it("returns events for a resource in chronological order", async () => {
      const events: Event[] = [
        {
          ...sampleEvent,
          id: 1,
          sequenceNumber: 1,
          timestamp: new Date("2024-01-15T08:00:00.000Z"),
        },
        {
          ...sampleEvent,
          id: 2,
          sequenceNumber: 2,
          timestamp: new Date("2024-01-15T09:00:00.000Z"),
        },
        {
          ...sampleEvent,
          id: 3,
          sequenceNumber: 3,
          timestamp: new Date("2024-01-15T10:00:00.000Z"),
        },
      ];
      mockRepository.findByResourceId.mockResolvedValueOnce(events);

      const result = await service.getEventsByResource("user-456");

      expect(mockRepository.findByResourceId).toHaveBeenCalledWith("user-456");
      expect(result).toHaveLength(3);
      expect(result[0].id).toBe(1);
      expect(result[2].id).toBe(3);
    });

    it("returns empty array when no events exist for resource", async () => {
      mockRepository.findByResourceId.mockResolvedValueOnce([]);

      const result = await service.getEventsByResource("nonexistent");

      expect(result).toEqual([]);
    });

    it("delegates directly to repository findByResourceId", async () => {
      mockRepository.findByResourceId.mockResolvedValueOnce([]);

      await service.getEventsByResource("resource-abc");

      expect(mockRepository.findByResourceId).toHaveBeenCalledWith(
        "resource-abc",
      );
    });
  });

  describe("getEventTimeline", () => {
    const paginatedResult: PaginatedResult<Event> = {
      data: [sampleEvent],
      total: 75,
      page: 1,
      pageSize: 25,
      totalPages: 3,
    };

    it("returns paginated events with filters", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const result = await service.getEventTimeline({
        actorId: "user-123",
        page: 1,
        pageSize: 25,
      });

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({
        actorId: "user-123",
        page: 1,
        pageSize: 25,
      });
      expect(result.total).toBe(75);
      expect(result.page).toBe(1);
      expect(result.pageSize).toBe(25);
      expect(result.totalPages).toBe(3);
      expect(result.data).toHaveLength(1);
    });

    it("passes empty filters when none provided", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce({
        data: [],
        total: 0,
        page: 1,
        pageSize: 25,
        totalPages: 0,
      });

      await service.getEventTimeline();

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({});
    });

    it("passes undefined filters as empty object", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce({
        data: [],
        total: 0,
        page: 1,
        pageSize: 25,
        totalPages: 0,
      });

      await service.getEventTimeline(undefined);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({});
    });

    it("supports filtering by actionType", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      await service.getEventTimeline({
        actionType: "role_changed" as EventActionType,
      });

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({
        actionType: "role_changed",
      });
    });

    it("supports filtering by resourceType", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      await service.getEventTimeline({ resourceType: "user" });

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({
        resourceType: "user",
      });
    });

    it("supports filtering by resourceId", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      await service.getEventTimeline({ resourceId: "user-456" });

      expect(mockRepository.findByFilters).toHaveBeenCalledWith({
        resourceId: "user-456",
      });
    });

    it("supports combined filters", async () => {
      mockRepository.findByFilters.mockResolvedValueOnce(paginatedResult);

      const filters = {
        actorId: "user-123",
        actionType: "role_changed" as EventActionType,
        resourceType: "user",
        page: 2,
        pageSize: 50 as 25 | 50 | 100,
      };

      await service.getEventTimeline(filters);

      expect(mockRepository.findByFilters).toHaveBeenCalledWith(filters);
    });
  });
});
