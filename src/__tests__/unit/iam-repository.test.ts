import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the database module
const mockQueryOne = vi.fn();
const mockQueryRows = vi.fn();

vi.mock("@/lib/db", () => ({
  query: vi.fn(),
  queryOne: (...args: unknown[]) => mockQueryOne(...args),
  queryRows: (...args: unknown[]) => mockQueryRows(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

import {
  IAMRepository,
  validatePolicyDocument,
} from "@/repositories/iam.repository";
import type { PolicyDocument } from "@/lib/types/models";

describe("IAMRepository", () => {
  let repository: IAMRepository;

  const samplePolicyDocument: PolicyDocument = {
    version: "2024-01-01",
    statements: [
      {
        effect: "allow",
        actions: ["s3:GetObject", "s3:PutObject"],
        resources: ["arn:aws:s3:::my-bucket/*"],
      },
    ],
  };

  const samplePolicyRow = {
    id: "policy-001",
    name: "S3 Read Write",
    policy_document: samplePolicyDocument,
    created_at: "2024-01-15T10:00:00.000Z",
    updated_at: "2024-01-15T10:00:00.000Z",
  };

  const sampleAttachmentRow = {
    id: "attach-001",
    policy_id: "policy-001",
    user_id: "user-001",
    attached_at: "2024-01-15T11:00:00.000Z",
    attached_by: "admin-001",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    repository = new IAMRepository();
  });

  describe("findAllPolicies", () => {
    it("returns all policies with their attached user IDs", async () => {
      mockQueryRows
        .mockResolvedValueOnce([samplePolicyRow])
        .mockResolvedValueOnce([sampleAttachmentRow]);

      const result = await repository.findAllPolicies();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("policy-001");
      expect(result[0].name).toBe("S3 Read Write");
      expect(result[0].attachedUserIds).toEqual(["user-001"]);
    });

    it("maps database rows to domain model correctly", async () => {
      mockQueryRows
        .mockResolvedValueOnce([samplePolicyRow])
        .mockResolvedValueOnce([]);

      const result = await repository.findAllPolicies();

      expect(result[0]).toEqual({
        id: "policy-001",
        name: "S3 Read Write",
        policyDocument: samplePolicyDocument,
        createdAt: new Date("2024-01-15T10:00:00.000Z"),
        updatedAt: new Date("2024-01-15T10:00:00.000Z"),
        attachedUserIds: [],
      });
    });

    it("returns empty array when no policies exist", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findAllPolicies();

      expect(result).toEqual([]);
    });

    it("groups multiple attachments by policy", async () => {
      mockQueryRows
        .mockResolvedValueOnce([samplePolicyRow])
        .mockResolvedValueOnce([
          sampleAttachmentRow,
          { ...sampleAttachmentRow, id: "attach-002", user_id: "user-002" },
        ]);

      const result = await repository.findAllPolicies();

      expect(result[0].attachedUserIds).toEqual(["user-001", "user-002"]);
    });

    it("handles multiple policies with different attachments", async () => {
      const secondPolicyRow = {
        ...samplePolicyRow,
        id: "policy-002",
        name: "EC2 Admin",
      };

      mockQueryRows
        .mockResolvedValueOnce([samplePolicyRow, secondPolicyRow])
        .mockResolvedValueOnce([
          sampleAttachmentRow,
          {
            ...sampleAttachmentRow,
            id: "attach-002",
            policy_id: "policy-002",
            user_id: "user-003",
          },
        ]);

      const result = await repository.findAllPolicies();

      expect(result).toHaveLength(2);
      expect(result[0].attachedUserIds).toEqual(["user-001"]);
      expect(result[1].attachedUserIds).toEqual(["user-003"]);
    });

    it("orders policies by created_at descending", async () => {
      mockQueryRows.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      await repository.findAllPolicies();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY created_at DESC"),
        [],
      );
    });
  });

  describe("createPolicy", () => {
    it("creates a policy with valid document and returns it", async () => {
      mockQueryOne.mockResolvedValueOnce(samplePolicyRow);

      const result = await repository.createPolicy({
        name: "S3 Read Write",
        policyDocument: samplePolicyDocument,
      });

      expect(result.errors).toEqual([]);
      expect(result.policy).not.toBeNull();
      expect(result.policy!.id).toBe("policy-001");
      expect(result.policy!.name).toBe("S3 Read Write");
    });

    it("inserts policy with JSON-stringified document", async () => {
      mockQueryOne.mockResolvedValueOnce(samplePolicyRow);

      await repository.createPolicy({
        name: "S3 Read Write",
        policyDocument: samplePolicyDocument,
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO iam_policies"),
        ["S3 Read Write", JSON.stringify(samplePolicyDocument)],
      );
    });

    it("returns validation errors for invalid document", async () => {
      const result = await repository.createPolicy({
        name: "Bad Policy",
        policyDocument: {} as PolicyDocument,
      });

      expect(result.policy).toBeNull();
      expect(result.errors.length).toBeGreaterThan(0);
      expect(mockQueryOne).not.toHaveBeenCalled();
    });

    it("returns validation errors when document is missing version", async () => {
      const result = await repository.createPolicy({
        name: "Bad Policy",
        policyDocument: { statements: [] } as unknown as PolicyDocument,
      });

      expect(result.policy).toBeNull();
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          field: "policyDocument.version",
        }),
      );
    });

    it("returns validation errors when statements is not an array", async () => {
      const result = await repository.createPolicy({
        name: "Bad Policy",
        policyDocument: {
          version: "1.0",
          statements: "not-an-array",
        } as unknown as PolicyDocument,
      });

      expect(result.policy).toBeNull();
      expect(result.errors).toContainEqual(
        expect.objectContaining({
          field: "policyDocument.statements",
        }),
      );
    });

    it("returns null policy when insert returns null", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.createPolicy({
        name: "S3 Read Write",
        policyDocument: samplePolicyDocument,
      });

      expect(result.policy).toBeNull();
      expect(result.errors).toEqual([]);
    });

    it("uses RETURNING * to get the created row", async () => {
      mockQueryOne.mockResolvedValueOnce(samplePolicyRow);

      await repository.createPolicy({
        name: "S3 Read Write",
        policyDocument: samplePolicyDocument,
      });

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });

  describe("attachPolicy", () => {
    it("inserts attachment and returns the row", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleAttachmentRow);

      const result = await repository.attachPolicy(
        "policy-001",
        "user-001",
        "admin-001",
      );

      expect(result).not.toBeNull();
      expect(result!.policy_id).toBe("policy-001");
      expect(result!.user_id).toBe("user-001");
      expect(result!.attached_by).toBe("admin-001");
    });

    it("passes policyId, userId, and attachedBy as parameters", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleAttachmentRow);

      await repository.attachPolicy("policy-abc", "user-xyz", "admin-123");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining(
          "INSERT INTO iam_policy_attachments (policy_id, user_id, attached_by)",
        ),
        ["policy-abc", "user-xyz", "admin-123"],
      );
    });

    it("passes null for attachedBy when not provided", async () => {
      mockQueryOne.mockResolvedValueOnce({
        ...sampleAttachmentRow,
        attached_by: null,
      });

      await repository.attachPolicy("policy-001", "user-001");

      expect(mockQueryOne).toHaveBeenCalledWith(expect.any(String), [
        "policy-001",
        "user-001",
        null,
      ]);
    });

    it("returns null when insert fails", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.attachPolicy(
        "policy-001",
        "user-001",
        "admin-001",
      );

      expect(result).toBeNull();
    });

    it("uses RETURNING * to get the created row", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleAttachmentRow);

      await repository.attachPolicy("policy-001", "user-001", "admin-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });

  describe("findPoliciesForUser", () => {
    it("returns policies attached to the specified user", async () => {
      mockQueryRows.mockResolvedValueOnce([samplePolicyRow]);

      const result = await repository.findPoliciesForUser("user-001");

      expect(mockQueryRows).toHaveBeenCalledTimes(1);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("policy-001");
      expect(result[0].name).toBe("S3 Read Write");
    });

    it("joins iam_policies with iam_policy_attachments", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findPoliciesForUser("user-001");

      const query = mockQueryRows.mock.calls[0][0];
      expect(query).toContain("iam_policies");
      expect(query).toContain("iam_policy_attachments");
      expect(query).toContain("a.user_id = $1");
    });

    it("passes userId as parameter", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findPoliciesForUser("user-xyz");

      expect(mockQueryRows).toHaveBeenCalledWith(expect.any(String), [
        "user-xyz",
      ]);
    });

    it("returns empty array when user has no policies", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findPoliciesForUser("user-no-policies");

      expect(result).toEqual([]);
    });

    it("returns multiple policies when user has several attached", async () => {
      const secondPolicyRow = {
        ...samplePolicyRow,
        id: "policy-002",
        name: "EC2 Admin",
      };
      mockQueryRows.mockResolvedValueOnce([samplePolicyRow, secondPolicyRow]);

      const result = await repository.findPoliciesForUser("user-001");

      expect(result).toHaveLength(2);
      expect(result[0].id).toBe("policy-001");
      expect(result[1].id).toBe("policy-002");
    });

    it("orders results by created_at descending", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findPoliciesForUser("user-001");

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY p.created_at DESC"),
        expect.any(Array),
      );
    });
  });
});

describe("validatePolicyDocument", () => {
  it("returns no errors for a valid policy document", () => {
    const doc: PolicyDocument = {
      version: "2024-01-01",
      statements: [
        {
          effect: "allow",
          actions: ["s3:GetObject"],
          resources: ["arn:aws:s3:::bucket/*"],
        },
      ],
    };

    const errors = validatePolicyDocument(doc);

    expect(errors).toEqual([]);
  });

  it("returns error when document is null", () => {
    const errors = validatePolicyDocument(null);

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument",
        message: "Policy document must be an object",
      }),
    );
  });

  it("returns error when document is not an object", () => {
    const errors = validatePolicyDocument("not-an-object");

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument",
      }),
    );
  });

  it("returns error when version is missing", () => {
    const errors = validatePolicyDocument({ statements: [] });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.version",
      }),
    );
  });

  it("returns error when version is not a string", () => {
    const errors = validatePolicyDocument({ version: 123, statements: [] });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.version",
      }),
    );
  });

  it("returns error when statements is not an array", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: "bad",
    });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements",
      }),
    );
  });

  it("returns error when statement effect is invalid", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: [
        { effect: "maybe", actions: ["s3:Get"], resources: ["arn:*"] },
      ],
    });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[0].effect",
      }),
    );
  });

  it("returns error when statement actions is empty", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: [{ effect: "allow", actions: [], resources: ["arn:*"] }],
    });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[0].actions",
      }),
    );
  });

  it("returns error when statement resources is empty", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: [{ effect: "allow", actions: ["s3:Get"], resources: [] }],
    });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[0].resources",
      }),
    );
  });

  it("returns error when statement is not an object", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: ["not-an-object"],
    });

    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[0]",
      }),
    );
  });

  it("validates multiple statements independently", () => {
    const errors = validatePolicyDocument({
      version: "1.0",
      statements: [
        { effect: "allow", actions: ["s3:Get"], resources: ["arn:*"] },
        { effect: "invalid", actions: [], resources: [] },
      ],
    });

    // First statement is valid, second has errors
    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[1].effect",
      }),
    );
    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[1].actions",
      }),
    );
    expect(errors).toContainEqual(
      expect.objectContaining({
        field: "policyDocument.statements[1].resources",
      }),
    );
  });

  it("accepts deny effect", () => {
    const doc: PolicyDocument = {
      version: "1.0",
      statements: [
        {
          effect: "deny",
          actions: ["s3:DeleteObject"],
          resources: ["arn:aws:s3:::prod-bucket/*"],
        },
      ],
    };

    const errors = validatePolicyDocument(doc);

    expect(errors).toEqual([]);
  });

  it("accepts policy with conditions", () => {
    const doc: PolicyDocument = {
      version: "1.0",
      statements: [
        {
          effect: "allow",
          actions: ["s3:GetObject"],
          resources: ["arn:aws:s3:::bucket/*"],
          conditions: { IpAddress: { "aws:SourceIp": "192.168.1.0/24" } },
        },
      ],
    };

    const errors = validatePolicyDocument(doc);

    expect(errors).toEqual([]);
  });
});
