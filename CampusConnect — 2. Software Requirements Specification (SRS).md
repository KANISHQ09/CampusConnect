# CampusConnect — Software Requirements Specification (SRS)

*IEEE 830 / 29148-style · Version 1.0 · Document 2 of 4*

## 1. Introduction

### 1.1 Purpose

This SRS specifies the functional, non-functional, security, data and interface requirements of CampusConnect so that design, development and QA teams can implement and verify the system. It derives from the PRD (Document 1).

### 1.2 Scope

CampusConnect is a web application enabling students to raise requests and appointment needs with institutional authorities. AI assists with understanding, drafting, classification and routing *recommendations*. A policy engine builds the approval workflow. Authenticated humans make all approval decisions. The system is standalone, with a documented integration layer for a future ERP and SSO.

### 1.3 Definitions

| Term | Meaning |
| --- | --- |
| TG | Teacher Guardian, the academic mentor of a student |
| HOD | Head of Department |
| VC | Vice Chairman |
| Request | A student's formal submission (complaint, appointment need, correction, etc.) |
| Workflow Definition | Reusable template of review/approval stages for a category |
| Workflow Instance | One execution of a workflow for one request |
| Approval Step | A single review or approval stage assigned to a human |
| Policy Engine | Deterministic rules that resolve the route; AI input is advisory |
| RBAC / ABAC | Role-based / attribute-based access control |
| Outbox | Table used for reliable event publishing |
| IDOR | Insecure direct object reference |
| DPDP | India's Digital Personal Data Protection Act, 2023 |

## 2. System Overview

**Product perspective:** a modular monolith (NestJS) with an asynchronous worker for AI, notifications and escalation timers, backed by PostgreSQL, Redis and S3. Frontend is Next.js.

**Product functions:** identity and organisation, hierarchy, request lifecycle, AI intelligence, routing and workflow, human approvals, appointments, notifications, attachments, audit, analytics and administration.

**Design constraints:** human-controlled approvals; independence from the ERP database; multi-institution data isolation; private file storage.

## 3. User Roles

| Role | Key permissions |
| --- | --- |
| STUDENT | Create/edit own draft, submit, view own requests and student-visible timeline, book appointments |
| FACULTY | View assigned requests, respond, set availability |
| TG | Faculty permissions plus mentee-level review steps |
| HOD | Department inbox, approvals, department analytics |
| IT\_ADMIN | Users, hierarchy, categories, workflow configuration; no approval powers unless separately assigned |
| GRIEVANCE\_OFFICER / specialist authorities | Handle category-specific and confidential requests |
| VICE\_CHAIRMAN, CHAIRMAN | Senior approvals, executive dashboards, confidential items by need-to-know |
| SUPER\_ADMIN | Tenant configuration; audit read-only; cannot edit historical decisions |

Roles are assigned with scope (institution, campus, department) via `user_roles`.

## 4. Functional Requirements

### 4.1 Authentication and account

- **SRS-F-001** The system shall support registration with institutional email and registration number, with email verification.
- **SRS-F-002** The system shall support login, refresh, logout and password recovery.
- **SRS-F-003** The system shall require MFA for privileged roles (HOD and above, admins, specialist authorities).

### 4.2 Organisation and hierarchy

- **SRS-F-010** Admins shall manage institutions, campuses and departments.
- **SRS-F-011** The system shall store reporting relationships with `valid_from` and `valid_until`.
- **SRS-F-012** The system shall store specialist authorities and grievance channels independently of the reporting chain.
- **SRS-F-013** The system shall import users in bulk by CSV with validation, duplicate prevention and a downloadable report.

### 4.3 Request management

- **SRS-F-020** A student shall create a request in DRAFT status.
- **SRS-F-021** The system shall generate a unique tracking ID on creation.
- **SRS-F-022** A student shall edit a request only while in DRAFT, NEEDS\_CLARIFICATION or READY\_FOR\_SUBMISSION.
- **SRS-F-023** A student shall withdraw a request until it reaches IN\_PROGRESS.
- **SRS-F-024** The system shall maintain a timeline of events, filtered by viewer visibility.
- **SRS-F-025** Comments shall carry visibility (STUDENT\_VISIBLE or INTERNAL).
- **SRS-F-026** Submission shall be idempotent via an idempotency key.

### 4.4 AI intelligence

- **SRS-F-030** The AI shall extract category, priority, facts, missing information and confidentiality from the student's text.
- **SRS-F-031** The AI shall generate clarifying questions when information is insufficient.
- **SRS-F-032** The AI shall generate versioned formal drafts; the student shall explicitly accept a draft.
- **SRS-F-033** The AI shall recommend authority and route with a reasoning summary and confidence score.
- **SRS-F-034** All model output shall be validated against a strict Zod schema before persistence; invalid output shall be retried then fall back to the manual form.
- **SRS-F-035** The AI shall not approve, reject, assign or grant access.
- **SRS-F-036** Final priority shall combine AI assessment with deterministic risk rules; authorised humans may override.
- **SRS-F-037** After submission, the AI shall create an executive summary, key facts, missing evidence, suggested next action and similar-request references for authorities.

### 4.5 Routing and workflow

- **SRS-F-040** The policy engine shall resolve the workflow definition using institution, category, priority, confidentiality and requested authority.
- **SRS-F-041** The system shall verify that the requested senior authority is eligible to receive that request type.
- **SRS-F-042** The system shall detect conflicts of interest and exclude the conflicted person from the route, substituting the next eligible authority.
- **SRS-F-043** Workflows shall support sequential and parallel stages; only eligible stages are active.
- **SRS-F-044** Critical or security requests shall trigger immediate notification to designated responders; this notification shall not constitute an approval.
- **SRS-F-045** The system shall fail submission with an actionable error if no valid route exists, routing the request to a configured fallback administrator inbox.

### 4.6 Approvals

- **SRS-F-050** Only the assigned, authenticated user may decide a step, and only while it is PENDING and active.
- **SRS-F-051** Decisions: APPROVE, REJECT, RETURN\_FOR\_CLARIFICATION, REASSIGN. Remarks are mandatory for reject and return.
- **SRS-F-052** Concurrent decisions on a step shall result in exactly one success.
- **SRS-F-053** No AI output, notification delivery or automated check shall set a step to APPROVED.
- **SRS-F-054** Rejection or return shall halt subsequent stages until resolved.
- **SRS-F-055** Overdue steps shall trigger reminders and escalation notices, never automatic approval.
- **SRS-F-056** Reassignment shall be limited to eligible users within policy and fully audited.

### 4.7 Appointments

- **SRS-F-060** Authorities shall publish availability slots.
- **SRS-F-061** The system shall prevent double booking of a slot.
- **SRS-F-062** Appointment lifecycle: PROPOSED, CONFIRMED, RESCHEDULED, CANCELLED, COMPLETED, NO\_SHOW.
- **SRS-F-063** Appointment scheduling shall be offered only after the relevant approval stage has completed, when policy requires it.
- **SRS-F-064** Meeting type (in person or online), location or link shall be recorded.

### 4.8 Notifications, attachments, audit, analytics

- **SRS-F-070** Email and in-app notifications shall never contain restricted request details; they link to the authenticated view.
- **SRS-F-071** Attachments shall be validated by type and size, malware scanned, stored privately, and served by short-lived signed URLs.
- **SRS-F-072** Audit logs shall capture actor, entity, action, old and new value, IP and timestamp, append-only.
- **SRS-F-073** Dashboards shall present role-specific analytics (see PRD FR-22).

## 5. Non-Functional Requirements

| ID | Requirement |
| --- | --- |
| NFR-01 | Usability: responsive layout, WCAG 2.1 AA |
| NFR-02 | Localisation readiness via i18n framework |
| NFR-03 | Browser support: latest two versions of Chrome, Edge, Firefox, Safari |
| NFR-04 | Time handling: UTC storage, display in Asia/Kolkata |
| NFR-05 | API documented in OpenAPI 3 |

## 6. Security Requirements

- Passwords hashed with Argon2id; no plaintext secrets in code or logs.
- TLS 1.2+ everywhere; encryption at rest for PostgreSQL, Redis snapshots and S3 (KMS).
- Input validation on every endpoint; output encoding; CSRF protection for cookie sessions.
- Rate limiting per IP, user and endpoint (stricter on auth and AI endpoints).
- Prompt injection defences: student text treated as untrusted data, delimited in prompts, model has no tools or database access, outputs schema-validated.
- PII minimisation and redaction before external LLM calls; restricted content may use a redacted summary only.
- File uploads: MIME sniffing, extension allow-list, size limit, antivirus scan, private keys only.
- Tenant isolation: every query scoped by `institution_id`; enforced in repositories and, where feasible, PostgreSQL row-level security.
- Secrets in AWS Secrets Manager; quarterly rotation.
- Penetration test before pilot and before each major release.

## 7. Authentication

| Item | Requirement |
| --- | --- |
| Method (MVP) | Email + password with verification; JWT access token (15 min) and rotating refresh token (7 days) in HttpOnly secure cookies |
| MFA | TOTP for privileged users |
| Brute force | Lockout with back-off after 5 failures; CAPTCHA after repeated attempts |
| Future | OIDC via Keycloak and institutional SSO |
| Session | Revocable server-side refresh tokens; logout invalidates |

## 8. Authorization

- **RBAC** gives coarse permissions (e.g. `approval.decide`, `request.read.own`).
- **ABAC** adds attributes: institution, department, request confidentiality, assignment, conflict-of-interest flag, step state.
- Every read of a confidential request requires need-to-know (assigned step or explicit grant) and is logged.
- Policy checks live in `*.policy.ts` per module and are unit tested.
- Student-selected recipients are *requests*; the backend independently authorises every route.

## 9. Performance Requirements

| Metric | Target |
| --- | --- |
| API p95 (non-AI) | < 400 ms |
| Inbox list (paginated, 25 items) | < 500 ms at 1M requests |
| AI analysis (async) | Typically < 15 s, hard timeout 45 s |
| Concurrent sessions | 5,000 at launch, scalable to 25,000 |
| Notification dispatch latency | < 60 s for critical, < 5 min otherwise |
| File upload | 10 MB per file within 10 s on 10 Mbps |

## 10. Reliability

- Idempotent APIs for submissions, decisions and notifications.
- Transactional outbox so events are never lost after commit.
- Jobs retried with exponential back-off and dead-letter queue.
- A failed notification must never lose or alter an approval.
- AI outage degrades gracefully to the manual request form.

## 11. Availability

Target 99.5% pilot, 99.9% production. Multi-AZ RDS, at least two API tasks across AZs, health checks and auto-restart. Planned maintenance windows outside academic peak hours.

## 12. Scalability

Stateless API containers scale horizontally; workers scale per queue; PostgreSQL connection pooling (PgBouncer/RDS Proxy); read replica for analytics; cursor pagination; the schema supports multiple institutions and campuses without redesign.

## 13. Maintainability

Modular monolith with enforced module boundaries, a repository/service/controller pattern, typed shared contracts, linting and formatting in CI, at least 80% coverage on workflow, authorisation and AI validation code, ADRs for major decisions.

## 14. Portability

Docker containers, 12-factor configuration, cloud-neutral application code (S3-compatible storage interface, provider abstraction for LLM and email).

## 15. Database Requirements

- PostgreSQL 16, Prisma ORM with migrations under version control.
- UUID primary keys; `institution_id` on every institution-scoped record.
- Indexes on `(institution_id, status)`, `(student_id, created_at)`, `(assigned_user_id, status)`, `(category_id, priority)`, `(authority_id, start_time)`.
- Approval decisions use row locking or optimistic concurrency (`version` column).
- Audit table append-only (no UPDATE/DELETE grants for the application role).
- Soft-delete only where retention policy allows; retention schedule documented.
- Backups: see section 24.

## 16. API Requirements

- REST, versioned under `/api/v1/`, JSON, OpenAPI documented.
- Resource-oriented endpoints: auth, organisations, users, hierarchy, requests, ai, approvals, workflows, appointments, availability, admin.
- Consistent error envelope: `{ code, message, details, requestId }`.
- Pagination: cursor-based; filtering and sorting whitelisted.
- `Idempotency-Key` header supported on submit and decision endpoints.
- Approval endpoints verify assigned approver and PENDING state before accepting a decision.
- `/ai/drafts/:id/approve` confirms the student's draft only; it never approves an institutional request.

## 17. Third-party Integrations

| Integration | Purpose | Notes |
| --- | --- | --- |
| Gemini or OpenAI API | Analysis, drafting, summarisation | Provider abstraction; data minimisation |
| AWS S3 / KMS / SES | Storage, encryption, email | Mumbai region |
| Keycloak (later) | OIDC / SSO | Phase after MVP |
| ERP adapter (later) | Identity and hierarchy sync | Authenticated APIs/webhooks only; never direct DB access |
| Malware scanner (ClamAV) | Attachment scanning | Async |
| Sentry | Error tracking | PII scrubbing enabled |

## 18. External Interfaces

- **User interface:** four portals (Student, Faculty/TG, HOD, Management) plus Admin, responsive.
- **Software interfaces:** REST API, OIDC, SMTP/SES, S3 API, LLM HTTPS API.
- **Hardware interfaces:** none specific.
- **Communication:** HTTPS only; WebSocket or SSE for in-app notifications.

## 19. Error Handling

- Typed domain errors mapped to HTTP codes by a global exception filter.
- User-facing messages are actionable and non-revealing; internal detail goes to logs and Sentry.
- Validation errors list field-level issues.
- AI failures: retry twice, then show manual form with preserved student text.
- Workflow failures: transaction rollback and an admin alert; request moves to UNDER\_REVIEW with an admin fallback assignment.

## 20. Logging

- Structured JSON logs with correlation ID, user ID (hashed where required) and institution ID.
- No passwords, tokens, or confidential request text in application logs.
- Separate audit log (database, append-only) and access log for confidential records.
- Retention: application logs 90 days, audit 7 years (configurable by policy).

## 21. Monitoring

Prometheus metrics (latency, error rate, queue depth, AI latency/cost, approval aging) with Grafana dashboards; CloudWatch for infrastructure; Sentry for exceptions; alerts for 5xx spikes, queue backlog, failed notifications, overdue critical items and database saturation.

## 22. Compliance

- DPDP Act 2023: consent record, purpose limitation, retention and erasure workflow, breach notification process.
- Data residency in India (ap-south-1).
- Institutional record-keeping requirements for grievances (NAAC/NBA/UGC grievance norms).
- Accessibility: WCAG 2.1 AA.

## 23. Testing Requirements

| Type | Requirement |
| --- | --- |
| Unit | Services, policies, workflow engine, Zod schemas |
| Integration | Database, queues, notifications, S3 |
| E2E | Student-to-authority journeys (Playwright) |
| Security | RBAC, IDOR, tenant isolation, injection, prompt injection |
| Load | k6: concurrent users, submission bursts |
| AI evaluation | Labelled dataset measuring category and priority accuracy, factual consistency, routing correctness, hallucination and leakage |

Mandatory scenarios: student cannot read another's confidential request; AI priority cannot alter an approval; two simultaneous approvals cannot both succeed; rejection does not activate the next stage; a complaint against an HOD never routes through that HOD; failed notification does not lose an approval; admin cannot rewrite approval history.

## 24. Backup Strategy

| Item | Strategy |
| --- | --- |
| PostgreSQL | Automated daily snapshots, point-in-time recovery (35 days), cross-region copy |
| S3 | Versioning, cross-region replication for attachments |
| Redis | Treated as recoverable; durable state lives in PostgreSQL |
| Restore drills | Quarterly |
| RPO / RTO | RPO ≤ 15 min, RTO ≤ 4 h |

## 25. Deployment Requirements

- Docker images built in CI; environments: development, staging, production.
- Infrastructure as code (Terraform).
- Blue/green or rolling deployment with automated migration step and rollback plan.
- Secrets from Secrets Manager; no secrets in images.
- Production region AWS Mumbai (ap-south-1); WAF and CloudFront in front of ALB.
- Pilot release gated by the acceptance criteria in the PRD.
