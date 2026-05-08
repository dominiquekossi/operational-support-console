"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Input,
  Select,
} from "@/components/ui";
import type {
  IncidentDetail,
  IncidentUpdate,
} from "@/repositories/incident.repository";

const severityVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  critical: "danger",
  warning: "warning",
  info: "info",
};

const statusVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  active: "danger",
  investigating: "warning",
  resolved: "success",
};

const STATUS_CHANGE_OPTIONS = [
  { value: "", label: "No status change" },
  { value: "active", label: "Active" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
];

const POLL_INTERVAL_MS = 5000;

/**
 * Formats a duration between two dates as a human-readable string.
 */
function formatDuration(
  startedAt: Date | string,
  resolvedAt?: Date | string,
): string {
  const start = new Date(startedAt).getTime();
  const end = resolvedAt ? new Date(resolvedAt).getTime() : Date.now();
  const diffMs = end - start;

  if (diffMs < 0) return "0m";

  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const days = Math.floor(hours / 24);
  const remainingHours = hours % 24;

  if (days > 0) {
    return `${days}d ${remainingHours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

export default function IncidentDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add update form state
  const [updateContent, setUpdateContent] = useState("");
  const [statusChange, setStatusChange] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Polling ref
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchIncident = useCallback(
    async (showLoading = false) => {
      if (showLoading) setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/incidents/${id}`);
        const result = await response.json();

        if (result.error) {
          setError(result.error.message || "Incident not found");
          return;
        }

        if (result.data) {
          setIncident(result.data);
        }
      } catch {
        setError("Failed to load incident details");
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [id],
  );

  // Initial fetch
  useEffect(() => {
    fetchIncident(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set up polling every 5 seconds (Req 5.2)
  useEffect(() => {
    pollingRef.current = setInterval(() => {
      fetchIncident(false);
    }, POLL_INTERVAL_MS);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [fetchIncident]);

  const handleAddUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateContent.trim()) return;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const body: { actorId: string; content: string; statusChange?: string } =
        {
          actorId: "current-user",
          content: updateContent.trim(),
        };
      if (statusChange) {
        body.statusChange = statusChange;
      }

      const response = await fetch(`/api/incidents/${id}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const result = await response.json();

      if (result.data?.success) {
        setUpdateContent("");
        setStatusChange("");
        // Refresh incident to show new update in timeline
        await fetchIncident(false);
      } else {
        setSubmitError(result.error?.message || "Failed to add update");
      }
    } catch {
      setSubmitError("Failed to add update. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleString();
  };

  if (loading) {
    return (
      <div
        className="flex items-center justify-center py-12"
        role="status"
        aria-label="Loading incident"
      >
        <p className="text-gray-500">Loading incident details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/incidents">
            <Button variant="ghost" size="sm">
              ← Back to Incidents
            </Button>
          </Link>
        </div>
        <Card>
          <CardContent>
            <div className="text-center py-12" role="alert">
              <p className="text-lg font-medium text-gray-900">
                Incident Not Found
              </p>
              <p className="mt-2 text-sm text-gray-600">{error}</p>
              <div className="mt-4">
                <Link href="/incidents">
                  <Button variant="secondary">Return to Incidents</Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!incident) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/incidents">
            <Button variant="ghost" size="sm">
              ← Back to Incidents
            </Button>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Incident Detail</h1>
        </div>
        <span
          className="inline-flex items-center gap-1.5 text-sm text-gray-500"
          aria-live="polite"
        >
          <span
            className="h-2 w-2 rounded-full bg-green-500 animate-pulse"
            aria-hidden="true"
          />
          Auto-refreshing every 5s
        </span>
      </div>

      {/* Incident Overview */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Overview</h2>
            <div className="flex items-center gap-2">
              <Badge variant={statusVariantMap[incident.status] || "default"}>
                {incident.status.toUpperCase()}
              </Badge>
              <Badge
                variant={severityVariantMap[incident.severity] || "default"}
              >
                {incident.severity.toUpperCase()}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <dt className="text-sm font-medium text-gray-500">Title</dt>
              <dd className="mt-1 text-sm text-gray-900 font-semibold">
                {incident.title}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Incident ID</dt>
              <dd className="mt-1 text-sm text-gray-900 font-mono">
                {incident.id}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Duration</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {incident.resolvedAt
                  ? formatDuration(incident.startedAt, incident.resolvedAt)
                  : formatDuration(incident.startedAt) + " (ongoing)"}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Started At</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {formatDate(incident.startedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Resolved At</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {incident.resolvedAt
                  ? formatDate(incident.resolvedAt)
                  : "Not yet resolved"}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">
                Affected Transactions
              </dt>
              <dd className="mt-1 text-sm text-gray-900 font-semibold">
                {incident.affectedTransactionCount}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Add Update Form (Req 5.5) */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">Add Update</h2>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddUpdate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-3">
                <Input
                  label="Update Content"
                  placeholder="Describe the update or status change..."
                  value={updateContent}
                  onChange={(e) => setUpdateContent(e.target.value)}
                  aria-label="Update content"
                />
              </div>
              <Select
                label="Status Change"
                options={STATUS_CHANGE_OPTIONS}
                value={statusChange}
                onChange={(e) => setStatusChange(e.target.value)}
                aria-label="Optional status change"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button
                type="submit"
                disabled={submitting || !updateContent.trim()}
              >
                {submitting ? "Adding..." : "Add Update"}
              </Button>
              {submitError && (
                <p className="text-sm text-red-600" role="alert">
                  {submitError}
                </p>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Timeline (Req 5.3) */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            Timeline
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({incident.updates.length} updates)
            </span>
          </h2>
        </CardHeader>
        <CardContent>
          {incident.updates.length === 0 ? (
            <div className="text-center py-8" role="status" aria-live="polite">
              <p className="text-sm text-gray-600">
                No updates yet. Add the first update above.
              </p>
            </div>
          ) : (
            <ol
              className="relative border-l border-gray-200 ml-3 space-y-6"
              aria-label="Incident timeline"
            >
              {incident.updates.map((update: IncidentUpdate) => (
                <li key={update.id} className="ml-6">
                  <span
                    className="absolute -left-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-blue-100 ring-4 ring-white"
                    aria-hidden="true"
                  >
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                  </span>
                  <div className="rounded-lg border border-gray-200 bg-white p-4">
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-gray-500">
                          {formatDate(update.createdAt)}
                        </span>
                        {update.actorId && (
                          <span className="text-xs text-gray-400">
                            by {update.actorId}
                          </span>
                        )}
                      </div>
                      {update.statusChange && (
                        <Badge
                          variant={
                            statusVariantMap[update.statusChange] || "default"
                          }
                        >
                          → {update.statusChange.toUpperCase()}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-gray-700">
                      {update.content}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
