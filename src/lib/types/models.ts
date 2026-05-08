/**
 * Core domain models for the Ops Console application.
 */

import type {
  AlertSeverity,
  EventActionType,
  FailureType,
  IncidentStatus,
  IssueCategory,
  TransactionStatus,
} from "./enums";

/** A payment transaction */
export interface Transaction {
  id: string;
  amount: number;
  currency: string;
  status: TransactionStatus;
  createdAt: Date;
  payerId: string;
  payeeId: string;
  metadata: Record<string, unknown>;
}

/** A single step within a transaction's processing pipeline */
export interface TransactionStep {
  id: string;
  transactionId: string;
  stepName: string;
  status: "success" | "failed" | "skipped";
  errorCode?: string;
  errorMessage?: string;
  startedAt: Date;
  completedAt?: Date;
  sequenceOrder: number;
}

/** Full lifecycle view of a payment transaction */
export interface PaymentLifecycle {
  transaction: Transaction;
  steps: TransactionStep[];
}

/** Analysis of a failed transaction */
export interface FailureAnalysis {
  transactionId: string;
  failureType: FailureType;
  summary: string;
  failedSteps: TransactionStep[];
  relatedTransactions: Transaction[];
  relatedIncident?: Incident;
}

/** An auditable event in the system */
export interface Event {
  id: number;
  sequenceNumber: number;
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

/** A system alert */
export interface Alert {
  id: string;
  title: string;
  severity: AlertSeverity;
  sourceSystem: string;
  description: string;
  createdAt: Date;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  isEscalated: boolean;
}

/** A system incident */
export interface Incident {
  id: string;
  title: string;
  status: IncidentStatus;
  severity: AlertSeverity;
  startedAt: Date;
  resolvedAt?: Date;
  affectedTransactionCount: number;
}

/** An IAM policy */
export interface IAMPolicy {
  id: string;
  name: string;
  policyDocument: PolicyDocument;
  createdAt: Date;
  updatedAt: Date;
}

/** The document structure of an IAM policy */
export interface PolicyDocument {
  version: string;
  statements: PolicyStatement[];
}

/** A single statement within a policy document */
export interface PolicyStatement {
  effect: "allow" | "deny";
  actions: string[];
  resources: string[];
  conditions?: Record<string, unknown>;
}

/** Result of an IAM access simulation */
export interface SimulationResult {
  allowed: boolean;
  matchedStatements: PolicyStatement[];
  reason: string;
}

/** Result of AI-powered issue classification */
export interface ClassificationResult {
  issueId: string;
  category: IssueCategory;
  confidence: number;
  needsManualReview: boolean;
}

/** Result of AI-generated transaction summary */
export interface AISummaryResult {
  transactionId: string;
  summary: string;
  generatedAt: Date;
  isAIGenerated: true;
}
