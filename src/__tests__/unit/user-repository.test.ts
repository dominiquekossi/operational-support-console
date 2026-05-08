import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the database module
const mockQuery = vi.fn();
const mockQueryOne = vi.fn();
const mockQueryRows = vi.fn();

vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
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

import { UserRepository } from "@/repositories/user.repository";
import type { Role } from "@/lib/types/enums";

describe("UserRepository", () => {
  let repository: UserRepository;

  const sampleUserRow = {
    id: "user-001",
    email: "alice@example.com",
    name: "Alice Smith",
    role: "admin",
    is_active: true,
    created_at: "2024-01-10T08:00:00.000Z",
    updated_at: "2024-01-15T12:00:00.000Z",
  };

  const sampleUserRow2 = {
    id: "user-002",
    email: "bob@example.com",
    name: "Bob Jones",
    role: "support_engineer",
    is_active: true,
    created_at: "2024-01-11T09:00:00.000Z",
    updated_at: "2024-01-14T10:00:00.000Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new UserRepository();
  });

  describe("findAll", () => {
    it("returns all users mapped to domain models", async () => {
      mockQueryRows.mockResolvedValueOnce([sampleUserRow, sampleUserRow2]);

      const result = await repository.findAll();

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        id: "user-001",
        email: "alice@example.com",
        name: "Alice Smith",
        role: "admin",
        isActive: true,
        createdAt: new Date("2024-01-10T08:00:00.000Z"),
        updatedAt: new Date("2024-01-15T12:00:00.000Z"),
      });
      expect(result[1]).toEqual({
        id: "user-002",
        email: "bob@example.com",
        name: "Bob Jones",
        role: "support_engineer",
        isActive: true,
        createdAt: new Date("2024-01-11T09:00:00.000Z"),
        updatedAt: new Date("2024-01-14T10:00:00.000Z"),
      });
    });

    it("queries users ordered by name ascending", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      await repository.findAll();

      expect(mockQueryRows).toHaveBeenCalledWith(
        expect.stringContaining("ORDER BY name ASC"),
      );
    });

    it("returns empty array when no users exist", async () => {
      mockQueryRows.mockResolvedValueOnce([]);

      const result = await repository.findAll();

      expect(result).toEqual([]);
    });
  });

  describe("findById", () => {
    it("returns a user when found", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      const result = await repository.findById("user-001");

      expect(result).toEqual({
        id: "user-001",
        email: "alice@example.com",
        name: "Alice Smith",
        role: "admin",
        isActive: true,
        createdAt: new Date("2024-01-10T08:00:00.000Z"),
        updatedAt: new Date("2024-01-15T12:00:00.000Z"),
      });
    });

    it("returns null when user is not found", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.findById("nonexistent-id");

      expect(result).toBeNull();
    });

    it("queries by user id parameter", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      await repository.findById("user-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("WHERE id = $1"),
        ["user-001"],
      );
    });
  });

  describe("updateRole", () => {
    it("updates the role and returns the updated user", async () => {
      const updatedRow = {
        ...sampleUserRow,
        role: "viewer",
        updated_at: "2024-01-16T14:00:00.000Z",
      };
      mockQueryOne.mockResolvedValueOnce(updatedRow);

      const result = await repository.updateRole("user-001", "viewer" as Role);

      expect(result).toEqual({
        id: "user-001",
        email: "alice@example.com",
        name: "Alice Smith",
        role: "viewer",
        isActive: true,
        createdAt: new Date("2024-01-10T08:00:00.000Z"),
        updatedAt: new Date("2024-01-16T14:00:00.000Z"),
      });
    });

    it("returns null when user does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.updateRole(
        "nonexistent-id",
        "admin" as Role,
      );

      expect(result).toBeNull();
    });

    it("executes UPDATE with correct parameters", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.updateRole("user-001", "auditor" as Role);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE users SET role = $2"),
        ["user-001", "auditor"],
      );
    });

    it("sets updated_at to NOW()", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.updateRole("user-001", "viewer" as Role);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("updated_at = NOW()"),
        expect.any(Array),
      );
    });

    it("uses RETURNING * to get the updated row", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.updateRole("user-001", "viewer" as Role);

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });

  describe("deactivate", () => {
    it("deactivates the user and returns the updated user", async () => {
      const deactivatedRow = {
        ...sampleUserRow,
        is_active: false,
        updated_at: "2024-01-16T15:00:00.000Z",
      };
      mockQueryOne.mockResolvedValueOnce(deactivatedRow);

      const result = await repository.deactivate("user-001");

      expect(result).toEqual({
        id: "user-001",
        email: "alice@example.com",
        name: "Alice Smith",
        role: "admin",
        isActive: false,
        createdAt: new Date("2024-01-10T08:00:00.000Z"),
        updatedAt: new Date("2024-01-16T15:00:00.000Z"),
      });
    });

    it("returns null when user does not exist", async () => {
      mockQueryOne.mockResolvedValueOnce(null);

      const result = await repository.deactivate("nonexistent-id");

      expect(result).toBeNull();
    });

    it("sets is_active to false", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.deactivate("user-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("SET is_active = false"),
        ["user-001"],
      );
    });

    it("sets updated_at to NOW()", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.deactivate("user-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("updated_at = NOW()"),
        expect.any(Array),
      );
    });

    it("uses RETURNING * to get the updated row", async () => {
      mockQueryOne.mockResolvedValueOnce(sampleUserRow);

      await repository.deactivate("user-001");

      expect(mockQueryOne).toHaveBeenCalledWith(
        expect.stringContaining("RETURNING *"),
        expect.any(Array),
      );
    });
  });

  describe("revokeAllSessions", () => {
    it("completes without error", async () => {
      await expect(
        repository.revokeAllSessions("user-001"),
      ).resolves.toBeUndefined();
    });

    it("logs the session revocation action", async () => {
      const { logger } = await import("@/lib/logger");

      await repository.revokeAllSessions("user-001");

      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining("user-001"),
        expect.any(String),
      );
    });
  });
});
