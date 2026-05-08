export type LogLevel = "debug" | "info" | "warn" | "error";

export interface BaseLogEntry {
  timestamp: string;
  level: LogLevel;
  correlationId: string;
  message: string;
}

export interface RequestLogEntry extends BaseLogEntry {
  method: string;
  path: string;
  statusCode: number;
  duration: number;
}

export interface RequestContext {
  method: string;
  path: string;
  correlationId: string;
}

export interface ErrorLogEntry extends BaseLogEntry {
  stack: string | undefined;
  requestContext: RequestContext;
}

export interface Logger {
  debug(message: string, correlationId: string): void;
  info(message: string, correlationId: string): void;
  warn(message: string, correlationId: string): void;
  error(message: string, correlationId: string): void;
  logRequest(
    method: string,
    path: string,
    statusCode: number,
    duration: number,
    correlationId: string,
  ): void;
  logError(
    error: unknown,
    correlationId: string,
    context: RequestContext,
  ): void;
}

function formatLogEntry(
  level: LogLevel,
  message: string,
  correlationId: string,
): BaseLogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    correlationId,
    message,
  };
}

function writeLog(entry: BaseLogEntry | Record<string, unknown>): void {
  const output = JSON.stringify(entry);
  if ("level" in entry && entry.level === "error") {
    process.stderr.write(output + "\n");
  } else {
    process.stdout.write(output + "\n");
  }
}

function createLogger(): Logger {
  return {
    debug(message: string, correlationId: string): void {
      const entry = formatLogEntry("debug", message, correlationId);
      writeLog(entry);
    },

    info(message: string, correlationId: string): void {
      const entry = formatLogEntry("info", message, correlationId);
      writeLog(entry);
    },

    warn(message: string, correlationId: string): void {
      const entry = formatLogEntry("warn", message, correlationId);
      writeLog(entry);
    },

    error(message: string, correlationId: string): void {
      const entry = formatLogEntry("error", message, correlationId);
      writeLog(entry);
    },

    logRequest(
      method: string,
      path: string,
      statusCode: number,
      duration: number,
      correlationId: string,
    ): void {
      const base = formatLogEntry(
        "info",
        `${method} ${path} ${statusCode} ${duration}ms`,
        correlationId,
      );
      const entry: RequestLogEntry = {
        ...base,
        method,
        path,
        statusCode,
        duration,
      };
      writeLog(entry);
    },

    logError(
      error: unknown,
      correlationId: string,
      context: RequestContext,
    ): void {
      const err = error instanceof Error ? error : new Error(String(error));
      const base = formatLogEntry("error", err.message, correlationId);
      const entry: ErrorLogEntry = {
        ...base,
        stack: err.stack,
        requestContext: context,
      };
      writeLog(entry);
    },
  };
}

export const logger = createLogger();

export { createLogger, formatLogEntry, writeLog };
