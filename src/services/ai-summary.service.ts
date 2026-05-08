import { TransactionRepository } from "@/repositories/transaction.repository";
import {
  PaymentInvestigatorService,
  type IncidentLookup,
} from "@/services/payment-investigator.service";
import { logger } from "@/lib/logger";
import type { AISummaryResult } from "@/lib/types/models";
import type { Transaction, FailureAnalysis } from "@/lib/types/models";
const SUMMARY_TIMEOUT_MS = 5000;
const FALLBACK_MESSAGE =
  "Unable to generate AI summary at this time. Please review the transaction details manually.";
function createTimeout(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Summary generation timed out after ${ms}ms`));
    }, ms);
  });
}
function buildSummary(
  transaction: Transaction,
  failureAnalysis: FailureAnalysis | null,
): string {
  const parts: string[] = [];

  // Transaction status overview
  parts.push(
    `Transaction ${transaction.id} for ${transaction.amount} ${transaction.currency} is currently ${transaction.status}.`,
  );

  if (transaction.status === "failed" && failureAnalysis) {
    // Failure reasons
    parts.push(
      `Failure type: ${failureAnalysis.failureType}. ${failureAnalysis.summary}`,
    );

    // Failed steps detail
    if (failureAnalysis.failedSteps.length > 0) {
      const stepDetails = failureAnalysis.failedSteps
        .map((step) => {
          const errorInfo = step.errorMessage ? `: ${step.errorMessage}` : "";
          return `${step.stepName}${errorInfo}`;
        })
        .join("; ");
      parts.push(`Failed steps: ${stepDetails}.`);
    }

    // Related incidents
    if (failureAnalysis.relatedIncident) {
      const incident = failureAnalysis.relatedIncident;
      parts.push(
        `Related incident: "${incident.title}" (${incident.status}, ${incident.severity} severity).`,
      );
    }

    // Related transactions
    if (failureAnalysis.relatedTransactions.length > 0) {
      parts.push(
        `${failureAnalysis.relatedTransactions.length} related transaction(s) found from the same user in the preceding 24 hours.`,
      );
    }

    // Suggested next steps based on failure type
    parts.push(buildNextSteps(failureAnalysis));
  } else if (transaction.status === "completed") {
    parts.push("The transaction completed successfully. No issues detected.");
  } else if (transaction.status === "pending") {
    parts.push("The transaction is still pending. Monitor for status changes.");
  } else if (transaction.status === "processing") {
    parts.push(
      "The transaction is currently being processed. Check back shortly for the final status.",
    );
  } else if (transaction.status === "refunded") {
    parts.push(
      "The transaction has been refunded. Verify the refund was received by the payer.",
    );
  }

  return parts.join(" ");
}
function buildNextSteps(failureAnalysis: FailureAnalysis): string {
  switch (failureAnalysis.failureType) {
    case "network":
      return "Suggested next steps: Check network connectivity and retry the transaction. If the issue persists, escalate to the infrastructure team.";
    case "validation":
      return "Suggested next steps: Review the input data for formatting errors and correct any invalid fields before retrying.";
    case "provider":
      return "Suggested next steps: Check the payment provider status page for outages. If the provider is operational, retry the transaction.";
    case "insufficient_funds":
      return "Suggested next steps: Advise the customer to ensure sufficient funds are available and retry the transaction.";
    case "fraud":
      return "Suggested next steps: Review the transaction for suspicious activity. If legitimate, unblock the user and retry. Otherwise, escalate to the fraud team.";
    default:
      return "Suggested next steps: Review the transaction details and escalate if the issue cannot be resolved.";
  }
}

export class AISummaryService {
  private transactionRepository: TransactionRepository;
  private paymentInvestigator: PaymentInvestigatorService;
  private timeoutMs: number;

  constructor(
    transactionRepository?: TransactionRepository,
    paymentInvestigator?: PaymentInvestigatorService,
    timeoutMs?: number,
  ) {
    this.transactionRepository =
      transactionRepository ?? new TransactionRepository();
    this.paymentInvestigator =
      paymentInvestigator ?? new PaymentInvestigatorService();
    this.timeoutMs = timeoutMs ?? SUMMARY_TIMEOUT_MS;
  }

  /**
   * Generate a plain-language summary for a transaction.
   *
   * Fetches the transaction and its failure analysis (if failed),
   * then produces a summary including status, failure reasons,
   * related incidents, and suggested next steps.
   *
   * Implements a 5-second timeout. On failure or timeout, returns
   * a fallback result with a generic message.
   *
   */
  async generateSummary(
    transactionId: string,
    correlationId: string = "unknown",
  ): Promise<AISummaryResult> {
    try {
      const result = await Promise.race([
        this.doGenerateSummary(transactionId),
        createTimeout(this.timeoutMs),
      ]);
      return result;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(
        `AI summary generation failed for transaction ${transactionId}: ${errorMessage}`,
        correlationId,
      );

      return {
        transactionId,
        summary: FALLBACK_MESSAGE,
        generatedAt: new Date(),
        isAIGenerated: true,
      };
    }
  }
  private async doGenerateSummary(
    transactionId: string,
  ): Promise<AISummaryResult> {
    const transaction =
      await this.transactionRepository.findById(transactionId);

    if (!transaction) {
      return {
        transactionId,
        summary: `Transaction ${transactionId} not found. Please verify the transaction ID and try again.`,
        generatedAt: new Date(),
        isAIGenerated: true,
      };
    }

    let failureAnalysis: FailureAnalysis | null = null;

    if (transaction.status === "failed") {
      try {
        failureAnalysis =
          await this.paymentInvestigator.getFailureAnalysis(transactionId);
      } catch {
        // If failure analysis fails, continue with just the transaction data
        failureAnalysis = null;
      }
    }

    const summary = buildSummary(transaction, failureAnalysis);

    return {
      transactionId,
      summary,
      generatedAt: new Date(),
      isAIGenerated: true,
    };
  }
}
