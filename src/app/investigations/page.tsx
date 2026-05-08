"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Input,
  Badge,
  Card,
  CardHeader,
  CardContent,
} from "@/components/ui";
import type {
  Transaction,
  TransactionStep,
  FailureAnalysis,
} from "@/lib/types/models";
import type { Incident } from "@/lib/types/models";

const statusVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  pending: "warning",
  processing: "info",
  completed: "success",
  failed: "danger",
  refunded: "default",
};

const stepStatusVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  success: "success",
  failed: "danger",
  skipped: "default",
};

const failureTypeLabels: Record<string, string> = {
  network: "Network Error",
  validation: "Validation Error",
  provider: "Provider Error",
  insufficient_funds: "Insufficient Funds",
  fraud: "Fraud Detection",
};

const failureTypeVariantMap: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info"
> = {
  network: "warning",
  validation: "info",
  provider: "danger",
  insufficient_funds: "warning",
  fraud: "danger",
};

interface LifecycleData {
  transaction: Transaction;
  steps: TransactionStep[];
}

export default function InvestigationsPage() {
  const searchParams = useSearchParams();
  const initialTransactionId = searchParams.get("transactionId") || "";

  const [transactionId, setTransactionId] = useState(initialTransactionId);
  const [lifecycle, setLifecycle] = useState<LifecycleData | null>(null);
  const [analysis, setAnalysis] = useState<FailureAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const fetchInvestigation = useCallback(async (txId: string) => {
    if (!txId.trim()) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      // Fetch lifecycle and analysis in parallel
      const [lifecycleRes, analysisRes] = await Promise.all([
        fetch(`/api/transactions/${txId}/lifecycle`),
        fetch(`/api/transactions/${txId}/analysis`),
      ]);

      const lifecycleResult = await lifecycleRes.json();
      const analysisResult = await analysisRes.json();

      if (lifecycleResult.error && analysisResult.error) {
        setError(lifecycleResult.error.message || "Transaction not found");
        setLifecycle(null);
        setAnalysis(null);
        return;
      }

      if (lifecycleResult.data) {
        setLifecycle(lifecycleResult.data);
      }

      if (analysisResult.data) {
        setAnalysis(analysisResult.data);
      }
    } catch {
      setError("Failed to load investigation data");
      setLifecycle(null);
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-fetch if transactionId is provided via URL
  useEffect(() => {
    if (initialTransactionId) {
      fetchInvestigation(initialTransactionId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchInvestigation(transactionId);
  };

  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleString();
  };

  const formatAmount = (amount: number, currency: string) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(amount);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">
          Payment Investigation
        </h1>
      </div>

      {/* Search Form */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            Investigate Transaction
          </h2>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSearch}
            className="flex gap-4 items-end"
            role="search"
            aria-label="Transaction investigation search"
          >
            <div className="flex-1">
              <Input
                label="Transaction ID"
                placeholder="Enter transaction ID to investigate..."
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
                aria-label="Transaction ID for investigation"
              />
            </div>
            <Button type="submit" disabled={loading || !transactionId.trim()}>
              {loading ? "Loading..." : "Investigate"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Error State */}
      {error && (
        <Card>
          <CardContent>
            <div className="text-center py-12" role="alert">
              <p className="text-lg font-medium text-gray-900">
                No results found
              </p>
              <p className="mt-2 text-sm text-gray-600">{error}</p>
              <ul className="mt-3 text-sm text-gray-600 space-y-1">
                <li>• Verify the transaction ID is correct</li>
                <li>
                  • Try searching in the{" "}
                  <Link
                    href="/transactions"
                    className="text-blue-700 hover:underline"
                  >
                    Transaction Search
                  </Link>{" "}
                  page first
                </li>
                <li>• Check if the transaction exists in the system</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      )}

      {/* No Search Yet */}
      {!hasSearched && !loading && (
        <Card>
          <CardContent>
            <div className="text-center py-12 text-gray-500">
              <p className="text-sm">
                Enter a transaction ID above to begin investigation.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Loading */}
      {loading && (
        <div
          className="flex items-center justify-center py-12"
          role="status"
          aria-label="Loading investigation data"
        >
          <p className="text-gray-500">Loading investigation data...</p>
        </div>
      )}

      {/* Lifecycle View */}
      {lifecycle && !loading && (
        <>
          {/* Transaction Summary */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">
                  Transaction Overview
                </h2>
                <Badge
                  variant={
                    statusVariantMap[lifecycle.transaction.status] || "default"
                  }
                >
                  {lifecycle.transaction.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <dt className="text-sm font-medium text-gray-500">
                    Transaction ID
                  </dt>
                  <dd className="mt-1 text-sm text-gray-900 font-mono">
                    <Link
                      href={`/transactions/${lifecycle.transaction.id}`}
                      className="text-blue-700 hover:underline"
                    >
                      {lifecycle.transaction.id}
                    </Link>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">Amount</dt>
                  <dd className="mt-1 text-sm text-gray-900 font-semibold">
                    {formatAmount(
                      lifecycle.transaction.amount,
                      lifecycle.transaction.currency,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">Status</dt>
                  <dd className="mt-1">
                    <Badge
                      variant={
                        statusVariantMap[lifecycle.transaction.status] ||
                        "default"
                      }
                    >
                      {lifecycle.transaction.status}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-medium text-gray-500">
                    Timestamp
                  </dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {formatDate(lifecycle.transaction.createdAt)}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Payment Lifecycle Steps */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-gray-900">
                Payment Lifecycle
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Processing steps and their outcomes
              </p>
            </CardHeader>
            <CardContent>
              {lifecycle.steps.length === 0 ? (
                <p className="text-sm text-gray-500 py-4">
                  No processing steps recorded.
                </p>
              ) : (
                <div className="relative">
                  {/* Timeline line */}
                  <div
                    className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"
                    aria-hidden="true"
                  />

                  <ol
                    className="space-y-6"
                    aria-label="Payment processing steps"
                  >
                    {lifecycle.steps.map((step, index) => (
                      <li key={step.id} className="relative pl-10">
                        {/* Timeline dot */}
                        <div
                          className={`absolute left-2.5 w-3 h-3 rounded-full border-2 ${
                            step.status === "success"
                              ? "bg-green-500 border-green-500"
                              : step.status === "failed"
                                ? "bg-red-500 border-red-500"
                                : "bg-gray-300 border-gray-300"
                          }`}
                          aria-hidden="true"
                        />

                        <div className="p-4 rounded-lg border border-gray-200 bg-white">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-gray-400 font-mono">
                                Step {index + 1}
                              </span>
                              <p className="text-sm font-medium text-gray-900">
                                {step.stepName}
                              </p>
                            </div>
                            <Badge
                              variant={
                                stepStatusVariantMap[step.status] || "default"
                              }
                            >
                              {step.status}
                            </Badge>
                          </div>

                          <div className="mt-2 text-xs text-gray-500">
                            <span>Started: {formatDate(step.startedAt)}</span>
                            {step.completedAt && (
                              <span className="ml-4">
                                Completed: {formatDate(step.completedAt)}
                              </span>
                            )}
                          </div>

                          {/* Error details for failed steps */}
                          {step.status === "failed" &&
                            (step.errorCode || step.errorMessage) && (
                              <div
                                className="mt-3 p-3 bg-red-50 rounded border border-red-200"
                                role="alert"
                              >
                                {step.errorCode && (
                                  <p className="text-xs font-semibold text-red-800">
                                    Error Code: {step.errorCode}
                                  </p>
                                )}
                                {step.errorMessage && (
                                  <p className="text-xs text-red-700 mt-1">
                                    {step.errorMessage}
                                  </p>
                                )}
                              </div>
                            )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Failure Analysis */}
      {analysis && !loading && (
        <>
          {/* Failure Summary */}
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold text-gray-900">
                Failure Analysis
              </h2>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {/* Failure Type */}
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-gray-500">
                    Failure Type:
                  </span>
                  <Badge
                    variant={
                      failureTypeVariantMap[analysis.failureType] || "default"
                    }
                  >
                    {failureTypeLabels[analysis.failureType] ||
                      analysis.failureType}
                  </Badge>
                </div>

                {/* Summary */}
                <div>
                  <p className="text-sm font-medium text-gray-500">Summary</p>
                  <p className="mt-1 text-sm text-gray-900">
                    {analysis.summary}
                  </p>
                </div>

                {/* Failed Steps */}
                {analysis.failedSteps.length > 0 && (
                  <div>
                    <p className="text-sm font-medium text-gray-500 mb-2">
                      Failed Steps
                    </p>
                    <div className="space-y-2">
                      {analysis.failedSteps.map((step) => (
                        <div
                          key={step.id}
                          className="p-3 bg-red-50 rounded border border-red-200"
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-red-900">
                              {step.stepName}
                            </p>
                            <span className="text-xs text-red-700">
                              {formatDate(step.startedAt)}
                            </span>
                          </div>
                          {step.errorCode && (
                            <p className="text-xs text-red-800 mt-1">
                              Code: {step.errorCode}
                            </p>
                          )}
                          {step.errorMessage && (
                            <p className="text-xs text-red-700 mt-1">
                              {step.errorMessage}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Related Incident */}
          {analysis.relatedIncident && (
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold text-gray-900">
                  Related Incident
                </h2>
              </CardHeader>
              <CardContent>
                <RelatedIncidentCard incident={analysis.relatedIncident} />
              </CardContent>
            </Card>
          )}

          {/* Related Transactions */}
          {analysis.relatedTransactions &&
            analysis.relatedTransactions.length > 0 && (
              <Card>
                <CardHeader>
                  <h2 className="text-lg font-semibold text-gray-900">
                    Related Transactions
                    <span className="ml-2 text-sm font-normal text-gray-500">
                      (same user, last 24 hours)
                    </span>
                  </h2>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {analysis.relatedTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between p-3 rounded border border-gray-200"
                      >
                        <div className="flex items-center gap-3">
                          <Link
                            href={`/transactions/${tx.id}`}
                            className="text-blue-700 hover:underline font-mono text-xs"
                          >
                            {tx.id.slice(0, 8)}...
                          </Link>
                          <Badge
                            variant={statusVariantMap[tx.status] || "default"}
                          >
                            {tx.status}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          <span>{formatAmount(tx.amount, tx.currency)}</span>
                          <span>{formatDate(tx.createdAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
        </>
      )}
    </div>
  );
}

function RelatedIncidentCard({ incident }: { incident: Incident }) {
  const severityVariantMap: Record<
    string,
    "default" | "success" | "warning" | "danger" | "info"
  > = {
    critical: "danger",
    warning: "warning",
    info: "info",
  };

  const statusVariant: Record<
    string,
    "default" | "success" | "warning" | "danger" | "info"
  > = {
    active: "danger",
    investigating: "warning",
    resolved: "success",
  };

  return (
    <div className="p-4 rounded-lg border border-yellow-200 bg-yellow-50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant={severityVariantMap[incident.severity] || "default"}>
            {incident.severity}
          </Badge>
          <Badge variant={statusVariant[incident.status] || "default"}>
            {incident.status}
          </Badge>
        </div>
        <Link href={`/incidents/${incident.id}`}>
          <Button variant="ghost" size="sm">
            View Incident →
          </Button>
        </Link>
      </div>
      <p className="mt-2 text-sm font-medium text-gray-900">{incident.title}</p>
      <div className="mt-2 flex items-center gap-4 text-xs text-gray-600">
        <span>Started: {new Date(incident.startedAt).toLocaleString()}</span>
        <span>Affected Transactions: {incident.affectedTransactionCount}</span>
      </div>
    </div>
  );
}
