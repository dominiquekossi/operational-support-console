"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Select,
  Input,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Pagination,
  Modal,
} from "@/components/ui";
import type { Event } from "@/lib/types/models";

const ACTION_TYPE_OPTIONS = [
  { value: "", label: "All Action Types" },
  { value: "transaction_created", label: "Transaction Created" },
  { value: "transaction_updated", label: "Transaction Updated" },
  { value: "role_changed", label: "Role Changed" },
  { value: "alert_triggered", label: "Alert Triggered" },
  { value: "alert_acknowledged", label: "Alert Acknowledged" },
  { value: "incident_created", label: "Incident Created" },
  { value: "incident_updated", label: "Incident Updated" },
];

const PAGE_SIZE_OPTIONS = [
  { value: "25", label: "25 per page" },
  { value: "50", label: "50 per page" },
  { value: "100", label: "100 per page" },
];

const actionTypeBadgeVariant: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  transaction_created: "success",
  transaction_updated: "info",
  role_changed: "warning",
  alert_triggered: "danger",
  alert_acknowledged: "success",
  incident_created: "danger",
  incident_updated: "warning",
};

/**
 * Formats an action type enum value into a human-readable label.
 */
function formatActionType(actionType: string): string {
  return actionType
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function EventsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filter state from URL params
  const [actor, setActor] = useState(searchParams.get("actor") || "");
  const [actionType, setActionType] = useState(
    searchParams.get("actionType") || "",
  );
  const [resource, setResource] = useState(searchParams.get("resource") || "");
  const [pageSize, setPageSize] = useState(
    searchParams.get("pageSize") || "25",
  );
  const [page, setPage] = useState(
    parseInt(searchParams.get("page") || "1", 10),
  );

  // Data state
  const [events, setEvents] = useState<Event[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Detail view state
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const buildApiQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (actor) params.set("actor", actor);
    if (actionType) params.set("actionType", actionType);
    if (resource) params.set("resourceId", resource);
    params.set("page", String(page));
    params.set("pageSize", pageSize);
    return params.toString();
  }, [actor, actionType, resource, page, pageSize]);

  const buildUrlQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (actor) params.set("actor", actor);
    if (actionType) params.set("actionType", actionType);
    if (resource) params.set("resource", resource);
    if (pageSize !== "25") params.set("pageSize", pageSize);
    if (page > 1) params.set("page", String(page));
    return params.toString();
  }, [actor, actionType, resource, pageSize, page]);

  const fetchEvents = useCallback(
    async (showLoading = true) => {
      if (showLoading) setLoading(true);
      setError(null);
      try {
        const queryString = buildApiQueryString();
        const url = `/api/events?${queryString}`;
        const response = await fetch(url);
        const result = await response.json();

        if (result.data) {
          setEvents(result.data);
          if (result.metadata?.pagination) {
            setTotalPages(result.metadata.pagination.totalPages);
            setTotalCount(result.metadata.pagination.totalCount);
          }
        } else {
          setEvents([]);
          if (result.error) {
            setError(result.error.message || "Failed to fetch events");
          }
        }
      } catch {
        setError("Failed to fetch events. Please try again.");
        setEvents([]);
      } finally {
        if (showLoading) setLoading(false);
      }
    },
    [buildApiQueryString],
  );

  // Initial fetch and refetch on filter/page changes
  useEffect(() => {
    fetchEvents(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize]);

  const handleFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    const urlQuery = buildUrlQueryString();
    router.replace(urlQuery ? `/events?${urlQuery}` : "/events", {
      scroll: false,
    });
    fetchEvents(true);
  };

  const handleReset = () => {
    setActor("");
    setActionType("");
    setResource("");
    setPageSize("25");
    setPage(1);
    router.replace("/events", { scroll: false });
    setTimeout(() => fetchEvents(true), 0);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    const params = new URLSearchParams();
    if (actor) params.set("actor", actor);
    if (actionType) params.set("actionType", actionType);
    if (resource) params.set("resource", resource);
    if (pageSize !== "25") params.set("pageSize", pageSize);
    if (newPage > 1) params.set("page", String(newPage));
    const urlQuery = params.toString();
    router.replace(urlQuery ? `/events?${urlQuery}` : "/events", {
      scroll: false,
    });
  };

  const handlePageSizeChange = (newPageSize: string) => {
    setPageSize(newPageSize);
    setPage(1);
    const params = new URLSearchParams();
    if (actor) params.set("actor", actor);
    if (actionType) params.set("actionType", actionType);
    if (resource) params.set("resource", resource);
    if (newPageSize !== "25") params.set("pageSize", newPageSize);
    const urlQuery = params.toString();
    router.replace(urlQuery ? `/events?${urlQuery}` : "/events", {
      scroll: false,
    });
  };

  const handleViewDetail = (event: Event) => {
    setSelectedEvent(event);
    setDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setDetailOpen(false);
    setSelectedEvent(null);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Event Timeline</h1>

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
            aria-label="Event filters"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Input
                label="Actor"
                type="text"
                value={actor}
                onChange={(e) => setActor(e.target.value)}
                placeholder="Filter by actor ID"
                aria-label="Filter by actor"
              />
              <Select
                label="Action Type"
                options={ACTION_TYPE_OPTIONS}
                value={actionType}
                onChange={(e) => setActionType(e.target.value)}
                aria-label="Filter by action type"
              />
              <Input
                label="Resource"
                type="text"
                value={resource}
                onChange={(e) => setResource(e.target.value)}
                placeholder="Filter by resource ID"
                aria-label="Filter by resource"
              />
              <Select
                label="Page Size"
                options={PAGE_SIZE_OPTIONS}
                value={pageSize}
                onChange={(e) => handlePageSizeChange(e.target.value)}
                aria-label="Events per page"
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

      {/* Event List (Req 6.1, 6.3) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">
              Events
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
              aria-label="Loading events"
            >
              <p className="text-gray-500">Loading events...</p>
            </div>
          ) : events.length === 0 ? (
            <div className="text-center py-12" role="status" aria-live="polite">
              <p className="text-lg font-medium text-gray-900">
                No events found
              </p>
              <p className="mt-2 text-sm text-gray-600">
                No events match the current filters. Try adjusting your search
                criteria.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <ul className="space-y-3" aria-label="Events list" role="list">
                {events.map((event) => (
                  <li
                    key={event.id}
                    className="rounded-lg border border-gray-200 bg-white p-4 hover:border-blue-300 hover:shadow-sm transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => handleViewDetail(event)}
                      className="w-full text-left focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded-md"
                      aria-label={`View details for ${formatActionType(event.actionType)} event by ${event.actorId}`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge
                              variant={
                                actionTypeBadgeVariant[event.actionType] ||
                                "default"
                              }
                            >
                              {formatActionType(event.actionType)}
                            </Badge>
                            <span className="text-xs text-gray-500">
                              #{event.sequenceNumber}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center gap-4 text-sm text-gray-700">
                            <span>
                              <span className="font-medium">Actor:</span>{" "}
                              {event.actorId}
                            </span>
                            <span>
                              <span className="font-medium">Resource:</span>{" "}
                              {event.resourceType}/{event.resourceId}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-gray-500">
                            {new Date(event.timestamp).toLocaleString()}
                          </div>
                        </div>
                        <div className="shrink-0">
                          <span className="text-xs text-blue-600 font-medium">
                            View Details â†’
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>

              {/* Pagination  */}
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

      {/* Event Detail Modal  */}
      <Modal
        isOpen={detailOpen}
        onClose={handleCloseDetail}
        title="Event Details"
        className="max-w-2xl"
      >
        {selectedEvent && (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="font-medium text-gray-500">Event ID</dt>
                <dd className="mt-0.5 text-gray-900">{selectedEvent.id}</dd>
              </div>
              <div>
                <dt className="font-medium text-gray-500">Sequence Number</dt>
                <dd className="mt-0.5 text-gray-900">
                  {selectedEvent.sequenceNumber}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-gray-500">Timestamp</dt>
                <dd className="mt-0.5 text-gray-900">
                  {new Date(selectedEvent.timestamp).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-gray-500">Actor</dt>
                <dd className="mt-0.5 text-gray-900">
                  {selectedEvent.actorId}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-gray-500">Action Type</dt>
                <dd className="mt-0.5">
                  <Badge
                    variant={
                      actionTypeBadgeVariant[selectedEvent.actionType] ||
                      "default"
                    }
                  >
                    {formatActionType(selectedEvent.actionType)}
                  </Badge>
                </dd>
              </div>
              <div>
                <dt className="font-medium text-gray-500">Resource</dt>
                <dd className="mt-0.5 text-gray-900">
                  {selectedEvent.resourceType}/{selectedEvent.resourceId}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="font-medium text-gray-500">Idempotency Key</dt>
                <dd className="mt-0.5 text-gray-900 font-mono text-xs">
                  {selectedEvent.idempotencyKey}
                </dd>
              </div>
            </dl>

            {/* Payload */}
            <div>
              <h3 className="text-sm font-medium text-gray-500 mb-1">
                Payload
              </h3>
              <pre className="rounded-md bg-gray-50 border border-gray-200 p-3 text-xs text-gray-800 overflow-x-auto max-h-48">
                {JSON.stringify(selectedEvent.payload, null, 2)}
              </pre>
            </div>

            {/* Before State */}
            {selectedEvent.beforeState && (
              <div>
                <h3 className="text-sm font-medium text-gray-500 mb-1">
                  Before State
                </h3>
                <pre className="rounded-md bg-gray-50 border border-gray-200 p-3 text-xs text-gray-800 overflow-x-auto max-h-48">
                  {JSON.stringify(selectedEvent.beforeState, null, 2)}
                </pre>
              </div>
            )}

            {/* After State */}
            {selectedEvent.afterState && (
              <div>
                <h3 className="text-sm font-medium text-gray-500 mb-1">
                  After State
                </h3>
                <pre className="rounded-md bg-gray-50 border border-gray-200 p-3 text-xs text-gray-800 overflow-x-auto max-h-48">
                  {JSON.stringify(selectedEvent.afterState, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
