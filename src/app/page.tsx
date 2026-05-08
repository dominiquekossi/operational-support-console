"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface DashboardSummary {
  activeAlerts: number;
  openIncidents: number;
  failedTransactionsLastHour: number;
  pendingRoleChangeRequests: number;
}

async function fetchDashboardData(): Promise<DashboardSummary> {
  const [alertsRes, incidentsRes, transactionsRes] = await Promise.allSettled([
    fetch("/api/alerts"),
    fetch("/api/incidents?status=active&pageSize=100"),
    fetch("/api/transactions?status=failed&pageSize=100"),
  ]);

  let activeAlerts = 0;
  if (alertsRes.status === "fulfilled" && alertsRes.value.ok) {
    const alertsData = await alertsRes.value.json();
    activeAlerts = alertsData.data?.length ?? 0;
  }

  let openIncidents = 0;
  if (incidentsRes.status === "fulfilled" && incidentsRes.value.ok) {
    const incidentsData = await incidentsRes.value.json();
    const incidents = incidentsData.data ?? [];
    openIncidents = incidents.filter(
      (i: { status: string }) =>
        i.status === "active" || i.status === "investigating",
    ).length;
  }

  let failedTransactionsLastHour = 0;
  if (transactionsRes.status === "fulfilled" && transactionsRes.value.ok) {
    const txData = await transactionsRes.value.json();
    const transactions = txData.data ?? [];
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    failedTransactionsLastHour = transactions.filter(
      (t: { createdAt: string; status: string }) =>
        t.status === "failed" && new Date(t.createdAt) >= oneHourAgo,
    ).length;
  }

  // Pending role change requests — currently no dedicated endpoint,
  // so we default to 0. This can be wired up when a role-change-request
  // queue is implemented.
  const pendingRoleChangeRequests = 0;

  return {
    activeAlerts,
    openIncidents,
    failedTransactionsLastHour,
    pendingRoleChangeRequests,
  };
}

interface SummaryCardProps {
  title: string;
  count: number;
  variant: "danger" | "warning" | "info" | "default";
  icon: string;
}

function SummaryCard({ title, count, variant, icon }: SummaryCardProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <h2 className="text-sm font-medium text-gray-600">{title}</h2>
        <span className="text-2xl" role="img" aria-hidden="true">
          {icon}
        </span>
      </CardHeader>
      <CardContent className="pt-0">
        <p className="text-3xl font-bold text-gray-900">{count}</p>
        <Badge variant={variant} className="mt-2">
          {variant === "danger"
            ? "Needs attention"
            : variant === "warning"
              ? "Monitor"
              : "Normal"}
        </Badge>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const [summary, setSummary] = useState<DashboardSummary>({
    activeAlerts: 0,
    openIncidents: 0,
    failedTransactionsLastHour: 0,
    pendingRoleChangeRequests: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardData()
      .then(setSummary)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Failed to load dashboard data",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-600">
          Operations overview and system health summary.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          aria-busy="true"
          aria-label="Loading dashboard summary"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardHeader>
                <div className="h-4 w-24 rounded bg-gray-200" />
              </CardHeader>
              <CardContent>
                <div className="h-8 w-16 rounded bg-gray-200" />
                <div className="mt-2 h-5 w-20 rounded bg-gray-200" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          role="region"
          aria-label="Dashboard summary cards"
        >
          <SummaryCard
            title="Active Alerts"
            count={summary.activeAlerts}
            variant={summary.activeAlerts > 0 ? "danger" : "default"}
            icon="alert"
          />
          <SummaryCard
            title="Open Incidents"
            count={summary.openIncidents}
            variant={summary.openIncidents > 0 ? "warning" : "default"}
            icon="incident"
          />
          <SummaryCard
            title="Failed Transactions (1h)"
            count={summary.failedTransactionsLastHour}
            variant={
              summary.failedTransactionsLastHour > 0 ? "danger" : "default"
            }
            icon="transaction"
          />
          <SummaryCard
            title="Pending Role Changes"
            count={summary.pendingRoleChangeRequests}
            variant={summary.pendingRoleChangeRequests > 0 ? "info" : "default"}
            icon="user"
          />
        </div>
      )}
    </div>
  );
}
