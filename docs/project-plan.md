# IncidentHub — Master project plan
Development and essential full-stack verification are complete. Submission preparation remains pending.

## Assessment
Build a functional MERN application, test major workflows, publish a public GitHub repository with setup/run instructions, screenshots or demo, architecture, limitations and 3–5 genuine Code0 activities. Deadline: 72 hours after email receipt (estimated Dec 13, 2026, 10:51 AM IST; confirm original timestamp).

## Original feature register
This register records original planning targets. See the delivery sections for implemented scope. P0 is submission priority, P1 follows P0, and P2 is stretch scope. The backend delivery status below records the implemented API subset.

| ID | Priority | Scope and acceptance criteria |
|---|---|---|
| F01 | P0 | Register, login, logout, bcrypt password hashing; registration always creates Reporter |
| F02 | P0 | JWT access/refresh tokens, HTTP-only cookies, expiry, refresh rotation/revocation, protected React routes and Express APIs |
| F03 | P0 | Admin, Engineer, Reporter RBAC; ownership checks, 401/403, deactivated users blocked |
| F04 | P0 | Forgot password via email OTP; resend, verify, set a new password and revoke sessions |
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
Guests submit incidents and use a secret token to read limited tracking fields. Reporters can create incidents and read, comment on, and view activity for incidents they reported. They can edit their own open incident descriptions. Engineers can create incidents, read and comment on incidents they reported or are assigned to, and advance the status of assigned incidents. Dashboard analytics uses the same active-incident scope as the incident list for every role. Admins can view all active incidents, read archived details, comments, and activity, assign or reassign active Engineers, edit incident metadata and severity, change status or reopen, archive or restore incidents, and manage user roles and activation.

## Backend delivery status

The Express API provides authentication, token refresh and logout, account recovery and profile reads, protected incident creation and management, guest incident submission and tracking, comments, activity history, dashboard analytics, and Admin user management. Incident deletion is implemented as archival and restoration. Authentication uses the account's current role and session generation. Existing incident assignments remain in place when an Engineer becomes ineligible, and an Admin can reassign them.

## Frontend delivery status

The React application includes public guest submission and tracking, sign-in,
registration and reset with a shared password policy (at least eight Unicode
code points, ASCII uppercase, lowercase, digit and punctuation, and at most
72 UTF-8 bytes),
OTP recovery, a role-scoped dashboard, incident management,
comments and activity, and Admin user management. Account changes are reread
around the update. The user API has no version precondition, so a concurrent
change can still occur between the check and the write.

Standalone Codex refinement added a labeled sample dashboard on the landing
page, a five-status lifecycle, role explanations, focused account layouts,
and distinct guest submission and tracking layouts. The signed-in workspace
uses the existing role-scoped API for its metrics, distributions, incident
records, and account management.

Headless Chrome rendered the landing page, login, registration, recovery
request, guest report, and guest tracking at 360, 390, 768, 1024, 1440, and
1920 px against a local Vite server isolated from the backend. All 36 views
fit the viewport horizontally. The brand kept the same horizontal position
across the six routes at each width. Interaction checks covered sticky
anchor navigation, mobile menu focus return, a keyboard skip link, reduced
motion, password length and byte-limit feedback, the description counter,
and tracking-token visibility. Direct links to later recovery steps returned
to the request form. Protected links while signed out returned to login.
The workspace drawer and confirmation dialog were also mounted in isolation
in Chrome. Both opened from the keyboard and restored focus after Escape.
The confirmation dialog initially focused Cancel.

## Final verification

| Official CodeZero activity | Completed and verified | Backend suite |
| --- | --- | ---: |
| C01 | Express foundation and MongoDB Atlas integration | 13/13 |
| C02 | JWT authentication and role-based authorization | 38/38 |
| C03 | Email OTP recovery | 47/47 |
| C04 | Incident management and secure guest tracking | 54/54 |

C05 completed independently through standalone Codex and developer manual testing. The initial final backend suite passed 61/61. All 17/17 isolated Atlas API and database checks passed, including transaction rollback and concurrent Admin protection. Earlier public-page checks passed 36/36 page and viewport combinations. The developer manually verified Reporter creation of an incident and comment persistence, Admin assignment, Engineer resolution, Guest tracking, and real-email recovery with repeated sign-in.

On 12 December 2026 the password-policy revision brought the backend suite to 62/62 passing with zero failures or skips. These are successive suite totals. The developer confirmed the browser checklist review. Frontend lint and the Vite production build passed, and both dependency audits reported zero vulnerabilities. A repeat of live Atlas registration and real-email recovery under the revised policy remains unconfirmed. [Testing and verification report](testing-report.md)

### Verification limits

Automated Chrome timed out waiting for the Reporter dashboard. Automated post-recovery verification received HTTP 401 where HTTP 200 was expected. The cause remains unresolved. Manual dashboard access, reset and repeated sign-in succeeded. Standalone Codex usage limits interrupted automation. Vitest was deferred after dependency-resolution errors, and authenticated mobile coverage is partial. Production deployment, HTTPS, cross-site cookies, production SMTP, and live database outage and reconnection remain unverified. No measured code coverage or comprehensive penetration test was recorded.

## Architecture

The frontend uses React, Vite, Tailwind, React Router, native Fetch and Recharts. The Express backend uses Mongoose and MongoDB Atlas. Recovery challenges and grants are stored on user records. Incident, comment and activity updates use database transactions where linked writes must succeed together.

## Demonstration and submission status

Primary Atlas startup succeeded after the developer updated network access; health returned HTTP 200. The developer configured Admin, Engineer and Reporter accounts, six fictional incidents, assignments, severity, statuses and comments. Fifteen application screenshots are available in [the README gallery](../README.md#application-screenshots). Temporary verification resource cleanup was confirmed by the developer, not independently inspected. A video was intentionally omitted in favor of the screenshot walkthrough.

Remaining: review the revised documentation, commit and push, and submit the assessment.
