"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Button, Badge, Card, CardHeader, CardContent } from "@/components/ui";
import type { Transaction, TransactionStep } from "@/lib/types/models";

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

export default function TransactionDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [steps, setSteps] = useState<TransactionStep[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTransaction = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/transactions/${id}`);
      const result = await response.json();

      if (result.error) {
        setError(result.error.message || "Transaction not found");
        return;
      }

      setTransaction(result.data);
    } catch {
      setError("Failed to load transaction details");
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchLifecycle = useCallback(async () => {
    try {
      const response = await fetch(`/api/transactions/${id}/lifecycle`);
      const result = await response.json();

      if (result.data?.steps) {
        setSteps(result.data.steps);
      }
    } catch {
      // Lifecycle data is supplementary; don't block the page
    }
  }, [id]);

  useEffect(() => {
    fetchTransaction();
    fetchLifecycle();
  }, [fetchTransaction, fetchLifecycle]);

  const formatDate = (date: string | Date) => {
    return new Date(date).toLocaleString();
  };

  const formatAmount = (amount: number, currency: string) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
    }).format(amount);
  };

  if (loading) {
    return (
      <div
        className="flex items-center justify-center py-12"
        role="status"
        aria-label="Loading transaction"
      >
        <p className="text-gray-500">Loading transaction details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/transactions">
            <Button variant="ghost" size="sm">
              ← Back to Search
            </Button>
          </Link>
        </div>
        <Card>
          <CardContent>
            <div className="text-center py-12" role="alert">
              <p className="text-lg font-medium text-gray-900">
                Transaction Not Found
              </p>
              <p className="mt-2 text-sm text-gray-600">{error}</p>
              <div className="mt-4">
                <Link href="/transactions">
                  <Button variant="secondary">Return to Search</Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!transaction) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/transactions">
            <Button variant="ghost" size="sm">
              ← Back to Search
            </Button>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">
            Transaction Details
          </h1>
        </div>
        {transaction.status === "failed" && (
          <Link href={`/investigations?transactionId=${transaction.id}`}>
            <Button variant="danger" size="sm">
              Investigate Failure
            </Button>
          </Link>
        )}
      </div>

      {/* Transaction Overview */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Overview</h2>
            <Badge variant={statusVariantMap[transaction.status] || "default"}>
              {transaction.status}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <dt className="text-sm font-medium text-gray-500">
                Transaction ID
              </dt>
              <dd className="mt-1 text-sm text-gray-900 font-mono">
                {transaction.id}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Amount</dt>
              <dd className="mt-1 text-sm text-gray-900 font-semibold">
                {formatAmount(transaction.amount, transaction.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Currency</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {transaction.currency}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Status</dt>
              <dd className="mt-1">
                <Badge
                  variant={statusVariantMap[transaction.status] || "default"}
                >
                  {transaction.status}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Timestamp</dt>
              <dd className="mt-1 text-sm text-gray-900">
                {formatDate(transaction.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Payer ID</dt>
              <dd className="mt-1 text-sm text-gray-900 font-mono">
                {transaction.payerId}
              </dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-gray-500">Payee ID</dt>
              <dd className="mt-1 text-sm text-gray-900 font-mono">
                {transaction.payeeId}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Processing Steps */}
      {steps.length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900">
              Processing Steps
            </h2>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {steps.map((step, index) => (
                <div
                  key={step.id}
                  className="flex items-start gap-4 p-4 rounded-lg border border-gray-200"
                >
                  <div className="shrink-0 w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm font-medium text-gray-600">
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-gray-900">
                        {step.stepName}
                      </p>
                      <Badge
                        variant={stepStatusVariantMap[step.status] || "default"}
                      >
                        {step.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-gray-500">
                      Started: {formatDate(step.startedAt)}
                      {step.completedAt &&
                        ` • Completed: ${formatDate(step.completedAt)}`}
                    </p>
                    {step.errorCode && (
                      <div className="mt-2 p-2 bg-red-50 rounded border border-red-200">
                        <p className="text-xs font-medium text-red-800">
                          Error Code: {step.errorCode}
                        </p>
                        {step.errorMessage && (
                          <p className="text-xs text-red-700 mt-1">
                            {step.errorMessage}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Metadata */}
      {transaction.metadata && Object.keys(transaction.metadata).length > 0 && (
        <Card>
          <CardHeader>
            <h2 className="text-lg font-semibold text-gray-900">Metadata</h2>
          </CardHeader>
          <CardContent>
            <pre className="text-sm text-gray-700 bg-gray-50 p-4 rounded-lg overflow-x-auto">
              {JSON.stringify(transaction.metadata, null, 2)}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
