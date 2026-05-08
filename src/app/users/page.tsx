"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Select,
  Modal,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui";
import type { Role } from "@/lib/types/enums";

interface UserWithRole {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissionLevel: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const ROLE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "support_engineer", label: "Support Engineer" },
  { value: "viewer", label: "Viewer" },
  { value: "auditor", label: "Auditor" },
];

const roleVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  admin: "danger",
  support_engineer: "warning",
  viewer: "info",
  auditor: "default",
};

const ACTOR_ID = "actor-admin-001";

export default function UsersPage() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Role assignment modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserWithRole | null>(null);
  const [newRole, setNewRole] = useState<string>("");
  const [roleAssigning, setRoleAssigning] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/users");
      const result = await response.json();

      if (result.data) {
        setUsers(result.data);
      } else {
        setUsers([]);
        if (result.error) {
          setError(result.error.message || "Failed to fetch users");
        }
      }
    } catch {
      setError("Failed to fetch users. Please try again.");
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const openRoleModal = (user: UserWithRole) => {
    setSelectedUser(user);
    setNewRole(user.role);
    setRoleError(null);
    setRoleModalOpen(true);
  };

  const handleAssignRole = async () => {
    if (!selectedUser || !newRole) return;
    if (newRole === selectedUser.role) {
      setRoleError("Please select a different role");
      return;
    }

    setRoleAssigning(true);
    setRoleError(null);

    try {
      const response = await fetch(`/api/users/${selectedUser.id}/role`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId: ACTOR_ID, role: newRole }),
      });

      const result = await response.json();

      if (response.ok && result.data) {
        setRoleModalOpen(false);
        setSuccessMessage(
          `Role updated for ${selectedUser.name}: ${selectedUser.role} → ${newRole}`,
        );
        setTimeout(() => setSuccessMessage(null), 5000);
        fetchUsers();
      } else {
        setRoleError(result.error?.message || "Failed to assign role");
      }
    } catch {
      setRoleError("Failed to assign role. Please try again.");
    } finally {
      setRoleAssigning(false);
    }
  };

  const handleDeactivateUser = async (user: UserWithRole) => {
    if (
      !confirm(
        `Are you sure you want to deactivate ${user.name}? This will revoke all active sessions.`,
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`/api/users/${user.id}/deactivate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId: ACTOR_ID }),
      });

      const result = await response.json();

      if (response.ok && result.data) {
        setSuccessMessage(`${user.name} has been deactivated`);
        setTimeout(() => setSuccessMessage(null), 5000);
        fetchUsers();
      } else {
        setError(result.error?.message || "Failed to deactivate user");
      }
    } catch {
      setError("Failed to deactivate user. Please try again.");
    }
  };

  const formatRole = (role: string) => {
    return role
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">User Management</h1>
      </div>

      {/* Success Message */}
      {successMessage && (
        <div
          className="rounded-md bg-green-50 border border-green-200 p-4"
          role="status"
          aria-live="polite"
        >
          <p className="text-sm text-green-800">{successMessage}</p>
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div
          className="rounded-md bg-red-50 border border-red-200 p-4"
          role="alert"
          aria-live="assertive"
        >
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {/* Users Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            Users
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({users.length} total)
            </span>
          </h2>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div
              className="flex items-center justify-center py-12"
              role="status"
              aria-label="Loading users"
            >
              <p className="text-gray-500">Loading users...</p>
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12" role="status" aria-live="polite">
              <p className="text-lg font-medium text-gray-900">
                No users found
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Permission Level</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>
                        <Badge variant={roleVariantMap[user.role] || "default"}>
                          {formatRole(user.role)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-600">
                          Level {user.permissionLevel}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={user.isActive ? "success" : "default"}>
                          {user.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="secondary"
                            onClick={() => openRoleModal(user)}
                            disabled={!user.isActive}
                            aria-label={`Change role for ${user.name}`}
                          >
                            Change Role
                          </Button>
                          {user.isActive && (
                            <Button
                              variant="secondary"
                              onClick={() => handleDeactivateUser(user)}
                              aria-label={`Deactivate ${user.name}`}
                            >
                              Deactivate
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Role Assignment Modal */}
      <Modal
        isOpen={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title="Assign Role"
      >
        {selectedUser && (
          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-600">
                Changing role for{" "}
                <span className="font-semibold">{selectedUser.name}</span>
              </p>
              <p className="text-sm text-gray-500 mt-1">
                Current role:{" "}
                <Badge variant={roleVariantMap[selectedUser.role] || "default"}>
                  {formatRole(selectedUser.role)}
                </Badge>
              </p>
            </div>

            <Select
              label="New Role"
              options={ROLE_OPTIONS}
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              aria-label="Select new role"
            />

            {roleError && (
              <div
                className="rounded-md bg-red-50 border border-red-200 p-3"
                role="alert"
              >
                <p className="text-sm text-red-800">{roleError}</p>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => setRoleModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleAssignRole}
                disabled={roleAssigning || newRole === selectedUser.role}
              >
                {roleAssigning ? "Assigning..." : "Assign Role"}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
