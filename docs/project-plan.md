# IncidentHub — Master project plan
Version 1.0 | Status: planning; no implementation verified

## Assessment
Build a functional MERN application, test major workflows, publish a public GitHub repository with setup/run instructions, screenshots or demo, architecture, limitations and 3–5 genuine Code0 activities. Deadline: 72 hours after email receipt (estimated Dec 13, 2026, 10:51 AM IST; confirm original timestamp).

## Feature register
All items are pending. P0 = submission priority; P1 = implement after P0 passes; P2 = stretch.

| ID | Priority | Scope and acceptance criteria |
|---|---|---|
| F01 | P0 | Register, login, logout, bcrypt password hashing; registration always creates Reporter |
| F02 | P0 | JWT access/refresh tokens, HTTP-only cookies, expiry, refresh rotation/revocation, protected React routes and Express APIs |
| F03 | P0 | Admin, Engineer, Reporter RBAC; ownership checks, 401/403, deactivated users blocked |
| F04 | P0 | Forgot password via email OTP; resend, verify, new password and confirmation; revoke sessions |
| F05 | P0 | Public landing page, guest incident form with name/email, optional mobile, title, category, description and reported impact |
| F06 | P0 | Guest confirmation email and secure tracking token; limited public status, no internal comments or personal data |
| F07 | P0 | Incident create/view/edit/delete (admin delete), unique reference, category, severity, timestamps |
| F08 | P0 | Admin assigns/reassigns active engineers; assigned engineer updates status and resolution notes |
| F09 | P0 | Open → Investigating → In Progress → Resolved → Closed; validate transitions; reopen resolved/closed incidents to Open by admin |
| F10 | P0 | Role-scoped dashboard: totals, active, resolved, critical, recent incidents; my reported/assigned incidents |
| F11 | P0 | Search title/ID, filter severity/status/category/assignee/date, sort and paginate server-side |
| F12 | P0 | Admin user list, search, role changes, activate/deactivate; prevent last active admin removal |
| F13 | P0 | Profile, update name, change password, display role |
| F14 | P0 | Responsive UI, form validation, loading/empty/error states, 403/404 pages |
| F15 | P0 | Security: Helmet, explicit CORS, CSRF protection, rate limits, safe query construction, env secrets, HTTPS in production |
| F16 | P0 | API integration tests and manual end-to-end workflows; README, screenshots, actual Code0 evidence |
| F17 | P1 | Comments and activity timeline/audit history for creation, assignment, severity, status, resolution and comments |
| F18 | P1 | Severity/category charts, incident trends, engineer workload, average resolution time, resolution rate |
| F19 | P2 | CSV export, dark mode, SLA tracking, notifications, root cause notes, soft deletion, Swagger, CI, Docker |
| F20 | P2 | SMS OTP, email verification, real-time updates, attachments |

## Permissions
Guest: submit and track own incident using secret token only. Reporter: create, view own, edit own open incident description, comment on own. Engineer: view all, update assigned incidents, comment, view analytics. Admin: all incident operations and user management. All registered users manage own profile. Enforce permissions on server, including list and analytics queries. Guest impact is not official severity.

## Architecture
React/Vite, Tailwind, React Router, Axios; optionally shadcn/ui, TanStack Query, React Hook Form, Recharts. Express/Node, Mongoose/MongoDB Atlas, Zod, bcrypt, JWT, Nodemailer, crypto, Helmet, rate limiting. Vitest/Supertest and Postman. Prefer minimal dependencies if time is tight.
Collections: Users, Incidents, Comments, ActivityLogs, RefreshSessions, PasswordResetTokens. Guest tracking token hash stored with incident. Use unique indexes for email and incident reference. OTP: cryptographically random six digits, keyed hash, five-minute expiry, five attempts, 60-second resend cooldown, single-use reset authorization. Generic reset responses. Check active user and current role on protected requests. Do not expose secrets or tokens in logs.

## Delivery sequence
1. Verify environment and Code0 access; initialize Git and docs.
2. Design schema and API contracts with Code0 activity 1.
3. Authentication/RBAC with activity 2; test before proceeding.
4. Password recovery with activity 3; verify real email delivery.
5. Incident backend and guest portal with activity 4; test access controls.
6. React integration, dashboard, admin and profile; then P1 enhancements.
7. Code0 activity 5: review, debug, test; finalize README and demo.

Reserve final hours for testing and submission. Expanded scope estimated 33 focused hours, not guaranteed. Cut P2 then P1 if necessary. Email OTP is chosen over SMS to reduce provider setup and cost; verify SMTP access early. Deployment is optional unless recruiter clarifies otherwise.
