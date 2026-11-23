3. Tech Stack & Hosting (GitHub Student Pack — 0 TND)
Frontend: React (Vite), React Router, Tailwind CSS, i18next + react-i18next (FR/EN), Material Icons (@mui/icons-material or Google Material Symbols)

Backend: Node.js, Express, mysql2/promise, jsonwebtoken (JWT), bcryptjs, multer, cors, helmet, express-rate-limit, zod (validation), swagger-ui-express + yamljs

Database: MySQL (el_warcha_db, charset utf8mb4_unicode_ci) — local via XAMPP, production via Azure

Hosting & Infrastructure:

Frontend: Vercel (free tier, auto-deploy from GitHub)

Backend + MySQL + Persistent File Storage: Microsoft Azure for Students ($100 credit) (Ubuntu VM running Node.js + MySQL + persistent disk, or Azure App Service + Azure Database for MySQL)

Domain & SSL: Free domain + HTTPS/TLS via Namecheap / Name.com (Student Pack)

4. Scope Breakdown (MoSCoW)
Must Have (MVP — Priority 1)
User registration, login, and JWT authentication (passwords hashed with bcrypt).

Project CRUD (creator is automatically inserted into project_members as LEADER).

Member invitations via email OR shareable invite link (invitations.token).

Per-project Role-Based Access Control (LEADER vs MEMBER). A single user can hold different roles across different projects.

Mini-project CRUD within a project (Leader only).

Task CRUD with a single unique assignee and a mandatory deadline (Leader only).

Work submission by the assigned member with comment, link, and/or file upload.

Submission review by the Project Leader: Accept or Reject (rejection MUST require a review_comment, preserve the submission record, and revert task status to IN_PROGRESS).

Automatic, dynamic progress calculation for projects and mini-projects.

Strict access control (users cannot read/modify projects they do not belong to).

Should Have (Phase 2 — Priority 2)
Detailed dashboard (active projects, upcoming deadlines, pending validations).

In-app notifications (invitations, task assignments, submissions, accept/reject reviews).

Search and filtering for projects and tasks (by mini-project, assignee, status, keyword).

Task editing and reassignment by Leader.

Chronological submission & review history per task.

User profile management (name, avatar, preferred language FR/EN, GDPR account deletion).

Mini-project progress tracking alongside overall project progress.

Mobile-first responsive interface (desktop, tablet, phone).

Won't Have (Strictly Out of Scope — Do Not Build)
Native iOS / Android apps or PWA

Real-time instant messaging / chat or video conferencing

Billing, subscriptions, or financial resource management

Public social network features

Multi-company/enterprise tenant architecture

Full offline mode or complex external integrations (e.g., Google Calendar sync)

5. Non-Negotiable Domain & Technical Rules
1:1 Naming Convention (snake_case): All MySQL columns and REST JSON request/response keys MUST use snake_case exactly as defined in docs/schema.sql and docs/openapi.yaml. Do not convert to camelCase at the API boundary.

Standard API Error Format: Every error response must return:

JSON
{ "error": "Human-readable message", "code": "MACHINE_ERROR_CODE" }
Dynamic Progress Calculation (No Stored Percentage): Never add a progress column to projects or mini_projects. Always compute progress dynamically from tasks:ROUND((COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) / NULLIF(COUNT(id), 0)) * 100, 0) (return 0 when a project or mini-project has 0 tasks).

Task & Submission State Machine:

New task starts as TODO.

Assigned member can toggle TODO <-> IN_PROGRESS.

Assigned member submits work -> creates row in submissions (status = 'PENDING') and sets tasks.status = 'SUBMITTED'.

Leader reviews submission:

ACCEPTED -> submissions.status = 'ACCEPTED', tasks.status = 'COMPLETED'.

REJECTED -> requires non-empty review_comment, sets submissions.status = 'REJECTED', reverts tasks.status = 'IN_PROGRESS'.

Security & Compliance:

Use parameterized queries (?) in mysql2 everywhere — ZERO string concatenation in SQL.

Protect routes with helmet, strict cors (CLIENT_URL), rate limiting on /api/auth/*, and input validation (zod).

Validate uploaded files in multer (max 10 MB, whitelist safe extensions: pdf, docx, xlsx, pptx, zip, png, jpg, jpeg, txt, md; strip unsafe characters from filenames).

Log critical actions (PROJECT_CREATE, PROJECT_DELETE, ROLE_CHANGE, SUBMISSION_REVIEW, USER_DELETE) to audit_logs.

Enforce GDPR consent on registration (gdpr_consent = true) and support right to erasure (DELETE /api/users/me).

Performance Targets: Main pages load in < 3 seconds; standard API actions respond in < 2 seconds.

6. UI/UX, Accessibility & Design System
Brand Palette:

Primary Dark Blue: #1F4E79 (headers, primary buttons, active nav)

Accent Light Blue: #5A9BD5 (links, progress bars, highlights, secondary actions)

Base Surface: #FFFFFF (cards, main canvas)

Neutral UI Helpers: #F5F7FA (page background), #E2E8F0 (borders), #1E293B (primary text), #64748B (secondary text)

Semantic Status Colors: Success #16A34A, Warning #D97706, Danger #DC2626

Typography: Inter or Roboto (loaded via Google Fonts).

Icons: Material Icons only.

UX Rules:

Mobile-first responsive layout (collapsible drawer nav on mobile, sidebar on desktop).

Max 3 clicks to reach any core feature.

WCAG 2.1 Level AA color contrast, labeled form inputs, and keyboard focus states.

Multilingual (FR & EN): Every visible UI label, button, toast, and validation error MUST come from client/src/i18n/locales/{fr,en}.json. Never hardcode French or English copy directly in JSX. Default language: fr.

Clear Feedback: Toast notifications for every success and error action.

7. Final Deliverables & Acceptance Criteria
Required Academic Deliverables
Cahier des charges (completed)

UML diagrams (docs/uml/)

Database model (docs/schema.sql + relational diagram)

Application source code (client/ + server/)

Operational MySQL database

Test report (docs/test-report.md / PDF)

Technical documentation (docs/technical-doc.md + live Swagger at /api-docs)

User guide (docs/user-guide.md)

Deployed, functional web application

Acceptance Criteria (Every Item Must Pass on Day 9)
[ ] User can register and log in.

[ ] Project creator automatically becomes LEADER of their project.

[ ] A single user can hold different roles (LEADER / MEMBER) across different projects.

[ ] Leader can invite members (by email or link).

[ ] Accepting an invitation adds the user to the project.

[ ] Leader can create mini-projects and tasks.

[ ] Every task has a single unique assignee and a deadline.

[ ] Assigned member can submit work (comment, link, or file).

[ ] Leader can accept or reject a submission.

[ ] Rejecting a submission preserves its comment and returns the task to IN_PROGRESS.

[ ] Project and mini-project progress calculates accurately.

[ ] Access rights and sensitive data are protected (JWT, bcrypt, RBAC, SQLi/XSS protection).

[ ] Application works cleanly on both desktop and mobile browsers.

8. 10-Day Sprint Progress Tracker
AI & Dev Workflow Rule: Check this tracker first to know what is done. Work on feature branches off dev (e.g., feat/auth-api), never commit directly to main. Update checkboxes as tasks are merged.

[x] Day 1 — Contracts & Setup: Monorepo skeleton, .gitignore, .env.example, docs/schema.sql (verified in MySQL), docs/openapi.yaml, docs/uml/ diagrams, CONTEXT.md.

[x] Day 2 — Backend Auth & Projects: Initialize server/, Express + Swagger (/api-docs), MySQL pool, JWT + bcrypt auth, users/me, projects CRUD, RBAC middleware.

[x] Day 3 — Backend Invitations, Mini-Projects & Tasks: Invitation creation/preview/accept/decline, mini-projects CRUD, tasks CRUD + filters + assignee status toggle.

[x] Day 4 — Backend Submissions, Progress, Notifications & Audit: multer file uploads, submission create/history, Leader review (accept/reject + comment + task revert), dynamic progress SQL, /dashboard, /notifications, audit_logs.

[ ] Day 5 — Frontend Shell, i18n & Projects: Initialize client/ (Vite + React + Tailwind + i18next FR/EN + Material Icons), Auth pages, Layout/Nav, Dashboard & Project list connected to API.

[ ] Day 6 — Frontend Project Workspace: Role-aware Project view (LEADER vs MEMBER), Member management, Invite modal + /invite/:token acceptance page, Mini-Projects & Task boards/lists.

[ ] Day 7 — Frontend Submissions & Validation: Task detail modal, Member submission form (comment/link/file), Leader validation queue (accept/reject + required feedback), live progress bars.

[ ] Day 8 — Should-Have Polish: Notifications dropdown/page, Search & filters, Task reassignment, Submission history timeline, Profile & GDPR deletion, mobile responsive pass, FR/EN audit.

[ ] Day 9 — Deploy & QA: Deploy Frontend (Vercel) + Backend/MySQL (Azure Student Pack) + HTTPS domain. Verify all 13 acceptance criteria and write Test Report.

[ ] Day 10 — Docs & Demo Prep: Finalize Technical Documentation, User Guide, UML/DB exports, and run full end-to-end demo rehearsal.