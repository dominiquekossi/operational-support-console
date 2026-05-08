import { UserRepository, type User } from "@/repositories/user.repository";
import { EventService } from "@/services/event.service";
import {
  AuthorizationError,
  NotFoundError,
} from "@/lib/middleware/error-handler";
import type { Role } from "@/lib/types/enums";
export type PermissionAction =
  | "assign_role"
  | "deactivate_user"
  | "view_users"
  | "manage_alerts"
  | "manage_incidents";
export interface UserWithRole {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissionLevel: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
export interface RoleChangeResult {
  success: boolean;
  user: User;
  previousRole: Role;
  newRole: Role;
}
const ROLE_LEVELS: Record<Role, number> = {
  admin: 3,
  support_engineer: 2,
  viewer: 1,
  auditor: 1,
};
const ACTION_REQUIRED_LEVELS: Record<PermissionAction, number> = {
  assign_role: 3,
  deactivate_user: 3,
  view_users: 1,
  manage_alerts: 2,
  manage_incidents: 2,
};
export function getRoleLevel(role: Role): number {
  return ROLE_LEVELS[role];
}

export class RoleService {
  private userRepository: UserRepository;
  private eventService: EventService;

  constructor(userRepository?: UserRepository, eventService?: EventService) {
    this.userRepository = userRepository ?? new UserRepository();
    this.eventService = eventService ?? new EventService();
  }
  async listUsers(): Promise<UserWithRole[]> {
    const users = await this.userRepository.findAll();
    return users.map((user) => ({
      ...user,
      permissionLevel: getRoleLevel(user.role),
    }));
  }

  /**
   * Assign a new role to a target user.
   *
   * Validates:
   * - Actor and target users exist (throws NotFoundError)
   * - Actor has sufficient permissions: actor's role level must be > target's new role level
   *   AND > target's current role level (throws AuthorizationError)
   * - Only Admin can assign Admin role (throws AuthorizationError)
   *
   * Records the change in Event_Log with actor, target, old role, new role.
   *
   */
  async assignRole(
    actorId: string,
    targetUserId: string,
    newRole: Role,
  ): Promise<RoleChangeResult> {
    // Get actor and target users
    const actor = await this.userRepository.findById(actorId);
    if (!actor) {
      throw new NotFoundError(`Actor user not found: ${actorId}`);
    }

    const target = await this.userRepository.findById(targetUserId);
    if (!target) {
      throw new NotFoundError(`Target user not found: ${targetUserId}`);
    }

    const actorLevel = getRoleLevel(actor.role);
    const targetCurrentLevel = getRoleLevel(target.role);
    const newRoleLevel = getRoleLevel(newRole);

    // Only Admin can assign Admin role
    if (newRole === "admin" && actor.role !== "admin") {
      throw new AuthorizationError("Only Admin can assign the Admin role");
    }

    // Actor's role level must be greater than both the target's current role level
    // and the new role level being assigned
    if (actorLevel <= newRoleLevel) {
      throw new AuthorizationError(
        `Insufficient permissions: actor role level (${actorLevel}) must be greater than new role level (${newRoleLevel})`,
      );
    }

    if (actorLevel <= targetCurrentLevel) {
      throw new AuthorizationError(
        `Insufficient permissions: actor role level (${actorLevel}) must be greater than target's current role level (${targetCurrentLevel})`,
      );
    }

    // Update the role
    const previousRole = target.role;
    const updatedUser = await this.userRepository.updateRole(
      targetUserId,
      newRole,
    );

    if (!updatedUser) {
      throw new NotFoundError(
        `Failed to update role for user: ${targetUserId}`,
      );
    }

    // Record the change in Event_Log
    await this.eventService.recordEvent({
      timestamp: new Date(),
      actorId,
      actionType: "role_changed",
      resourceType: "user",
      resourceId: targetUserId,
      payload: {
        actor: actorId,
        target: targetUserId,
        oldRole: previousRole,
        newRole,
      },
      beforeState: { role: previousRole },
      afterState: { role: newRole },
      idempotencyKey: `role-change-${actorId}-${targetUserId}-${Date.now()}`,
    });

    return {
      success: true,
      user: updatedUser,
      previousRole,
      newRole,
    };
  }
  async validatePermission(
    actorId: string,
    action: PermissionAction,
  ): Promise<boolean> {
    const actor = await this.userRepository.findById(actorId);
    if (!actor) {
      return false;
    }

    const actorLevel = getRoleLevel(actor.role);
    const requiredLevel = ACTION_REQUIRED_LEVELS[action];

    return actorLevel >= requiredLevel;
  }
  async deactivateUser(actorId: string, targetUserId: string): Promise<void> {
    // Validate actor has permission
    const actor = await this.userRepository.findById(actorId);
    if (!actor) {
      throw new NotFoundError(`Actor user not found: ${actorId}`);
    }

    const hasPermission = await this.validatePermission(
      actorId,
      "deactivate_user",
    );
    if (!hasPermission) {
      throw new AuthorizationError(
        "Insufficient permissions to deactivate users",
      );
    }

    // Get target user
    const target = await this.userRepository.findById(targetUserId);
    if (!target) {
      throw new NotFoundError(`Target user not found: ${targetUserId}`);
    }

    // Deactivate the user
    const deactivatedUser = await this.userRepository.deactivate(targetUserId);
    if (!deactivatedUser) {
      throw new NotFoundError(`Failed to deactivate user: ${targetUserId}`);
    }

    // Revoke all active sessions
    await this.userRepository.revokeAllSessions(targetUserId);

    // Record in Event_Log
    await this.eventService.recordEvent({
      timestamp: new Date(),
      actorId,
      actionType: "role_changed",
      resourceType: "user",
      resourceId: targetUserId,
      payload: {
        actor: actorId,
        target: targetUserId,
        action: "deactivate",
      },
      beforeState: { isActive: true },
      afterState: { isActive: false },
      idempotencyKey: `deactivate-${actorId}-${targetUserId}-${Date.now()}`,
    });
  }
}
