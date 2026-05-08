# Ops Console

Internal operations platform for a travel fintech company. Provides support engineers with tools for payment investigation, user management, operational monitoring, and AI-assisted support workflows.

## Tech Stack

- **Framework**: Next.js 14 (App Router) with TypeScript
- **Database**: PostgreSQL
- **Testing**: Vitest + fast-check (property-based testing)
- **Styling**: Tailwind CSS
- **Linting**: ESLint
- **CI/CD**: GitHub Actions

## Quick Start

```bash
# Install dependencies
npm install

# Set up database
createdb ops_console
psql -d ops_console -f migrations/001_initial_schema.sql
psql -d ops_console -f migrations/002_seed_data.sql

# Configure environment
echo "DATABASE_URL=postgresql://localhost:5432/ops_console" > .env.local

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard.

## Features

- **Transaction Search** — Search and filter payment records by ID, date range, status, or amount
- **Payment Investigation** — Diagnose failed payments with lifecycle views and failure analysis
- **User & Role Management** — Manage user permissions with role hierarchy enforcement
- **Alert Dashboard** — Monitor operational alerts with severity-based sorting and escalation
- **Incident Monitoring** — Track system incidents with timelines and affected transaction counts
- **Event Timeline** — Audit log of all system changes with filtering and pagination
- **AI-Assisted Summaries** — AI-generated plain-language summaries of transaction history
- **AI Issue Classification** — Automatic categorization of support issues with confidence scoring
- **IAM Policy Management** — Mock IAM policies with access simulation

## Architecture

The project follows clean architecture with event-sourcing inspired patterns:

```
UI Components → API Routes → Services → Repositories → Database
```

All state-changing operations produce immutable events in an append-only event log, providing a complete audit trail with before/after state snapshots.

See `docs/development.md` for more details on the architecture and development workflow.

## Development

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run lint         # Run ESLint
npm run typecheck    # TypeScript type checking
npm test             # Run all tests
npm run test:watch   # Tests in watch mode
npm run test:coverage # Tests with coverage
```

See `docs/development.md` for the full development guide.

## API Endpoints

| Method | Path                                | Description                      |
| ------ | ----------------------------------- | -------------------------------- |
| GET    | `/api/transactions`                 | Search transactions with filters |
| GET    | `/api/transactions/[id]`            | Get transaction by ID            |
| GET    | `/api/transactions/[id]/lifecycle`  | Payment lifecycle                |
| GET    | `/api/transactions/[id]/analysis`   | Failure analysis                 |
| GET    | `/api/transactions/[id]/summary`    | AI-generated summary             |
| GET    | `/api/users`                        | List users with roles            |
| PUT    | `/api/users/[id]/role`              | Assign role                      |
| POST   | `/api/users/[id]/deactivate`        | Deactivate user                  |
| GET    | `/api/alerts`                       | Active alerts with filters       |
| POST   | `/api/alerts/[id]/acknowledge`      | Acknowledge alert                |
| GET    | `/api/incidents`                    | List incidents                   |
| GET    | `/api/incidents/[id]`               | Incident detail with timeline    |
| POST   | `/api/incidents/[id]/updates`       | Add incident update              |
| GET    | `/api/events`                       | Event timeline with filters      |
| GET    | `/api/events/resource/[resourceId]` | Events for a resource            |
| POST   | `/api/ai/classify`                  | Classify support issue           |
| PUT    | `/api/ai/classify/[id]/override`    | Override classification          |
| GET    | `/api/iam/policies`                 | List IAM policies                |
| POST   | `/api/iam/policies`                 | Create IAM policy                |
| POST   | `/api/iam/policies/[id]/attach`     | Attach policy to user            |
| POST   | `/api/iam/simulate`                 | Simulate IAM access              |
| GET    | `/api/health`                       | Health check                     |

## Project Structure

```
src/
├── app/            # Next.js pages and API routes
├── services/       # Business logic layer
├── repositories/   # Data access layer
├── lib/            # Shared utilities (db, logger, middleware, types)
├── components/     # React UI components
└── __tests__/      # Unit and property-based tests
migrations/         # PostgreSQL migration SQL files
docs/               # Architecture and development documentation
.github/workflows/  # CI/CD workflow definitions
```

## License

Internal use only.
