# CampusConnect — Implementation Plan

*Version 1.0 · Document 4 of 4 · 14-week plan to a pilot-ready release, followed by hardening and rollout*

## 1. Planning Assumptions

- Team of 6: 1 tech lead/architect, 2 backend, 2 frontend, 1 DevOps/QA (part-time AI/prompt engineering shared by tech lead and one backend engineer).
- Two-week sprints; the 14 weeks cover 7 sprints.
- Pilot scope: one campus, selected departments, the cybersecurity and academic journeys first.
- Order of build is fixed by dependency: **Identity and hierarchy → Requests without AI → AI → Workflow → Appointments.** The AI must not be started before organisation data and authorisation exist, or it will recommend authorities the backend cannot identify or authorise.

## 2. Phases

### Phase 1 — Foundation (Weeks 1–2)

| Item | Detail |
| --- | --- |
| Tasks | Monorepo (pnpm + Turborepo); NestJS and Next.js skeletons; Docker Compose (Postgres, Redis, MinIO); Prisma base schema and first migration; auth (register, verify, login, refresh, logout, MFA); RBAC guard and tenant guard; institutions, campuses, departments; users, roles, scoped `user_roles`; audit interceptor; CI pipeline; Terraform dev environment |
| Deliverables | Working identity system, seeded roles, CI green, dev environment live |
| Dependencies | Decisions frozen in System Design; AWS account; email provider |
| Estimated time | 2 weeks |

### Phase 2 — Hierarchy and Requests (Weeks 3–4)

| Item | Detail |
| --- | --- |
| Tasks | `reporting_relationships` with validity dates; specialist authorities; CSV bulk import with report; student/faculty profiles; request categories; request CRUD, tracking ID, status machine; attachments (private S3, signed URLs, malware scan); comments with visibility; timeline; idempotency keys; student dashboard and manual request form |
| Deliverables | Complete manual request submission and tracking flow, without AI |
| Dependencies | Phase 1; hierarchy sample data from administration |
| Estimated time | 2 weeks |

### Phase 3 — AI Intelligence (Weeks 5–6)

| Item | Detail |
| --- | --- |
| Tasks | `LlmProvider` abstraction (Gemini, OpenAI); redaction service; Zod schemas; prompts (analysis, clarification, drafting, classification, summarisation); BullMQ `ai` queue with retries and fallback; `ai_analyses`, `ai_drafts`, `ai_recommendations`; deterministic risk rules; student AI assistant chat UI; draft edit and confirm; labelled evaluation dataset (min 200 realistic cases) and evaluation runner |
| Deliverables | AI-powered request assistant; evaluation report (category accuracy target 90%, zero approvals by AI) |
| Dependencies | Phase 2; LLM API keys; sample complaints for evaluation |
| Estimated time | 2 weeks |

### Phase 4 — Workflow Engine (Weeks 7–9)

| Item | Detail |
| --- | --- |
| Tasks | Workflow definitions and versions; policy engine and `institution_policies`; hierarchy resolver; conflict-of-interest detection; step generator with sequential and parallel stages; step activation; approval APIs with row-lock/optimistic concurrency; reject, return, reassign; fallback admin inbox; critical-incident parallel notification path; outbox relay; approval inboxes for faculty, TG, HOD; senior executive summary view; audit hash chain |
| Deliverables | Working approval engine verified by the mandatory security scenarios |
| Dependencies | Phases 1–3; routing policies agreed with management |
| Estimated time | 3 weeks |

### Phase 5 — Appointments and Notifications (Weeks 10–11)

| Item | Detail |
| --- | --- |
| Tasks | Availability slots; propose, confirm, reschedule, cancel; double-booking prevention; calendar UI; email (SES) and in-app notifications with content-safe templates; notification preferences; reminder jobs; escalation reminders (never auto-approve) |
| Deliverables | Complete appointment lifecycle and notification system |
| Dependencies | Phase 4 |
| Estimated time | 2 weeks |

### Phase 6 — Administration and Analytics (Week 12)

| Item | Detail |
| --- | --- |
| Tasks | Admin console: categories, workflows, policies, users, audit viewer; HOD, VC and Chairman dashboards; escalation monitoring; materialised views for reports |
| Deliverables | Management portal and configuration tools |
| Dependencies | Phases 4–5 |
| Estimated time | 1 week |

### Phase 7 — Testing, Hardening and Pilot (Weeks 13–14)

| Item | Detail |
| --- | --- |
| Tasks | Full E2E suite; authorisation, IDOR and tenant-isolation tests; prompt-injection tests; AI evaluation sign-off; k6 load test; penetration test and fixes; DPDP consent and retention setup; staging soak; production environment via Terraform; user training; pilot go-live |
| Deliverables | Pilot-ready release in production |
| Dependencies | All previous phases |
| Estimated time | 2 weeks |

### Phase 8 — Pilot Operation and Scale-Out (Weeks 15–26, post-release)

Pilot monitoring and fixes; feedback-driven UX improvements; analytics refinement; calendar sync; escalation timers tuning; ERP adapter and SSO design; multi-department and multi-campus rollout; capacity review for 1 lakh+ students.

## 3. Sprint Planning

| Sprint | Weeks | Goal | Exit criteria |
| --- | --- | --- | --- |
| 1 | 1–2 | Foundation and identity | Login, RBAC, org setup, CI/CD |
| 2 | 3–4 | Hierarchy and manual requests | Student submits and tracks a request |
| 3 | 5–6 | AI assistant | Analyse, clarify, draft, recommend; evaluation baseline |
| 4 | 7–8 | Workflow core | Policy engine, steps, approve/reject/return |
| 5 | 9–10 | Workflow hardening and appointments start | COI, concurrency, outbox; availability and booking |
| 6 | 11–12 | Notifications, admin, dashboards | Complete lifecycle visible to all roles |
| 7 | 13–14 | Hardening and pilot | All acceptance criteria met, pilot live |

Ceremonies: sprint planning, daily stand-up, mid-sprint review of AI evaluation metrics, sprint review with stakeholders, retrospective.

## 4. Milestones

| Milestone | Week | Definition of done |
| --- | --- | --- |
| M1 Identity ready | 2 | Users, roles and organisation managed securely |
| M2 Manual request journey | 4 | End-to-end submission and tracking without AI |
| M3 AI assistant demo | 6 | Student describes issue and receives validated draft |
| M4 Approval engine | 9 | Human approvals with passing security scenarios |
| M5 Appointment lifecycle | 11 | Propose, confirm, reschedule with notifications |
| M6 Management portal | 12 | Executive dashboards and admin tools |
| M7 Pilot go-live | 14 | Acceptance criteria and penetration test passed |

**First end-to-end proof journey (by week 9):** student reports an ERP vulnerability → AI marks critical and confidential → IT Security Head and designated senior authority notified immediately → human approvals → Vice Chairman appointment.

## 5. Git Branch Strategy

Trunk-based with short-lived branches.

| Branch | Purpose |
| --- | --- |
| `main` | Always deployable; protected; requires PR, review and green CI |
| `feat/<module>-<short-name>` | Feature work, merged within 2 days where possible |
| `fix/<issue>` | Bug fixes |
| `release/<version>` | Cut for pilot and later releases; hotfixes cherry-picked |
| `hotfix/<issue>` | Emergency production fixes |

Rules: Conventional Commits; squash merge; CODEOWNERS for `workflow`, `approvals`, `audit` and `ai` modules requiring tech-lead review; feature flags for incomplete features; database migrations reviewed by two engineers.

## 6. Folder Creation Order

1. Repository root: `pnpm-workspace.yaml`, `turbo.json`, `.env.example`, `docker-compose.yml`.
2. `packages/config`, `packages/shared-types`, `packages/validation`.
3. `packages/database` (Prisma schema and migrations).
4. `apps/api` with `common/`, `config/`, `database/`, then modules in this order: auth, organization, users, roles, hierarchy, requests, attachments, audit, ai, routing, workflows, approvals, appointments, availability, notifications, analytics, admin, integrations.
5. `apps/worker` with queues and processors.
6. `apps/web` with `(auth)`, `student`, `faculty`, `hod`, `management`, `admin`.
7. `packages/ui` and `packages/api-client`.
8. `ai/` prompts, schemas, evaluators, test datasets.
9. `infrastructure/` docker, terraform, monitoring; then `docs/`.

## 7. Database Creation Steps

1. Provision PostgreSQL 16 locally (Docker) and enable `pgcrypto` and `vector` extensions.
2. Migration 1: institutions, campuses, departments, users, roles, user\_roles, role\_permissions, refresh\_tokens.
3. Migration 2: reporting\_relationships, student\_mentors, request\_categories, requests, request\_attachments, request\_comments, idempotency\_keys.
4. Migration 3: ai\_analyses, ai\_drafts, ai\_recommendations, consent\_records.
5. Migration 4: workflow\_definitions, workflow\_instances, approval\_steps (with `version`, `active`), institution\_policies, policy\_versions, outbox\_events.
6. Migration 5: availability\_slots, appointments, notifications, notification\_preferences.
7. Migration 6: audit\_logs with restricted DB role (INSERT/SELECT only) and hash-chain trigger; indexes; optional row-level security policies.
8. Seed: roles, permissions, categories, default workflows, demo institution.
9. Production: run migrations in CI/CD with a pre-deploy backup and a tested rollback script.

## 8. Backend Development Order

Auth → organisation and users → roles and permission guards → audit interceptor → hierarchy → requests and timeline → attachments → outbox and queues → AI module → routing and policy engine → workflow engine → approvals → appointments and availability → notifications → analytics → admin and import → integration adapter stubs.

## 9. Frontend Development Order

Design tokens and `packages/ui` → auth screens → app shell and role-based navigation → student dashboard and request form → request detail and timeline → AI assistant chat with draft review → faculty/TG inbox and approval screen → HOD dashboard → appointment calendar → management dashboard with executive summaries → admin console → notifications centre → accessibility and mobile polish.

## 10. API Development Order

| Order | API group | Reason |
| --- | --- | --- |
| 1 | `/auth/*`, `/auth/me` | Everything depends on identity |
| 2 | `/organizations`, `/campuses`, `/departments`, `/users`, hierarchy | Routing needs organisation data |
| 3 | `/requests/*`, attachments, comments, timeline | Core entity |
| 4 | `/ai/*` | Needs requests and categories |
| 5 | `/workflows/*`, `/approvals/*` | Needs requests, hierarchy, AI recommendation |
| 6 | `/availability/*`, `/appointments/*` | Follows approvals |
| 7 | `/admin/*`, analytics | Configuration and reporting |

Contract-first: OpenAPI is generated from DTOs; the frontend consumes the generated client.

## 11. Authentication Implementation

1. Argon2id hashing; password policy; breached-password check.
2. Email verification token (single use, 24 h).
3. Access JWT (15 min) and rotating refresh token (7 days) in HttpOnly, Secure, SameSite cookies; refresh reuse detection revokes the token family.
4. TOTP MFA enrolment and enforcement for privileged roles; recovery codes.
5. Login rate limiting, lockout and audit of failures.
6. `JwtAuthGuard`, `RolesGuard`, `TenantGuard` and per-module policy classes.
7. Later: Keycloak OIDC strategy and `external_identity_map`, behind a feature flag.

## 12. Testing Strategy

| Layer | Scope | Tools | Gate |
| --- | --- | --- | --- |
| Unit | Services, policies, workflow engine, Zod schemas | Jest | 80% coverage on critical modules |
| Integration | Repositories, queues, outbox, S3, notifications | Jest, Testcontainers | Every PR |
| E2E | Student-to-authority journeys | Playwright | Every merge to main |
| Security | RBAC, IDOR, tenant isolation, injection, prompt injection | Custom suites, OWASP ZAP | Before pilot, then each release |
| Concurrency | Two simultaneous approvals; double booking | Jest with parallel calls | Every PR touching approvals |
| AI evaluation | Category/priority accuracy, factual consistency, routing correctness, hallucination, leakage | Evaluation runner on labelled dataset | Every prompt or model change |
| Load | Concurrent users, submission bursts, AI queue | k6 | Before pilot |

**Ten mandatory scenarios:** student cannot read another's confidential request; faculty cannot approve another authority's step; AI priority cannot change an approval; rejection does not activate the next stage; simultaneous approvals produce one success; a complaint against an HOD does not route through that HOD; critical security reports reach responders; notifications never expose restricted details; a failed notification never loses an approval; admins cannot silently rewrite approval history.

## 13. Deployment Checklist

- [ ] Terraform applied for production (VPC, subnets, ALB, ECS, RDS Multi-AZ, ElastiCache, S3, KMS, WAF, CloudFront).
- [ ] Secrets in Secrets Manager; rotation configured.
- [ ] Database migrations applied; restricted audit role verified.
- [ ] TLS certificates and domain configured; HSTS enabled.
- [ ] SES domain verified (SPF, DKIM, DMARC).
- [ ] LLM provider keys, budgets and rate limits set; egress allow-list active.
- [ ] Backups and PITR verified by a restore test.
- [ ] Monitoring dashboards and alerts live; on-call contact list set.
- [ ] Penetration test findings closed (critical and high).
- [ ] Load test targets met.
- [ ] Seed data loaded: roles, categories, workflows, policies, hierarchy import validated.
- [ ] Privacy notice, consent text and retention policy approved.
- [ ] Runbooks reviewed; rollback tested.
- [ ] Pilot users trained; support channel announced.

## 14. Post-Deployment Tasks

1. Daily monitoring during the first two weeks: errors, queue depth, AI cost, overdue approvals.
2. Weekly review of AI misclassifications; add cases to the evaluation dataset.
3. Collect user feedback through in-app survey and department interviews.
4. Review audit samples and confidentiality access logs monthly.
5. Tune routing policies and approval due times with administration.
6. Quarterly restore drill and dependency/security update cycle.
7. Publish a pilot report against the success metrics in the PRD.

## 15. Future Enhancements

- ERP adapter, institutional SSO (OIDC/SAML) and automated hierarchy sync.
- Calendar sync (Google, Outlook), SMS and WhatsApp notifications.
- Hindi and regional-language input, including voice.
- Predictive analytics for recurring institutional issues.
- Self-hosted model for restricted data.
- Native mobile apps, and multi-institution (group-wide) rollout.

## 16. Team Responsibilities

| Role | Responsibilities |
| --- | --- |
| Tech lead / architect | Architecture decisions, workflow and policy engine, code review on critical modules, AI safety rules |
| Backend engineers (2) | NestJS modules, Prisma, queues, approvals, appointments, integrations |
| Frontend engineers (2) | Next.js portals, component library, AI assistant UI, dashboards, accessibility |
| DevOps / QA | Terraform, CI/CD, monitoring, test automation, load and security testing |
| AI / prompt engineer (shared) | Prompts, schemas, evaluation dataset, provider abstraction, cost control |
| Product owner (institution side) | Policies, hierarchy data, acceptance, stakeholder alignment |
| Security advisor (part-time) | Threat model, pen test coordination, DPDP compliance review |

## 17. Risk Mitigation

| Risk | Mitigation | Owner |
| --- | --- | --- |
| Hierarchy and policy data arrive late | Start CSV import and sample data in week 1; escalate through product owner | Product owner |
| AI misroutes or under-prioritises critical issues | Deterministic risk floor; human override; weekly evaluation | AI engineer |
| Authorisation bug exposes confidential requests | Policy tests per module; pen test; need-to-know access logging | Tech lead |
| Workflow engine complexity delays Phase 4 | Ship sequential-first, add parallel stages in sprint 5; keep AI separate | Tech lead |
| LLM cost or outage | Provider abstraction, rate limits, budgets, manual fallback | Backend lead |
| Low authority adoption | Training, inbox reminders, management sponsorship, simple inbox UI | Product owner |
| Scope creep to entire institution | Pilot one campus; backlog gating by tech lead and product owner | Product owner |
| Data protection non-compliance | Consent, minimisation, retention, breach process reviewed before pilot | Security advisor |

## 18. Time Estimates Summary

| Phase | Weeks | Cumulative |
| --- | --- | --- |
| 1 Foundation | 2 | 2 |
| 2 Hierarchy and requests | 2 | 4 |
| 3 AI intelligence | 2 | 6 |
| 4 Workflow engine | 3 | 9 |
| 5 Appointments and notifications | 2 | 11 |
| 6 Administration and analytics | 1 | 12 |
| 7 Testing and pilot | 2 | 14 |
| 8 Pilot operation and scale-out | 12 | 26 |

Buffer: 15% contingency is built into Phases 4 and 7 (the highest-risk phases). ERP integration is estimated separately (6–8 weeks) once the institution provides API access and data contracts.
