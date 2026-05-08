import { describe, it, expect, vi, beforeEach } from "vitest";
import { IAMService } from "@/services/iam.service";
import { IAMRepository } from "@/repositories/iam.repository";
import { EventService } from "@/services/event.service";
import { ValidationBusinessError } from "@/lib/middleware/error-handler";
import type {
  IAMPolicy,
  PolicyDocument,
  PolicyStatement,
} from "@/lib/types/models";
import type {
  PolicyWithAttachments,
  NewIAMPolicy,
} from "@/repositories/iam.repository";

vi.mock("@/repositories/iam.repository", () => {
  return {
    IAMRepository: vi.fn().mockImplementation(() => ({
      findAllPolicies: vi.fn(),
      createPolicy: vi.fn(),
      attachPolicy: vi.fn(),
      findPoliciesForUser: vi.fn(),
    })),
    validatePolicyDocument: vi.fn(),
  };
});

vi.mock("@/services/event.service", () => {
  return {
    EventService: vi.fn().mockImplementation(() => ({
      recordEvent: vi.fn(),
    })),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    logError: vi.fn(),
  },
}));

// Import the mocked validatePolicyDocument
import { validatePolicyDocument } from "@/repositories/iam.repository";
const mockValidatePolicyDocument = vi.mocked(validatePolicyDocument);

describe("IAMService", () => {
  let service: IAMService;
  let mockIAMRepo: {
    findAllPolicies: ReturnType<typeof vi.fn>;
    createPolicy: ReturnType<typeof vi.fn>;
    attachPolicy: ReturnType<typeof vi.fn>;
    findPoliciesForUser: ReturnType<typeof vi.fn>;
  };
  let mockEventService: {
    recordEvent: ReturnType<typeof vi.fn>;
  };

  const samplePolicyDocument: PolicyDocument = {
    version: "2012-10-17",
    statements: [
      {
        effect: "allow",
        actions: ["s3:GetObject", "s3:PutObject"],
        resources: ["arn:aws:s3:::my-bucket/*"],
      },
    ],
  };

  const samplePolicy: IAMPolicy = {
    id: "policy-1",
    name: "S3ReadWrite",
    policyDocument: samplePolicyDocument,
    createdAt: new Date("2024-01-15T10:00:00.000Z"),
    updatedAt: new Date("2024-01-15T10:00:00.000Z"),
  };

  const samplePolicyWithAttachments: PolicyWithAttachments = {
    ...samplePolicy,
    attachedUserIds: ["user-1", "user-2"],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIAMRepo = {
      findAllPolicies: vi.fn(),
      createPolicy: vi.fn(),
      attachPolicy: vi.fn(),
      findPoliciesForUser: vi.fn(),
    };
    mockEventService = {
      recordEvent: vi.fn(),
    };
    service = new IAMService(
      mockIAMRepo as unknown as IAMRepository,
      mockEventService as unknown as EventService,
    );
  });

  describe("listPolicies", () => {
    it("returns all policies with attached users from repository", async () => {
      mockIAMRepo.findAllPolicies.mockResolvedValueOnce([
        samplePolicyWithAttachments,
      ]);

      const result = await service.listPolicies();

      expect(mockIAMRepo.findAllPolicies).toHaveBeenCalled();
      expect(result).toHaveLength(1);
      expect(result[0].name).toBe("S3ReadWrite");
      expect(result[0].attachedUserIds).toEqual(["user-1", "user-2"]);
    });

    it("returns empty array when no policies exist", async () => {
      mockIAMRepo.findAllPolicies.mockResolvedValueOnce([]);

      const result = await service.listPolicies();

      expect(result).toEqual([]);
    });

    it("returns multiple policies with their attachments", async () => {
      const secondPolicy: PolicyWithAttachments = {
        id: "policy-2",
        name: "EC2FullAccess",
        policyDocument: {
          version: "2012-10-17",
          statements: [
            { effect: "allow", actions: ["ec2:*"], resources: ["*"] },
          ],
        },
        createdAt: new Date("2024-01-16T10:00:00.000Z"),
        updatedAt: new Date("2024-01-16T10:00:00.000Z"),
        attachedUserIds: [],
      };
      mockIAMRepo.findAllPolicies.mockResolvedValueOnce([
        samplePolicyWithAttachments,
        secondPolicy,
      ]);

      const result = await service.listPolicies();

      expect(result).toHaveLength(2);
      expect(result[1].attachedUserIds).toEqual([]);
    });
  });

  describe("createPolicy", () => {
    it("creates a policy when document is valid", async () => {
      const newPolicy: NewIAMPolicy = {
        name: "S3ReadWrite",
        policyDocument: samplePolicyDocument,
      };
      mockValidatePolicyDocument.mockReturnValueOnce([]);
      mockIAMRepo.createPolicy.mockResolvedValueOnce({
        policy: samplePolicy,
        errors: [],
      });

      const result = await service.createPolicy(newPolicy);

      expect(result).toEqual(samplePolicy);
      expect(mockIAMRepo.createPolicy).toHaveBeenCalledWith(newPolicy);
    });

    it("throws ValidationBusinessError when document is invalid", async () => {
      const newPolicy: NewIAMPolicy = {
        name: "BadPolicy",
        policyDocument: {
          version: "",
          statements: [],
        } as unknown as PolicyDocument,
      };
      mockValidatePolicyDocument.mockReturnValue([
        {
          field: "policyDocument.version",
          message: "Policy document must have a version string",
        },
      ]);

      await expect(service.createPolicy(newPolicy)).rejects.toThrow(
        ValidationBusinessError,
      );
      await expect(service.createPolicy(newPolicy)).rejects.toThrow(
        "Invalid policy document",
      );
      expect(mockIAMRepo.createPolicy).not.toHaveBeenCalled();
    });

    it("includes validation error details in thrown error", async () => {
      const newPolicy: NewIAMPolicy = {
        name: "BadPolicy",
        policyDocument: {} as unknown as PolicyDocument,
      };
      mockValidatePolicyDocument.mockReturnValue([
        {
          field: "policyDocument.version",
          message: "Policy document must have a version string",
        },
        {
          field: "policyDocument.statements",
          message: "Policy document must have a statements array",
        },
      ]);

      try {
        await service.createPolicy(newPolicy);
        expect.fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationBusinessError);
        const validationError = error as ValidationBusinessError;
        expect(validationError.details).toHaveLength(2);
        expect(validationError.details![0].field).toBe(
          "policyDocument.version",
        );
        expect(validationError.details![1].field).toBe(
          "policyDocument.statements",
        );
      }
    });

    it("throws error when repository fails to create policy", async () => {
      const newPolicy: NewIAMPolicy = {
        name: "S3ReadWrite",
        policyDocument: samplePolicyDocument,
      };
      mockValidatePolicyDocument.mockReturnValueOnce([]);
      mockIAMRepo.createPolicy.mockResolvedValueOnce({
        policy: null,
        errors: [],
      });

      await expect(service.createPolicy(newPolicy)).rejects.toThrow(
        "Failed to create policy",
      );
    });
  });

  describe("attachPolicy", () => {
    it("attaches policy to user and records event", async () => {
      mockIAMRepo.attachPolicy.mockResolvedValueOnce({
        id: "attachment-1",
        policy_id: "policy-1",
        user_id: "user-1",
        attached_at: "2024-01-15T10:00:00.000Z",
        attached_by: "actor-1",
      });
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.attachPolicy("policy-1", "user-1", "actor-1");

      expect(mockIAMRepo.attachPolicy).toHaveBeenCalledWith(
        "policy-1",
        "user-1",
        "actor-1",
      );
      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "actor-1",
          resourceType: "iam_policy_attachment",
          resourceId: "policy-1",
          payload: expect.objectContaining({
            action: "policy_attached",
            policyId: "policy-1",
            userId: "user-1",
            attachedBy: "actor-1",
          }),
        }),
      );
    });

    it("records event with correct before/after state", async () => {
      mockIAMRepo.attachPolicy.mockResolvedValueOnce({});
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.attachPolicy("policy-2", "user-3", "actor-2");

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          beforeState: null,
          afterState: {
            policyId: "policy-2",
            userId: "user-3",
            attachedBy: "actor-2",
          },
        }),
      );
    });

    it("includes idempotency key in event", async () => {
      mockIAMRepo.attachPolicy.mockResolvedValueOnce({});
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.attachPolicy("policy-1", "user-1", "actor-1");

      const eventCall = mockEventService.recordEvent.mock.calls[0][0];
      expect(eventCall.idempotencyKey).toMatch(
        /^iam-attach-policy-1-user-1-\d+$/,
      );
    });
  });

  describe("simulateAccess", () => {
    it("allows access when an allow statement matches and no deny exists", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:GetObject"],
              resources: ["arn:aws:s3:::my-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(true);
      expect(result.matchedStatements).toHaveLength(1);
      expect(result.reason).toBe("Allowed by policy statement");
    });

    it("denies access when a deny statement matches (deny overrides allow)", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:*"],
              resources: ["*"],
            },
            {
              effect: "deny",
              actions: ["s3:DeleteObject"],
              resources: ["arn:aws:s3:::my-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:DeleteObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.matchedStatements).toHaveLength(2);
      expect(result.reason).toBe("Explicitly denied by policy statement");
    });

    it("denies access when no statements match (implicit deny)", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:GetObject"],
              resources: ["arn:aws:s3:::other-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "ec2:StartInstance",
        "arn:aws:ec2:::instance/i-123",
      );

      expect(result.allowed).toBe(false);
      expect(result.matchedStatements).toHaveLength(0);
      expect(result.reason).toBe(
        "No matching policy statements found (implicit deny)",
      );
    });

    it("denies access when user has no policies", async () => {
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.matchedStatements).toHaveLength(0);
      expect(result.reason).toBe(
        "No matching policy statements found (implicit deny)",
      );
    });

    it("supports wildcard actions (e.g., s3:*)", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:*"],
              resources: ["arn:aws:s3:::my-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:PutObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(true);
    });

    it("supports wildcard resources (*)", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:GetObject"],
              resources: ["*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetObject",
        "arn:aws:s3:::any-bucket/any-file.txt",
      );

      expect(result.allowed).toBe(true);
    });

    it("evaluates policies from multiple attached policies", async () => {
      const allowPolicy: IAMPolicy = {
        id: "policy-allow",
        name: "AllowS3",
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:*"],
              resources: ["*"],
            },
          ],
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const denyPolicy: IAMPolicy = {
        id: "policy-deny",
        name: "DenyDelete",
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "deny",
              actions: ["s3:DeleteObject"],
              resources: ["arn:aws:s3:::protected-bucket/*"],
            },
          ],
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([
        allowPolicy,
        denyPolicy,
      ]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:DeleteObject",
        "arn:aws:s3:::protected-bucket/important.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe("Explicitly denied by policy statement");
      expect(result.matchedStatements).toHaveLength(2);
    });

    it("does not match when action does not match pattern", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:GetObject"],
              resources: ["*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:PutObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.matchedStatements).toHaveLength(0);
    });

    it("does not match when resource does not match pattern", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:GetObject"],
              resources: ["arn:aws:s3:::specific-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetObject",
        "arn:aws:s3:::other-bucket/file.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.matchedStatements).toHaveLength(0);
    });

    it("deny overrides allow even when allow comes first", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["*"],
              resources: ["*"],
            },
            {
              effect: "deny",
              actions: ["*"],
              resources: ["*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetObject",
        "arn:aws:s3:::my-bucket/file.txt",
      );

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe("Explicitly denied by policy statement");
    });

    it("matches wildcard in the middle of a pattern", async () => {
      const policy: IAMPolicy = {
        ...samplePolicy,
        policyDocument: {
          version: "2012-10-17",
          statements: [
            {
              effect: "allow",
              actions: ["s3:Get*"],
              resources: ["arn:aws:s3:::my-bucket/*"],
            },
          ],
        },
      };
      mockIAMRepo.findPoliciesForUser.mockResolvedValueOnce([policy]);

      const result = await service.simulateAccess(
        "user-1",
        "s3:GetBucketPolicy",
        "arn:aws:s3:::my-bucket/something",
      );

      expect(result.allowed).toBe(true);
    });
  });

  describe("validatePolicyDocument", () => {
    it("returns valid result for a correct document", async () => {
      mockValidatePolicyDocument.mockReturnValueOnce([]);

      const result = await service.validatePolicyDocument(samplePolicyDocument);

      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("returns invalid result with errors for bad document", async () => {
      mockValidatePolicyDocument.mockReturnValueOnce([
        {
          field: "policyDocument.version",
          message: "Policy document must have a version string",
        },
      ]);

      const result = await service.validatePolicyDocument({ statements: [] });

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].field).toBe("policyDocument.version");
    });

    it("returns multiple errors for multiple issues", async () => {
      mockValidatePolicyDocument.mockReturnValueOnce([
        {
          field: "policyDocument.version",
          message: "Policy document must have a version string",
        },
        {
          field: "policyDocument.statements",
          message: "Policy document must have a statements array",
        },
      ]);

      const result = await service.validatePolicyDocument({});

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(2);
    });

    it("returns invalid for null document", async () => {
      mockValidatePolicyDocument.mockReturnValueOnce([
        {
          field: "policyDocument",
          message: "Policy document must be an object",
        },
      ]);

      const result = await service.validatePolicyDocument(null);

      expect(result.valid).toBe(false);
      expect(result.errors).toHaveLength(1);
    });
  });
});
