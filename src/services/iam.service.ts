import {
  IAMRepository,
  validatePolicyDocument,
  type NewIAMPolicy,
  type PolicyWithAttachments,
  type PolicyValidationError,
} from "@/repositories/iam.repository";
import { EventService } from "@/services/event.service";
import { ValidationBusinessError } from "@/lib/middleware/error-handler";
import type {
  IAMPolicy,
  PolicyStatement,
  SimulationResult,
} from "@/lib/types/models";
export interface ValidationResult {
  valid: boolean;
  errors: PolicyValidationError[];
}

export class IAMService {
  private iamRepository: IAMRepository;
  private eventService: EventService;

  constructor(iamRepository?: IAMRepository, eventService?: EventService) {
    this.iamRepository = iamRepository ?? new IAMRepository();
    this.eventService = eventService ?? new EventService();
  }
  async listPolicies(): Promise<PolicyWithAttachments[]> {
    return this.iamRepository.findAllPolicies();
  }
  async createPolicy(policy: NewIAMPolicy): Promise<IAMPolicy> {
    const validation = await this.validatePolicyDocument(policy.policyDocument);

    if (!validation.valid) {
      throw new ValidationBusinessError(
        "Invalid policy document",
        validation.errors.map((e) => ({ field: e.field, message: e.message })),
      );
    }

    const result = await this.iamRepository.createPolicy(policy);

    if (!result.policy) {
      throw new Error("Failed to create policy");
    }

    return result.policy;
  }
  async attachPolicy(
    policyId: string,
    userId: string,
    actorId: string,
  ): Promise<void> {
    await this.iamRepository.attachPolicy(policyId, userId, actorId);

    await this.eventService.recordEvent({
      timestamp: new Date(),
      actorId,
      actionType: "incident_updated",
      resourceType: "iam_policy_attachment",
      resourceId: policyId,
      payload: {
        action: "policy_attached",
        policyId,
        userId,
        attachedBy: actorId,
      },
      beforeState: null,
      afterState: { policyId, userId, attachedBy: actorId },
      idempotencyKey: `iam-attach-${policyId}-${userId}-${Date.now()}`,
    });
  }
  async simulateAccess(
    userId: string,
    action: string,
    resource: string,
  ): Promise<SimulationResult> {
    const policies = await this.iamRepository.findPoliciesForUser(userId);

    const matchedStatements: PolicyStatement[] = [];
    let hasAllow = false;
    let hasDeny = false;

    for (const policy of policies) {
      for (const statement of policy.policyDocument.statements) {
        if (this.statementMatches(statement, action, resource)) {
          matchedStatements.push(statement);
          if (statement.effect === "deny") {
            hasDeny = true;
          } else if (statement.effect === "allow") {
            hasAllow = true;
          }
        }
      }
    }

    if (hasDeny) {
      return {
        allowed: false,
        matchedStatements,
        reason: "Explicitly denied by policy statement",
      };
    }

    if (hasAllow) {
      return {
        allowed: true,
        matchedStatements,
        reason: "Allowed by policy statement",
      };
    }

    return {
      allowed: false,
      matchedStatements: [],
      reason: "No matching policy statements found (implicit deny)",
    };
  }
  async validatePolicyDocument(document: unknown): Promise<ValidationResult> {
    const errors = validatePolicyDocument(document);
    return {
      valid: errors.length === 0,
      errors,
    };
  }
  private statementMatches(
    statement: PolicyStatement,
    action: string,
    resource: string,
  ): boolean {
    const actionMatches = statement.actions.some((pattern) =>
      this.wildcardMatch(pattern, action),
    );
    const resourceMatches = statement.resources.some((pattern) =>
      this.wildcardMatch(pattern, resource),
    );
    return actionMatches && resourceMatches;
  }
  private wildcardMatch(pattern: string, value: string): boolean {
    if (pattern === "*") {
      return true;
    }

    // Convert wildcard pattern to regex
    const regexStr =
      "^" +
      pattern
        .split("*")
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(".*") +
      "$";

    const regex = new RegExp(regexStr, "i");
    return regex.test(value);
  }
}
