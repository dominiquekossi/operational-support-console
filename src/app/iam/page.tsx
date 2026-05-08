"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Input,
  Modal,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui";
import type {
  IAMPolicy,
  PolicyStatement,
  SimulationResult,
} from "@/lib/types/models";

interface PolicyWithAttachments extends IAMPolicy {
  attachedUserIds: string[];
}

interface ValidationError {
  field: string;
  message: string;
}

const ACTOR_ID = "actor-admin-001";

export default function IAMPage() {
  // Policies state
  const [policies, setPolicies] = useState<PolicyWithAttachments[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Create policy modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [policyName, setPolicyName] = useState("");
  const [policyDocumentText, setPolicyDocumentText] = useState(
    JSON.stringify(
      {
        version: "2024-01-01",
        statements: [
          {
            effect: "allow",
            actions: ["s3:GetObject"],
            resources: ["arn:aws:s3:::my-bucket/*"],
          },
        ],
      },
      null,
      2,
    ),
  );
  const [creating, setCreating] = useState(false);
  const [createErrors, setCreateErrors] = useState<ValidationError[]>([]);

  // Attach policy modal state
  const [attachModalOpen, setAttachModalOpen] = useState(false);
  const [attachPolicyId, setAttachPolicyId] = useState<string>("");
  const [attachUserId, setAttachUserId] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  // Simulate access state
  const [simulateModalOpen, setSimulateModalOpen] = useState(false);
  const [simUserId, setSimUserId] = useState("");
  const [simAction, setSimAction] = useState("");
  const [simResource, setSimResource] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [simulationResult, setSimulationResult] =
    useState<SimulationResult | null>(null);
  const [simulateError, setSimulateError] = useState<string | null>(null);

  const fetchPolicies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/iam/policies");
      const result = await response.json();

      if (result.data) {
        setPolicies(result.data);
      } else {
        setPolicies([]);
        if (result.error) {
          setError(result.error.message || "Failed to fetch policies");
        }
      }
    } catch {
      setError("Failed to fetch policies. Please try again.");
      setPolicies([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPolicies();
  }, [fetchPolicies]);

  const handleCreatePolicy = async () => {
    setCreating(true);
    setCreateErrors([]);

    // Parse the policy document JSON
    let policyDocument: unknown;
    try {
      policyDocument = JSON.parse(policyDocumentText);
    } catch {
      setCreateErrors([
        {
          field: "policyDocument",
          message: "Invalid JSON syntax. Please check your policy document.",
        },
      ]);
      setCreating(false);
      return;
    }

    try {
      const response = await fetch("/api/iam/policies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: policyName, policyDocument }),
      });

      const result = await response.json();

      if (response.ok && result.data) {
        setCreateModalOpen(false);
        setPolicyName("");
        setPolicyDocumentText(
          JSON.stringify(
            {
              version: "2024-01-01",
              statements: [
                {
                  effect: "allow",
                  actions: ["s3:GetObject"],
                  resources: ["arn:aws:s3:::my-bucket/*"],
                },
              ],
            },
            null,
            2,
          ),
        );
        setSuccessMessage("Policy created successfully");
        setTimeout(() => setSuccessMessage(null), 5000);
        fetchPolicies();
      } else if (result.error) {
        if (result.error.details && Array.isArray(result.error.details)) {
          setCreateErrors(result.error.details);
        } else {
          setCreateErrors([
            { field: "general", message: result.error.message },
          ]);
        }
      }
    } catch {
      setCreateErrors([
        {
          field: "general",
          message: "Failed to create policy. Please try again.",
        },
      ]);
    } finally {
      setCreating(false);
    }
  };

  const openAttachModal = (policyId: string) => {
    setAttachPolicyId(policyId);
    setAttachUserId("");
    setAttachError(null);
    setAttachModalOpen(true);
  };

  const handleAttachPolicy = async () => {
    if (!attachPolicyId || !attachUserId.trim()) {
      setAttachError("User ID is required");
      return;
    }

    setAttaching(true);
    setAttachError(null);

    try {
      const response = await fetch(
        `/api/iam/policies/${attachPolicyId}/attach`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: attachUserId.trim(),
            actorId: ACTOR_ID,
          }),
        },
      );

      const result = await response.json();

      if (response.ok && result.data) {
        setAttachModalOpen(false);
        setSuccessMessage("Policy attached successfully");
        setTimeout(() => setSuccessMessage(null), 5000);
        fetchPolicies();
      } else {
        setAttachError(result.error?.message || "Failed to attach policy");
      }
    } catch {
      setAttachError("Failed to attach policy. Please try again.");
    } finally {
      setAttaching(false);
    }
  };

  const handleSimulateAccess = async () => {
    if (!simUserId.trim() || !simAction.trim() || !simResource.trim()) {
      setSimulateError("All fields are required");
      return;
    }

    setSimulating(true);
    setSimulateError(null);
    setSimulationResult(null);

    try {
      const response = await fetch("/api/iam/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: simUserId.trim(),
          action: simAction.trim(),
          resource: simResource.trim(),
        }),
      });

      const result = await response.json();

      if (response.ok && result.data) {
        setSimulationResult(result.data);
      } else {
        setSimulateError(result.error?.message || "Failed to simulate access");
      }
    } catch {
      setSimulateError("Failed to simulate access. Please try again.");
    } finally {
      setSimulating(false);
    }
  };

  const formatStatements = (statements: PolicyStatement[]) => {
    return statements.map((stmt, i) => (
      <div key={i} className="text-xs bg-gray-50 rounded p-2 mb-1">
        <span
          className={`font-semibold ${stmt.effect === "allow" ? "text-green-700" : "text-red-700"}`}
        >
          {stmt.effect.toUpperCase()}
        </span>
        {" — "}
        <span className="text-gray-600">
          Actions: {stmt.actions.join(", ")}
        </span>
        {" | "}
        <span className="text-gray-600">
          Resources: {stmt.resources.join(", ")}
        </span>
      </div>
    ));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          IAM Policy Management
        </h1>
        <div className="flex gap-3">
          <Button onClick={() => setSimulateModalOpen(true)}>
            Simulate Access
          </Button>
          <Button onClick={() => setCreateModalOpen(true)}>
            Create Policy
          </Button>
        </div>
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

      {/* Policies Table */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            IAM Policies
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({policies.length} total)
            </span>
          </h2>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div
              className="flex items-center justify-center py-12"
              role="status"
              aria-label="Loading policies"
            >
              <p className="text-gray-500">Loading policies...</p>
            </div>
          ) : policies.length === 0 ? (
            <div className="text-center py-12" role="status" aria-live="polite">
              <p className="text-lg font-medium text-gray-900">
                No policies found
              </p>
              <p className="mt-2 text-sm text-gray-600">
                Create a new IAM policy to get started.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Policy Name</TableHead>
                    <TableHead>Attached Users</TableHead>
                    <TableHead>Statements</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {policies.map((policy) => (
                    <TableRow key={policy.id}>
                      <TableCell className="font-medium">
                        {policy.name}
                      </TableCell>
                      <TableCell>
                        {policy.attachedUserIds.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {policy.attachedUserIds.map((userId) => (
                              <Badge key={userId} variant="info">
                                {userId.slice(0, 8)}...
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">
                            No users attached
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="max-w-md">
                          {formatStatements(policy.policyDocument.statements)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-600">
                          {new Date(policy.createdAt).toLocaleDateString()}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="secondary"
                          onClick={() => openAttachModal(policy.id)}
                          aria-label={`Attach policy ${policy.name} to user`}
                        >
                          Attach to User
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Policy Modal */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create IAM Policy"
      >
        <div className="space-y-4">
          <Input
            label="Policy Name"
            value={policyName}
            onChange={(e) => setPolicyName(e.target.value)}
            placeholder="e.g., S3ReadOnlyAccess"
            aria-label="Policy name"
          />

          <div>
            <label
              htmlFor="policy-document"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Policy Document (JSON)
            </label>
            <textarea
              id="policy-document"
              className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm font-mono shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[200px]"
              value={policyDocumentText}
              onChange={(e) => setPolicyDocumentText(e.target.value)}
              aria-label="Policy document JSON"
              aria-describedby={
                createErrors.length > 0 ? "policy-errors" : undefined
              }
            />
          </div>

          {/* Validation Errors */}
          {createErrors.length > 0 && (
            <div
              id="policy-errors"
              className="rounded-md bg-red-50 border border-red-200 p-3"
              role="alert"
              aria-live="assertive"
            >
              <p className="text-sm font-medium text-red-800 mb-1">
                Validation Errors:
              </p>
              <ul className="list-disc list-inside space-y-1">
                {createErrors.map((err, i) => (
                  <li key={i} className="text-sm text-red-700">
                    <span className="font-mono text-xs">{err.field}</span>:{" "}
                    {err.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreatePolicy}
              disabled={creating || !policyName.trim()}
            >
              {creating ? "Creating..." : "Create Policy"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Attach Policy Modal */}
      <Modal
        isOpen={attachModalOpen}
        onClose={() => setAttachModalOpen(false)}
        title="Attach Policy to User"
      >
        <div className="space-y-4">
          <Input
            label="User ID"
            value={attachUserId}
            onChange={(e) => setAttachUserId(e.target.value)}
            placeholder="Enter user ID"
            aria-label="User ID to attach policy to"
          />

          {attachError && (
            <div
              className="rounded-md bg-red-50 border border-red-200 p-3"
              role="alert"
            >
              <p className="text-sm text-red-800">{attachError}</p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => setAttachModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={handleAttachPolicy}
              disabled={attaching || !attachUserId.trim()}
            >
              {attaching ? "Attaching..." : "Attach Policy"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Simulate Access Modal */}
      <Modal
        isOpen={simulateModalOpen}
        onClose={() => {
          setSimulateModalOpen(false);
          setSimulationResult(null);
          setSimulateError(null);
        }}
        title="Simulate IAM Access"
      >
        <div className="space-y-4">
          <Input
            label="User ID"
            value={simUserId}
            onChange={(e) => setSimUserId(e.target.value)}
            placeholder="Enter user ID"
            aria-label="User ID for simulation"
          />
          <Input
            label="Action"
            value={simAction}
            onChange={(e) => setSimAction(e.target.value)}
            placeholder="e.g., s3:GetObject"
            aria-label="Action to simulate"
          />
          <Input
            label="Resource"
            value={simResource}
            onChange={(e) => setSimResource(e.target.value)}
            placeholder="e.g., arn:aws:s3:::my-bucket/file.txt"
            aria-label="Resource for simulation"
          />

          {simulateError && (
            <div
              className="rounded-md bg-red-50 border border-red-200 p-3"
              role="alert"
            >
              <p className="text-sm text-red-800">{simulateError}</p>
            </div>
          )}

          {simulationResult && (
            <div
              className={`rounded-md border p-4 ${
                simulationResult.allowed
                  ? "bg-green-50 border-green-200"
                  : "bg-red-50 border-red-200"
              }`}
              role="status"
              aria-live="polite"
            >
              <div className="flex items-center gap-2 mb-2">
                <Badge
                  variant={simulationResult.allowed ? "success" : "danger"}
                >
                  {simulationResult.allowed ? "ALLOWED" : "DENIED"}
                </Badge>
              </div>
              <p
                className={`text-sm ${simulationResult.allowed ? "text-green-800" : "text-red-800"}`}
              >
                {simulationResult.reason}
              </p>
              {simulationResult.matchedStatements.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-gray-700 mb-1">
                    Matched Statements:
                  </p>
                  {formatStatements(simulationResult.matchedStatements)}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setSimulateModalOpen(false);
                setSimulationResult(null);
                setSimulateError(null);
              }}
            >
              Close
            </Button>
            <Button
              onClick={handleSimulateAccess}
              disabled={
                simulating ||
                !simUserId.trim() ||
                !simAction.trim() ||
                !simResource.trim()
              }
            >
              {simulating ? "Simulating..." : "Simulate"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
