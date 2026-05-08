import { TransactionRepository } from "@/repositories/transaction.repository";
import { NotFoundError } from "@/lib/middleware/error-handler";
import type {
  Transaction,
  TransactionStep,
  PaymentLifecycle,
  FailureAnalysis,
  Incident,
} from "@/lib/types/models";
import type { FailureType } from "@/lib/types/enums";
export interface IncidentLookup {
  findActiveByTimeRange(from: Date, to: Date): Promise<Incident[]>;
}
function categorizeFailure(failedSteps: TransactionStep[]): FailureType {
  const errorText = failedSteps
    .map((step) => `${step.errorCode ?? ""} ${step.errorMessage ?? ""}`)
    .join(" ")
    .toLowerCase();

  if (/fraud|suspicious|blocked/.test(errorText)) {
    return "fraud";
  }
  if (/funds|balance|insufficient/.test(errorText)) {
    return "insufficient_funds";
  }
  if (/provider|gateway|service/.test(errorText)) {
    return "provider";
  }
  if (/validation|invalid|format/.test(errorText)) {
    return "validation";
  }
  if (/network|timeout|connection/.test(errorText)) {
    return "network";
  }

  return "network";
}
function buildFailureSummary(
  transaction: Transaction,
  failureType: FailureType,
  failedSteps: TransactionStep[],
): string {
  const stepNames = failedSteps.map((s) => s.stepName).join(", ");
  return `Transaction ${transaction.id} failed due to ${failureType} error at step(s): ${stepNames}`;
}

export class PaymentInvestigatorService {
  private transactionRepository: TransactionRepository;
  private incidentLookup: IncidentLookup | null;

  constructor(
    transactionRepository?: TransactionRepository,
    incidentLookup?: IncidentLookup | null,
  ) {
    this.transactionRepository =
      transactionRepository ?? new TransactionRepository();
    this.incidentLookup = incidentLookup ?? null;
  }
  async getPaymentLifecycle(transactionId: string): Promise<PaymentLifecycle> {
    const transaction =
      await this.transactionRepository.findById(transactionId);

    if (!transaction) {
      throw new NotFoundError(`Transaction not found: ${transactionId}`);
    }

    const steps =
      await this.transactionRepository.getTransactionSteps(transactionId);

    return { transaction, steps };
  }

  /**
   * Analyze a failed transaction to determine failure type and gather context.
   *
   * - Categorizes the failure type based on error codes/messages
   * - Identifies failed processing steps
   * - Finds related transactions from the same user within the preceding 24-hour window
   * - Checks for a related system incident
   *
   * Throws NotFoundError if the transaction does not exist.
   *
   */
  async getFailureAnalysis(transactionId: string): Promise<FailureAnalysis> {
    const transaction =
      await this.transactionRepository.findById(transactionId);

    if (!transaction) {
      throw new NotFoundError(`Transaction not found: ${transactionId}`);
    }

    const steps =
      await this.transactionRepository.getTransactionSteps(transactionId);
    const failedSteps = steps.filter((step) => step.status === "failed");

    const failureType = categorizeFailure(failedSteps);
    const summary = buildFailureSummary(transaction, failureType, failedSteps);

    // Get related transactions: same user, 24-hour window before the failed transaction
    const twentyFourHoursMs = 24 * 60 * 60 * 1000;
    const windowStart = new Date(
      transaction.createdAt.getTime() - twentyFourHoursMs,
    );
    const relatedTransactions =
      await this.transactionRepository.findByUserInTimeWindow(
        transaction.payerId,
        { from: windowStart, to: transaction.createdAt },
      );

    // Exclude the failed transaction itself from related transactions
    const filteredRelated = relatedTransactions.filter(
      (t) => t.id !== transactionId,
    );

    // Check for related incident
    const relatedIncident = await this.getRelatedIncident(transactionId);

    const analysis: FailureAnalysis = {
      transactionId,
      failureType,
      summary,
      failedSteps,
      relatedTransactions: filteredRelated,
    };

    if (relatedIncident) {
      analysis.relatedIncident = relatedIncident;
    }

    return analysis;
  }
  async getRelatedIncident(transactionId: string): Promise<Incident | null> {
    if (!this.incidentLookup) {
      return null;
    }

    const transaction =
      await this.transactionRepository.findById(transactionId);

    if (!transaction) {
      return null;
    }

    // Look for incidents active around the time of the transaction
    // Check a window of 1 hour before and after the transaction
    const oneHourMs = 60 * 60 * 1000;
    const from = new Date(transaction.createdAt.getTime() - oneHourMs);
    const to = new Date(transaction.createdAt.getTime() + oneHourMs);

    const incidents = await this.incidentLookup.findActiveByTimeRange(from, to);

    // Return the first matching incident (most relevant)
    return incidents.length > 0 ? incidents[0] : null;
  }
}
