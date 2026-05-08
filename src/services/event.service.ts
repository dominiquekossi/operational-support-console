import {
  EventRepository,
  type NewEvent,
  type PaginatedResult,
} from "@/repositories/event.repository";
import type { Event } from "@/lib/types/models";
import type { EventFilters } from "@/lib/types/filters";
import { ValidationBusinessError } from "@/lib/middleware/error-handler";

export class EventService {
  private repository: EventRepository;

  constructor(repository?: EventRepository) {
    this.repository = repository ?? new EventRepository();
  }

  /**
   * Record a new event in the event log.
   *
   * Validates that all required fields are present before delegating to the
   * repository for insertion. The repository handles idempotency checks and
   * sequence number assignment.
   *
   */
  async recordEvent(event: NewEvent): Promise<Event> {
    this.validateEvent(event);
    return this.repository.insert(event);
  }

  /**
   * Get all events for a given resource in chronological order (oldest first).
   *
   */
  async getEventsByResource(resourceId: string): Promise<Event[]> {
    return this.repository.findByResourceId(resourceId);
  }

  /**
   * Get paginated event timeline with optional filters.
   *
   * Returns events in reverse chronological order (newest first) for timeline display.
   * Supports filtering by actor, action type, and resource.
   * Supports pagination with page sizes of 25, 50, or 100.
   *
   */
  async getEventTimeline(
    filters?: EventFilters,
  ): Promise<PaginatedResult<Event>> {
    return this.repository.findByFilters(filters ?? {});
  }
  private validateEvent(event: NewEvent): void {
    const errors: Array<{ field: string; message: string }> = [];

    if (!event.actorId) {
      errors.push({ field: "actorId", message: "actorId is required" });
    }

    if (!event.actionType) {
      errors.push({ field: "actionType", message: "actionType is required" });
    }

    if (!event.resourceType) {
      errors.push({
        field: "resourceType",
        message: "resourceType is required",
      });
    }

    if (!event.resourceId) {
      errors.push({ field: "resourceId", message: "resourceId is required" });
    }

    if (!event.idempotencyKey) {
      errors.push({
        field: "idempotencyKey",
        message: "idempotencyKey is required",
      });
    }

    if (errors.length > 0) {
      throw new ValidationBusinessError("Event validation failed", errors);
    }
  }
}
