# IncidentHub — Testing and Verification Report

## Testing Progress

| Phase | Status |
| --- | --- |
| C01 — Backend foundation | Verified |
| C02 — Authentication and authorization | Verified |
| C03 — Password recovery | Verified |
| C04 — Incident management | Verified |
| C05 — Final integration and regression testing | Completed independently with standalone Codex and developer manual testing, with the limitations below |

Only C01–C04 count toward the assessment’s four official CodeZero activities. Their records below describe the builds, password policies and limitations at the time of each phase.

## C05 — Independent Final Verification

### Regression and build results

| Backend suite milestone | Tests passed / run |
| --- | ---: |
| Backend foundation | 13/13 |
| Authentication and RBAC | 38/38 |
| Email OTP recovery | 47/47 |
| Incident management and guest tracking | 54/54 |
| Completed backend, initial final regression | 61/61 |
| Password-policy revision, 12 December 2026 | 62/62 |

Each row reports the entire suite at that milestone. The final suite had zero failures and zero skips. Frontend ESLint and the Vite production build passed. The server and client npm audits each reported zero vulnerabilities. Git whitespace validation passed with Windows line-ending notices.

### Isolated Atlas integration

All **17/17 live API and database checks passed**. The run used a temporary MongoDB Atlas database to protect primary application data. Local preflight checked the launcher and runners, loopback ports and SMTP configuration selection. The launcher verified the restricted database identity and an empty collection list before startup created indexes.

The checks exercised registration, login, refresh and logout, role permissions, incident creation and ownership restrictions, engineer assignment, severity and status changes, comment persistence and activity history. A forced transaction abort rolled back both the incident change and its activity entry. Further checks verified guest tracking, invalid-token rejection, archive and restore, dashboard counts and distributions by role, account deactivation and session invalidation, and protection of the last active Admin during concurrent changes.

### Developer manual browser verification

The developer exercised the real React frontend and Express backend against the isolated Atlas database. Dashboard counts describe the records present at the time of review.

| Workflow | Observed result |
| --- | --- |
| Reporter | Signed in, viewed the scoped dashboard and incident list, created **Employee portal login unavailable**, and added a comment. After a page refresh, the comment and activity history were still visible. |
| Admin | Signed in and saw six incidents on the dashboard. Opened the incident list and user management, assigned the Reporter’s incident to Engineer Daniel Chen, advanced its status through permitted transitions, and viewed the assignment, comments and activity history. |
| Engineer | Signed in and saw three incidents on the scoped dashboard. Opened the assigned incident, changed **In Progress** to **Resolved**, and confirmed the status after refresh. The Admin user management link and the assignment and archive controls were absent. |
| Guest | Submitted an incident while signed out, received tracking credentials, and used them in the guest tracking interface to retrieve its public status. |
| Email recovery | Received a real OTP by email, reset the password in the frontend, signed in with the new password, signed out and signed in again successfully. |

### Password-policy revision — 12 December 2026

The developer used standalone Codex to update registration and password reset. Both use a shared dependency-free validator and display a live five-item checklist. New passwords require at least eight Unicode code points, including an ASCII uppercase letter, lowercase letter, digit and punctuation character. The maximum is 72 UTF-8 bytes. Existing passwords remain valid for login.

Offline regression verified valid and invalid composition, code-point and byte boundaries, and legacy-password login. An invalid password left the same reset grant usable for a subsequent successful reset. That reset invalidated earlier access and refresh sessions. The developer subsequently confirmed independent regression and browser checklist verification. Live Atlas registration under the revised policy was subsequently confirmed by the developer. Real-email recovery under the revised policy remains unconfirmed.

### Automation outcomes and remaining limits

- Automated Chrome integration timed out waiting for the Reporter dashboard. The developer subsequently verified login and dashboard rendering manually. Standalone Codex usage limits interrupted automation, and the developer completed the remaining essential browser workflows.
- Automated post-recovery verification received HTTP 401 where HTTP 200 was expected. The cause remains unresolved. Manual reset and repeated sign-in succeeded. Independent C03 live verification and the latest offline recovery regression verified previous-session invalidation.
- Earlier responsive checks passed **36/36** combinations of six public pages at 360, 390, 768, 1024, 1440 and 1920 px. Authenticated mobile workflows have partial coverage. Vitest installation was deferred after npm dependency-resolution errors; a dedicated automated frontend unit-test suite remains outstanding.
- Production deployment, HTTPS, cross-site cookie behavior and production SMTP remain unverified. Live database outage and reconnection behavior also remains unverified.
- Comprehensive penetration testing and measured code coverage were outside this verification. The developer subsequently confirmed temporary resource cleanup and primary database startup; cleanup was not independently inspected.

### Primary database demonstration — 12 December 2026

The developer resolved an Atlas network access startup blocker by updating the IP allowlist; the backend health endpoint returned `{"status":"ok"}`. The developer registered accounts, bootstrapped Admin, promoted an Engineer and configured six fictional incidents with comments and lifecycle states. Screenshots show Admin six incidents, Engineer four and Reporter five, and three active accounts. Guest tracking screenshot shows the input form, not a successful result; successful tracking was verified in the earlier isolated manual workflow. The mobile screenshots show landing and Admin dashboard, not exhaustive mobile testing. See the [application gallery](../README.md#application-screenshots). No new automated suite was run for this documentation revision.

## C01 — Backend Foundation

- Verification date: 11 December 2026

- Branch: `feature/backend-foundation`

- Testing tools: Node.js built-in test runner, npm audit, Postman and PowerShell.

- Database: MongoDB Atlas.

- Verification approach: Independent automated testing, source code review and manual live API testing.

### Automated Testing

Command:

```powershell

npm.cmd --prefix server test

```

The Windows npm.cmd wrapper was used because CodeZero's PowerShell environment blocked npm.ps1. No system execution policy changes were required.

### Automated Test Summary

| Metric | Actual result |
|---|---|
| Total tests | 13 |
| Passed | 13 |
| Failed | 0 |
| Cancelled | 0 |
| Skipped | 0 |
| Todo | 0 |
| Pass rate | 100% |
| Duration | 2611.3775 ms |

### Individual Automated Test Results

| ID | Test case | Result |
|---|---|---|
| C01-T01 | Parse production environment and normalize CORS origins | Passed |
| C01-T02 | Apply default environment, port and empty CORS allowlist | Passed |
| C01-T03 | Reject missing and invalid MongoDB URIs safely | Passed |
| C01-T04 | Validate PORT and NODE_ENV | Passed |
| C01-T05 | Reject invalid CORS origins, wildcards, credentials and URL components | Passed |
| C01-T06 | Report database readiness changes without caching or requiring an Origin header | Passed |
| C01-T07 | Allow configured origins and preflight requests without credentials | Passed |
| C01-T08 | Reject disallowed origins and preflight requests | Passed |
| C01-T09 | Return consistent JSON errors for unknown routes, malformed JSON and oversized bodies | Passed |
| C01-T10 | Return a sanitized HTTP 500 when readiness checking throws | Passed |
| C01-T11 | Connect to the database before listening and close HTTP before disconnecting | Passed |
| C01-T12 | Clean up the database when HTTP startup fails | Passed |
| C01-T13 | Clean up a failed database connection without opening the HTTP port | Passed |

Evidence: [Automated test results](screenshots/codezero/04-automated-test-results.png)

### Dependency Security Audit

Command:

```powershell

npm.cmd --prefix server audit

```

Actual output:

```text

found 0 vulnerabilities

```

Result: Passed at the time of verification.

This audit checks known dependency vulnerabilities and does not establish that the entire application is free of security issues.

### Source Code Review

The seven generated backend source files were inspected.

Review findings:

- Environment configuration is validated before server startup.

- Database credentials are not hardcoded in the inspected source files.

- Database startup errors are sanitized.

- CORS uses an explicit origin allowlist.

- JSON request bodies are limited to 100 KB.

- Unknown routes return standardized JSON responses.

- Database readiness determines health endpoint status.

- HTTP startup waits for MongoDB connectivity.

- Graceful shutdown logic handles SIGINT and SIGTERM.

- Application construction supports dependency injection for offline testing.

Result: No blocking issues identified within the C01 scope during the AI-assisted static review.

### Manual Integration Testing

| ID | Test | Expected result | Actual result | Status |
|---|---|---|---|---|
| C01-M01 | Start backend with valid Atlas configuration | Database connects before HTTP startup | Backend listening on port 5000 | Passed |
| C01-M02 | GET /api/health | HTTP 200 and status ok | HTTP 200 OK, status ok | Passed |
| C01-M03 | GET /api/unknown | HTTP 404 and standardized error | HTTP 404 Not Found, developer-confirmed | Passed |
| C01-M04 | Stop backend using Ctrl+C | Server stops accepting requests | ECONNREFUSED 127.0.0.1:5000 | Passed |

### Health API Response

Request:

```http

GET http://localhost:5000/api/health

```

Actual response status: `200 OK`

Actual response body:

```json

{

&#x20; "status": "ok"

}

```

Observed response time: 57 ms.

Observed response size displayed by Postman: 265 B.

### Shutdown Verification

After stopping the development server using Ctrl+C, a subsequent Postman request returned:

```text

Error: connect ECONNREFUSED 127.0.0.1:5000

```

This confirms that the HTTP server was no longer accepting requests. Live MongoDB connection cleanup was not directly observed.

### Manual Testing Evidence

- [MongoDB connection](screenshots/codezero/06-mongodb-connection.png)

- [Health API verification](screenshots/codezero/07-health-api-verification.png)

- [404 error handler verification](screenshots/codezero/08-error-handler-verification.png)

- [Server shutdown verification](screenshots/codezero/09-server-shutdown-verification.png)

### Known Limitations

- Automated database tests use simulated connections.

- Live MongoDB read/write operations remain untested.

- Live database outage and reconnection behavior remain untested.

- HTTP shutdown was verified externally, but live database cleanup was not directly observed.

- No code coverage percentage has been measured.

- Authentication, authorization and business functionality are not implemented within C01.

- Comprehensive application security testing remains pending.

## C02 — Authentication and Authorization

- Verification date: 11 December 2026
- Branch: `feature/authentication-rbac`
- Testing tools: Node.js test runner, PowerShell, Postman, MongoDB Atlas and Chrome Developer Tools.
- Database: Disposable MongoDB verification database with scoped credentials.

### Automated Test Results

Command:

```powershell
npm.cmd --prefix server test
```

| Metric | Actual result |
|---|---|
| Total tests | 38 |
| Passed | 38 |
| Failed | 0 |
| Cancelled | 0 |
| Skipped | 0 |
| Todo | 0 |
| Duration | 4957.7069 ms |

The suite includes the 13 existing C01 regression tests and 25 additional authentication tests.

Coverage includes environment validation, strict registration inputs, password hashing, JWT verification, refresh rotation, replay detection, session revocation, authorization middleware, request security, rate limiting and database index startup ordering.

Dependency audit: zero reported vulnerabilities.

Git whitespace validation: passed.

### Live Verification Results

| Verification | Actual result |
|---|---|
| MongoDB connection and index creation | Successful |
| Live authentication lifecycle | 14/14 passed |
| Concurrent registration and refresh | 7 passed, 1 conditional skip |
| Database indexes | 6/6 verified |
| Database security, initial run | 15 passed, 3 failed |
| Corrected account deactivation retest | 3/3 passed |
| Browser session lifecycle | 6/6 passed |
| HttpOnly refresh cookie storage | Confirmed |
| Browser cookie removal after logout | Confirmed |

The conditional concurrency check was skipped because neither concurrent refresh request returned a successful response. Session revocation was independently confirmed.

The database security checks verified password hashing, digest-only refresh storage, rotation history, absolute expiration, current database roles, expired session rejection and concurrent replay revocation.

The initial deactivation failures were caused by an external verification script updating isActive instead of the actual active field. Corrected testing confirmed HTTP 401 for profile access, refresh and login after account deactivation.

All 18 intended database security checks passed across the original and corrected runs.

### C02 Defect and Retest Summary

| Issue | Resolution | Retest result |
|---|---|---|
| PowerShell npm execution restriction | Used npm.cmd | Automated tests passed |
| Deprecated Mongoose validation API | Replaced synchronous validation with asynchronous validation | Tests passed without warnings |
| Disposable database name too long | Corrected database prefix and README instructions | Database startup succeeded |
| Empty temporary database password | Rebuilt URI with securely entered password | Connection and ping succeeded |
| Incorrect deactivation field in external verifier | Used active instead of isActive | 3/3 corrected checks passed |

### Evidence

- [Automated tests](screenshots/codezero/14-authentication-final-tests.png)
- [Account deactivation retest](screenshots/codezero/25-authentication-account-deactivation.png)
- [Browser logout verification](screenshots/codezero/27-authentication-browser-logout.png)

### Remaining Limitations

- Offline tests use injected repositories and simulated persistence where appropriate.
- Production HTTPS and cross-site cookie delivery remain unverified.
- Additional browser unauthorized-origin testing was deferred.
- React authentication integration and incident-specific permissions remain pending.
- No comprehensive security audit or measured code coverage percentage is claimed.

Implementation commit: `c60a250`.

## C03 — Email OTP and Password Recovery

All three approved tasks for CodeZero work item `6b1bbf63a25f3964b6496204` were completed on `feature/password-recovery`.

### Automated Test Results

CodeZero reported 47 tests passing. The developer's independent run produced the following results.

| Passed | Failed | Skipped | Cancelled | Duration |
|---|---|---|---|---|
| 47 | 0 | 0 | 0 | 6208.2462 ms |

`npm audit` reported zero vulnerabilities. `git diff --check` passed.

### Live Verification Results

The developer verified real Gmail SMTP delivery and recovery against an isolated disposable MongoDB database. All ten live checks passed.

| Check | Result |
|---|---|
| Registration | Passed |
| Login with the original password | Passed |
| Recovery request | Passed |
| Verification of the OTP received by email | Passed |
| Password reset | Passed |
| Previous access token rejected | Passed |
| Previous refresh token rejected | Passed |
| Old password rejected | Passed |
| Login with the new password | Passed |
| Reset-token replay rejected | Passed |

The initial launcher failed because its hardcoded Dotenv module path was incorrect. The developer used Node package resolution to correct the launcher, started the isolated backend successfully, and removed the temporary database and user after verification.

### Evidence

- [Independent automated test results](screenshots/codezero/31-password-recovery-test-results.png)

The table above records the live results.

### Remaining Limitations

Production SMTP deployment and frontend recovery integration remain pending.

## C04 — Incident Management and Guest Tracking

C04 completed on branch `feature/incident-management` under work item `6b1bcbe0d7eb80308e117bed`. CodeZero declined the planning-stage write, so the developer created the plan file manually. CodeZero completed all four implementation tasks in 10 minutes 56 seconds.

The completed backend supports incident creation, role-scoped access, Engineer assignment, status transitions, Admin reopening, archival and restoration, search, filtering, sorting, pagination, public guest reporting and secure guest tracking.

### Automated Verification

CodeZero reported 54 of 54 tests passing. The developer independently ran `npm.cmd --prefix server test`. The suite preserved all 47 previous tests and added seven C04 tests.

| Passed | Failed | Skipped | Cancelled | Todo | Duration |
|---|---|---|---|---|---|
| 54 | 0 | 0 | 0 | 0 | 0 | 13676.1151 ms |

The independent `npm audit` reported zero vulnerabilities. `git diff --check` passed.

### Live Verification

Human review found that the initial script assumed local MongoDB. The corrected script targeted a dedicated disposable MongoDB Atlas database using a restricted temporary database user. The developer independently executed the corrected script.

| # | Check | Result |
|---|---|---|
| 1 | Disposable database validation and backend startup | PASS |
| 2 | Reporter registration and authentication | PASS |
| 3 | Engineer registration, promotion and authentication | PASS |
| 4 | Admin registration, promotion and authentication | PASS |
| 5 | Authenticated incident creation and server defaults | PASS |
| 6 | Reporter ownership restrictions | PASS |
| 7 | Admin assignment to an active Engineer | PASS |
| 8 | Engineer access and status progression to Resolved | PASS |
| 9 | Admin reopening, archival and restoration | PASS |
| 10 | Scoped listings, filters and matching totals | PASS |
| 11 | Guest incident submission and credential issuance | PASS |
| 12 | Valid guest tracking | PASS |
| 13 | Incorrect tracking token rejection | PASS |
| 14 | Raw MongoDB document confirmed digest-only tracking token storage | PASS |
| 15 | Backend and database connection shutdown | PASS |

**Live totals:** 15 PASS, 0 FAIL.

### Evidence

- [Formal planning](screenshots/codezero/32-incident-management-planning.png)
- [CodeZero task completion](screenshots/codezero/33-incident-management-tasks-completed.png)
- [Automated test results](screenshots/codezero/34-incident-management-test-results.png)
- [Independent Atlas live verification](screenshots/codezero/35-incident-management-live-verification.png)

### Remaining Limitations

Frontend integration and production deployment verification remain pending. Comments, activity history, dashboard analytics and admin user management remain separate development tasks.

## Functional and Security Test Status

| Test | Expected result | Status |
|---|---|---|
| Register and duplicate email | Success then conflict | Verified in C02 |
| Register with admin role | Rejected or forced Reporter | Verified in C02 |
| Login wrong password | HTTP 401 | Verified in C02 |
| Missing or expired JWT | HTTP 401 or valid refresh | Verified in C02 |
| Refresh reuse or logout | Revoked refresh rejected | Verified in C02 |
| Reporter attempts incident assignment | HTTP 403 | Verified by C04 automated tests |
| Reporter accesses another incident | Denied | Verified live in C04 |
| Deactivated account | Access denied | Verified in C02 |
| Email OTP delivery | Real email received | Verified live in C03 |
| Wrong, expired or reused OTP | Rejected | Verified by C03 automated tests |
| Reset password | New password works and old sessions are invalidated | Verified live in C03 |
| Reset-token replay | Rejected | Verified live in C03 |
| Production SMTP deployment | Recovery email delivered through production SMTP | Pending |
| Frontend recovery integration | Complete reset and subsequent sign-in | Developer manual browser check passed; automated post-recovery check returned HTTP 401. |
| Guest submits and tracks an incident | Receipt issued and public status retrievable | Verified live in C04, in the final isolated API run and through the guest interface manually. |
| Guest tracks with a missing or incorrect token | No private data disclosed | Verified by C04 automated tests |
| Invalid incident fields | Validation error | Verified by C04 automated tests |
| Assign inactive or non-engineer user | Rejected | Verified by C04 automated tests |
| Engineer updates unassigned incident | Denied | Verified by C04 automated tests |
| Invalid status transition | Rejected | Verified by C04 automated tests |
| Resolve or reopen incident | Expected status | Verified live in C04 |
| Search, filter and pagination | Correct scoped records | Verified by C04 automated tests |
| Dashboard | Counts match authorized database records | Verified by isolated live API checks and manual Reporter, Admin and Engineer dashboard review. |
| Comments and activity history | Scoped reads and persistent updates | Verified by live API checks, including transaction rollback, and manual browser refresh. |
| Live network or database failure | Safe error response and UI state | Pending |
| Responsive UI | Public routes fit supported viewports | 36/36 public page and width combinations passed. Exhaustive authenticated mobile testing remains outstanding. |

## Defect and Retest Log

| Issue | Resolution | Retest result |
|---|---|---|
| CodeZero HTTP 502 | Retried existing work item | Implementation resumed |
| Git dubious ownership | Repository-specific safe.directory configuration | Implementation resumed |
| PowerShell npm.ps1 execution restriction | Used npm.cmd wrapper | 13/13 tests passed |
| Atlas database password unavailable | Reset database user password and configured local environment | Live connection successful |

## Test Recording Policy

Record the verification date, command, expected result, actual result, evidence, bug-fix commit and retest outcome.

Do not mark unimplemented or untested functionality as passed. Keep credentials, tokens, OTPs and sensitive application data out of testing evidence.

Implementation commit reference: `fb48ac0`.
