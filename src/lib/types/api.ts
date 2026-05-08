/**
 * API envelope types for consistent response structure.
 */

/** Validation error detail */
export interface ValidationError {
  field: string;
  message: string;
}

/** Standard API error structure */
export interface ApiError {
  code: string;
  message: string;
  details?: ValidationError[];
}

/** Pagination metadata for list responses */
export interface PaginationMetadata {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** Standard API response envelope */
export interface ApiResponse<T> {
  data: T | null;
  metadata: {
    correlationId: string;
    timestamp: string;
    pagination?: PaginationMetadata;
  };
  error: ApiError | null;
}
