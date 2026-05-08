/**
 * Shared enum/union types for the Ops Console application.
 */

/** User roles within the system */
export type Role = "admin" | "support_engineer" | "viewer" | "auditor";

/** Status of a payment transaction */
export type TransactionStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "refunded";

/** Severity level for alerts */
export type AlertSeverity = "critical" | "warning" | "info";

/** Status of an incident */
export type IncidentStatus = "active" | "investigating" | "resolved";

/** Type of transaction failure */
export type FailureType =
  | "network"
  | "validation"
  | "provider"
  | "insufficient_funds"
  | "fraud";

/** Category for support issue classification */
export type IssueCategory =
  | "billing"
  | "access"
  | "fraud"
  | "technical"
  | "general";

/** Types of actions recorded in the event log */
export type EventActionType =
  | "transaction_created"
  | "transaction_updated"
  | "role_changed"
  | "alert_triggered"
  | "alert_acknowledged"
  | "incident_created"
  | "incident_updated";
