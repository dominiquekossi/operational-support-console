import { EventService } from "@/services/event.service";
import { logger } from "@/lib/logger";
import type { ClassificationResult } from "@/lib/types/models";
import type { IssueCategory } from "@/lib/types/enums";
const CLASSIFICATION_TIMEOUT_MS = 3000;

const MANUAL_REVIEW_THRESHOLD = 0.7;

export interface SupportIssue {
  id: string;
  description: string;
  transactionId?: string;
}

const CATEGORY_KEYWORDS: Record<IssueCategory, string[]> = {
  billing: [
    "payment",
    "charge",
    "refund",
    "invoice",
    "bill",
    "price",
    "fee",
    "subscription",
    "cost",
    "money",
    "paid",
    "overcharged",
    "credit",
    "debit",
  ],
  access: [
    "login",
    "password",
    "permission",
    "access",
    "locked",
    "account",
    "sign in",
    "signin",
    "authenticate",
    "authorization",
    "denied",
    "blocked",
    "reset",
    "credentials",
  ],
  fraud: [
    "fraud",
    "unauthorized",
    "suspicious",
    "stolen",
    "scam",
    "phishing",
    "identity",
    "theft",
    "compromised",
    "malicious",
    "hack",
    "breach",
  ],
  technical: [
    "error",
    "bug",
    "crash",
    "slow",
    "timeout",
    "broken",
    "not working",
    "issue",
    "fail",
    "down",
    "outage",
    "glitch",
    "loading",
    "500",
    "404",
  ],
  general: [
    "help",
    "question",
    "how",
    "what",
    "information",
    "inquiry",
    "support",
    "other",
  ],
};

function createTimeout(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Classification timed out after ${ms}ms`));
    }, ms);
  });
}

function classifyByKeywords(description: string): {
  category: IssueCategory;
  confidence: number;
} {
  const lowerDescription = description.toLowerCase();

  const scores: Record<IssueCategory, number> = {
    billing: 0,
    access: 0,
    fraud: 0,
    technical: 0,
    general: 0,
  };

  let totalMatches = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const keyword of keywords) {
      if (lowerDescription.includes(keyword)) {
        scores[category as IssueCategory]++;
        totalMatches++;
      }
    }
  }

  // If no keywords matched, return general with low confidence
  if (totalMatches === 0) {
    return { category: "general", confidence: 0.3 };
  }

  // Find the category with the highest score
  let bestCategory: IssueCategory = "general";
  let bestScore = 0;
  let secondBestScore = 0;

  for (const [category, score] of Object.entries(scores)) {
    if (score > bestScore) {
      secondBestScore = bestScore;
      bestScore = score;
      bestCategory = category as IssueCategory;
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  }

  // Confidence is based on how dominant the best category is
  // Higher ratio of best to total = higher confidence
  const dominance = bestScore / totalMatches;
  // Also factor in the gap between best and second best
  const gap = bestScore > 0 ? (bestScore - secondBestScore) / bestScore : 0;

  // Combine dominance and gap for final confidence
  const confidence = Math.min(1, dominance * 0.6 + gap * 0.4 + 0.1);

  return {
    category: bestCategory,
    confidence: Math.round(confidence * 100) / 100,
  };
}

export class AIClassifierService {
  private eventService: EventService;
  private timeoutMs: number;

  constructor(eventService?: EventService, timeoutMs?: number) {
    this.eventService = eventService ?? new EventService();
    this.timeoutMs = timeoutMs ?? CLASSIFICATION_TIMEOUT_MS;
  }

  async classifyIssue(
    issue: SupportIssue,
    correlationId: string = "unknown",
  ): Promise<ClassificationResult> {
    try {
      const result = await Promise.race([
        this.doClassify(issue),
        createTimeout(this.timeoutMs),
      ]);
      return result;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(
        `AI classification failed for issue ${issue.id}: ${errorMessage}`,
        correlationId,
      );

      // Fallback: return general category with 0 confidence, flagged for review
      return {
        issueId: issue.id,
        category: "general",
        confidence: 0,
        needsManualReview: true,
      };
    }
  }

  async overrideClassification(
    issueId: string,
    actorId: string,
    newCategory: IssueCategory,
    correlationId: string = "unknown",
  ): Promise<void> {
    try {
      await this.eventService.recordEvent({
        timestamp: new Date(),
        actorId,
        actionType: "incident_updated",
        resourceType: "support_issue",
        resourceId: issueId,
        payload: {
          type: "classification_override",
          newCategory,
          overriddenAt: new Date().toISOString(),
        },
        beforeState: null,
        afterState: { category: newCategory },
        idempotencyKey: `classification-override-${issueId}-${actorId}-${Date.now()}`,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      logger.error(
        `Failed to record classification override for issue ${issueId}: ${errorMessage}`,
        correlationId,
      );
      throw error;
    }
  }

  private async doClassify(issue: SupportIssue): Promise<ClassificationResult> {
    const { category, confidence } = classifyByKeywords(issue.description);

    return {
      issueId: issue.id,
      category,
      confidence,
      needsManualReview: confidence < MANUAL_REVIEW_THRESHOLD,
    };
  }
}
