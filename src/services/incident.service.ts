import {
  IncidentRepository,
  type IncidentDetail,
  type NewIncidentUpdate,
  type PaginatedResult,
} from "@/repositories/incident.repository";
import { EventService } from "@/services/event.service";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type { Incident } from "@/lib/types/models";
import type { IncidentFilters } from "@/lib/types/filters";

export class IncidentService {
  private incidentRepository: IncidentRepository;
  private eventService: EventService;

  constructor(
    incidentRepository?: IncidentRepository,
    eventService?: EventService,
  ) {
    this.incidentRepository = incidentRepository ?? new IncidentRepository();
    this.eventService = eventService ?? new EventService();
  }

  /**
   * List all incidents with optional filtering and pagination.
   *
   * Delegates to IncidentRepository.findAll which handles filtering by date range,
   * severity, and resolution status, with pagination sorted by started_at descending.
   *
   */
  async listIncidents(
    filters?: IncidentFilters,
  ): Promise<PaginatedResult<Incident>> {
    return this.incidentRepository.findAll(filters);
  }

  /**
   * Get incident detail including the full timeline of status changes and updates.
   *
   * Throws NotFoundError if the incident does not exist.
   *
   */
  async getIncidentDetail(incidentId: string): Promise<IncidentDetail> {
    const detail = await this.incidentRepository.findById(incidentId);

    if (!detail) {
      throw new NotFoundError(`Incident not found: ${incidentId}`);
    }

    return detail;
  }
  async addUpdate(
    incidentId: string,
    actorId: string,
    update: NewIncidentUpdate,
  ): Promise<void> {
    const result = await this.incidentRepository.addUpdate(incidentId, update);

    if (!result) {
      throw new NotFoundError(`Incident not found: ${incidentId}`);
    }

    // Record update in Event_Log
    await this.eventService.recordEvent({
      timestamp: new Date(),
      actorId,
      actionType: "incident_updated",
      resourceType: "incident",
      resourceId: incidentId,
      payload: {
        actor: actorId,
        incidentId,
        content: update.content,
        statusChange: update.statusChange ?? null,
      },
      beforeState: null,
      afterState: {
        updateId: result.id,
        content: result.content,
        statusChange: result.statusChange,
        createdAt: result.createdAt.toISOString(),
      },
      idempotencyKey: `incident-update-${incidentId}-${actorId}-${Date.now()}`,
    });
  }
  async getAffectedTransactionCount(incidentId: string): Promise<number> {
    return this.incidentRepository.getAffectedTransactionCount(incidentId);
  }
}
