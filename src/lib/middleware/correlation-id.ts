import { randomUUID } from "crypto";

const CORRELATION_ID_HEADER = "X-Correlation-ID";

export interface CorrelationIdResult {
  correlationId: string;
}
export function getCorrelationId(request: Request): string {
  const existing = request.headers.get(CORRELATION_ID_HEADER);
  if (existing && existing.trim().length > 0) {
    return existing.trim();
  }
  return randomUUID();
}
export function setCorrelationIdHeader(
  response: Response,
  correlationId: string,
): Response {
  response.headers.set(CORRELATION_ID_HEADER, correlationId);
  return response;
}
export function withCorrelationId(request: Request): CorrelationIdResult {
  const correlationId = getCorrelationId(request);
  return { correlationId };
}

export { CORRELATION_ID_HEADER };
