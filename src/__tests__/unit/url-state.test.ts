import { describe, it, expect } from "vitest";
import {
  serializeFilters,
  deserializeFilters,
  buildUrlWithFilters,
  type UrlStateSchema,
  type FilterState,
} from "@/lib/url-state";

describe("url-state utility", () => {
  const alertsSchema: UrlStateSchema = {
    severity: { type: "string" },
    sourceSystem: { type: "string" },
    timeFrom: { type: "date" },
    timeTo: { type: "date" },
  };

  const eventsSchema: UrlStateSchema = {
    actor: { type: "string" },
    actionType: { type: "string" },
    resource: { type: "string" },
    pageSize: { type: "string", defaultValue: "25" },
    page: { type: "number", defaultValue: 1 },
  };

  const transactionsSchema: UrlStateSchema = {
    id: { type: "string" },
    status: { type: "string" },
    dateFrom: { type: "date" },
    dateTo: { type: "date" },
    amountMin: { type: "string" },
    amountMax: { type: "string" },
    sortBy: { type: "string", defaultValue: "date" },
    sortDirection: { type: "string", defaultValue: "desc" },
    page: { type: "number", defaultValue: 1 },
    pageSize: { type: "string", defaultValue: "25" },
  };

  describe("serializeFilters", () => {
    it("omits empty string values", () => {
      const state: FilterState = {
        severity: "",
        sourceSystem: "",
        timeFrom: "",
        timeTo: "",
      };
      const result = serializeFilters(state, alertsSchema);
      expect(result).toBe("");
    });

    it("includes non-empty string values", () => {
      const state: FilterState = {
        severity: "critical",
        sourceSystem: "",
        timeFrom: "",
        timeTo: "",
      };
      const result = serializeFilters(state, alertsSchema);
      expect(result).toBe("severity=critical");
    });

    it("includes multiple non-empty values", () => {
      const state: FilterState = {
        severity: "warning",
        sourceSystem: "payment-gateway",
        timeFrom: "2024-01-15T10:00",
        timeTo: "",
      };
      const result = serializeFilters(state, alertsSchema);
      const params = new URLSearchParams(result);
      expect(params.get("severity")).toBe("warning");
      expect(params.get("sourceSystem")).toBe("payment-gateway");
      expect(params.get("timeFrom")).toBe("2024-01-15T10:00");
      expect(params.has("timeTo")).toBe(false);
    });

    it("omits number values matching their default", () => {
      const state: FilterState = {
        actor: "user-1",
        actionType: "",
        resource: "",
        pageSize: "25",
        page: 1,
      };
      const result = serializeFilters(state, eventsSchema);
      const params = new URLSearchParams(result);
      expect(params.get("actor")).toBe("user-1");
      expect(params.has("pageSize")).toBe(false);
      expect(params.has("page")).toBe(false);
    });

    it("includes number values different from default", () => {
      const state: FilterState = {
        actor: "",
        actionType: "",
        resource: "",
        pageSize: "50",
        page: 3,
      };
      const result = serializeFilters(state, eventsSchema);
      const params = new URLSearchParams(result);
      expect(params.get("pageSize")).toBe("50");
      expect(params.get("page")).toBe("3");
    });

    it("omits string values matching their default", () => {
      const state: FilterState = {
        id: "",
        status: "",
        dateFrom: "",
        dateTo: "",
        amountMin: "",
        amountMax: "",
        sortBy: "date",
        sortDirection: "desc",
        page: 1,
        pageSize: "25",
      };
      const result = serializeFilters(state, transactionsSchema);
      expect(result).toBe("");
    });

    it("includes string values different from default", () => {
      const state: FilterState = {
        id: "",
        status: "failed",
        dateFrom: "",
        dateTo: "",
        amountMin: "",
        amountMax: "",
        sortBy: "amount",
        sortDirection: "asc",
        page: 2,
        pageSize: "50",
      };
      const result = serializeFilters(state, transactionsSchema);
      const params = new URLSearchParams(result);
      expect(params.get("status")).toBe("failed");
      expect(params.get("sortBy")).toBe("amount");
      expect(params.get("sortDirection")).toBe("asc");
      expect(params.get("page")).toBe("2");
      expect(params.get("pageSize")).toBe("50");
    });

    it("omits undefined values", () => {
      const state: FilterState = {
        severity: undefined,
        sourceSystem: "test",
      };
      const result = serializeFilters(state, alertsSchema);
      expect(result).toBe("sourceSystem=test");
    });

    it("omits NaN number values", () => {
      const state: FilterState = {
        actor: "",
        actionType: "",
        resource: "",
        pageSize: "25",
        page: NaN,
      };
      const result = serializeFilters(state, eventsSchema);
      expect(result).toBe("");
    });
  });

  describe("deserializeFilters", () => {
    it("returns defaults for empty params", () => {
      const result = deserializeFilters("", eventsSchema);
      expect(result.actor).toBe("");
      expect(result.actionType).toBe("");
      expect(result.resource).toBe("");
      expect(result.pageSize).toBe("25");
      expect(result.page).toBe(1);
    });

    it("parses string values from params", () => {
      const params = new URLSearchParams("severity=critical&sourceSystem=api");
      const result = deserializeFilters(params, alertsSchema);
      expect(result.severity).toBe("critical");
      expect(result.sourceSystem).toBe("api");
      expect(result.timeFrom).toBe("");
      expect(result.timeTo).toBe("");
    });

    it("parses number values from params", () => {
      const params = new URLSearchParams("page=5&pageSize=100");
      const result = deserializeFilters(params, eventsSchema);
      expect(result.page).toBe(5);
      expect(result.pageSize).toBe("100");
    });

    it("handles invalid number values by using default", () => {
      const params = new URLSearchParams("page=abc");
      const result = deserializeFilters(params, eventsSchema);
      expect(result.page).toBe(1);
    });

    it("parses date values as strings", () => {
      const params = new URLSearchParams(
        "timeFrom=2024-01-15T10:00&timeTo=2024-01-16T18:30",
      );
      const result = deserializeFilters(params, alertsSchema);
      expect(result.timeFrom).toBe("2024-01-15T10:00");
      expect(result.timeTo).toBe("2024-01-16T18:30");
    });

    it("accepts a string input instead of URLSearchParams", () => {
      const result = deserializeFilters(
        "severity=warning&sourceSystem=payments",
        alertsSchema,
      );
      expect(result.severity).toBe("warning");
      expect(result.sourceSystem).toBe("payments");
    });

    it("returns undefined for number fields without default when missing", () => {
      const schema: UrlStateSchema = {
        count: { type: "number" },
      };
      const result = deserializeFilters("", schema);
      expect(result.count).toBeUndefined();
    });
  });

  describe("buildUrlWithFilters", () => {
    it("returns base path when no filters are active", () => {
      const state: FilterState = {
        severity: "",
        sourceSystem: "",
        timeFrom: "",
        timeTo: "",
      };
      const result = buildUrlWithFilters("/alerts", state, alertsSchema);
      expect(result).toBe("/alerts");
    });

    it("appends query string when filters are active", () => {
      const state: FilterState = {
        severity: "critical",
        sourceSystem: "",
        timeFrom: "",
        timeTo: "",
      };
      const result = buildUrlWithFilters("/alerts", state, alertsSchema);
      expect(result).toBe("/alerts?severity=critical");
    });

    it("builds correct URL for events page with non-default values", () => {
      const state: FilterState = {
        actor: "user-123",
        actionType: "role_changed",
        resource: "",
        pageSize: "50",
        page: 2,
      };
      const result = buildUrlWithFilters("/events", state, eventsSchema);
      const url = new URL(result, "http://localhost");
      expect(url.pathname).toBe("/events");
      expect(url.searchParams.get("actor")).toBe("user-123");
      expect(url.searchParams.get("actionType")).toBe("role_changed");
      expect(url.searchParams.get("pageSize")).toBe("50");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.has("resource")).toBe(false);
    });
  });

  describe("round-trip serialization", () => {
    it("preserves alert filter state through serialize/deserialize", () => {
      const original: FilterState = {
        severity: "critical",
        sourceSystem: "payment-gateway",
        timeFrom: "2024-03-01T09:00",
        timeTo: "2024-03-02T17:00",
      };
      const serialized = serializeFilters(original, alertsSchema);
      const deserialized = deserializeFilters(serialized, alertsSchema);
      expect(deserialized).toEqual(original);
    });

    it("preserves event filter state through serialize/deserialize", () => {
      const original: FilterState = {
        actor: "admin-user",
        actionType: "incident_created",
        resource: "res-456",
        pageSize: "100",
        page: 3,
      };
      const serialized = serializeFilters(original, eventsSchema);
      const deserialized = deserializeFilters(serialized, eventsSchema);
      expect(deserialized).toEqual(original);
    });

    it("preserves transaction filter state through serialize/deserialize", () => {
      const original: FilterState = {
        id: "txn-abc-123",
        status: "failed",
        dateFrom: "2024-01-01",
        dateTo: "2024-01-31",
        amountMin: "100",
        amountMax: "5000",
        sortBy: "amount",
        sortDirection: "asc",
        page: 2,
        pageSize: "50",
      };
      const serialized = serializeFilters(original, transactionsSchema);
      const deserialized = deserializeFilters(serialized, transactionsSchema);
      expect(deserialized).toEqual(original);
    });

    it("round-trips default values correctly (omitted from URL, restored on deserialize)", () => {
      const original: FilterState = {
        actor: "",
        actionType: "",
        resource: "",
        pageSize: "25",
        page: 1,
      };
      const serialized = serializeFilters(original, eventsSchema);
      expect(serialized).toBe("");
      const deserialized = deserializeFilters(serialized, eventsSchema);
      expect(deserialized).toEqual(original);
    });
  });
});
