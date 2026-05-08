import { describe, it, expect, vi, beforeEach } from "vitest";
import { RoleService, getRoleLevel } from "@/services/role.service";
import { UserRepository, type User } from "@/repositories/user.repository";
import { EventService } from "@/services/event.service";
import {
  AuthorizationError,
  NotFoundError,
} from "@/lib/middleware/error-handler";
import type { Role } from "@/lib/types/enums";

vi.mock("@/repositories/user.repository", () => {
  return {
    UserRepository: vi.fn().mockImplementation(() => ({
      findAll: vi.fn(),
      findById: vi.fn(),
      updateRole: vi.fn(),
      deactivate: vi.fn(),
      revokeAllSessions: vi.fn(),
    })),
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

describe("RoleService", () => {
  let service: RoleService;
  let mockUserRepo: {
    findAll: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    updateRole: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    revokeAllSessions: ReturnType<typeof vi.fn>;
  };
  let mockEventService: {
    recordEvent: ReturnType<typeof vi.fn>;
  };

  const adminUser: User = {
    id: "admin-1",
    email: "admin@example.com",
    name: "Admin User",
    role: "admin",
    isActive: true,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
  };

  const supportUser: User = {
    id: "support-1",
    email: "support@example.com",
    name: "Support User",
    role: "support_engineer",
    isActive: true,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
  };

  const viewerUser: User = {
    id: "viewer-1",
    email: "viewer@example.com",
    name: "Viewer User",
    role: "viewer",
    isActive: true,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
  };

  const auditorUser: User = {
    id: "auditor-1",
    email: "auditor@example.com",
    name: "Auditor User",
    role: "auditor",
    isActive: true,
    createdAt: new Date("2024-01-01"),
    updatedAt: new Date("2024-01-01"),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserRepo = {
      findAll: vi.fn(),
      findById: vi.fn(),
      updateRole: vi.fn(),
      deactivate: vi.fn(),
      revokeAllSessions: vi.fn(),
    };
    mockEventService = {
      recordEvent: vi.fn(),
    };
    service = new RoleService(
      mockUserRepo as unknown as UserRepository,
      mockEventService as unknown as EventService,
    );
  });

  describe("getRoleLevel", () => {
    it("returns 3 for admin", () => {
      expect(getRoleLevel("admin")).toBe(3);
    });

    it("returns 2 for support_engineer", () => {
      expect(getRoleLevel("support_engineer")).toBe(2);
    });

    it("returns 1 for viewer", () => {
      expect(getRoleLevel("viewer")).toBe(1);
    });

    it("returns 1 for auditor", () => {
      expect(getRoleLevel("auditor")).toBe(1);
    });

    it("viewer and auditor have equal permission levels", () => {
      expect(getRoleLevel("viewer")).toBe(getRoleLevel("auditor"));
    });
  });

  describe("listUsers", () => {
    it("returns all users with permission levels", async () => {
      mockUserRepo.findAll.mockResolvedValueOnce([
        adminUser,
        supportUser,
        viewerUser,
      ]);

      const result = await service.listUsers();

      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({
        id: "admin-1",
        role: "admin",
        permissionLevel: 3,
      });
      expect(result[1]).toMatchObject({
        id: "support-1",
        role: "support_engineer",
        permissionLevel: 2,
      });
      expect(result[2]).toMatchObject({
        id: "viewer-1",
        role: "viewer",
        permissionLevel: 1,
      });
    });

    it("returns empty array when no users exist", async () => {
      mockUserRepo.findAll.mockResolvedValueOnce([]);

      const result = await service.listUsers();

      expect(result).toEqual([]);
    });

    it("includes all user fields plus permissionLevel", async () => {
      mockUserRepo.findAll.mockResolvedValueOnce([adminUser]);

      const result = await service.listUsers();

      expect(result[0]).toMatchObject({
        id: adminUser.id,
        email: adminUser.email,
        name: adminUser.name,
        role: adminUser.role,
        isActive: adminUser.isActive,
        permissionLevel: 3,
      });
    });
  });

  describe("assignRole", () => {
    it("allows admin to assign support_engineer role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser)
        .mockResolvedValueOnce(viewerUser);
      const updatedUser = { ...viewerUser, role: "support_engineer" as Role };
      mockUserRepo.updateRole.mockResolvedValueOnce(updatedUser);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      const result = await service.assignRole(
        "admin-1",
        "viewer-1",
        "support_engineer",
      );

      expect(result.success).toBe(true);
      expect(result.previousRole).toBe("viewer");
      expect(result.newRole).toBe("support_engineer");
      expect(result.user.role).toBe("support_engineer");
    });

    it("allows admin to assign viewer role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser)
        .mockResolvedValueOnce(supportUser);
      const updatedUser = { ...supportUser, role: "viewer" as Role };
      mockUserRepo.updateRole.mockResolvedValueOnce(updatedUser);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      const result = await service.assignRole("admin-1", "support-1", "viewer");

      expect(result.success).toBe(true);
      expect(result.previousRole).toBe("support_engineer");
      expect(result.newRole).toBe("viewer");
    });

    it("records role change in Event_Log with actor, target, old role, new role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser)
        .mockResolvedValueOnce(viewerUser);
      const updatedUser = { ...viewerUser, role: "support_engineer" as Role };
      mockUserRepo.updateRole.mockResolvedValueOnce(updatedUser);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.assignRole("admin-1", "viewer-1", "support_engineer");

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "admin-1",
          actionType: "role_changed",
          resourceType: "user",
          resourceId: "viewer-1",
          payload: expect.objectContaining({
            actor: "admin-1",
            target: "viewer-1",
            oldRole: "viewer",
            newRole: "support_engineer",
          }),
          beforeState: { role: "viewer" },
          afterState: { role: "support_engineer" },
        }),
      );
    });

    it("throws NotFoundError when actor does not exist", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(null);

      await expect(
        service.assignRole("nonexistent", "viewer-1", "support_engineer"),
      ).rejects.toThrow(NotFoundError);
    });

    it("throws NotFoundError when target user does not exist", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser)
        .mockResolvedValueOnce(null);

      await expect(
        service.assignRole("admin-1", "nonexistent", "support_engineer"),
      ).rejects.toThrow(NotFoundError);
    });

    it("throws AuthorizationError when non-admin tries to assign admin role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(supportUser)
        .mockResolvedValueOnce(viewerUser);

      await expect(
        service.assignRole("support-1", "viewer-1", "admin"),
      ).rejects.toThrow(AuthorizationError);
      expect(mockUserRepo.updateRole).not.toHaveBeenCalled();
    });

    it("throws AuthorizationError when actor level is not greater than new role level", async () => {
      // support_engineer (level 2) trying to assign support_engineer (level 2)
      mockUserRepo.findById
        .mockResolvedValueOnce(supportUser)
        .mockResolvedValueOnce(viewerUser);

      await expect(
        service.assignRole("support-1", "viewer-1", "support_engineer"),
      ).rejects.toThrow(AuthorizationError);
      expect(mockUserRepo.updateRole).not.toHaveBeenCalled();
    });

    it("throws AuthorizationError when actor level is not greater than target current role level", async () => {
      // support_engineer (level 2) trying to change another support_engineer (level 2)
      mockUserRepo.findById
        .mockResolvedValueOnce(supportUser)
        .mockResolvedValueOnce({
          ...viewerUser,
          role: "support_engineer" as Role,
        });

      await expect(
        service.assignRole("support-1", "viewer-1", "viewer"),
      ).rejects.toThrow(AuthorizationError);
      expect(mockUserRepo.updateRole).not.toHaveBeenCalled();
    });

    it("allows admin to assign viewer/auditor roles (level 1)", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser)
        .mockResolvedValueOnce(viewerUser);
      const updatedUser = { ...viewerUser, role: "auditor" as Role };
      mockUserRepo.updateRole.mockResolvedValueOnce(updatedUser);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      const result = await service.assignRole("admin-1", "viewer-1", "auditor");

      expect(result.success).toBe(true);
      expect(result.newRole).toBe("auditor");
    });

    it("viewer cannot assign any role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(viewerUser)
        .mockResolvedValueOnce(auditorUser);

      await expect(
        service.assignRole("viewer-1", "auditor-1", "viewer"),
      ).rejects.toThrow(AuthorizationError);
    });

    it("auditor cannot assign any role", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(auditorUser)
        .mockResolvedValueOnce(viewerUser);

      await expect(
        service.assignRole("auditor-1", "viewer-1", "auditor"),
      ).rejects.toThrow(AuthorizationError);
    });
  });

  describe("validatePermission", () => {
    it("returns true when admin validates assign_role", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(adminUser);

      const result = await service.validatePermission("admin-1", "assign_role");

      expect(result).toBe(true);
    });

    it("returns true when admin validates deactivate_user", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(adminUser);

      const result = await service.validatePermission(
        "admin-1",
        "deactivate_user",
      );

      expect(result).toBe(true);
    });

    it("returns true when support_engineer validates manage_alerts", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(supportUser);

      const result = await service.validatePermission(
        "support-1",
        "manage_alerts",
      );

      expect(result).toBe(true);
    });

    it("returns true when viewer validates view_users", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(viewerUser);

      const result = await service.validatePermission("viewer-1", "view_users");

      expect(result).toBe(true);
    });

    it("returns false when support_engineer validates assign_role", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(supportUser);

      const result = await service.validatePermission(
        "support-1",
        "assign_role",
      );

      expect(result).toBe(false);
    });

    it("returns false when viewer validates manage_alerts", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(viewerUser);

      const result = await service.validatePermission(
        "viewer-1",
        "manage_alerts",
      );

      expect(result).toBe(false);
    });

    it("returns false when actor does not exist", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(null);

      const result = await service.validatePermission(
        "nonexistent",
        "view_users",
      );

      expect(result).toBe(false);
    });
  });

  describe("deactivateUser", () => {
    it("deactivates user and revokes all sessions", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser) // actor lookup
        .mockResolvedValueOnce(adminUser) // validatePermission lookup
        .mockResolvedValueOnce(viewerUser); // target lookup
      const deactivatedUser = { ...viewerUser, isActive: false };
      mockUserRepo.deactivate.mockResolvedValueOnce(deactivatedUser);
      mockUserRepo.revokeAllSessions.mockResolvedValueOnce(undefined);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.deactivateUser("admin-1", "viewer-1");

      expect(mockUserRepo.deactivate).toHaveBeenCalledWith("viewer-1");
      expect(mockUserRepo.revokeAllSessions).toHaveBeenCalledWith("viewer-1");
    });

    it("records deactivation in Event_Log", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser) // actor lookup
        .mockResolvedValueOnce(adminUser) // validatePermission lookup
        .mockResolvedValueOnce(viewerUser); // target lookup
      const deactivatedUser = { ...viewerUser, isActive: false };
      mockUserRepo.deactivate.mockResolvedValueOnce(deactivatedUser);
      mockUserRepo.revokeAllSessions.mockResolvedValueOnce(undefined);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.deactivateUser("admin-1", "viewer-1");

      expect(mockEventService.recordEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorId: "admin-1",
          actionType: "role_changed",
          resourceType: "user",
          resourceId: "viewer-1",
          payload: expect.objectContaining({
            actor: "admin-1",
            target: "viewer-1",
            action: "deactivate",
          }),
          beforeState: { isActive: true },
          afterState: { isActive: false },
        }),
      );
    });

    it("throws NotFoundError when actor does not exist", async () => {
      mockUserRepo.findById.mockResolvedValueOnce(null);

      await expect(
        service.deactivateUser("nonexistent", "viewer-1"),
      ).rejects.toThrow(NotFoundError);
      expect(mockUserRepo.deactivate).not.toHaveBeenCalled();
    });

    it("throws AuthorizationError when actor lacks permission", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(viewerUser) // actor lookup
        .mockResolvedValueOnce(viewerUser); // validatePermission lookup

      await expect(
        service.deactivateUser("viewer-1", "support-1"),
      ).rejects.toThrow(AuthorizationError);
      expect(mockUserRepo.deactivate).not.toHaveBeenCalled();
    });

    it("throws NotFoundError when target user does not exist", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser) // actor lookup
        .mockResolvedValueOnce(adminUser) // validatePermission lookup
        .mockResolvedValueOnce(null); // target lookup

      await expect(
        service.deactivateUser("admin-1", "nonexistent"),
      ).rejects.toThrow(NotFoundError);
      expect(mockUserRepo.deactivate).not.toHaveBeenCalled();
    });

    it("revokes sessions after deactivation", async () => {
      mockUserRepo.findById
        .mockResolvedValueOnce(adminUser) // actor lookup
        .mockResolvedValueOnce(adminUser) // validatePermission lookup
        .mockResolvedValueOnce(supportUser); // target lookup
      const deactivatedUser = { ...supportUser, isActive: false };
      mockUserRepo.deactivate.mockResolvedValueOnce(deactivatedUser);
      mockUserRepo.revokeAllSessions.mockResolvedValueOnce(undefined);
      mockEventService.recordEvent.mockResolvedValueOnce({});

      await service.deactivateUser("admin-1", "support-1");

      // Verify order: deactivate first, then revoke sessions
      const deactivateCallOrder =
        mockUserRepo.deactivate.mock.invocationCallOrder[0];
      const revokeCallOrder =
        mockUserRepo.revokeAllSessions.mock.invocationCallOrder[0];
      expect(deactivateCallOrder).toBeLessThan(revokeCallOrder);
    });
  });
});
