# Code0 / CodeZero — Development Experience and Evidence Log

## Overview

- Project: IncidentHub — IT Incident Management System
- Developer: Pavan Kumar Reddy K P
- AI Tool: CodeZero VS Code Extension by Frigga Cloud
- AI Provider: OpenAI Codex
- Extension: https://marketplace.visualstudio.com/items?itemName=frigga.code0
- Development approach: AI-assisted implementation, human review, independent testing and evidence-based verification.

## Activity Progress

The four completed official CodeZero activities satisfy the requested assessment range of three to five. Each activity records the implementation and limitations at the time of verification.

| ID  | Activity                                        | Status   |
| --- | ----------------------------------------------- | -------- |
| C01 | Backend architecture and database integration   | Verified |
| C02 | JWT authentication and role-based authorization | Verified |
| C03 | Email OTP and password recovery                 | Completed |
| C04 | Incident management and guest reporting         | Completed |

## Environment Setup Verification

- Date: 10 December 2026
- Task: Read and summarize the project README using CodeZero.
- Initial issue: Windows unelevated sandbox error.
- Resolution: Configured the elevated Windows sandbox.
- Outcome: CodeZero successfully read README.md and summarized the planned application features.
- File modifications: None reported.
- Evidence: [Setup verification](screenshots/codezero/00-setup-verification.png)

This setup verification is not counted among the five official AI-assisted development activities.

---

## C01 — Express Backend Foundation and Database Integration

### Activity Details

- Date: 10–11 December 2026
- Branch: `feature/backend-foundation`
- CodeZero work item: `6b1af362cefa7ecc43663106`
- Status: Verified
- CodeZero task completion: 6/6

### Objective

Establish a modular, secure and testable Express backend foundation for IncidentHub before implementing authentication and incident management features.

### Actual Prompt

> Create and formally submit a plan for the IncidentHub Express backend foundation: environment configuration and validation, Mongoose connection, app.js and server.js, GET /api/health, restricted CORS, centralized errors and 404, safe .env.example, offline node:test tests, and README setup. Use existing dependencies and ES Modules, with npm --prefix server test as verification. Planning only before approval, no PowerShell, no actual .env access, no app edits, commits or pushes.

### Planning and Implementation

CodeZero prepared an implementation plan consisting of six tasks:

1. Validate environment configuration.
2. Manage the Mongoose connection.
3. Build the Express HTTP application.
4. Wire startup and graceful shutdown.
5. Add offline automated tests.
6. Document backend setup.

The plan was reviewed and approved before implementation. A dedicated feature branch was used to isolate backend changes.

CodeZero subsequently implemented all six tasks and recorded their completion.

### Files Created or Modified

| File                                     | Purpose                                     |
| ---------------------------------------- | ------------------------------------------- |
| `server/src/app.js`                      | Express application factory and middleware  |
| `server/src/server.js`                   | Server startup and graceful shutdown        |
| `server/src/config/env.js`               | Environment configuration validation        |
| `server/src/config/db.js`                | Mongoose connection management              |
| `server/src/middleware/error-handler.js` | Sanitized JSON error responses              |
| `server/src/middleware/not-found.js`     | Unknown route handling                      |
| `server/src/routes/health.routes.js`     | Database-aware health endpoint              |
| `server/.env.example`                    | Credential-free environment template        |
| `server/tests/env.test.js`               | Environment validation tests                |
| `server/tests/health.test.js`            | Health endpoint and middleware tests        |
| `server/tests/server.test.js`            | Startup and shutdown tests                  |
| `server/package.json`                    | Automated test script                       |
| `README.md`                              | Backend setup and verification instructions |

### Challenges and Human Intervention

| Challenge                                                         | Human intervention                                                                   | Outcome                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Read-only planning environment prevented plan file creation       | Manually created the plan file in the local CodeZero plans directory                 | Plan successfully submitted and approved            |
| Plan-format warnings concerning Context and Verification sections | Reviewed the plan and its verification requirements before approval                  | Plan accepted; all six tasks subsequently completed |
| HTTP 502 while starting the first task                            | Retried the existing work item                                                       | Subsequent attempt progressed                       |
| Git dubious ownership error                                       | Configured repository-specific Git safe.directory trust                              | CodeZero resumed implementation                     |
| PowerShell blocked npm.ps1 with PSSecurityException               | Executed npm.cmd instead of changing the system execution policy                     | All 13 automated tests passed                       |
| Database password unavailable                                     | Reset the Atlas database user password and configured the local environment manually | Live MongoDB connection established                 |

### Suggestions Accepted and Engineering Decisions

- Accepted separation of Express application construction from server startup to improve testability.
- Accepted environment validation with sanitized error messages.
- Accepted explicit CORS origin restrictions and a 100 KB JSON request body limit.
- Accepted database-aware health checks with HTTP 200 and 503 responses.
- Accepted dependency injection for offline tests.
- Accepted graceful shutdown handling for SIGINT and SIGTERM.
- Used Node.js built-in test runner without introducing an additional testing framework.
- Avoided unrestricted Git ownership exceptions and changes to PowerShell execution policies.
- Kept actual environment credentials outside AI-assisted implementation and version control.
- Deferred authentication, authorization, rate limiting and additional security middleware to later development activities.

### Independent Verification

The developer independently executed:

```powershell
npm.cmd --prefix server test
```

Actual results:

- Total tests: 13
- Passed: 13
- Failed: 0
- Cancelled: 0
- Skipped: 0
- Todo: 0
- Duration: 2611.3775 ms

The tests covered environment validation, database readiness, CORS restrictions, error handling, startup ordering and simulated database cleanup.

CodeZero's original test execution was blocked by PowerShell before tests ran. The successful results above were obtained independently in the developer's terminal and subsequently recorded by CodeZero as user-run evidence.

Dependency audit:

```powershell
npm.cmd --prefix server audit
```

Actual result: `found 0 vulnerabilities`.

All seven backend source files were inspected through a separate AI-assisted review of the generated implementation. No blocking issues were identified within the C01 scope.

### Live Application Verification

The developer manually configured MongoDB Atlas credentials in the ignored local environment file and started the backend:

```powershell
npm.cmd --prefix server run dev
```

Actual output:

```text
Backend listening on port 5000.
```

The server implementation waits for MongoDB connectivity before opening the HTTP port.

| Verification                     | Actual result                              |
| -------------------------------- | ------------------------------------------ |
| Initial MongoDB Atlas connection | Successful                                 |
| Express server startup           | Successful                                 |
| GET /api/health                  | HTTP 200 OK, {"status":"ok"}               |
| Health API response time         | 57 ms for the observed request             |
| GET /api/unknown                 | HTTP 404 Not Found, confirmed by developer |
| Stop server using Ctrl+C         | Subsequent request returned ECONNREFUSED   |

### Evidence

- [Architecture planning](screenshots/codezero/01-architecture-planning.png)
- [Plan approval](screenshots/codezero/02-plan-approved.png)
- [Backend implementation and troubleshooting](screenshots/codezero/03-backend-implementation.png)
- [Independent automated test results](screenshots/codezero/04-automated-test-results.png)
- [CodeZero task completion](screenshots/codezero/05-backend-tasks-completed.png)
- [MongoDB connection and server startup](screenshots/codezero/06-mongodb-connection.png)
- [Health API verification](screenshots/codezero/07-health-api-verification.png)
- [404 error handler verification](screenshots/codezero/08-error-handler-verification.png)
- [Server shutdown verification](screenshots/codezero/09-server-shutdown-verification.png)

### Outcome and Learning

CodeZero assisted with converting architectural requirements into a modular backend implementation, organizing the work into reviewable tasks and generating automated tests.

The activity demonstrated that AI-generated code requires independent verification. Tool execution failures were resolved through targeted human intervention without weakening system-wide security settings.

The resulting backend provides a reusable foundation for authentication, incident management and subsequent application features.

### Limitations at the time of verification

- Automated tests use simulated database connections rather than live database operations.
- Actual MongoDB document creation, retrieval and updates remain untested.
- Live database disconnection during shutdown was not directly observed.
- The shutdown request verifies that the HTTP server stopped accepting connections.
- Live database failure and recovery have not been tested.
- Passing all tests does not establish complete code coverage.
- A dependency audit is not a comprehensive application security audit.
- Authentication and incident management are outside the C01 implementation scope.

### Git References

- Initial scaffold commit: `b7fcb49`
- CodeZero metadata ignore commit: `8bce0e5`
- Implementation commit: `fb48ac0`

---

## C02 - JWT Authentication and Role-Based Authorization

### Activity Details

- Date: 11 December 2026
- Branch: `feature/authentication-rbac`
- CodeZero work item: `6b1b941f64032c35505277db`
- AI provider: OpenAI Codex
- Status: Verified
- CodeZero task completion: 5/5

### Objective

Implement secure authentication and reusable authorization middleware for IncidentHub.

### Prompt Summary

CodeZero was instructed to plan and implement JWT authentication, secure password hashing, rotating refresh sessions, role-based authorization, authentication endpoints, environment validation and automated tests.

The implementation was restricted to authentication and authorization. Password recovery, incident management and frontend integration were excluded from this activity.

### Implementation

CodeZero completed five planned tasks:

1. Authentication configuration and dependencies.
2. User model, password hashing and account registration.
3. JWT access tokens, refresh sessions and authorization middleware.
4. Authentication endpoints and request security.
5. Testing, verification and documentation.

### Files Created or Modified

| File or directory | Purpose |
|---|---|
| `server/src/auth/` | Authentication services, validation, passwords, tokens and sessions |
| `server/src/models/user.js` | User schema and repository |
| `server/src/models/refresh-session.js` | Persistent refresh sessions |
| `server/src/middleware/authenticate.js` | JWT and session authentication |
| `server/src/middleware/authorize.js` | Reusable authorization guards |
| `server/src/middleware/auth-request-security.js` | Authentication request protection |
| `server/src/routes/auth.routes.js` | Authentication API endpoints |
| `server/src/config/env.js` | Authentication configuration validation |
| `server/src/app.js` | Authentication middleware and route integration |
| `server/src/server.js` | Database index initialization and startup |
| `server/tests/auth-*.test.js` | Authentication configuration, account and session tests |
| `server/tests/auth.test.js` | Authentication HTTP integration tests |
| `server/.env.example` | Authentication environment template |
| `server/package.json` | Authentication dependencies |
| `README.md` | API documentation and verification instructions |

### Engineering Decisions

- Public registration always creates Reporter accounts.
- Passwords are hashed using bcrypt with cost factor 12.
- Short-lived JWT access tokens are separated from opaque refresh tokens.
- Refresh tokens are stored as SHA-256 digests rather than plaintext.
- Refresh rotation uses conditional atomic database updates.
- Refresh-token replay revokes the affected session.
- Authentication checks current account status and role from the database.
- Refresh tokens use HttpOnly cookies.
- Authentication requests use restricted CORS, CSRF protection and rate limiting.
- The first administrator is provisioned through controlled database administration rather than public registration.
- Required database indexes are initialized before HTTP startup.

### Challenges and Human Intervention

| Challenge | Resolution |
|---|---|
| CodeZero could not create its plan file | Developer manually created and submitted the reviewed plan |
| PowerShell blocked npm.ps1 | Developer installed dependencies and ran tests using npm.cmd |
| CodeZero could not execute approved npm.cmd commands | Independent terminal results were supplied to CodeZero |
| Deprecated Mongoose validateSync usage | CodeZero replaced it with asynchronous validation; regression tests passed without warnings |
| Disposable database name exceeded Atlas limits | Shortened the prefix to ihc02_ and corrected README validation |
| Temporary connection URI contained an empty password | Re-entered the password securely and verified database connectivity |
| External verifier used isActive instead of active | Corrected the verification script; all three deactivation checks passed |

The database naming and account-deactivation issues were verification-process mistakes, not defects in the authentication implementation.

### Independent Verification

The developer independently executed:

- `npm.cmd --prefix server test`
- `npm.cmd --prefix server audit`
- `git diff --check`

Results:

- Automated tests: 38 passed, zero failed or skipped.
- Dependency audit: zero reported vulnerabilities.
- Git whitespace validation: passed.
- Live authentication lifecycle: 14/14 checks passed.
- Concurrent registration and refresh: seven checks passed, one conditional check skipped.
- Database indexes: all six verified, including zero-second TTL expiration.
- Database security: 15 checks passed initially; three additional checks passed after correcting the external verifier.
- Browser session lifecycle: 6/6 checks passed.
- HttpOnly refresh cookie storage and removal after logout confirmed.

Live verification used a disposable MongoDB database and a scoped temporary database user.

### Evidence

- [Authentication planning](screenshots/codezero/10-authentication-planning.png)
- [Approved implementation plan](screenshots/codezero/11-authentication-plan-approved.png)
- [Independent automated tests](screenshots/codezero/14-authentication-final-tests.png)
- [Corrected account deactivation](screenshots/codezero/25-authentication-account-deactivation.png)
- [Browser logout verification](screenshots/codezero/27-authentication-browser-logout.png)
- [CodeZero task completion](screenshots/codezero/28-authentication-tasks-completed.png)

### Outcome and Learning

CodeZero converted authentication requirements into a modular implementation with reusable security middleware and automated tests.

Independent testing verified the main authentication workflows and identified mistakes in the external verification process. Reviewing the actual user schema resolved the deactivation test discrepancy without unnecessary application changes.

The activity also demonstrated the importance of balancing verification depth against project delivery deadlines.

### Limitations at the time of verification

- Production HTTPS cookie behavior remains unverified.
- Additional unauthorized-origin browser testing was deferred.
- React authentication integration remains pending.
- Frontend refresh coordination across browser tabs remains pending.
- Rate limiting currently uses in-memory counters.
- Incident-specific ownership and authorization checks remain pending.
- Password recovery and password-reset session revocation belong to C03.
- Passing tests and dependency audits do not constitute a comprehensive security audit.

### Git Reference

Implementation commit: `c60a250`.

## C03 — Email OTP and Password Recovery

### Activity Details

The objective was to restore access through mailbox verification while keeping reset authorization single-use and invalidating earlier sessions.

- Branch `feature/password-recovery`, work item `6b1bbf63a25f3964b6496204`.
- All three approved tasks were completed, covering recovery configuration and persistence, endpoint and authentication integration, and tests and documentation.

### Implementation

CodeZero implemented email OTP recovery with digest-only credential storage, expiry, attempt limits and a resend cooldown. The recovery endpoints enforce per-IP rate limits, issue single-use reset authorization and invalidate prior access and refresh credentials through session generation checks.

### Challenges and Human Intervention

- The developer created the plan file manually because CodeZero lacked permission to create it during formal planning.
- After the CodeZero command runner failed to launch the dependency installation, the developer installed Nodemailer 10.6.6 using `npm.cmd --prefix server install nodemailer`.
- The initial manual verification launcher failed because it used an incorrect hardcoded Dotenv module path. The developer switched it to Node package resolution and successfully started the isolated backend.

### Independent Verification

CodeZero reported 47 automated tests passing. The developer independently confirmed 47 passed with zero failures, skips or cancellations. The dependency audit reported zero vulnerabilities, and `git diff --check` passed.

The developer verified real Gmail SMTP delivery and passed all ten live checks against an isolated disposable MongoDB database, then removed the database and its temporary user. The detailed live results are recorded in the [testing report](testing-report.md#c03--email-otp-and-password-recovery).

### Evidence

- [Formal planning](screenshots/codezero/29-password-recovery-planning.png)
- [CodeZero task completion](screenshots/codezero/30-password-recovery-tasks-completed.png)
- [Automated test results](screenshots/codezero/31-password-recovery-test-results.png)

### Limitations at the time of verification

Production SMTP deployment and frontend recovery integration remain pending.

## C04 — Incident Management and Guest Reporting

### Activity Details

The objective was to coordinate incident ownership and status changes across roles while letting guests track one report privately.

- Branch `feature/incident-management`, work item `6b1bcbe0d7eb80308e117bed`.
- All four implementation tasks completed successfully in 10 minutes 56 seconds.

### Implementation

The completed tasks covered the incident model, persistence and workflow rules, protected incident APIs, public guest reporting and tracking, and automated tests and API documentation. The backend supports incident creation, role-scoped access, Engineer assignment, status transitions, Admin reopening, archival and restoration, search, filtering, sorting and pagination. Guest tracking requires a matching reference and token and stores only the token digest.

### Human Review and Independent Verification

CodeZero declined the planning-stage write, so the developer created the plan file manually. During review, the developer identified that the initial live verification script assumed local MongoDB. The script was corrected to validate and use a dedicated disposable MongoDB Atlas database with a restricted temporary database user.

CodeZero reported 54 of 54 automated tests passing. The developer independently ran `npm.cmd --prefix server test` and confirmed 54 passed, with zero failures, skips, cancellations or todos, in 13676.1151 ms. All 47 previous tests were preserved and seven C04 tests were added. The independent `npm audit` reported zero vulnerabilities, and `git diff --check` passed.

The developer independently ran the corrected Atlas script. All 15 live checks passed, including account registration and role promotion, the protected incident workflow, scoped listings, guest tracking, digest-only token storage and shutdown. The [testing report](testing-report.md#c04--incident-management-and-guest-tracking) lists the individual results.

### Evidence

- [Formal planning](screenshots/codezero/32-incident-management-planning.png)
- [CodeZero task completion](screenshots/codezero/33-incident-management-tasks-completed.png)
- [Automated test results](screenshots/codezero/34-incident-management-test-results.png)
- [Independent Atlas live verification](screenshots/codezero/35-incident-management-live-verification.png)

### Limitations at the time of verification

Frontend integration and production deployment verification remain pending. Comments, activity history, dashboard analytics and admin user management remain separate development tasks.

## Subsequent development and independent verification

After C04, regular backend development delivered comments, activity history, dashboard analytics and Admin user management in commit `e963508`. Standalone Codex subsequently assisted with React frontend refinement and independent C05 integration and regression verification. The developer exercised the Reporter, Admin, Engineer, Guest and email recovery workflows through the real frontend and isolated Atlas backend.

C05 completed with documented limits, including the automated Reporter dashboard timeout and an unresolved HTTP 401 in the automated post-recovery check. The isolated API and database run passed 17/17 checks. On 12 December 2026 the developer used standalone Codex for the password-policy revision, which brought the offline regression suite from 61/61 to 62/62 passing. Both C05 and the policy revision are independent work. [Final verification results and limitations](testing-report.md)

## Final demonstration and evidence privacy

The developer subsequently completed primary database startup, account setup and the six-incident demonstration. See the [application screenshots](../README.md#application-screenshots). This is developer demonstration work, not an additional official CodeZero activity. Historical registration, login and browser-cookie screenshots have opaque credential redactions; the original test outcomes remain unchanged. Earlier published Git history may retain original images. The developer confirmed temporary resource cleanup; independent cleanup verification was not performed during documentation revision.

## Evidence Recording Guidelines

For each activity, record:

- Activity ID and date.
- Actual prompt.
- CodeZero response and files changed.
- Suggestions accepted or rejected and reasons.
- Human modifications and interventions.
- Verification commands and actual results.
- Remaining limitations.
- Redacted screenshot paths.
- Git commit references.
- Final activity status.

Never publish credentials, OTPs, access tokens, private incident details or sensitive personal information. Only claim activities and verification results that were actually performed.
