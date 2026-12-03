# CampusConnect — Product Requirements Document (PRD)

*AI-Powered Institutional Appointment & Escalation System · Version 1.0 · Document 1 of 4 (PRD → SRS → System Design → Implementation Plan)*

## 1. Project Title

**CampusConnect** — an AI-assisted, human-controlled appointment, request and escalation platform for the entire institution (students, faculty, TGs, HODs, Vice Chairman and Chairman).

## 2. Executive Summary

Students in large institutions struggle to reach the right authority. They do not know who handles a given problem, how to word a formal request, or how to escalate when the first contact does not respond. Authorities, in turn, receive unstructured, badly routed and unprioritised requests.

CampusConnect lets a student describe a concern in plain language. An AI assistant understands it, asks clarifying questions, drafts a formal request, classifies it, assesses urgency and recommends a route. A deterministic workflow engine then decides which authorities must review it, and **authenticated humans make every approval decision**. The AI never approves, rejects or grants access.

The product is a standalone application with its own identity, hierarchy and data, designed so it can integrate with the existing ERP via APIs and SSO later. It must scale to 1 lakh+ students across multiple colleges, departments and organisational units.

## 3. Vision Statement

Every student can reach the right person, with a clear and well-formed request, through a transparent and auditable process — without bypassing institutional authority and without delay for urgent matters.

## 4. Problem Statement

| # | Problem | Impact |
| --- | --- | --- |
| 1 | Students do not know the correct authority for an issue | Requests sent to wrong people, delays |
| 2 | Informal, incomplete requests | Back-and-forth, low resolution rate |
| 3 | No consistent escalation path (TG → HOD → VC → Chairman) | Serious issues stall or are lost |
| 4 | Hierarchy is mistaken for workflow | Complaints routed through conflicted parties |
| 5 | Urgent or security issues treated like routine requests | Risk exposure (e.g., data exposure in ERP) |
| 6 | No audit trail or status visibility | Low trust, no accountability |
| 7 | Senior management lacks prioritised summaries | Decision fatigue, missed critical items |

## 5. Proposed Solution

Three independent engines, deliberately separated:

1. **AI Intelligence Engine** — understands the student, asks clarifying questions, drafts, classifies, estimates urgency, recommends routing and produces executive summaries for authorities.
2. **Workflow Intelligence Engine** — a deterministic policy engine that decides which authorities must review a request, in what order, with conflict-of-interest handling.
3. **Human Decision System** — authenticated authorities approve, reject, return for clarification or reassign.

Supporting capabilities: appointment scheduling, notifications, attachments, audit logging, analytics and administration.

## 6. Target Users

| Role | Primary needs |
| --- | --- |
| Student | Explain a problem easily, track status, book appointments |
| Faculty | Review assigned requests, set availability, respond |
| TG (Teacher Guardian) | Mentor-level review of student requests |
| HOD | Department inbox, approvals, escalation monitoring |
| Specialist authority (IT Security Head, Grievance Officer, Exam Controller) | Handle category-specific and confidential cases |
| Vice Chairman / Chairman | Prioritised executive summaries, senior approvals, trends |
| IT / Super Admin | Configure organisation, roles, categories, workflows, policies |

## 7. User Personas

**Aarav, 2nd-year B.Tech student.** Found a possible data exposure in the college ERP. Unsure whom to tell. Wants a safe, confidential route and confirmation that someone senior has seen it.

**Dr. Meera, Faculty and TG.** Handles 40+ mentees. Wants a clear approval inbox with context summaries, not long email threads.

**Prof. Rao, HOD.** Needs to see department-wide issue trends, pending approvals and escalations that are aging.

**Vice Chairman.** Has limited time. Wants three-line summaries, critical items first, and one-click access to decide.

**Nisha, IT Administrator.** Must onboard thousands of users via CSV, maintain hierarchy changes each semester and tune routing policies without code changes.

## 8. User Stories

**Students**

- As a student, I describe my issue in my own words so the system drafts a formal request for me.
- As a student, I answer clarifying questions so my request is complete before submission.
- As a student, I edit and confirm the AI draft so that nothing is submitted without my consent.
- As a student, I track status and timeline so I know who is reviewing my request and why.
- As a student, I book or reschedule an appointment once approved.
- As a student, I mark a concern as confidential so only need-to-know authorities see it.

**Authorities**

- As a faculty/TG/HOD, I see a pending-approvals inbox sorted by priority and due date.
- As an approver, I read an AI executive summary but make my own decision, with remarks.
- As an approver, I return a request for clarification or reassign it when out of scope.
- As a senior authority, I see critical and confidential items first with escalation history.
- As an authority, I publish availability slots and confirm or reschedule appointments.

**Administrators**

- As an admin, I bulk-import users and receive an import report.
- As an admin, I configure categories, workflows, routing policies and approval due times.
- As an admin, I view audit logs and cannot silently alter past decisions.

**Security**

- As an incident responder, I am notified immediately about critical security reports, independent of routine appointment approval.

## 9. Functional Requirements

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | User registration, login, email verification, password recovery, MFA for privileged roles | Must |
| FR-02 | Institution, campus and department management | Must |
| FR-03 | Role- and scope-based access (user may hold different roles in different scopes) | Must |
| FR-04 | Reporting hierarchy with validity dates (student → TG → HOD → VC) | Must |
| FR-05 | Specialist authorities and grievance channels stored independently of hierarchy | Must |
| FR-06 | Student creates request (conversational AI assistant or manual form) | Must |
| FR-07 | AI analysis: category, priority, extracted facts, missing information | Must |
| FR-08 | AI clarifying questions and formal draft generation with versions | Must |
| FR-09 | Student confirms draft before submission | Must |
| FR-10 | Attachments with private storage and short-lived download links | Must |
| FR-11 | AI route recommendation stored separately from final human decision | Must |
| FR-12 | Policy engine resolves actual workflow; student-selected authority is a request, not a grant | Must |
| FR-13 | Workflow with sequential and parallel stages, due dates, reassignment | Must |
| FR-14 | Human approve / reject / return / reassign with mandatory remarks on reject and return | Must |
| FR-15 | Conflict-of-interest detection (e.g., complaint against an HOD bypasses that HOD) | Must |
| FR-16 | Immediate safety/security escalation notification that is not an approval | Must |
| FR-17 | Appointment availability, proposal, confirmation, reschedule, cancel | Must |
| FR-18 | Email and in-app notifications with confidentiality-safe content | Must |
| FR-19 | Request timeline visible to student (student-visible events only) | Must |
| FR-20 | Internal comments with visibility control (student-visible vs internal) | Should |
| FR-21 | Executive summaries and AI-flagged similar complaints for authorities | Should |
| FR-22 | Role-specific dashboards and analytics | Should |
| FR-23 | Bulk user import with validation and report | Must |
| FR-24 | Immutable audit log of access and decisions | Must |
| FR-25 | Student feedback after resolution | Could |

## 10. Non-Functional Requirements

| Category | Requirement |
| --- | --- |
| Performance | API p95 < 400 ms for non-AI endpoints; AI analysis returned asynchronously, typically within 15 s |
| Scalability | 1 lakh+ registered users; support at least 5,000 concurrent sessions at launch, horizontally scalable |
| Availability | 99.5% in pilot, 99.9% at full rollout |
| Security | OWASP ASVS L2, encryption in transit and at rest, MFA for privileged users |
| Privacy | Data minimisation before external AI calls; retention and deletion policy |
| Auditability | All approvals and sensitive reads logged in append-only form |
| Usability | Mobile-responsive; WCAG 2.1 AA |
| Maintainability | Modular monolith, 80%+ coverage on workflow and authorisation logic |
| Portability | Containerised; cloud-neutral application layer |
| Localisation | English at launch; i18n-ready for Hindi and regional languages |

## 11. Features

**Core (MVP)**

- Identity, roles, organisation and hierarchy
- Request lifecycle with attachments and timeline
- AI request assistant (analyse, clarify, draft, classify, recommend)
- Workflow engine with human approvals
- Appointments and notifications
- Audit log, basic admin console

**Advanced**

- Authority-facing executive summaries and similar-complaint detection
- Configurable workflow designer and policy versions
- Escalation timers (auto-notify on overdue, never auto-approve)
- Analytics dashboards for HOD, VC and Chairman
- Calendar sync (Google/Outlook)

**Future scope**

- ERP integration adapter and institutional SSO (OIDC/SAML)
- WhatsApp/SMS notification channels
- Multilingual voice-based request input
- Predictive insights on recurring institutional issues
- Native mobile apps

## 12. Success Metrics

| Metric | Target (6 months post pilot) |
| --- | --- |
| Requests submitted with complete information on first attempt | ≥ 80% |
| AI category accuracy (human-verified sample) | ≥ 90% |
| Median time-to-first-review | < 24 h (critical < 1 h notification) |
| Misrouted requests | < 5% |
| Student satisfaction (CSAT) | ≥ 4.0 / 5 |
| Approvals made by AI | Exactly 0 |
| Critical security reports acknowledged by responders | < 1 h |
| Authority weekly active usage | ≥ 85% |

## 13. Competitive Analysis

| Alternative | Strengths | Gaps |
| --- | --- | --- |
| Email / paper letters | Familiar | No tracking, routing or audit |
| Existing college ERP grievance module | Integrated data | Form-based, no AI help, rigid routing |
| ServiceNow / Zendesk-style ticketing | Mature workflows | Expensive, not institution-hierarchy aware, heavy |
| Google Forms + WhatsApp | Cheap, fast | No confidentiality, no audit, chaotic |
| **CampusConnect** | AI drafting, hierarchy-aware policy routing, human approvals, appointments, confidentiality | New product; needs ERP integration later |

## 14. Business Value

- Faster resolution and fewer misdirected requests.
- Early detection of security and welfare incidents.
- Evidence trail for accreditation (NAAC/NBA) and governance.
- Management visibility into institutional pain points.
- Reduced administrative load on faculty and HODs.

## 15. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| AI misclassifies a critical issue | Medium | High | Deterministic risk rules combined with AI; human correction of classification |
| Student gains access to senior inbox by choosing recipient | Medium | High | Backend policy validates every route |
| Confidential data leaks to external LLM or notifications | Medium | High | Redaction, data minimisation, content-safe notifications |
| Stale hierarchy data causes wrong routing | High | Medium | Validity dates, admin tooling, ERP sync later |
| Authorities ignore inbox | Medium | Medium | Due dates, reminders, escalation reports |
| Prompt injection via student text | Medium | Medium | Structured outputs, schema validation, no tool access for the model |
| Scope creep across the whole institution | High | Medium | Pilot with one campus and one journey first |
| LLM vendor cost or outage | Medium | Medium | Provider abstraction and fallback to manual form |

## 16. Assumptions

1. Standalone first; ERP integration is a later phase through adapter, APIs and SSO.
2. Initial pilot covers one campus and a few departments; the data model supports multiple campuses from day one.
3. Institutional email addresses and registration numbers are available for identity verification.
4. Hierarchy data (TG, HOD, VC mapping) can be provided as CSV by administration.
5. Gemini or OpenAI API is permitted for non-restricted content; restricted content may require redaction or a self-hosted model.
6. English is the primary interface language for MVP.
7. Hosting is AWS Mumbai (ap-south-1) to meet data-residency expectations.
8. A small team (4–6 engineers) is available for roughly 14 weeks.
9. The institution will define routing policies and approval due times with administration before Phase 4.
10. Only email and in-app notifications are in MVP.

## 17. Constraints

- **Manual approvals at every approval stage.** No AI-generated or automatic approvals.
- Student personal data and complaints are sensitive; must follow applicable Indian data-protection law (DPDP Act 2023).
- No dependency on the ERP production database or schema.
- Budget-conscious cloud footprint during pilot.
- Attachments never public; private object storage only.

## 18. Acceptance Criteria

1. Students can securely register, log in and verify email.
2. All institutional roles and reporting relationships are configurable.
3. Natural-language input yields classification, clarifying questions and a formal draft.
4. Students edit and confirm drafts before submission.
5. AI route recommendation is stored separately from the human decision.
6. Workflow steps are generated from configured policy, not from AI output alone.
7. Every approval step changes status only via an authenticated assigned human.
8. Faculty, TG and HOD each have an approval inbox.
9. Senior authorities see prioritised executive summaries.
10. Students see timeline and approval history without internal notes.
11. Appointments can be proposed, confirmed and rescheduled.
12. All sensitive access and decisions are audited.
13. Confidential and critical complaints follow protected escalation policies.
14. A complaint against an authority never routes through that authority.
15. Security tests for IDOR, RBAC bypass and concurrent approvals pass.

## 19. MVP Scope

**In scope:** identity and organisation, hierarchy, request management with attachments, AI assistant (analyse, clarify, draft, classify, recommend), workflow engine (sequential and limited parallel), manual approvals, appointments, email and in-app notifications, audit log, admin console, role dashboards (basic), single-campus pilot.

**Out of scope for MVP:** ERP integration and SSO, SMS/WhatsApp, native mobile apps, calendar sync, advanced analytics, multilingual input, predictive insights.

**MVP journey to prove first:** a student reports an ERP security vulnerability → AI classifies as critical and confidential → IT Security Head and designated senior authority notified immediately → human approvals → Vice Chairman appointment.

## 20. Future Roadmap

| Horizon | Items |
| --- | --- |
| 0–3 months (MVP pilot) | Core journey on one campus; collect AI evaluation data |
| 3–6 months | Multi-department rollout, executive dashboards, escalation timers, calendar sync |
| 6–9 months | ERP adapter, institutional SSO, multi-campus rollout |
| 9–12 months | Group-wide rollout (1 lakh+ students), SMS/WhatsApp, Hindi and regional languages |
| 12+ months | Predictive analytics, voice input, mobile apps, self-hosted model option for restricted data |
