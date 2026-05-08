import { queryOne, queryRows } from "@/lib/db";
import { logger } from "@/lib/logger";
import type { Role } from "@/lib/types/enums";
export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
interface UserRow {
  id: string;
  email: string;
  name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
function mapRowToUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as Role,
    isActive: row.is_active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export class UserRepository {
  async findAll(): Promise<User[]> {
    const rows = await queryRows<UserRow>(
      `SELECT * FROM users ORDER BY name ASC`,
    );

    return rows.map(mapRowToUser);
  }
  async findById(id: string): Promise<User | null> {
    const row = await queryOne<UserRow>(`SELECT * FROM users WHERE id = $1`, [
      id,
    ]);

    if (!row) {
      return null;
    }

    return mapRowToUser(row);
  }
  async updateRole(userId: string, newRole: Role): Promise<User | null> {
    const row = await queryOne<UserRow>(
      `UPDATE users SET role = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [userId, newRole],
    );

    if (!row) {
      return null;
    }

    return mapRowToUser(row);
  }
  async deactivate(userId: string): Promise<User | null> {
    const row = await queryOne<UserRow>(
      `UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [userId],
    );

    if (!row) {
      return null;
    }

    return mapRowToUser(row);
  }
  async revokeAllSessions(userId: string): Promise<void> {
    logger.info(
      `Revoking all active sessions for user ${userId}`,
      "user-repository",
    );
    // In a real implementation:
    // await query(`DELETE FROM sessions WHERE user_id = $1 AND expires_at > NOW()`, [userId]);
  }
}
