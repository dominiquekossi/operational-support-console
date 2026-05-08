import { queryOne, queryRows } from "@/lib/db";
import type { Alert } from "@/lib/types/models";
import type { AlertFilters } from "@/lib/types/filters";
interface AlertRow {
  id: string;
  title: string;
  severity: string;
  source_system: string;
  description: string | null;
  created_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
  is_escalated: boolean;
}
function mapRowToAlert(row: AlertRow): Alert {
  return {
    id: row.id,
    title: row.title,
    severity: row.severity as Alert["severity"],
    sourceSystem: row.source_system,
    description: row.description ?? "",
    createdAt: new Date(row.created_at),
    acknowledgedAt: row.acknowledged_at
      ? new Date(row.acknowledged_at)
      : undefined,
    acknowledgedBy: row.acknowledged_by ?? undefined,
    isEscalated: row.is_escalated,
  };
}

export class AlertRepository {
  async findActive(filters?: AlertFilters): Promise<Alert[]> {
    const { whereClause, params } = this.buildWhereClause(filters);

    const rows = await queryRows<AlertRow>(
      `SELECT * FROM alerts${whereClause} ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 WHEN 'info' THEN 3 ELSE 4 END ASC, created_at DESC`,
      params,
    );

    return rows.map(mapRowToAlert);
  }
  async findEscalated(): Promise<Alert[]> {
    const rows = await queryRows<AlertRow>(
      `SELECT * FROM alerts WHERE acknowledged_at IS NULL AND created_at < NOW() - INTERVAL '30 minutes' ORDER BY created_at ASC`,
      [],
    );

    return rows.map(mapRowToAlert);
  }
  async acknowledge(alertId: string, actorId: string): Promise<Alert | null> {
    const row = await queryOne<AlertRow>(
      `UPDATE alerts SET acknowledged_at = NOW(), acknowledged_by = $2 WHERE id = $1 RETURNING *`,
      [alertId, actorId],
    );

    if (!row) {
      return null;
    }

    return mapRowToAlert(row);
  }
  async updateEscalationStatus(
    alertId: string,
    isEscalated: boolean,
  ): Promise<Alert | null> {
    const row = await queryOne<AlertRow>(
      `UPDATE alerts SET is_escalated = $2 WHERE id = $1 RETURNING *`,
      [alertId, isEscalated],
    );

    if (!row) {
      return null;
    }

    return mapRowToAlert(row);
  }
  private buildWhereClause(filters?: AlertFilters): {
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

    if (filters.sourceSystem) {
      params.push(filters.sourceSystem);
      conditions.push(`source_system = $${params.length}`);
    }

    if (filters.timeRange) {
      params.push(filters.timeRange.from);
      conditions.push(`created_at >= $${params.length}`);
      params.push(filters.timeRange.to);
      conditions.push(`created_at <= $${params.length}`);
    }

    const whereClause =
      conditions.length > 0 ? ` WHERE ${conditions.join(" AND ")}` : "";

    return { whereClause, params };
  }
}
