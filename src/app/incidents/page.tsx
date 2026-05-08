"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Select,
  Input,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Pagination,
} from "@/components/ui";
import type { Incident } from "@/lib/types/models";

const SEVERITY_OPTIONS = [
  { value: "", label: "All Severities" },
  { value: "critical", label: "Critical" },
  { value: "warning", label: "Warning" },
  { value: "info", label: "Info" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "investigating", label: "Investigating" },
  { value: "resolved", label: "Resolved" },
];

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

const POLL_INTERVAL_MS = 5000;

/**
 * Formats a duration between two dates as a human-readable string.
 * For ongoing incidents (no resolvedAt), calculates from startedAt to now.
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

export default function IncidentsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filter state from URL params
  const [severity, setSeverity] = useState(searchParams.get("severity") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [dateFrom, setDateFrom] = useState(searchParams.get("dateFrom") || "");
  const [dateTo, setDateTo] = useState(searchParams.get("dateTo") || "");
  const [page, setPage] = useState(
    parseInt(searchParams.get("page") || "1", 10),
  );

  // Data state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Polling ref
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const buildApiQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (status) params.set("status", status);
    if (dateFrom) params.set("dateFrom", new Date(dateFrom).toISOString());
    if (dateTo) params.set("dateTo", new Date(dateTo).toISOString());
    params.set("page", String(page));
    params.set("pageSize", "25");
    return params.toString();
  }, [severity, status, dateFrom, dateTo, page]);

  const buildUrlQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (status) params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (page > 1) params.set("page", String(page));
    return params.toString();
  }, [severity, status, dateFrom, dateTo, page]);

  const fetchIncidents = useCallback(
    async (showLoading = false) => {
      if (showLoading) setLoading(true);
      setError(null);
      try {
        const queryString = buildApiQueryString();
        const url = `/api/incidents?${queryString}`;
        const response = await fetch(url);
        const result = await response.json();

        if (result.data) {
          setIncidents(result.data);
          if (result.metadata?.pagination) {
            setTotalPages(result.metadata.pagination.totalPages);
            setTotalCount(result.metadata.pagination.totalCount);
          }
        } else {
          setIncidents([]);
          if (result.error) {
            setError(result.error.message || "Failed to fetch incidents");
          }
        }
      } catch {
        setError("Failed to fetch incidents. Please try again.");
        setIncidents([]);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [buildApiQueryString],
  );

  // Initial fetch
  useEffect(() => {
    fetchIncidents(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set up polling every 5 seconds 
  useEffect(() => {
    pollingRef.current = setInterval(() => {
      fetchIncidents(false);
    }, POLL_INTERVAL_MS);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [fetchIncidents]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    const urlQuery = buildUrlQueryString();
    router.replace(urlQuery ? `/incidents?${urlQuery}` : "/incidents", {
      scroll: false,
    });
    fetchIncidents(true);
  };

  const handleReset = () => {
    setSeverity("");
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
    router.replace("/incidents", { scroll: false });
    setTimeout(() => fetchIncidents(true), 0);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (status) params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (newPage > 1) params.set("page", String(newPage));
    const urlQuery = params.toString();
    router.replace(urlQuery ? `/incidents?${urlQuery}` : "/incidents", {
      scroll: false,
    });
    setTimeout(() => fetchIncidents(true), 0);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          Incident Monitoring
        </h1>
        <div className="flex items-center gap-2">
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
      </div>

      {/* Filter Controls  */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">Filters</h2>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleFilter}
            className="space-y-4"
            role="search"
            aria-label="Incident filters"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Severity"
                options={SEVERITY_OPTIONS}
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                aria-label="Filter by severity"
              />
              <Select
                label="Status"
                options={STATUS_OPTIONS}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                aria-label="Filter by status"
              />
              <Input
                label="From"
                type="datetime-local"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Filter from date"
              />
              <Input
                label="To"
                type="datetime-local"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Filter to date"
              />
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? "Filtering..." : "Apply Filters"}
              </Button>
              <Button type="button" variant="secondary" onClick={handleReset}>
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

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

      {/* Incident List (Req 5.1, 5.4) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Incidents
              <span className="ml-2 text-sm font-normal text-gray-500">
                ({totalCount} total)
              </span>
            </h2>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div
              className="flex items-center justify-center py-12"
              role="status"
              aria-label="Loading incidents"
            >
              <p className="text-gray-500">Loading incidents...</p>
            </div>
          ) : incidents.length === 0 ? (
            <div className="text-center py-12" role="status" aria-live="polite">
              <p className="text-lg font-medium text-gray-900">
                No incidents found
              </p>
              <p className="mt-2 text-sm text-gray-600">
                No incidents match the current filters. Try adjusting your
                search criteria.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-3" aria-label="Incidents list" role="list">
                {incidents.map((incident) => (
                  <li
                    key={incident.id}
                    className="rounded-lg border border-gray-200 bg-white p-4 hover:border-blue-300 hover:shadow-sm transition-all"
                  >
                    <Link
                      href={`/incidents/${incident.id}`}
                      className="block focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded-md"
                      aria-label={`View incident: ${incident.title}`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge
                              variant={
                                statusVariantMap[incident.status] || "default"
                              }
                            >
                              {incident.status.toUpperCase()}
                            </Badge>
                            <Badge
                              variant={
                                severityVariantMap[incident.severity] ||
                                "default"
                              }
                            >
                              {incident.severity.toUpperCase()}
                            </Badge>
                            <span className="text-xs text-gray-500">
                              Duration:{" "}
                              {incident.resolvedAt
                                ? formatDuration(
                                    incident.startedAt,
                                    incident.resolvedAt,
                                  )
                                : formatDuration(incident.startedAt) +
                                  " (ongoing)"}
                            </span>
                          </div>
                          <h3 className="mt-2 text-sm font-semibold text-gray-900 truncate">
                            {incident.title}
                          </h3>
                          <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                            <span>
                              Started:{" "}
                              {new Date(incident.startedAt).toLocaleString()}
                            </span>
                            {incident.resolvedAt && (
                              <span>
                                Resolved:{" "}
                                {new Date(incident.resolvedAt).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-sm font-medium text-gray-900">
                            {incident.affectedTransactionCount}
                          </div>
                          <div className="text-xs text-gray-500">
                            affected txns
                          </div>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex justify-center pt-4">
                  <Pagination
                    currentPage={page}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                  />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
