# IncidentHub — IT Incident Management System

**Report. Prioritize. Resolve.** A full-stack MERN workspace for coordinating IT incidents from initial report to closure.

![MERN](https://img.shields.io/badge/Stack-MERN-2563eb) ![React](https://img.shields.io/badge/Frontend-React-149eca) ![Node](https://img.shields.io/badge/Backend-Node.js-43853d) ![MongoDB](https://img.shields.io/badge/Database-MongoDB_Atlas-47a248)

[Features](#key-features) · [Application screenshots](#application-screenshots) · [Local setup](#local-installation-and-setup) · [Testing](#testing-and-verification) · [CodeZero](#codezero-assessment-experience)

![IncidentHub landing page](docs/screenshots/application/01-landing-page.png)

## Problem statement

IT incidents reported through scattered emails, chats and spreadsheets can lack clear ownership, consistent prioritization and visibility into resolution. Reporters may not know who is handling an issue, while support teams struggle to identify urgent work and track progress.

## Proposed solution

IncidentHub centralizes incident intake, severity classification, engineer assignment, status tracking and collaboration in one role-based workspace. Registered users follow their permitted incidents, administrators coordinate the response, and guests can track their own reports without creating an account.

## Key features

- **Authentication:** registration, login, rotating refresh sessions, logout and email OTP password recovery.
- **Incident management:** create, search, filter, sort and paginate reports; classify severity as Low, Medium, High or Critical; assign engineers and enforce lifecycle transitions.
- **Collaboration:** persistent comments and activity history, with archive, restore and reopen controls for administrators.
- **Analytics:** role-scoped dashboard with 30-day trends, status, severity and category distributions and recent incidents.
- **User administration:** manage roles and account activation, with protection against removing the last active Admin.
- **Guest portal:** submit without an account and track using a reference and private token.
- **Responsive interface:** desktop and mobile layouts, keyboard focus, labeled fields and reduced-motion support.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, React Router, native Fetch, Tailwind CSS, Recharts, Lucide React, React Hot Toast |
| API and storage | Node.js, Express, Mongoose, MongoDB Atlas |
| Authentication and validation | jose, bcrypt, Zod, Nodemailer, Helmet, CORS and Express Rate Limit |
| Verification | Node.js built-in test runner, ESLint, npm audit, isolated Atlas integration and browser checks |

## System architecture

```mermaid
flowchart LR
    A[React / Vite client] -->|REST API / JSON| B[Express API]
    B --> C[Authentication and role checks]
    C --> D[Incident and account services]
    D --> E[(MongoDB Atlas)]
    D --> F[SMTP email recovery]
```

The shared password validator is used by both client and server. Related incident, comment and activity writes use MongoDB transactions.

## Roles and incident lifecycle

| Role | Access |
| --- | --- |
| Reporter | Create incidents, view and comment on own reports, edit the description while an own report is Open. |
| Engineer | See own and assigned incidents, comment, and advance the status of assigned incidents. |
| Admin | Manage incidents and assignments, edit metadata and severity, reopen, archive or restore records, and manage user roles and activation. |
| Guest | Submit a report and retrieve its limited public status using the issued reference and private tracking token. |

The normal sequence is **Open → Investigating → In Progress → Resolved → Closed**. Assignment is a separate operation. An Admin can reopen a Resolved or Closed incident to Open. Archiving removes an incident from active views and guest tracking. Restoration returns it to the active scope.

```mermaid
flowchart LR
    O[Open] --> I[Investigating] --> P[In Progress] --> R[Resolved] --> C[Closed]
    R -->|Admin reopen| O
    C -->|Admin reopen| O
```

## Application screenshots

Captured from the local application using fictional demonstration incidents. The landing preview is illustrative sample data; authenticated dashboards show actual demonstration records. Personal email and internal account identifiers are redacted.

### Authentication

**Sign in**

![Sign in](docs/screenshots/application/02-login.png)

**Registration and password checklist**

![Registration and password checklist](docs/screenshots/application/03-register.png)

### Admin workspace

**Organization-wide dashboard: six incidents**

![Organization-wide dashboard: six incidents](docs/screenshots/application/04-admin-dashboard.png)

**Search, filters and incident list**

![Search, filters and incident list](docs/screenshots/application/05-admin-incidents.png)

**Critical incident, comments and engineer assignment**

![Critical incident, comments and engineer assignment](docs/screenshots/application/06-incident-details.png)

**Account roles and activation controls**

![Account roles and activation controls](docs/screenshots/application/07-user-management.png)

### Engineer workspace

**Four assigned incidents**

![Four assigned incidents](docs/screenshots/application/08-engineer-dashboard.png)

**Scoped incident list and status badges**

![Scoped incident list and status badges](docs/screenshots/application/09-engineer-incident.png)

### Reporter workspace

**Five own incidents**

![Five own incidents](docs/screenshots/application/10-reporter-dashboard.png)

**Authenticated reporting form**

![Authenticated reporting form](docs/screenshots/application/11-create-incident.png)

### Guest portal

**Guest submission form**

![Guest submission form](docs/screenshots/application/12-guest-report.png)

**Reference and token tracking form**

![Reference and token tracking form](docs/screenshots/application/13-guest-tracking.png)

### Responsive mobile interface

| Landing page | Admin dashboard |
| --- | --- |
| <img src="docs/screenshots/application/14-mobile-landing.png" width="280" alt="Mobile landing page"> | <img src="docs/screenshots/application/15-mobile-dashboard.png" width="280" alt="Mobile Admin dashboard"> |

## Demonstration walkthrough

The local demonstration contains three registered accounts and six fictional incidents, including one guest report. Admin sees six, Engineer four assigned records and Reporter five own reports. The status distribution is two Open and one each Investigating, In Progress, Resolved and Closed.

1. Register a Reporter, create an incident and add a comment.
2. Bootstrap the first Admin as described below, then promote another registered account to Engineer. Assign an incident and set its severity.
3. Sign in as the assigned Engineer and progress its status. Compare the role-scoped dashboards and incident lists.
4. Sign out, submit a guest report, save the receipt privately and track with both credentials.
5. With SMTP enabled, recover an account using an email address you control.

## Local installation and setup

### 1. Prerequisites

Install Git, npm and a patched Node.js 22.x release (22.14 or later). Use MongoDB Atlas with transaction support. Gmail SMTP is optional unless testing email recovery.

All commands below are for **Windows Command Prompt (CMD)**, from the repository root.

### 2. Clone and install

```cmd
git clone https://github.com/pavanreddykp06/IncidentHub.git
cd IncidentHub
npm --prefix server ci
npm --prefix client ci
copy server\.env.example server\.env
copy client\.env.example client\.env.local
```

For an existing checkout, do not overwrite working environment files.

### 3. Configure MongoDB Atlas and environment

Create a database user with `readWrite` restricted to the intended database, including collection and index creation. Add your backend machine's outbound IP to Atlas Network Access. In Connect → Drivers → Node.js, obtain the URI, include the database name in its path and percent-encode reserved credential characters.

```cmd
notepad server\.env
notepad client\.env.local
```

Use the checked-in [server example](server/.env.example) and [client example](client/.env.example) as the configuration reference.

| Variable | Configuration |
| --- | --- |
| `MONGODB_URI` | Private Atlas URI with database name |
| `NODE_ENV` | `development` |
| `PORT` | `5000` |
| `CORS_ORIGINS` | `http://localhost:5173` |
| `JWT_ACCESS_SECRET` | Independent random signing key |
| `JWT_ACCESS_ISSUER`, `JWT_ACCESS_AUDIENCE` | Keep example defaults |
| `PASSWORD_RECOVERY_SECRET` | Separate random key when SMTP enabled |
| `VITE_API_BASE_URL` | `http://localhost:5000/api` (client file) |

Generate a random key with the following CMD command; run it separately for each required secret and save the values privately in `server/.env`. Do not record the output in screenshots or logs. Reuse keys across restarts.

```cmd
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

For email recovery, enable Gmail two-step verification and create an app password if supported by your account. Configure `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER` (sending mailbox), `SMTP_PASS` (app password), and `SMTP_FROM` (authorized sender). Port 465 with `SMTP_SECURE=true` is an alternative. To disable recovery, omit all six SMTP variables and the recovery secret. Never commit private environment files.

### 4. Terminal 1 — Backend

Open CMD in the repository root and run:

```cmd
npm --prefix server run dev
```

The backend listens on port 5000 after connecting to Atlas and creating indexes. Keep this terminal running.

### 5. Terminal 2 — Frontend

Open a second CMD in the same repository root:

```cmd
npm --prefix client run dev -- --port 5173 --strictPort
```

Open [http://localhost:5173](http://localhost:5173). Keep both terminals running.

### 6. Terminal 3 — Health verification

```cmd
curl -i http://localhost:5000/api/health
```

Expected HTTP 200 with `{"status":"ok"}`. If startup fails, check Atlas network access, URI, database permissions and port availability. Loss of database readiness returns HTTP 503.

## First Admin setup

Public registration always creates a Reporter. Before opening registration to others, designate one authorized database operator to bootstrap the first Admin.

1. Register the intended account, verify control through a separate trusted channel, and confirm that the intended database has no Admin.
2. In an authenticated database administration interface, confirm the database name, account ObjectId and normalized email. In `users`, match that exact `_id`, `email`, `active: true` and `role: "Reporter"`. Set `role` to `"Admin"` and update `updatedAt` to the current time. Leave upsert disabled. Proceed only if exactly one document was modified.
3. In `refreshsessions`, match the same ObjectId as `userId` and `revokedAt: null`. Set `revokedAt` to the current time for every match and verify no unrevoked sessions remain for that account.
4. Sign in again and verify that the profile shows Admin and the Users page opens. Record the operator, time, account ID and outcome without recording credentials. Use the Admin interface for subsequent promotions, including Engineer access.

## Password policy and security

Registration and reset require at least **eight Unicode code points**, including an ASCII uppercase letter, lowercase letter, digit and punctuation character. Spaces do not satisfy the punctuation requirement. The maximum is **72 UTF-8 bytes**. Passwords are preserved exactly as entered and hashed with bcrypt at cost 12. Existing passwords remain compatible at login.

- Access JWTs stay in memory. A host-only HttpOnly refresh cookie is scoped to `/api/auth`. Rotation preserves the absolute session expiry, and refresh-token replay revokes the session. Protected requests check the live session, active account and current role.
- Auth POSTs require an allowlisted origin and the CSRF header. Input schemas, per-instance rate limits, role and ownership checks protect the API. The browser coordinates refresh across tabs.
- Recovery uses generic account-eligibility responses, a five-minute code, five verification attempts and a resend cooldown. Verification issues a short-lived, single-use reset grant. Invalid new passwords leave the grant usable until expiry. Successful reset invalidates previous access and refresh sessions.
- Guest tracking uses a reference and a private token issued once. Only its digest is stored. The tracking request sends credentials in the POST body and returns limited incident fields.

## Project structure

```text
client/                      React and Vite application
  src/                       Pages, layouts, UI, auth and API clients
server/                      Express API
  src/                       Routes, middleware, services and Mongoose models
  tests/                     Offline backend regression suite
shared/password-policy.mjs   Validator imported by frontend and backend
docs/
  project-plan.md            Scope, permissions and delivery status
  codezero-experience.md     Official activity history and evidence links
  testing-report.md          Verification results and limitations
  screenshots/application/   Application demonstration
  screenshots/codezero/      Historical assessment evidence
```

## Testing and verification

| Verification | Recorded outcome |
| --- | --- |
| Final backend regression | 62/62 passed after the password-policy revision |
| Isolated Atlas API and database integration | 17/17 passed before that revision, including transaction rollback and role-scoped visibility |
| Public-page responsive checks | 36/36 page and viewport combinations passed |
| Manual full-stack checks | Reporter, Admin, Engineer, Guest and email recovery workflows verified |
| Frontend and dependencies | ESLint and production build passed. Server and client audits each reported zero vulnerabilities. |

Run the offline suite and frontend checks from the repository root. The backend tests require neither Atlas nor SMTP credentials.

```cmd
npm --prefix server test
npm --prefix client run lint
npm --prefix client run build
npm --prefix server audit
npm --prefix client audit
```

## CodeZero assessment experience

Four official CodeZero activities were completed for the Frigga Cloud assessment: **C01** backend foundation, **C02** authentication and RBAC, **C03** email OTP recovery, and **C04** incident management and guest tracking. Subsequent backend development added comments, activity history, analytics and user management. Standalone Codex assisted with frontend refinement, independent C05 verification and the final password-policy revision. The developer performed the manual browser checks. [CodeZero activity evidence](docs/codezero-experience.md) · [Project plan](docs/project-plan.md)

## Scope and limitations

The application is published as source code and verified locally; it is not claimed to be deployed in production. Automated Chrome timed out on the Reporter dashboard and a post-recovery automated check returned an unresolved HTTP 401. Manual dashboard and recovery workflows succeeded. Dedicated frontend unit tests, exhaustive authenticated mobile checks, production HTTPS, cross-site cookies and production SMTP remain unverified. See the [detailed testing report](docs/testing-report.md).

## Author

**Pavan Kumar Reddy K P** · [GitHub](https://github.com/pavanreddykp06)

Developed for the Frigga Cloud Software Developer Intern assessment.
