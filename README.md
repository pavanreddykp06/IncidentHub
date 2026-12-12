# IncidentHub — IT Incident Management System

IncidentHub is a full-stack MERN application for IT teams. A report that starts at a service desk or a guest intake form gets a reference, an owner and a visible path to resolution. Reporters can follow their own issues, engineers can coordinate fixes, and administrators can see which incidents still need attention.

## Features

- Register, sign in, refresh a session across browser tabs, and recover access using an emailed one-time code.
- Create, search, filter, sort and paginate incidents. Assign an engineer, set severity, and keep comments alongside the activity history.
- Review a role-scoped dashboard with a 30-day incident trend, status, severity and category distributions, and recent incidents.
- Manage account roles and activation through the Admin interface. Guests can submit and track an individual incident without an account.
- Use the React interface on desktop or mobile with labeled fields, visible keyboard focus, skip links, keyboard-operated dialogs and reduced-motion support.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, React Router, native Fetch, Tailwind CSS, Recharts, Lucide React, React Hot Toast |
| API and storage | Node.js, Express, Mongoose, MongoDB Atlas |
| Authentication and validation | jose, bcrypt, Zod, Nodemailer, Helmet, CORS and Express Rate Limit |
| Verification | Node.js built-in test runner, ESLint, npm audit, isolated Atlas integration and browser checks |

## Roles and incident lifecycle

| Role | Access |
| --- | --- |
| Reporter | Create incidents, view and comment on own reports, edit the description while an own report is Open. |
| Engineer | See own and assigned incidents, comment, and advance the status of assigned incidents. |
| Admin | Manage incidents and assignments, edit metadata and severity, reopen, archive or restore records, and manage user roles and activation. |
| Guest | Submit a report and retrieve its limited public status using the issued reference and private tracking token. |

The normal sequence is **Open → Investigating → In Progress → Resolved → Closed**. Assignment is a separate operation. An Admin can reopen a Resolved or Closed incident to Open. Archiving removes an incident from active views and guest tracking. Restoration returns it to the active scope.

### First Admin setup

Public registration always creates a Reporter. Before opening registration to others, designate one authorized database operator to bootstrap the first Admin.

1. Register the intended account, verify control through a separate trusted channel, and confirm that the intended database has no Admin.
2. In an authenticated database administration interface, confirm the database name, account ObjectId and normalized email. In `users`, match that exact `_id`, `email`, `active: true` and `role: "Reporter"`. Set `role` to `"Admin"` and update `updatedAt` to the current time. Leave upsert disabled. Proceed only if exactly one document was modified.
3. In `refreshsessions`, match the same ObjectId as `userId` and `revokedAt: null`. Set `revokedAt` to the current time for every match and verify no unrevoked sessions remain for that account.
4. Sign in again and verify that the profile shows Admin and the Users page opens. Record the operator, time, account ID and outcome without recording credentials. Use the Admin interface for subsequent promotions, including Engineer access.

## Local installation and setup

Use Git, npm, a current patched Node.js 22.x release (22.14 or later), and a MongoDB Atlas deployment supporting transactions. The commands below use PowerShell from the repository root after cloning. On macOS or Linux use `npm` for `npm.cmd` and `cp` for `Copy-Item`.

```powershell
git clone https://github.com/pavanreddykp06/IncidentHub.git
cd IncidentHub
npm.cmd --prefix server ci
npm.cmd --prefix client ci
Copy-Item server/.env.example server/.env
Copy-Item client/.env.example client/.env.local
```

Use the assessment checkout containing `client/src/pages` and `shared/password-policy.mjs`. The frontend and final documentation are pending publication at the time of this review.

### Configure Atlas and the API

Use an Atlas replica set or sharded deployment. Incident changes, comments and their activity entries use transactions. Create a database user with `readWrite` restricted to the intended application database, including permission to create collections and indexes. Add the backend machine’s outbound IP to the Atlas access list. From **Connect → Drivers → Node.js**, copy the driver URI into `MONGODB_URI` in your private server environment file. Include the intended database name in its path and percent-encode reserved characters in credentials. Use a separate restricted database for integration testing.

Keep the example defaults for `NODE_ENV=development`, `PORT=5000`, `CORS_ORIGINS=http://localhost:5173`, `JWT_ACCESS_ISSUER` and `JWT_ACCESS_AUDIENCE`. The default access lifetime is 600 seconds and the refresh lifetime is 604800 seconds. The client example sets `VITE_API_BASE_URL=http://localhost:5000/api`. Vite exposes this value to browsers. Keep all secrets on the server. [Server environment example](server/.env.example) · [Client environment example](client/.env.example)

### Configure email recovery and start the backend

For Gmail, enable two-step verification and generate an app password for an account that permits app passwords. In the private server environment file, enable `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, and `SMTP_SECURE=false` for required STARTTLS. Set `SMTP_USER` to the sending mailbox, `SMTP_PASS` to its app password, and `SMTP_FROM` to an authorized sender address. Port 465 with `SMTP_SECURE=true` uses implicit TLS. Certificate verification is enabled in both modes.

In **terminal 1**, generate two independent random keys into the current process environment and start the backend from the same shell. The commands capture the key values without displaying them.

```powershell
$env:JWT_ACCESS_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
$env:PASSWORD_RECOVERY_SECRET = node -p "require('node:crypto').randomBytes(32).toString('base64url')"
npm.cmd --prefix server run dev
```

Reuse the same keys across restarts and backend instances. Store deployment keys in a secret manager. To run locally with email recovery disabled, omit all six SMTP variables and the recovery secret. The JWT signing key is required either way. Keep secrets and private environment files out of Git, screenshots and logs.

In **terminal 2**, start Vite on the configured origin. Using a strict port makes an occupied port visible immediately.

```powershell
npm.cmd --prefix client run dev -- --port 5173 --strictPort
```

Open **http://localhost:5173**. Check **http://localhost:5000/api/health** in a browser or run `curl.exe -i http://localhost:5000/api/health` on Windows. The backend starts listening after connecting to MongoDB and creating indexes. A healthy connection returns HTTP 200 and `{"status":"ok"}`. Loss of database readiness returns HTTP 503. If startup fails, check the database name, network access, index permissions and port availability.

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

```powershell
npm.cmd --prefix server test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
npm.cmd --prefix server audit
npm.cmd --prefix client audit
```

## CodeZero assessment experience

Four official CodeZero activities were completed for the Frigga Cloud assessment: **C01** backend foundation, **C02** authentication and RBAC, **C03** email OTP recovery, and **C04** incident management and guest tracking. Subsequent backend development added comments, activity history, analytics and user management. Standalone Codex assisted with frontend refinement, independent C05 verification and the final password-policy revision. The developer performed the manual browser checks. [CodeZero activity evidence](docs/codezero-experience.md) · [Project plan](docs/project-plan.md)

## Local demonstration

1. Register a Reporter, sign in, create an incident and add a comment. Refresh its detail page to see the persisted comment and activity.
2. As Admin, promote a separate registered account to Engineer, assign the incident and set its severity. As that Engineer, open the assigned incident and advance its status. Compare each role’s incident list and dashboard.
3. While signed out, open the Guest portal, submit a report, save its receipt privately and use both credentials to track its status.
4. With SMTP configured, request recovery for a mailbox you control, enter the emailed code, set a new password and sign in again.

Demonstration evidence will be added after normal primary-database startup and account setup are verified.

## Current status and deployment limitations

The application is implemented and verified locally with isolated MongoDB Atlas integration. Production deployment, HTTPS, cross-site cookie behavior and production SMTP remain unverified. Automated Chrome timed out waiting for the Reporter dashboard, and an automated post-recovery check returned an unresolved HTTP 401. Manual dashboard access, reset and repeated sign-in succeeded. Dedicated frontend unit tests and exhaustive authenticated mobile testing remain outstanding. [Detailed testing report](docs/testing-report.md)

For a separate deployment, retain `shared/password-policy.mjs` in a sibling directory to `server/` at runtime and to `client/` at build time. Vite bundles the policy into `client/dist`. Set the public API base before building, serve the static assets over HTTPS and route frontend navigation to `index.html`. Set `NODE_ENV=production` and the exact frontend HTTPS origin in `CORS_ORIGINS` before running `npm --prefix server start`. Production refresh cookies use Secure. Same-site origins can use the default `AUTH_COOKIE_SAME_SITE=lax`; cross-site origins require `none`, HTTPS on both ends and browser support for the cookie.

## Author

Pavan Kumar Reddy K P
