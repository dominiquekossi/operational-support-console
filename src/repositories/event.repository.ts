import { query, queryOne, queryRows } from "@/lib/db";
import type { Event } from "@/lib/types/models";
import type { EventActionType } from "@/lib/types/enums";
import type { EventFilters } from "@/lib/types/filters";
export interface NewEvent {
  timestamp: Date;
  actorId: string;
  actionType: EventActionType;
  resourceType: string;
  resourceId: string;
  payload: Record<string, unknown>;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  idempotencyKey: string;
}
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
interface EventRow {
  id: string;
  sequence_number: string;
  timestamp: string;
  actor_id: string;
  action_type: string;
  resource_type: string;
  resource_id: string;
  payload: Record<string, unknown>;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  idempotency_key: string;
}
const VALID_PAGE_SIZES = [25, 50, 100] as const;
function mapRowToEvent(row: EventRow): Event {
  return {
    id: Number(row.id),
    sequenceNumber: Number(row.sequence_number),
    timestamp: new Date(row.timestamp),
    actorId: row.actor_id,
    actionType: row.action_type as EventActionType,
    resourceType: row.resource_type,
    resourceId: row.resource_id,
    payload: row.payload,
    beforeState: row.before_state,
    afterState: row.after_state,
    idempotencyKey: row.idempotency_key,
  };
}

export class EventRepository {
  async insert(event: NewEvent): Promise<Event> {
    // Idempotency check: look for existing event with same key
    if (event.idempotencyKey) {
      const existing = await queryOne<EventRow>(
        `SELECT * FROM events WHERE idempotency_key = $1`,
        [event.idempotencyKey],
      );

      if (existing) {
        return mapRowToEvent(existing);
      }
    }

    // Insert with sequence number from the database sequence
    const result = await queryOne<EventRow>(
      `INSERT INTO events (
        timestamp, actor_id, action_type, resource_type, resource_id,
        payload, before_state, after_state, idempotency_key
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        event.timestamp,
        event.actorId,
        event.actionType,
        event.resourceType,
        event.resourceId,
        JSON.stringify(event.payload),
        event.beforeState ? JSON.stringify(event.beforeState) : null,
        event.afterState ? JSON.stringify(event.afterState) : null,
        event.idempotencyKey,
      ],
    );

    if (!result) {
      throw new Error("Failed to insert event: no row returned");
    }

    return mapRowToEvent(result);
  }
  async findByResourceId(resourceId: string): Promise<Event[]> {
    const rows = await queryRows<EventRow>(
      `SELECT * FROM events WHERE resource_id = $1 ORDER BY timestamp ASC, sequence_number ASC`,
      [resourceId],
    );

    return rows.map(mapRowToEvent);
  }
  async findByFilters(filters: EventFilters): Promise<PaginatedResult<Event>> {
    const pageSize = this.validatePageSize(filters.pageSize);
    const page = Math.max(1, filters.page ?? 1);
    const offset = (page - 1) * pageSize;

    const { whereClause, params } = this.buildWhereClause(filters);

    // Get total count for pagination metadata
    const countResult = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count FROM events${whereClause}`,
      params,
    );
    const total = Number(countResult?.count ?? 0);

    // Get paginated results in reverse chronological order
    const rows = await queryRows<EventRow>(
      `SELECT * FROM events${whereClause} ORDER BY timestamp DESC, sequence_number DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset],
    );

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: rows.map(mapRowToEvent),
      total,
      page,
      pageSize,
      totalPages,
    };
  }
  private validatePageSize(pageSize?: number): number {
    if (pageSize && VALID_PAGE_SIZES.includes(pageSize as 25 | 50 | 100)) {
      return pageSize;
    }
    return 25;
  }
  private buildWhereClause(filters: EventFilters): {
    whereClause: string;
    params: unknown[];
  } {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.actorId) {
      params.push(filters.actorId);
      conditions.push(`actor_id = $${params.length}`);
    }

    if (filters.actionType) {
      params.push(filters.actionType);
      conditions.push(`action_type = $${params.length}`);
    }

    if (filters.resourceType) {
      params.push(filters.resourceType);
      conditions.push(`resource_type = $${params.length}`);
    }

    if (filters.resourceId) {
      params.push(filters.resourceId);
      conditions.push(`resource_id = $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";

    return { whereClause, params };
  }
}
