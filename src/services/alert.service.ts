import { AlertRepository } from "@/repositories/alert.repository";
import { EventService } from "@/services/event.service";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type { Alert } from "@/lib/types/models";
import type { AlertFilters } from "@/lib/types/filters";

export class AlertService {
  private alertRepository: AlertRepository;
  private eventService: EventService;

  constructor(alertRepository?: AlertRepository, eventService?: EventService) {
    this.alertRepository = alertRepository ?? new AlertRepository();
    this.eventService = eventService ?? new EventService();
  }

  /**
   * Get all active alerts sorted by severity (critical > warning > info) with optional filters.
   *
   * Delegates to AlertRepository.findActive which handles severity sorting and filtering
   * by severity level, source system, and time range.
   *
   */
  async getActiveAlerts(filters?: AlertFilters): Promise<Alert[]> {
    return this.alertRepository.findActive(filters);
  }
  async acknowledgeAlert(alertId: string, actorId: string): Promise<void> {
    const alert = await this.alertRepository.acknowledge(alertId, actorId);

    if (!alert) {
      throw new NotFoundError(`Alert not found: ${alertId}`);
    }

    // Record acknowledgment in Event_Log
    await this.eventService.recordEvent({
      timestamp: new Date(),
      actorId,
      actionType: "alert_acknowledged",
      resourceType: "alert",
      resourceId: alertId,
      payload: {
        actor: actorId,
        alertId,
        alertTitle: alert.title,
        alertSeverity: alert.severity,
      },
      beforeState: { acknowledgedAt: null, acknowledgedBy: null },
      afterState: {
        acknowledgedAt: alert.acknowledgedAt?.toISOString() ?? null,
        acknowledgedBy: alert.acknowledgedBy ?? null,
      },
      idempotencyKey: `alert-ack-${alertId}-${actorId}-${Date.now()}`,
    });
  }
  async getEscalatedAlerts(): Promise<Alert[]> {
    return this.alertRepository.findEscalated();
  }
}
