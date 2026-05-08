import { queryOne, queryRows } from "@/lib/db";
import type { Incident } from "@/lib/types/models";
import type { IncidentFilters } from "@/lib/types/filters";
interface IncidentRow {
  id: string;
  title: string;
  status: string;
  severity: string;
  started_at: string;
  resolved_at: string | null;
  affected_transaction_count: number;
}
interface IncidentUpdateRow {
  id: string;
  incident_id: string;
  actor_id: string | null;
  content: string;
  status_change: string | null;
  created_at: string;
}
export interface IncidentUpdate {
  id: string;
  incidentId: string;
  actorId: string | null;
  content: string;
  statusChange: string | null;
  createdAt: Date;
}
export interface IncidentDetail {
  id: string;
  title: string;
  status: Incident["status"];
  severity: Incident["severity"];
  startedAt: Date;
  resolvedAt?: Date;
  affectedTransactionCount: number;
  updates: IncidentUpdate[];
}
export interface NewIncidentUpdate {
  actorId: string;
  content: string;
  statusChange?: string;
}
export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
function mapRowToIncident(row: IncidentRow): Incident {
  return {
    id: row.id,
    title: row.title,
    status: row.status as Incident["status"],
    severity: row.severity as Incident["severity"],
    startedAt: new Date(row.started_at),
    resolvedAt: row.resolved_at ? new Date(row.resolved_at) : undefined,
    affectedTransactionCount: row.affected_transaction_count,
  };
}
function mapRowToIncidentUpdate(row: IncidentUpdateRow): IncidentUpdate {
  return {
    id: row.id,
    incidentId: row.incident_id,
    actorId: row.actor_id,
    content: row.content,
    statusChange: row.status_change,
    createdAt: new Date(row.created_at),
  };
}

export class IncidentRepository {
  async findAll(filters?: IncidentFilters): Promise<PaginatedResult<Incident>> {
    const pageSize = filters?.pageSize ?? 25;
    const page = Math.max(1, filters?.page ?? 1);
    const offset = (page - 1) * pageSize;

    const { whereClause, params } = this.buildWhereClause(filters);

    // Get total count for pagination metadata
    const countResult = await queryOne<{ count: string }>(
      `SELECT COUNT(*) as count FROM incidents${whereClause}`,
      params,
    );
    const total = Number(countResult?.count ?? 0);

    // Get paginated results sorted by started_at descending
    const rows = await queryRows<IncidentRow>(
      `SELECT * FROM incidents${whereClause} ORDER BY started_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset],
    );

    const totalPages = Math.ceil(total / pageSize);

    return {
      data: rows.map(mapRowToIncident),
      total,
      page,
      pageSize,
      totalPages,
    };
  }
  async findById(id: string): Promise<IncidentDetail | null> {
    const incidentRow = await queryOne<IncidentRow>(
      `SELECT * FROM incidents WHERE id = $1`,
      [id],
    );

    if (!incidentRow) {
      return null;
    }

    const updateRows = await queryRows<IncidentUpdateRow>(
      `SELECT * FROM incident_updates WHERE incident_id = $1 ORDER BY created_at ASC`,
      [id],
    );

    return {
      id: incidentRow.id,
      title: incidentRow.title,
      status: incidentRow.status as Incident["status"],
      severity: incidentRow.severity as Incident["severity"],
      startedAt: new Date(incidentRow.started_at),
      resolvedAt: incidentRow.resolved_at
        ? new Date(incidentRow.resolved_at)
        : undefined,
      affectedTransactionCount: incidentRow.affected_transaction_count,
      updates: updateRows.map(mapRowToIncidentUpdate),
    };
  }
  async addUpdate(
    incidentId: string,
    update: NewIncidentUpdate,
  ): Promise<IncidentUpdate | null> {
    const row = await queryOne<IncidentUpdateRow>(
      `INSERT INTO incident_updates (incident_id, actor_id, content, status_change)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [incidentId, update.actorId, update.content, update.statusChange ?? null],
    );

    if (!row) {
      return null;
    }

    return mapRowToIncidentUpdate(row);
  }
  async getAffectedTransactionCount(incidentId: string): Promise<number> {
    const row = await queryOne<{ affected_transaction_count: number }>(
      `SELECT affected_transaction_count FROM incidents WHERE id = $1`,
      [incidentId],
    );

    return row?.affected_transaction_count ?? 0;
  }
  private buildWhereClause(filters?: IncidentFilters): {
    whereClause: string;
    params: unknown[];
  } {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (!filters) {
      return { whereClause: "", params };
    }

    if (filters.severity) {
      params.push(filters.severity);
      conditions.push(`severity = $${params.length}`);
    }

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }

    if (filters.dateRange) {
      params.push(filters.dateRange.from);
      conditions.push(`started_at >= $${params.length}`);
      params.push(filters.dateRange.to);
      conditions.push(`started_at <= $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";

    return { whereClause, params };
  }
}
