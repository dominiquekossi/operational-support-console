"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Input,
  Select,
  Badge,
  Card,
  CardHeader,
  CardContent,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  Pagination,
} from "@/components/ui";
import type { Transaction } from "@/lib/types/models";
import type { PaginationMetadata } from "@/lib/types/api";

type SortField = "date" | "amount" | "status";
type SortDirection = "asc" | "desc";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

const PAGE_SIZE_OPTIONS = [
  { value: "25", label: "25 per page" },
  { value: "50", label: "50 per page" },
  { value: "100", label: "100 per page" },
];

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

export default function TransactionsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Filter state from URL params
  const [searchId, setSearchId] = useState(searchParams.get("id") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [dateFrom, setDateFrom] = useState(searchParams.get("dateFrom") || "");
  const [dateTo, setDateTo] = useState(searchParams.get("dateTo") || "");
  const [amountMin, setAmountMin] = useState(
    searchParams.get("amountMin") || "",
  );
  const [amountMax, setAmountMax] = useState(
    searchParams.get("amountMax") || "",
  );
  const [sortBy, setSortBy] = useState<SortField>(
    (searchParams.get("sortBy") as SortField) || "date",
  );
  const [sortDirection, setSortDirection] = useState<SortDirection>(
    (searchParams.get("sortDirection") as SortDirection) || "desc",
  );
  const [page, setPage] = useState(Number(searchParams.get("page")) || 1);
  const [pageSize, setPageSize] = useState(
    searchParams.get("pageSize") || "25",
  );

  // Data state
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pagination, setPagination] = useState<PaginationMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const buildQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (searchId) params.set("id", searchId);
    if (status) params.set("status", status);
    if (dateFrom) params.set("dateFrom", dateFrom);
    if (dateTo) params.set("dateTo", dateTo);
    if (amountMin) params.set("amountMin", amountMin);
    if (amountMax) params.set("amountMax", amountMax);
    if (sortBy) params.set("sortBy", sortBy);
    if (sortDirection) params.set("sortDirection", sortDirection);
    params.set("page", String(page));
    params.set("pageSize", pageSize);
    return params.toString();
  }, [
    searchId,
    status,
    dateFrom,
    dateTo,
    amountMin,
    amountMax,
    sortBy,
    sortDirection,
    page,
    pageSize,
  ]);

  const fetchTransactions = useCallback(async () => {
    setLoading(true);
    setHasSearched(true);
    try {
      const queryString = buildQueryString();
      // Update URL with current filter state
      router.replace(`/transactions?${queryString}`, { scroll: false });

      const response = await fetch(`/api/transactions?${queryString}`);
      const result = await response.json();

      if (result.data) {
        setTransactions(result.data);
        setPagination(result.metadata?.pagination || null);
      } else {
        setTransactions([]);
        setPagination(null);
      }
    } catch {
      setTransactions([]);
      setPagination(null);
    } finally {
      setLoading(false);
    }
  }, [buildQueryString, router]);

  // Fetch on mount if URL has params
  useEffect(() => {
    if (searchParams.toString()) {
      fetchTransactions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchTransactions();
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortDirection("desc");
    }
  };

  // Re-fetch when sort or page changes (only if already searched)
  useEffect(() => {
    if (hasSearched) {
      fetchTransactions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, sortDirection, page, pageSize]);

  const handleReset = () => {
    setSearchId("");
    setStatus("");
    setDateFrom("");
    setDateTo("");
    setAmountMin("");
    setAmountMax("");
    setSortBy("date");
    setSortDirection("desc");
    setPage(1);
    setPageSize("25");
    setTransactions([]);
    setPagination(null);
    setHasSearched(false);
    router.replace("/transactions", { scroll: false });
  };

  const getSortIndicator = (field: SortField) => {
    if (sortBy !== field) return null;
    return sortDirection === "asc" ? " ↑" : " ↓";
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
        <h1 className="text-2xl font-bold text-gray-900">Transaction Search</h1>
      </div>

      {/* Search and Filter Form */}
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold text-gray-900">
            Search & Filters
          </h2>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSearch}
            className="space-y-4"
            role="search"
            aria-label="Transaction search"
          >
            {/* Transaction ID Search */}
            <div>
              <Input
                label="Transaction ID"
                placeholder="Enter transaction ID to search..."
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                aria-label="Search by transaction ID"
              />
            </div>

            {/* Filter Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Select
                label="Status"
                options={STATUS_OPTIONS}
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                aria-label="Filter by status"
              />
              <Input
                label="Date From"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Filter from date"
              />
              <Input
                label="Date To"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Filter to date"
              />
              <Select
                label="Page Size"
                options={PAGE_SIZE_OPTIONS}
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value)}
                aria-label="Results per page"
              />
            </div>

            {/* Amount Range */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Min Amount"
                type="number"
                placeholder="0.00"
                value={amountMin}
                onChange={(e) => setAmountMin(e.target.value)}
                aria-label="Minimum amount filter"
              />
              <Input
                label="Max Amount"
                type="number"
                placeholder="10000.00"
                value={amountMax}
                onChange={(e) => setAmountMax(e.target.value)}
                aria-label="Maximum amount filter"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <Button type="submit" disabled={loading}>
                {loading ? "Searching..." : "Search"}
              </Button>
              <Button type="button" variant="secondary" onClick={handleReset}>
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Results */}
      {hasSearched && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">
                Results
                {pagination && (
                  <span className="ml-2 text-sm font-normal text-gray-500">
                    ({pagination.totalCount} total)
                  </span>
                )}
              </h2>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div
                className="flex items-center justify-center py-12"
                role="status"
                aria-label="Loading results"
              >
                <p className="text-gray-500">Loading transactions...</p>
              </div>
            ) : transactions.length === 0 ? (
              <div
                className="text-center py-12"
                role="status"
                aria-live="polite"
              >
                <p className="text-lg font-medium text-gray-900">
                  No results found
                </p>
                <p className="mt-2 text-sm text-gray-600">
                  No transactions match your search criteria. Try the following:
                </p>
                <ul className="mt-3 text-sm text-gray-600 space-y-1">
                  <li>• Check the transaction ID for typos</li>
                  <li>• Broaden your date range</li>
                  <li>• Remove or adjust amount filters</li>
                  <li>• Try a different status filter</li>
                </ul>
              </div>
            ) : (
              <>
                <Table caption="Transaction search results">
                  <TableHeader>
                    <TableRow>
                      <TableHead>ID</TableHead>
                      <TableHead>
                        <button
                          type="button"
                          onClick={() => handleSort("amount")}
                          className="font-semibold uppercase text-xs tracking-wider hover:text-blue-700 focus:outline-none focus:underline"
                          aria-label={`Sort by amount ${sortBy === "amount" ? (sortDirection === "asc" ? "descending" : "ascending") : "descending"}`}
                        >
                          Amount{getSortIndicator("amount")}
                        </button>
                      </TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead>
                        <button
                          type="button"
                          onClick={() => handleSort("status")}
                          className="font-semibold uppercase text-xs tracking-wider hover:text-blue-700 focus:outline-none focus:underline"
                          aria-label={`Sort by status ${sortBy === "status" ? (sortDirection === "asc" ? "descending" : "ascending") : "descending"}`}
                        >
                          Status{getSortIndicator("status")}
                        </button>
                      </TableHead>
                      <TableHead>
                        <button
                          type="button"
                          onClick={() => handleSort("date")}
                          className="font-semibold uppercase text-xs tracking-wider hover:text-blue-700 focus:outline-none focus:underline"
                          aria-label={`Sort by date ${sortBy === "date" ? (sortDirection === "asc" ? "descending" : "ascending") : "descending"}`}
                        >
                          Date{getSortIndicator("date")}
                        </button>
                      </TableHead>
                      <TableHead>Payer</TableHead>
                      <TableHead>Payee</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transactions.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <Link
                            href={`/transactions/${tx.id}`}
                            className="text-blue-700 hover:underline font-mono text-xs"
                          >
                            {tx.id.slice(0, 8)}...
                          </Link>
                        </TableCell>
                        <TableCell>
                          {formatAmount(tx.amount, tx.currency)}
                        </TableCell>
                        <TableCell>{tx.currency}</TableCell>
                        <TableCell>
                          <Badge
                            variant={statusVariantMap[tx.status] || "default"}
                          >
                            {tx.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatDate(tx.createdAt)}</TableCell>
                        <TableCell className="font-mono text-xs">
                          {tx.payerId?.slice(0, 8)}...
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {tx.payeeId?.slice(0, 8)}...
                        </TableCell>
                        <TableCell>
                          <Link href={`/transactions/${tx.id}`}>
                            <Button variant="ghost" size="sm">
                              View
                            </Button>
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Pagination */}
                {pagination && pagination.totalPages > 1 && (
                  <div className="mt-4 flex justify-center">
                    <Pagination
                      currentPage={pagination.page}
                      totalPages={pagination.totalPages}
                      onPageChange={(newPage) => setPage(newPage)}
                    />
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
