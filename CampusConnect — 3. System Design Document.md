# CampusConnect — System Design Document

*Version 1.0 · Document 3 of 4 · Modular monolith with an asynchronous AI and worker layer*

## 1. High-Level Architecture

Four layers: **Presentation** (Next.js portals), **Application** (NestJS modules), **Intelligence** (AI services behind a provider abstraction), **Infrastructure** (PostgreSQL, Redis/BullMQ, S3, notifications, monitoring).

**Why a modular monolith:** one deployable unit with strict module boundaries gives transactional consistency for approvals, simpler operations for a small team, and a clean path to extract modules later. Alternatives considered: microservices (rejected, too much operational overhead for MVP) and a plain Express app (rejected, weak structure for many interlinked domains).

```mermaid
flowchart TB
  subgraph FE[Presentation - Next.js + TypeScript]
    SP[Student Portal]
    FP[Faculty / TG Portal]
    HP[HOD Portal]
    MP[Management Portal]
    AP[Admin Console]
  end
  FE --> GW[API Gateway - NestJS REST, JWT, RBAC/ABAC, validation, rate limiting]
  subgraph APP[Application modules]
    AUTH[Auth]
    ORG[Organization and Users]
    HIER[Hierarchy]
    REQ[Requests]
    ROUTE[Routing and Policy]
    WF[Workflow Engine]
    APPR[Approvals]
    APPT[Appointments]
    NOTIF[Notifications]
    AUD[Audit]
    ANA[Analytics]
  end
  GW --> APP
  APP --> AI[AI Intelligence module]
  AI --> LLM[(Gemini / OpenAI)]
  APP --> PG[(PostgreSQL)]
  APP --> RD[(Redis + BullMQ)]
  APP --> S3[(S3 private storage)]
  RD --> WK[Worker: AI, notifications, escalation, analytics]
  WK --> PG
  WK --> LLM
  WK --> MAIL[Email / In-app]
```

## 2. Low-Level Architecture

Each backend module follows `controller → service → repository`, with a `policy` file for authorisation and an `events` file for domain events.

| Layer | Responsibility | Must not |
| --- | --- | --- |
| Controller | HTTP, DTO validation, auth guards | Contain business logic or queries |
| Service | Business rules, orchestration, transactions | Touch HTTP objects |
| Repository | Prisma queries, always institution-scoped | Contain business rules |
| Policy | ABAC checks (assignment, confidentiality, COI) | Perform side effects |
| Events | Publish domain events to the outbox | Call other modules directly |

Cross-module communication is through exported service interfaces and domain events only. No module imports another module's repository.

## 3. Component Diagram: The Three-Engine Separation

```mermaid
flowchart LR
  S[Student text] --> E1
  subgraph E1[Engine 1 - AI Intelligence]
    A1[Analyse and classify]
    A2[Clarify and draft]
    A3[Recommend route and summarise]
  end
  E1 -- advisory recommendation only --> E2
  subgraph E2[Engine 2 - Workflow Intelligence]
    P1[Policy engine]
    P2[Hierarchy resolver and COI check]
    P3[Step generator]
  end
  E2 -- approval steps for named humans --> E3
  subgraph E3[Engine 3 - Human Decision System]
    H1[Authenticated approver]
    H2[Approve / Reject / Return / Reassign]
  end
  E3 --> AUD[(Audit log)]
  E2 --> AUD
  E1 --> AUD
```

**Invariant:** only Engine 3 writes `ApprovalStep.status = APPROVED`, and only for the authenticated assigned user.

## 4. Data Flow

1. Student text → API → stored as `original_description` (status `AI_PROCESSING`).
2. A BullMQ job redacts sensitive data and calls the LLM; the output is validated by Zod and saved to `ai_analyses`.
3. Student answers clarifying questions; AI creates a versioned `ai_drafts` entry; the student edits and confirms.
4. Submission writes `requests.SUBMITTED` and an outbox event in one transaction.
5. Worker consumes the event, runs the AI recommendation, then the policy engine builds the workflow.
6. Approvers decide; every decision writes `approval_steps`, `audit_logs` and an outbox event atomically.
7. Notification worker sends content-safe messages; analytics aggregates asynchronously.

## 5. Request Flow (Student to Appointment)

```mermaid
sequenceDiagram
  actor St as Student
  participant API as NestJS API
  participant Q as BullMQ Worker
  participant AI as LLM Provider
  participant PE as Policy Engine
  participant WF as Workflow Engine
  actor Au as Authority
  St->>API: POST /requests (issue in plain language)
  API->>Q: enqueue analysis job
  Q->>AI: redacted text + schema prompt
  AI-->>Q: structured JSON
  Q->>API: validated analysis saved
  API-->>St: clarifying questions + draft
  St->>API: confirm draft, POST /requests/:id/submit
  API->>Q: outbox event RequestSubmitted
  Q->>PE: resolve route (AI recommendation as input)
  PE->>WF: stages with eligible humans, COI excluded
  WF-->>Au: notify first active step (and responders if critical)
  Au->>API: POST /approvals/:id/approve with remarks
  API->>WF: activate next stage
  WF-->>St: status update (content-safe)
  Au->>St: appointment proposed and confirmed
```

## 6. Module Breakdown

| Module | Responsibility | Key tables |
| --- | --- | --- |
| Auth | Registration, login, sessions, MFA | users, refresh\_tokens |
| Organization | Institutions, campuses, departments | institutions, campuses, departments |
| Users / Roles | Profiles, roles with scope | users, roles, user\_roles, role\_permissions |
| Hierarchy | TG, HOD, VC relationships; specialist authorities | reporting\_relationships, student\_mentors |
| Requests | Lifecycle, attachments, comments, timeline | requests, request\_attachments, request\_comments |
| AI Intelligence | Analysis, clarification, drafting, summaries | ai\_analyses, ai\_drafts, ai\_recommendations |
| Routing | Policy resolution, COI detection | institution\_policies, policy\_versions |
| Workflow | Definitions, instances, step activation | workflow\_definitions, workflow\_instances |
| Approvals | Human decisions, inbox, reassignment | approval\_steps |
| Appointments | Availability, booking | availability\_slots, appointments |
| Notifications | Email and in-app | notifications, notification\_preferences |
| Audit | Append-only history | audit\_logs |
| Analytics | Aggregates and dashboards | materialised views |
| Administration | Categories, workflows, policies, imports | request\_categories |
| Integrations | ERP adapter and SSO (later) | external\_identity\_map |

## 7. Database Design

PostgreSQL 16 with Prisma. UUID keys; every institution-scoped record carries `institution_id` or has an enforceable ownership path.

**Domains:** Identity and Organisation; Hierarchy; Request Management; AI Intelligence; Workflow and Approval; Appointments; Notifications and Audit.

**Design decisions beyond the starting schema**

- Add `reporting_relationships`, `ai_drafts`, `ai_recommendations`, `request_comments`, `availability_slots`, `notifications`, `institution_policies`, `policy_versions`, `outbox_events`, `idempotency_keys`, `consent_records`, `refresh_tokens`.
- `approval_steps` gains `version` (optimistic concurrency), `decision`, `due_at`, `assigned_role`, `active` flag (only active steps can be decided).
- `requests` gains `confidentiality`, `institution_id` composite FKs and `respondent_user_id` (subject of the complaint, for COI checks).
- `audit_logs` is append-only: the application DB role has INSERT and SELECT only; a hash chain column (`prev_hash`, `hash`) makes tampering evident.
- Keep approval state (`approval_steps.status`) separate from overall `requests.status`.

## 8. ER Diagram

```mermaid
erDiagram
  INSTITUTIONS ||--o{ CAMPUSES : contains
  CAMPUSES ||--o{ DEPARTMENTS : contains
  INSTITUTIONS ||--o{ USERS : registers
  DEPARTMENTS ||--o{ USERS : has
  USERS ||--o{ USER_ROLES : holds
  ROLES ||--o{ USER_ROLES : assigned
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  USERS ||--o{ REPORTING_RELATIONSHIPS : subordinate
  USERS ||--o{ REQUESTS : submits
  REQUEST_CATEGORIES ||--o{ REQUESTS : classifies
  REQUESTS ||--o{ REQUEST_ATTACHMENTS : contains
  REQUESTS ||--o{ REQUEST_COMMENTS : has
  REQUESTS ||--o{ AI_ANALYSES : analysed_by
  REQUESTS ||--o{ AI_DRAFTS : drafted_as
  REQUESTS ||--o{ AI_RECOMMENDATIONS : recommends
  REQUESTS ||--o{ WORKFLOW_INSTANCES : starts
  WORKFLOW_DEFINITIONS ||--o{ WORKFLOW_INSTANCES : defines
  WORKFLOW_INSTANCES ||--o{ APPROVAL_STEPS : contains
  USERS ||--o{ APPROVAL_STEPS : assigned
  REQUESTS ||--o{ APPOINTMENTS : schedules
  USERS ||--o{ AVAILABILITY_SLOTS : publishes
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ AUDIT_LOGS : acts
```

## 9. API Architecture

- REST under `/api/v1/`, OpenAPI via Swagger, resource-oriented controllers.
- Global pipeline: request ID → rate limit → authentication guard → RBAC guard → validation pipe → handler → policy check → audit interceptor → exception filter.
- Cursor pagination; whitelisted filters; consistent error envelope.
- `Idempotency-Key` on submit and decision endpoints.

| Group | Representative endpoints |
| --- | --- |
| Auth | `POST /auth/login`, `/auth/refresh`, `GET /auth/me` |
| Organisation | `GET /campuses`, `POST /departments`, `GET /users/:id/hierarchy` |
| AI | `POST /ai/analyze`, `/ai/draft`, `/ai/clarify`, `/ai/recommend-route`, `POST /ai/drafts/:id/approve` (student draft confirmation only) |
| Requests | `POST /requests`, `POST /requests/:id/submit`, `GET /requests/:id/timeline` |
| Approvals | `GET /approvals/inbox`, \`POST /approvals/:id/approve |
| Appointments | `POST /appointments/propose`, `/appointments/:id/confirm`, `GET /availability/:userId` |
| Admin | `POST /admin/workflows`, `/admin/policies`, `/admin/users/import`, `GET /admin/audit-logs` |

## 10. Authentication Flow

```mermaid
sequenceDiagram
  actor U as User
  participant W as Next.js
  participant A as Auth module
  participant D as PostgreSQL
  U->>W: email + password
  W->>A: POST /auth/login
  A->>D: verify Argon2id hash, check lockout
  A-->>W: if privileged: MFA challenge
  U->>W: TOTP code
  W->>A: POST /auth/mfa/verify
  A->>D: store hashed refresh token (rotating)
  A-->>W: HttpOnly cookies: access JWT 15 min, refresh 7 days
  W->>A: later: POST /auth/refresh
  A->>D: rotate token, revoke old, detect reuse
```

Future: Keycloak OIDC redirect replaces password login; the internal user record is linked through `external_identity_map`.

## 11. Authorization Flow

```mermaid
flowchart TD
  R[Request arrives with JWT] --> G1{Valid token and active user?}
  G1 -- no --> X[401]
  G1 -- yes --> G2{RBAC: role has permission?}
  G2 -- no --> X2[403]
  G2 -- yes --> G3{Tenant: same institution_id?}
  G3 -- no --> X2
  G3 -- yes --> G4{ABAC: owner, assigned approver or granted need-to-know?}
  G4 -- no --> X2
  G4 -- yes --> G5{Confidential? log access}
  G5 --> G6{Step is PENDING and active, user is assignee?}
  G6 -- no --> X3[409 or 403]
  G6 -- yes --> OK[Allow and write audit entry]
```

## 12. AI Pipeline

```mermaid
flowchart LR
  T[Student text] --> PRE[Pre-processing: redact PII, trim, delimit as untrusted data]
  PRE --> LLM[LLM call with JSON schema prompt]
  LLM --> VAL{Zod validation}
  VAL -- invalid --> RETRY[Retry up to 2 times]
  RETRY --> VAL
  VAL -- still invalid --> FB[Fallback: manual form with preserved text]
  VAL -- valid --> RULES[Deterministic risk rules: keywords, category defaults, confidentiality]
  RULES --> MERGE[Merge AI priority with rule floor]
  MERGE --> STORE[(ai_analyses with model and version)]
  STORE --> UI[Clarifying questions, draft, recommendation]
  UI --> HUMAN[Human reviews and corrects]
```

- **Request understanding engine:** category, priority, summary, facts, missing information, questions, recommended authority, routing reason, confidentiality (Zod `RequestAnalysisSchema`).
- **Authority-facing engine:** three-line executive summary, key facts, missing evidence, suggested next action, similar complaints (pgvector similarity, same institution only).
- **Priority rule:** final priority = max(AI priority, deterministic rule floor); an authorised human may override with a reason.
- **Provider abstraction:** an `LlmProvider` interface with Gemini and OpenAI adapters, model name and version stored with each result, cost and latency metrics emitted.
- **Safety:** AI cannot approve, assign or grant access; confidential content is minimised or summarised before leaving the system; prompts and outputs are retained for audit; a labelled evaluation dataset gates every prompt or model change.

## 13. Workflow Engine Design

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> AI_PROCESSING
  AI_PROCESSING --> NEEDS_CLARIFICATION
  NEEDS_CLARIFICATION --> READY_FOR_SUBMISSION
  AI_PROCESSING --> READY_FOR_SUBMISSION
  READY_FOR_SUBMISSION --> SUBMITTED
  SUBMITTED --> UNDER_REVIEW
  UNDER_REVIEW --> AWAITING_APPROVAL
  AWAITING_APPROVAL --> UNDER_REVIEW: returned for clarification
  AWAITING_APPROVAL --> APPOINTMENT_PENDING: approved
  AWAITING_APPROVAL --> REJECTED: rejected
  APPOINTMENT_PENDING --> APPOINTMENT_SCHEDULED
  APPOINTMENT_SCHEDULED --> IN_PROGRESS
  IN_PROGRESS --> RESOLVED
  RESOLVED --> CLOSED
  REJECTED --> CLOSED
  DRAFT --> CANCELLED
  SUBMITTED --> CANCELLED
```

**Engine rules**

- `workflow-engine.service.ts` finds the definition, evaluates policy, resolves stages through the hierarchy service, creates steps in one transaction and activates only the first eligible stage(s).
- Decisions run inside a transaction with `SELECT ... FOR UPDATE` on the step (or a `version` check) and require `status = PENDING AND active = true AND assigned_user_id = actor`.
- Rejection or return halts later stages. Reassignment closes the old step as REASSIGNED and opens a new one for an eligible user.
- COI rule: if the actor, respondent or any approver appears as the subject of the complaint, that person is removed and the next eligible authority is substituted; if none, the fallback admin inbox is used.
- **Parallel safety path:** critical or security requests notify designated responders at submission through a separate notification rule. This is awareness, never an approval, and never waits on routine appointment approval.
- Overdue steps send reminders and appear in escalation reports; they never auto-approve.

## 14. Cloud Architecture (AWS Mumbai, ap-south-1)

```mermaid
flowchart TB
  U[Users] --> CF[CloudFront + AWS WAF]
  CF --> ALB[Application Load Balancer]
  subgraph PRIV[Private subnets across 2+ AZs]
    API1[ECS Fargate: API tasks]
    WK1[ECS Fargate: worker tasks]
    RDS[(RDS PostgreSQL Multi-AZ + RDS Proxy)]
    REDIS[(ElastiCache Redis)]
  end
  ALB --> API1
  API1 --> RDS
  API1 --> REDIS
  REDIS --> WK1
  WK1 --> RDS
  API1 --> S3[(S3 private buckets, KMS)]
  WK1 --> SES[SES email]
  WK1 --> LLM[LLM provider via NAT egress allow-list]
  API1 --> SM[Secrets Manager]
  PRIV --> OBS[CloudWatch, CloudTrail, GuardDuty, Prometheus, Grafana, Sentry]
```

**Why ECS Fargate:** no server management, simple horizontal scaling, fits a small team. Alternative: EC2 with Docker Compose (cheaper for the pilot, more operations work).

## 15. Storage Architecture

| Data | Store | Notes |
| --- | --- | --- |
| Transactional data | PostgreSQL | Source of truth, PITR enabled |
| Attachments | S3 private bucket | Private keys only, SSE-KMS, versioning, signed URLs valid 5 minutes, malware scan before availability |
| Audit archive | S3 with Object Lock | Monthly export of audit log, tamper-resistant |
| Embeddings | PostgreSQL pgvector | Similar-complaint search, institution-scoped |
| Analytics | Materialised views, later a read replica | Avoid load on transactional primary |

## 16. Caching Strategy

| Cache | Key | TTL | Invalidation |
| --- | --- | --- | --- |
| Role and permission lookups | `perm:{userId}` | 5 min | On role change event |
| Categories and workflow definitions | `cfg:{institutionId}:{type}` | 15 min | On admin update |
| Hierarchy resolution | `hier:{userId}` | 5 min | On relationship change |
| Dashboard aggregates | `dash:{role}:{scope}` | 2 min | Time based |

Never cache confidential request content or approval state. Approval decisions always read from PostgreSQL.

## 17. Queue Architecture

| Queue | Jobs | Retry | Notes |
| --- | --- | --- | --- |
| `ai` | Analysis, drafting, recommendation, summary | 3, exponential | Concurrency capped by LLM rate limits; dead-letter on failure |
| `notifications` | Email, in-app push | 5, exponential | Critical notifications use a high-priority lane |
| `escalation` | Due-date reminders, overdue reports | Scheduled (repeatable) | Never changes approval status |
| `analytics` | Aggregates, materialised view refresh | 2 | Low priority |
| `attachments` | Malware scan, checksum | 3 | File unavailable until clean |

Reliability pattern: **transactional outbox**. A relay polls `outbox_events` and publishes to BullMQ with idempotent consumers keyed by event ID.

## 18. Microservices Decision

Not needed for MVP. The AI module and notification worker are the first extraction candidates if scale or team size demands it, because they already run through queues and a narrow interface.

## 19. CI/CD Pipeline

```mermaid
flowchart LR
  PR[Pull request] --> L[Lint, typecheck]
  L --> UT[Unit tests]
  UT --> IT[Integration tests with Postgres and Redis containers]
  IT --> SEC[SAST, dependency and secret scan]
  SEC --> BLD[Docker build and image scan]
  BLD --> MERGE{Merge to main}
  MERGE --> STG[Deploy to staging, run migrations]
  STG --> E2E[Playwright E2E and AI evaluation suite]
  E2E --> APPROVE{Manual release approval}
  APPROVE --> PROD[Blue/green deploy to production]
  PROD --> SMOKE[Smoke tests, auto rollback on failure]
```

**Tools:** GitHub Actions (CI), Terraform (IaC), Amazon ECR (images), Trivy (image scan), CodeQL and Gitleaks (security scans), Playwright (E2E), k6 (load). Chosen for strong ecosystem, low cost and team familiarity.

## 20. Monitoring

| Signal | Tool | Examples |
| --- | --- | --- |
| Metrics | Prometheus + Grafana | p95 latency, error rate, queue depth, approval aging, AI latency and cost |
| Infra | CloudWatch | CPU, memory, RDS connections, ALB 5xx |
| Errors | Sentry | Exceptions with PII scrubbing |
| Alerts | Grafana Alerting to email/Slack/pager | Critical request unacknowledged, queue backlog, failed notification rate |
| Business | Dashboards | Time to first review, overdue approvals by department |

## 21. Logging

Structured JSON (pino) with correlation ID and institution ID, shipped to CloudWatch Logs. No secrets, tokens or confidential request text. Application logs 90 days; audit log retained 7 years.

## 22. Security Architecture

| Layer | Control |
| --- | --- |
| Edge | CloudFront, AWS WAF (managed rules, rate rules), TLS 1.2+ |
| Network | Private subnets, security groups by tier, no public DB, egress allow-list |
| Identity | Argon2id, JWT in HttpOnly cookies, rotating refresh tokens, MFA for privileged roles |
| Authorisation | RBAC + ABAC, tenant guard on every repository call, optional PostgreSQL row-level security |
| Data | KMS encryption at rest, field-level encryption for confidential descriptions (envelope keys) |
| Uploads | MIME and extension allow-list, size limit, ClamAV scan, private S3 keys |
| AI | Untrusted-input delimiting, no tool access for the model, schema validation, redaction, output audit |
| Audit | Append-only, hash-chained, archived with Object Lock |
| Secrets | AWS Secrets Manager, rotation, no secrets in images or repos |
| Supply chain | Pinned dependencies, SBOM, image signing, Dependabot |

**Key rule:** a student selecting a senior authority only expresses a preference. The policy engine and ABAC independently decide whether that route and inbox access are permitted.

## 23. Folder Structure

```text
campus-connect/
├── apps/
│   ├── web/            Next.js (app/ routes: student, faculty, hod, management, admin)
│   ├── api/            NestJS (modules/: auth, users, roles, organization, hierarchy, requests,
│   │                   ai, routing, workflows, approvals, appointments, availability,
│   │                   attachments, notifications, analytics, audit, admin, integrations)
│   └── worker/         BullMQ processors: ai, notification, escalation, analytics, attachments
├── packages/
│   ├── database/       Prisma schema, migrations, seed
│   ├── shared-types/   DTOs and enums shared by web and api
│   ├── validation/     Zod schemas
│   ├── api-client/     Generated OpenAPI client
│   ├── ui/             shadcn/ui based component library
│   └── config/         ESLint, TS, Tailwind presets
├── ai/                 prompts/, schemas/, evaluators/, test-datasets/
├── infrastructure/     docker/, terraform/, nginx/, monitoring/
├── docs/               architecture, database, API, workflow rules, security, ADRs
├── docker-compose.yml  turbo.json  pnpm-workspace.yaml  .env.example  README.md
```

Every backend module uses: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.dto.ts`, `*.policy.ts`, `*.events.ts`, `*.spec.ts`.

## 24. Technology Stack and Rationale

| Area | Choice | Why | Alternative |
| --- | --- | --- | --- |
| Frontend | Next.js + React + TypeScript | SSR, routing, large ecosystem, shared types | Vite SPA |
| UI | Tailwind + shadcn/ui | Fast, accessible, customisable | MUI |
| Backend | NestJS + TypeScript | DI and modules suit many domains, guards for authorisation | Express, Fastify |
| Database | PostgreSQL 16 | ACID for approvals, JSONB for AI output, pgvector | MySQL |
| ORM | Prisma | Typed queries, migrations | Drizzle, TypeORM |
| Queue | BullMQ + Redis | Retries, priorities, repeatable jobs | SQS |
| Auth | JWT + Keycloak (OIDC) later | Standards based, SSO-ready | Auth0, Cognito |
| AI | Gemini or OpenAI via abstraction | Structured outputs, cost flexibility | Self-hosted Llama for restricted data |
| AI validation | Zod | Strict runtime schemas | Ajv |
| Storage | S3 | Durable, private, cheap | MinIO |
| Deployment | Docker + ECS Fargate, Terraform | Low operations burden | EKS (overkill) |
| Observability | Prometheus, Grafana, Sentry, CloudWatch | Open standards | Datadog |
| Testing | Jest, Supertest, Playwright, k6 | Full pyramid | Vitest |

## 25. Design Patterns

| Pattern | Where |
| --- | --- |
| Modular monolith with domain events | Module boundaries |
| Repository | Data access isolation and tenant scoping |
| Policy / Strategy | Authorisation and routing rules |
| State machine | Request and approval lifecycle |
| Transactional outbox | Reliable events and notifications |
| Idempotency key | Submit and decision endpoints |
| Adapter | LLM providers, email, ERP and SSO integration |
| CQRS-lite | Read models for dashboards |
| Optimistic locking | Approval step concurrency |

## 26. Scalability Strategy

- Stateless API tasks scaled on CPU and request count; workers scaled on queue depth.
- RDS Proxy or PgBouncer for connection pooling; indexes on hot paths; cursor pagination.
- Read replica for analytics; materialised views for dashboards.
- Capacity planned on concurrent sessions, submission bursts, AI volume and notification throughput, not on registered users (1 lakh students is not 1 lakh concurrent users).
- Multi-campus growth through `institution_id` and `campus_id` scoping; table partitioning of `audit_logs` and `notifications` by month when volume requires.

## 27. Fault Tolerance

| Failure | Behaviour |
| --- | --- |
| LLM outage or timeout | Retry, then manual request form; no data lost |
| Redis unavailable | API continues for synchronous paths; outbox persists events; jobs resume when Redis returns |
| Notification failure | Retry with back-off; approval state unaffected; in-app inbox still shows the task |
| Worker crash | Jobs re-delivered; consumers idempotent |
| AZ failure | Multi-AZ RDS failover, tasks spread across AZs |
| Bad deployment | Blue/green with automatic rollback |
| Policy misconfiguration (no route) | Request routed to fallback admin inbox with an alert |

## 28. Disaster Recovery

| Item | Plan |
| --- | --- |
| RPO / RTO | RPO ≤ 15 minutes, RTO ≤ 4 hours |
| Database | PITR 35 days, daily snapshots copied to a second region (Hyderabad ap-south-2) |
| Object storage | Versioning and cross-region replication |
| Infrastructure | Terraform recreates the stack in the DR region |
| Drills | Quarterly restore test and annual full failover exercise |
| Runbooks | Documented in `docs/` for database restore, secret rotation and incident response |
