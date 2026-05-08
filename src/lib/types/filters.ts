/**
 * Filter types for querying collections.
 */

import type {
  AlertSeverity,
  EventActionType,
  IncidentStatus,
  TransactionStatus,
} from "./enums";

/** Date range filter */
export interface DateRange {
  from: Date;
  to: Date;
}

/** Amount range filter */
export interface AmountRange {
  min: number;
  max: number;
}

/** Sort direction */
export type SortDirection = "asc" | "desc";

/** Filters for querying transactions */
export interface TransactionFilters {
  dateRange?: DateRange;
  status?: TransactionStatus;
  amountRange?: AmountRange;
  payerId?: string;
  payeeId?: string;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDirection?: SortDirection;
}

/** Filters for querying alerts */
export interface AlertFilters {
  severity?: AlertSeverity;
  sourceSystem?: string;
  timeRange?: DateRange;
}

/** Filters for querying incidents */
export interface IncidentFilters {
  dateRange?: DateRange;
  severity?: AlertSeverity;
  status?: IncidentStatus;
  page?: number;
  pageSize?: number;
}

/** Filters for querying events */
export interface EventFilters {
  actorId?: string;
  actionType?: EventActionType;
  resourceType?: string;
  resourceId?: string;
  page?: number;
  pageSize?: number;
}
