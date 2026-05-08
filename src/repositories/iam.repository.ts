import { queryOne, queryRows } from "@/lib/db";
import type { IAMPolicy, PolicyDocument } from "@/lib/types/models";
interface IAMPolicyRow {
  id: string;
  name: string;
  policy_document: PolicyDocument;
  created_at: string;
  updated_at: string;
}
interface IAMPolicyAttachmentRow {
  id: string;
  policy_id: string;
  user_id: string;
  attached_at: string;
  attached_by: string | null;
}
export interface PolicyWithAttachments extends IAMPolicy {
  attachedUserIds: string[];
}
export interface NewIAMPolicy {
  name: string;
  policyDocument: PolicyDocument;
}
export interface PolicyValidationError {
  field: string;
  message: string;
}
function mapRowToPolicy(row: IAMPolicyRow): IAMPolicy {
  return {
    id: row.id,
    name: row.name,
    policyDocument: row.policy_document,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}
export function validatePolicyDocument(
  document: unknown,
): PolicyValidationError[] {
  const errors: PolicyValidationError[] = [];

  if (!document || typeof document !== "object") {
    errors.push({
      field: "policyDocument",
      message: "Policy document must be an object",
    });
    return errors;
  }

  const doc = document as Record<string, unknown>;

  if (!doc.version || typeof doc.version !== "string") {
    errors.push({
      field: "policyDocument.version",
      message: "Policy document must have a version string",
    });
  }

  if (!Array.isArray(doc.statements)) {
    errors.push({
      field: "policyDocument.statements",
      message: "Policy document must have a statements array",
    });
    return errors;
  }

  for (let i = 0; i < doc.statements.length; i++) {
    const stmt = doc.statements[i] as Record<string, unknown>;

    if (!stmt || typeof stmt !== "object") {
      errors.push({
        field: `policyDocument.statements[${i}]`,
        message: "Statement must be an object",
      });
      continue;
    }

    if (stmt.effect !== "allow" && stmt.effect !== "deny") {
      errors.push({
        field: `policyDocument.statements[${i}].effect`,
        message: 'Statement effect must be "allow" or "deny"',
      });
    }

    if (!Array.isArray(stmt.actions) || stmt.actions.length === 0) {
      errors.push({
        field: `policyDocument.statements[${i}].actions`,
        message: "Statement must have a non-empty actions array",
      });
    }

    if (!Array.isArray(stmt.resources) || stmt.resources.length === 0) {
      errors.push({
        field: `policyDocument.statements[${i}].resources`,
        message: "Statement must have a non-empty resources array",
      });
    }
  }

  return errors;
}

export class IAMRepository {
  async findAllPolicies(): Promise<PolicyWithAttachments[]> {
    const policyRows = await queryRows<IAMPolicyRow>(
      `SELECT * FROM iam_policies ORDER BY created_at DESC`,
      [],
    );

    if (policyRows.length === 0) {
      return [];
    }

    const attachmentRows = await queryRows<IAMPolicyAttachmentRow>(
      `SELECT * FROM iam_policy_attachments`,
      [],
    );

    // Group attachments by policy_id
    const attachmentsByPolicy = new Map<string, string[]>();
    for (const attachment of attachmentRows) {
      const userIds = attachmentsByPolicy.get(attachment.policy_id) ?? [];
      userIds.push(attachment.user_id);
      attachmentsByPolicy.set(attachment.policy_id, userIds);
    }

    return policyRows.map((row) => ({
      ...mapRowToPolicy(row),
      attachedUserIds: attachmentsByPolicy.get(row.id) ?? [],
    }));
  }
  async createPolicy(
    policy: NewIAMPolicy,
  ): Promise<{ policy: IAMPolicy | null; errors: PolicyValidationError[] }> {
    const errors = validatePolicyDocument(policy.policyDocument);

    if (errors.length > 0) {
      return { policy: null, errors };
    }

    const row = await queryOne<IAMPolicyRow>(
      `INSERT INTO iam_policies (name, policy_document) VALUES ($1, $2) RETURNING *`,
      [policy.name, JSON.stringify(policy.policyDocument)],
    );

    if (!row) {
      return { policy: null, errors: [] };
    }

    return { policy: mapRowToPolicy(row), errors: [] };
  }
  async attachPolicy(
    policyId: string,
    userId: string,
    attachedBy?: string,
  ): Promise<IAMPolicyAttachmentRow | null> {
    const row = await queryOne<IAMPolicyAttachmentRow>(
      `INSERT INTO iam_policy_attachments (policy_id, user_id, attached_by) VALUES ($1, $2, $3) RETURNING *`,
      [policyId, userId, attachedBy ?? null],
    );

    return row;
  }
  async findPoliciesForUser(userId: string): Promise<IAMPolicy[]> {
    const rows = await queryRows<IAMPolicyRow>(
      `SELECT p.* FROM iam_policies p
       INNER JOIN iam_policy_attachments a ON a.policy_id = p.id
       WHERE a.user_id = $1
       ORDER BY p.created_at DESC`,
      [userId],
    );

    return rows.map(mapRowToPolicy);
  }
}
