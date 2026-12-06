# StreamSphere

**A modular OTT-style streaming platform built with Next.js, Express, FastAPI, PostgreSQL, and Redis.**

StreamSphere is a full-stack reference implementation of a video streaming platform featuring content discovery, playback workflows, subscriptions, entitlements, playlists, watch history, and background processing.

The project is organized as a modular monorepo with clearly separated frontend, business API, and processing services.

## Features

- Content discovery and catalog browsing
- Movie and content detail pages with poster artwork
- Video playback workflows and playback session management
- JWT-based authentication and role-based access control
- Subscription and playback entitlement management
- User playlists and watch history
- Background job processing with BullMQ and Redis
- Metadata extraction and thumbnail processing
- Recommendation and analytics processing
- API health, readiness, and metrics endpoints
- Sandbox integrations for selected external services

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Data Fetching | TanStack Query |
| Backend API | Node.js, Express, REST |
| Authentication | JWT, RBAC |
| Processing Service | Python, FastAPI |
| Database | PostgreSQL, Prisma ORM |
| Background Jobs | BullMQ, Redis |
| Testing | Jest, Supertest, Vitest, React Testing Library, pytest |
| Infrastructure | Docker, Docker Compose |
| CI/CD | GitHub Actions |

## Architecture

StreamSphere follows a multi-service architecture with clear ownership of authoritative business data.

| Service | Location | Responsibility |
|---|---|---|
| Web | `apps/web` | Next.js application for discovery, playback, playlists, accounts, and administration |
| API | `apps/api` | Express REST API, authentication, catalog, subscriptions, entitlements, playback sessions, and background workers |
| Processing | `apps/processing` | FastAPI service for metadata extraction, thumbnails, validation, recommendations, and processing workflows |
| Database | `packages/db` | Prisma schema, migrations, and database access |
| Integrations | `apps/api/src/integrations` | Integration interfaces and sandbox/mock implementations |

### Architecture Diagram

```text
                  +----------------------+
                  |     Next.js Web      |
                  |  React + TypeScript  |
                  +----------+-----------+
                             |
                        REST / JWT
                             |
                  +----------v-----------+
                  |     Express API      |
                  | Business Logic + RBAC|
                  +-----+-----------+----+
                        |           |
                     Prisma       BullMQ
                        |           |
             +----------v--+    +---v------+
             | PostgreSQL  |    |  Redis   |
             |  Database  |    |  Queue   |
             +-------------+    +----------+
                                    |
                             +------v-------+
                             | API Workers  |
                             +------+-------+
                                    |
                             +------v-------+
                             | FastAPI      |
                             | Processing   |
                             +--------------+
```

### Service Boundaries

The Express API owns authoritative business data and application workflows.

The FastAPI service performs processing tasks and returns derived results. It is not a separate source of truth for catalog, subscription, or entitlement data.

PostgreSQL stores authoritative application data, while Redis supports caching, rate limiting, and background job queues.

Object storage, CDN, transcoding, payments, and email integrations are abstracted behind integration interfaces. Selected workflows use sandbox or mock implementations and do not require external accounts.

## Repository Structure

```text
StreamSphere/
├── apps/
│   ├── web/                 # Next.js frontend
│   ├── api/                 # Express REST API
│   └── processing/          # FastAPI processing service
├── packages/
│   └── db/                  # Prisma schema and migrations
├── docs/
│   ├── ARCHITECTURE.md
│   └── ASSESSMENTS.md
├── .github/
│   └── workflows/
│       └── ci.yml
├── docker-compose.yml
├── docker-compose.prod.yml
├── .env.example
├── package.json
└── README.md
```

## Prerequisites

Install the following before running the project locally:

- Node.js 20 or compatible supported version
- npm
- Python 3.11
- Docker and Docker Compose
- PostgreSQL and Redis through Docker Compose
- FFmpeg (optional; a mock transcoder can be used when unavailable)

## Quick Start

### 1. Clone the Repository

```bash
git clone https://github.com/Anil123-eng/StreamSphere.git
cd StreamSphere
```

### 2. Configure Environment Variables

Copy the example environment file.

**Linux/macOS:**

```bash
cp .env.example .env
```

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Review `.env` and configure the values required by your local environment.

**Never commit `.env` files, API keys, signing secrets, or production credentials.**

### 3. Start PostgreSQL and Redis

```bash
docker compose up -d db redis
```

Ensure the database connection in `.env` matches the port exposed by Docker Compose.

### 4. Install Dependencies

```bash
npm install
```

### 5. Generate Prisma Client

```bash
npm run db:generate
```

### 6. Apply Database Migrations

```bash
npm run db:migrate
```

### 7. Seed Development Data

```bash
npm run db:seed
```

### 8. Start All Services

```bash
npm run dev
```

This starts the Express API, Next.js frontend, and FastAPI processing service concurrently.

## Local Endpoints

The following endpoints reflect the current local development configuration.

| Service | URL |
|---|---|
| Web Application | http://localhost:3009 |
| Express API | http://localhost:4009 |
| FastAPI Processing | http://localhost:8000 |
| Processing API Documentation | http://localhost:8000/docs |

The example environment configuration may use different ports. Adjust local URLs according to your `.env` and Docker Compose configuration.

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start API, web, and processing services concurrently |
| `npm run dev:api` | Start the API service |
| `npm run dev:web` | Start the web application |
| `npm run dev:proc` | Start the processing service |
| `npm run build` | Build API and web applications |
| `npm test` | Run API and frontend tests |
| `npm run test:api` | Run API tests |
| `npm run test:web` | Run frontend tests |
| `npm run test:proc` | Run processing service tests |
| `npm run test:e2e` | Run frontend end-to-end tests |
| `npm run lint` | Run available workspace lint scripts |
| `npm run db:generate` | Generate Prisma client |
| `npm run db:migrate` | Apply database migrations |
| `npm run db:seed` | Seed development data |

## Testing

Run individual test suites:

```bash
npm run test:api
npm run test:web
npm run test:proc
```

Run combined API and frontend tests:

```bash
npm test
```

Run linting:

```bash
npm run lint
```

The project includes:

- API testing using Jest and Supertest
- Frontend testing using Vitest and React Testing Library
- Processing service testing using pytest
- Production frontend build validation
- Automated CI workflow checks

Some processing tests may be skipped depending on environment-specific dependencies.

## CI/CD

GitHub Actions performs automated validation for pushes and pull requests targeting the `main` branch.

The workflow includes:

- API linting and tests
- PostgreSQL-backed Prisma migration and seed validation
- Frontend tests and production build
- Processing service tests
- Docker Compose configuration validation

Workflow configuration:

`.github/workflows/ci.yml`

## Observability

The backend includes operational and observability features such as:

- Structured JSON logging using Pino
- Request IDs for request tracing
- Redaction of sensitive authentication fields
- `/health` endpoint for service liveness
- `/ready` endpoint for readiness checks
- `/metrics` endpoint for Prometheus-compatible metrics
- Graceful shutdown handling for SIGTERM and SIGINT

## Deployment

The repository includes Docker Compose configuration for local development and a production-oriented Compose configuration.

### Development Infrastructure

```bash
docker compose up -d
```

### Production-Oriented Compose

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Before deploying, configure secure production values for the environment variables required by the application.

Important configuration includes:

- `DATABASE_URL`
- `REDIS_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `PLAYBACK_SIGNING_SECRET`
- `CDN_BASE_URL`

Configure any additional environment variables required by enabled integrations and production services.

Use your hosting provider's secure environment-variable configuration or a secrets manager for production credentials.

**Important:** The production Compose configuration is not proof of a completed cloud deployment. Hosting, networking, persistent storage, TLS, secrets, and provider-specific settings must be configured and validated before making the application publicly available.

## Project Documentation

- [Architecture and Design Decisions](docs/ARCHITECTURE.md)
- [Assessment Mapping and Evidence](docs/ASSESSMENTS.md)

## Project Purpose

StreamSphere is a portfolio and educational project demonstrating full-stack development, service-oriented architecture, authentication, database integration, asynchronous processing, testing, and deployment preparation.

It is intended as a software engineering portfolio project and reference implementation rather than a commercial streaming service.

## License

This project is intended to use the MIT License.

See the `LICENSE` file if included in the repository.
