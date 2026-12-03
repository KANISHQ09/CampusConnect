# CampusConnect

**AI-Assisted, Human-Controlled Institutional Appointment, Request & Escalation Platform**

Built strictly from the specifications in:
- `CampusConnect — 1. Product Requirements Document (PRD).md`
- `CampusConnect — 2. Software Requirements Specification (SRS).md`
- `CampusConnect — 3. System Design Document.md`
- `CampusConnect — 4. Implementation Plan.md`

## Core Architecture (Three-Engine Separation)

1. **Engine 1 — AI Intelligence (`apps/api/src/modules/ai`)**: Understands student plain-language concerns, redacts PII, defends against prompt injection, validates all model outputs via strict Zod schemas with retry & manual fallback, enforces deterministic risk floors, generates versioned formal drafts, and creates executive summaries. **Zero approval or access-grant capability.**
2. **Engine 2 — Workflow & Policy Engine (`apps/api/src/modules/routing`, `workflows`)**: Deterministically resolves institutional stages (`Student → TG → HOD → VC → Chairman` or specialist authorities like `IT_SECURITY_HEAD`, `GRIEVANCE_OFFICER`), enforces Conflict-of-Interest (COI) exclusions, triggers immediate parallel awareness alerts for critical security reports, and manages sequential/parallel stages.
3. **Engine 3 — Human Decision System (`apps/api/src/modules/approvals`)**: Authenticated, assigned human approvers decide active `PENDING` steps (`APPROVE`, `REJECT`, `RETURN_FOR_CLARIFICATION`, `REASSIGN`) with optimistic concurrency locking (`version`), mandatory remarks on reject/return, `Idempotency-Key` support, and append-only hash-chained audit logging.

## Monorepo Layout

- `apps/web` — Next.js 15 App Router UI (Student, Faculty/TG, HOD, Management & Admin portals)
- `apps/api` — NestJS REST API (`/api/v1/*`, Swagger at `/api/docs`)
- `apps/worker` — BullMQ outbox relay, notification dispatcher, SLA escalation reminders (never auto-approves), and attachment scanner
- `packages/database` — Prisma schema, PostgreSQL 16 + pgvector init SQL, and institutional seed
- `packages/shared-types` — Shared TypeScript enums & DTOs
- `packages/validation` — Strict Zod validation schemas
- `packages/ui` — Frosted-glass & dark-pill CampusConnect UI components
- `packages/api-client` — Typed REST client
- `ai/` — System prompts and labeled evaluation datasets

## Local Quick Start

```bash
# 1. Start PostgreSQL (pgvector), Redis, MinIO & Mailpit
docker compose up -d

# 2. Configure environment
cp .env.example .env

# 3. Install dependencies
pnpm install

# 4. Generate Prisma client, push schema & seed institutional personas
pnpm db:generate
pnpm db:push
pnpm db:seed

# 5. Run unit/security tests and start all apps
pnpm test
pnpm dev
```
