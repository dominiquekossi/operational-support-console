# Development Guide

## Prerequisites

- Node.js 20+
- npm 9+
- PostgreSQL 15+ (for integration testing and local development)

## Project Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up the database

Create a PostgreSQL database and run the migrations:

```bash
createdb ops_console

# Run migrations in order
psql -d ops_console -f migrations/001_initial_schema.sql
psql -d ops_console -f migrations/002_seed_data.sql
```

### 3. Configure environment

Create a `.env.local` file in the project root:

```env
DATABASE_URL=postgresql://localhost:5432/ops_console
```

### 4. Start the development server

```bash
npm run dev
```

The application will be available at `http://localhost:3000`.

## Available Scripts

| Script                  | Description                                      |
| ----------------------- | ------------------------------------------------ |
| `npm run dev`           | Start Next.js development server with hot reload |
| `npm run build`         | Production build                                 |
| `npm run start`         | Start production server                          |
| `npm run lint`          | Run ESLint                                       |
| `npm run typecheck`     | Run TypeScript type checking (no emit)           |
| `npm test`              | Run all tests once                               |
| `npm run test:watch`    | Run tests in watch mode                          |
| `npm run test:coverage` | Run tests with coverage report                   |

## Development Workflow

### Making Changes

1. Identify the layer your change belongs to (API route, service, repository, UI component)
2. Write or update tests first (unit tests for specific cases, property tests for invariants)
3. Implement the change following the existing patterns in that layer
4. Run `npm run typecheck` to verify type safety
5. Run `npm test` to verify all tests pass
6. Run `npm run lint` to check code style

### Adding a New API Endpoint

1. Create the route handler in `src/app/api/<resource>/route.ts`
2. Apply the middleware stack (correlation ID, rate limiter, error handler, request logger)
3. Validate input with Zod schemas
4. Call the appropriate service method
5. Return a response using the standard envelope format

### Adding a New Service

1. Define the interface in the service file
2. Implement the service class with business logic
3. Inject repository dependencies
4. Record events for any state-changing operations
5. Add unit tests in `src/__tests__/unit/`

### Adding a New Repository

1. Create the repository in `src/repositories/<name>.repository.ts`
2. Implement data access methods using the `db` module
3. Handle pagination, filtering, and sorting at the query level
4. Return typed results matching the domain models

## Testing Approach

The project uses a dual testing strategy combining unit tests and property-based tests.

### Unit Tests

Unit tests verify specific examples and edge cases. They live in `src/__tests__/unit/` and use Vitest.

```typescript
import { describe, it, expect } from "vitest";

describe("AlertService", () => {
  it("should sort alerts by severity: critical > warning > info", () => {
    // Test specific example
  });
});
```

Run unit tests:

```bash
npm test
# Or exclude property tests for faster feedback:
npx vitest run --exclude='**/*.property.test.ts'
```

### Property-Based Tests

Property-based tests verify universal correctness guarantees across many random inputs using [fast-check](https://github.com/dubzzz/fast-check). They live in `src/__tests__/property/` with the `.property.test.ts` suffix.

```typescript
import { describe, it } from "vitest";
import fc from "fast-check";

describe("Property: Transaction filter correctness", () => {
  it("all returned transactions satisfy every active filter predicate", () => {
    fc.assert(
      fc.property(
        transactionArbitrary,
        filterArbitrary,
        (transactions, filters) => {
          const results = applyFilters(transactions, filters);
          return results.every((t) => satisfiesAllFilters(t, filters));
        },
      ),
      { numRuns: 100 },
    );
  });
});
```

Run property tests:

```bash
npx vitest run --testPathPattern='\.property\.test\.ts'
```

In CI, property tests run with 1000 iterations (controlled by `FAST_CHECK_NUM_RUNS` environment variable).

### Test Organization

```
src/__tests__/
├── unit/                    # Unit tests for services, middleware, utilities
│   ├── alert-service.test.ts
│   ├── event-service.test.ts
│   ├── correlation-id.test.ts
│   └── ...
└── property/                # Property-based tests
    ├── transaction-filter.property.test.ts
    ├── event-ordering.property.test.ts
    └── ...
```

### Writing Good Property Tests

- **Define clear properties**: State what should always be true, not just specific examples
- **Use smart generators**: Constrain inputs to the valid domain space
- **Keep tests focused**: One property per test
- **Link to requirements**: Annotate with `Validates: Requirements X.Y`

## Code Style

- TypeScript strict mode enabled
- ESLint with Next.js recommended rules
- Consistent API response envelope structure
- JSON-formatted structured logging
- Explicit error types (no generic `throw new Error()`)

## Project Structure

```
src/
├── app/                  # Next.js App Router (pages + API routes)
│   ├── api/              # REST API route handlers
│   ├── transactions/     # Transaction pages
│   ├── alerts/           # Alert dashboard
│   ├── incidents/        # Incident monitoring
│   ├── events/           # Event timeline
│   ├── users/            # User management
│   ├── iam/              # IAM management
│   └── investigations/   # Payment investigation
├── services/             # Business logic layer
├── repositories/         # Data access layer
├── lib/                  # Shared utilities
│   ├── db.ts             # Database connection pool
│   ├── logger.ts         # Structured JSON logger
│   ├── middleware/       # Request middleware
│   ├── types/            # TypeScript type definitions
│   └── validators/       # Zod validation schemas
├── components/           # React UI components
│   └── ui/               # Base UI components
└── __tests__/            # Test files
    ├── unit/
    └── property/
```

## CI/CD

The project includes GitHub Actions workflows in `.github/workflows/`:

- **ci.yml** — Runs on push to `main` and pull requests:
  - Linting (ESLint)
  - Type checking (TypeScript)
  - Unit tests (Vitest)
  - Property tests (fast-check with 1000 iterations)
  - Build verification (Next.js build)

- **deploy.yml** — Deployment workflow template

All CI jobs run on Node.js 20 with npm caching for fast installs.

## Troubleshooting

### Database connection issues

Verify PostgreSQL is running and the `DATABASE_URL` in `.env.local` is correct. The health check endpoint at `/api/health` reports database connectivity status.

### Type errors after pulling changes

Run `npm run typecheck` to see all type errors. Shared types are in `src/lib/types/` — check for breaking changes there first.

### Tests timing out

Property-based tests can be slow with high iteration counts. For local development, the default 100 iterations is usually sufficient. CI uses 1000 iterations for stronger guarantees.
