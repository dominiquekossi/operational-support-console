export interface FieldConfig {
    type: "string" | "number" | "date";
    defaultValue?: string | number;
}

export type UrlStateSchema = Record<string, FieldConfig>;

export type FilterState = Record<string, string | number | undefined>;

export function serializeFilters(
  state: FilterState,
  schema: UrlStateSchema,
): string {
  const params = new URLSearchParams();

  for (const [key, config] of Object.entries(schema)) {
    const value = state[key];

    if (value === undefined || value === null) {
      continue;
    }

    if (config.type === "string" || config.type === "date") {
      const strValue = String(value);
      // Omit empty strings
      if (strValue === "") {
        continue;
      }
      // Omit if matches default
      if (
        config.defaultValue !== undefined &&
        strValue === String(config.defaultValue)
      ) {
        continue;
      }
      params.set(key, strValue);
    } else if (config.type === "number") {
      const numValue = typeof value === "number" ? value : Number(value);
      // Omit NaN
      if (isNaN(numValue)) {
        continue;
      }
      // Omit if matches default
      if (
        config.defaultValue !== undefined &&
        numValue === config.defaultValue
      ) {
        continue;
      }
      params.set(key, String(numValue));
    }
  }

  return params.toString();
}

export function deserializeFilters(
  searchParams: URLSearchParams | string,
  schema: UrlStateSchema,
): FilterState {
  const params =
    typeof searchParams === "string"
      ? new URLSearchParams(searchParams)
      : searchParams;

  const state: FilterState = {};

  for (const [key, config] of Object.entries(schema)) {
    const rawValue = params.get(key);

    if (rawValue === null || rawValue === "") {
      // Use default if available, otherwise use type-appropriate empty value
      if (config.defaultValue !== undefined) {
        state[key] = config.defaultValue;
      } else if (config.type === "number") {
        state[key] = undefined;
      } else {
        state[key] = "";
      }
    } else if (config.type === "number") {
      const parsed = Number(rawValue);
      state[key] = isNaN(parsed)
        ? (config.defaultValue as number | undefined)
        : parsed;
    } else {
      // string or date
      state[key] = rawValue;
    }
  }

  return state;
}

export function buildUrlWithFilters(
  basePath: string,
  state: FilterState,
  schema: UrlStateSchema,
): string {
  const queryString = serializeFilters(state, schema);
  return queryString ? `${basePath}?${queryString}` : basePath;
}
