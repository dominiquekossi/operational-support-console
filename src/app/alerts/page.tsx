"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Select,
  Input,
  Badge,
  Card,
  CardHeader,
  CardContent,
} from "@/components/ui";
import type { Alert } from "@/lib/types/models";

const SEVERITY_OPTIONS = [
  { value: "", label: "All Severities" },
  { value: "critical", label: "Critical" },
  { value: "warning", label: "Warning" },
  { value: "info", label: "Info" },
];

const severityVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  critical: "danger",
  warning: "warning",
  info: "info",
};

const POLL_INTERVAL_MS = 5000;

export default function AlertsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filter state from URL params
  const [severity, setSeverity] = useState(searchParams.get("severity") || "");
  const [sourceSystem, setSourceSystem] = useState(
    searchParams.get("sourceSystem") || "",
  );
  const [timeFrom, setTimeFrom] = useState(searchParams.get("timeFrom") || "");
  const [timeTo, setTimeTo] = useState(searchParams.get("timeTo") || "");

  // Data state
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [acknowledging, setAcknowledging] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Polling ref
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const buildApiQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (sourceSystem) params.set("sourceSystem", sourceSystem);
    if (timeFrom) params.set("timeFrom", new Date(timeFrom).toISOString());
    if (timeTo) params.set("timeTo", new Date(timeTo).toISOString());
    return params.toString();
  }, [severity, sourceSystem, timeFrom, timeTo]);

  const buildUrlQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (severity) params.set("severity", severity);
    if (sourceSystem) params.set("sourceSystem", sourceSystem);
    if (timeFrom) params.set("timeFrom", timeFrom);
    if (timeTo) params.set("timeTo", timeTo);
    return params.toString();
  }, [severity, sourceSystem, timeFrom, timeTo]);

  const fetchAlerts = useCallback(
    async (showLoading = false) => {
      if (showLoading) setLoading(true);
      setError(null);
      try {
        const queryString = buildApiQueryString();
        const url = queryString ? `/api/alerts?${queryString}` : "/api/alerts";
        const response = await fetch(url);
        const result = await response.json();

        if (result.data) {
          setAlerts(result.data);
        } else {
          setAlerts([]);
          if (result.error) {
            setError(result.error.message || "Failed to fetch alerts");
          }
        }
      } catch {
        setError("Failed to fetch alerts. Please try again.");
        setAlerts([]);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [buildApiQueryString],
  );

  // Initial fetch and URL sync
  useEffect(() => {
    fetchAlerts(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Set up polling every 5 seconds 
  useEffect(() => {
    pollingRef.current = setInterval(() => {
      fetchAlerts(false);
    }, POLL_INTERVAL_MS);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [fetchAlerts]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    const urlQuery = buildUrlQueryString();
    router.replace(urlQuery ? `/alerts?${urlQuery}` : "/alerts", {
      scroll: false,
    });
    fetchAlerts(true);
  };

  const handleReset = () => {
    setSeverity("");
    setSourceSystem("");
    setTimeFrom("");
    setTimeTo("");
    router.replace("/alerts", { scroll: false });
    // Fetch with no filters after state update
    setTimeout(() => fetchAlerts(true), 0);
  };

  const handleAcknowledge = async (alertId: string) => {
    setAcknowledging(alertId);
    try {
      const response = await fetch(`/api/alerts/${alertId}/acknowledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actorId: "current-user" }),
      });
      const result = await response.json();
      if (result.data?.success) {
        // Refresh alerts after acknowledgment
        await fetchAlerts(false);
      } else {
        setError(result.error?.message || "Failed to acknowledge alert");
      }
    } catch {
      setError("Failed to acknowledge alert. Please try again.");
    } finally {
      setAcknowledging(null);
    }
  };

  const isEscalated = (alert: Alert): boolean => {
    if (alert.acknowledgedAt) return false;
    const createdAt = new Date(alert.createdAt).getTime();
    const now = Date.now();
    const thirtyMinutes = 30 * 60 * 1000;
    return now - createdAt > thirtyMinutes || alert.isEscalated;
  };

  const formatTimestamp = (date: string | Date) => {
    return new Date(date).toLocaleString();
  };

  const getTimeSince = (date: string | Date) => {
    const ms = Date.now() - new Date(date).getTime();
    const minutes = Math.floor(ms / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h ago`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Alert Dashboard</h1>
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
            aria-label="Alert filters"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Severity"
                options={SEVERITY_OPTIONS}
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                aria-label="Filter by severity"
              />
              <Input
                label="Source System"
                placeholder="e.g. payment-gateway"
                value={sourceSystem}
                onChange={(e) => setSourceSystem(e.target.value)}
                aria-label="Filter by source system"
              />
              <Input
                label="From"
                type="datetime-local"
                value={timeFrom}
                onChange={(e) => setTimeFrom(e.target.value)}
                aria-label="Filter from time"
              />
              <Input
                label="To"
                type="datetime-local"
                value={timeTo}
                onChange={(e) => setTimeTo(e.target.value)}
                aria-label="Filter to time"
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

      {/* Alert List (Req 4.1, 4.3, 4.5) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Active Alerts
              <span className="ml-2 text-sm font-normal text-gray-500">
                ({alerts.length} total)
              </span>
            </h2>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div
              className="flex items-center justify-center py-12"
              role="status"
              aria-label="Loading alerts"
            >
              <p className="text-gray-500">Loading alerts...</p>
            </div>
          ) : alerts.length === 0 ? (
            <div className="text-center py-12" role="status" aria-live="polite">
              <p className="text-lg font-medium text-gray-900">
                No active alerts
              </p>
              <p className="mt-2 text-sm text-gray-600">
                All systems are operating normally. Alerts will appear here when
                triggered.
              </p>
            </div>
          ) : (
            <ul
              className="space-y-4"
              aria-label="Active alerts list"
              role="list"
            >
              {alerts.map((alert) => {
                const escalated = isEscalated(alert);
                return (
                  <li
                    key={alert.id}
                    className={`rounded-lg border p-4 transition-all ${
                      escalated
                        ? "border-red-400 bg-red-50 ring-2 ring-red-300 animate-pulse"
                        : "border-gray-200 bg-white"
                    }`}
                    aria-label={`${alert.severity} alert: ${alert.title}${escalated ? " (escalated)" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant={
                              severityVariantMap[alert.severity] || "default"
                            }
                          >
                            {alert.severity.toUpperCase()}
                          </Badge>
                          {escalated && (
                            <Badge variant="danger">ESCALATED</Badge>
                          )}
                          {alert.acknowledgedAt && (
                            <Badge variant="success">ACKNOWLEDGED</Badge>
                          )}
                          <span className="text-xs text-gray-500">
                            {getTimeSince(alert.createdAt)}
                          </span>
                        </div>
                        <h3 className="mt-2 text-sm font-semibold text-gray-900 truncate">
                          {alert.title}
                        </h3>
                        <p className="mt-1 text-sm text-gray-600 line-clamp-2">
                          {alert.description}
                        </p>
                        <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
                          <span>
                            Source:{" "}
                            <span className="font-medium text-gray-700">
                              {alert.sourceSystem}
                            </span>
                          </span>
                          <span>
                            Created: {formatTimestamp(alert.createdAt)}
                          </span>
                          {alert.acknowledgedAt && (
                            <span>
                              Acknowledged:{" "}
                              {formatTimestamp(alert.acknowledgedAt)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {!alert.acknowledgedAt && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => handleAcknowledge(alert.id)}
                            disabled={acknowledging === alert.id}
                            aria-label={`Acknowledge alert: ${alert.title}`}
                          >
                            {acknowledging === alert.id
                              ? "Acknowledging..."
                              : "Acknowledge"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
