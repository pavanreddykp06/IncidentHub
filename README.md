# IncidentHub – IT Incident Management System

IncidentHub is a full-stack MERN application designed to help IT teams
report, manage, prioritize, track, and resolve technical incidents.

## Planned Features

- JWT authentication and secure session management
- Role-based authorization (Admin, Engineer, Reporter)
- Email OTP-based password recovery
- Public guest incident reporting
- Secure guest incident tracking
- Incident creation, assignment, and resolution
- Incident comments and activity timeline
- Dashboard and analytics
- Search, filtering, sorting, and pagination
- Administrator and user management
- Automated testing and security validation

## Technology Stack

- MongoDB Atlas
- Express.js
- React.js
- Node.js
- Mongoose
- JWT
- Tailwind CSS

## Backend Setup

Install Node.js 22 or newer with npm. For a live backend, you also need a MongoDB Atlas cluster and a database user with access to the application database.

From the repository root, install the backend dependencies from the lockfile:

```sh
npm --prefix server ci
```

### MongoDB Atlas

1. Create or select a cluster in your Atlas project.
2. Create a database user with the permissions the backend needs on the application database.
3. Add the outbound IP address of the machine running the backend to the project's IP access list.
4. Open the cluster's **Connect** dialog, choose **Drivers**, and select **Node.js**. Copy the connection string, fill in the database user credentials, and specify the application database, such as `incidenthub`. Percent-encode reserved characters in credentials. [MongoDB Atlas driver connection guide](https://www.mongodb.com/docs/atlas/driver-connection/)

### Environment Configuration

For local development, copy `server/.env.example` to `server/.env` and fill in `MONGODB_URI`. Keep the local file and credentials out of version control. Supply the signing key through the process environment using the steps below. In production, set the variables through your deployment environment and provision the signing key through its secret manager. Process-provided variables take precedence over values in `server/.env`.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `development` (default), `test`, or `production`. Set `production` for deployment. |
| `PORT` | Integer from `1` to `65535`. Defaults to `5000`. |
| `MONGODB_URI` | Required connection string beginning with `mongodb://` or `mongodb+srv://`. |
| `CORS_ORIGINS` | Comma-separated exact browser origins, including the origin of any browser sending auth POSTs. Use `http://localhost:5173` for local development and HTTPS origins in production. Include non-default ports and omit paths, trailing slashes, wildcards, credentials, queries, and fragments. |
| `JWT_ACCESS_SECRET` | Required canonical unpadded base64url signing key with at least 32 decoded bytes. Generate it with a cryptographically secure random source. |
| `JWT_ACCESS_ISSUER` | Required nonblank issuer of up to 255 characters, such as `incidenthub`. |
| `JWT_ACCESS_AUDIENCE` | Required nonblank audience of up to 255 characters, such as `incidenthub-api`. |
| `JWT_ACCESS_TTL_SECONDS` | Integer from `60` to `900`. Defaults to `600`. |
| `REFRESH_SESSION_TTL_SECONDS` | Integer from `3600` to `2592000` and greater than the access lifetime. Defaults to `604800`. Rotation preserves the absolute expiry. |
| `AUTH_COOKIE_SAME_SITE` | `lax` (default), `strict`, or `none`. `none` requires production Secure cookies and is intended for explicitly cross-site deployments. |

In a fresh private PowerShell session, generate a local signing key directly into the current process environment.

```powershell
$incidentHubJwtBytes = New-Object byte[] 32
$incidentHubJwtRng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
try {
    $incidentHubJwtRng.GetBytes($incidentHubJwtBytes)
    $env:JWT_ACCESS_SECRET = [Convert]::ToBase64String($incidentHubJwtBytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
} finally {
    $incidentHubJwtRng.Dispose()
    [Array]::Clear($incidentHubJwtBytes, 0, $incidentHubJwtBytes.Length)
    Remove-Variable incidentHubJwtBytes, incidentHubJwtRng
}
```

Start the backend from that shell and reuse it for restarts that need the same key. A new key invalidates existing access JWTs. Keep the value out of command arguments, files, environment dumps, diagnostic logs, screenshots, transcripts, and Git.

### Start the Backend

For development with file watching:

```sh
npm --prefix server run dev
```

For production, set `NODE_ENV=production` and supply the production configuration before running:

```sh
npm --prefix server start
```

The HTTP port opens after MongoDB connects and creates the required user, refresh session, incident, activity, and comment indexes. If startup fails, check the environment variables, Atlas network access, database index permissions, and whether the HTTP port is already in use.

### Health Endpoint

With the backend running on the default port, request `GET /api/health`:

```sh
curl -i http://localhost:5000/api/health
```

The endpoint returns `200` with `{"status":"ok"}` while MongoDB is connected, or `503` with `{"status":"unavailable"}` if MongoDB becomes unavailable after startup. Both responses include `Cache-Control: no-store`.

### Authentication API

| Request | Input | Success |
| --- | --- | --- |
| `POST /api/auth/register` | JSON `name`, `email`, and `password` | `201` with `{ profile }`. The role is always `Reporter`. |
| `POST /api/auth/login` | JSON `email` and `password` | `200` with `{ profile, accessToken }` and a refresh cookie. |
| `POST /api/auth/refresh` | Refresh cookie | `200` with `{ accessToken }` and a rotated refresh cookie. |
| `POST /api/auth/logout` | Refresh cookie, when present | `204`. Revokes the session and clears the cookie. Missing and unknown tokens are handled idempotently when the service is ready. |
| `GET /api/auth/me` | `Authorization: Bearer <access JWT>` | `200` with `{ profile }` for the current active account. |

Profiles contain `id`, `name`, `email`, and `role`. Registration trims names and normalizes emails. Passwords are preserved as entered. Registration requires 15 or more characters and both registration and login enforce bcrypt's 72-byte UTF-8 limit. Auth responses use `Cache-Control: no-store` and errors use `{ error: { code, message } }`.

Expect `400` for invalid input, `401` for invalid credentials or sessions, `403` for denied origins, CSRF checks or permissions, `409` for duplicate registration, `415` for unsupported media types, `429` for throttling, and `503` when database readiness is false. Unexpected persistence failures return a sanitized `500`. Duplicate registration discloses whether an address is registered. The single-instance defaults are 60 auth requests per IP and 10 login attempts per normalized email and IP per 15-minute window. These counters are per instance and reset on restart. Use shared counters for multiple instances and configure the trusted proxy boundary to match the deployment before relying on forwarded client IPs. Benchmark bcrypt cost 12 on the target runtime before release.

### Browser Cookies and Session Rotation

- Every auth POST requires an exact configured `Origin` and `X-CSRF-Protection: 1`. Browser code should let the browser set `Origin`. Allowlisted auth requests support credentialed CORS. Auth preflights allow `GET`, `POST`, `Authorization`, `Content-Type`, and `X-CSRF-Protection`. A Bearer-only `GET /api/auth/me` also works without an `Origin` header.
- Use `credentials: 'include'` for browser requests that set or send the refresh cookie. `incidenthub_refresh` is host-only, HttpOnly and scoped to `/api/auth`. It expires with the session and uses `Secure` in production. Use same-site HTTP `localhost` origins during development, such as frontend `http://localhost:5173` and API `http://localhost:5000`. Cross-site production with `SameSite=None` requires HTTPS and depends on the browser's third-party cookie policy.
- Keep the access JWT in memory and let the browser manage the refresh cookie. Keep credentials out of URLs, JavaScript storage, and logs. Send the Bearer JWT on protected API requests. Reusable auth middleware checks the live session, current account and persisted role. Role and policy authorization deny access by default.
- Each successful refresh consumes the old cookie and issues a replacement without extending the session. Two concurrent requests using the same cookie can perform at most one rotation. The other request detects replay and revokes the whole session, so credentials issued by the winning request also become unusable. A session can rotate 512 times. Its next refresh requires sign-in.
- The future frontend should share one in-flight refresh across requests that use the same session and coordinate refresh across tabs that share the cookie. Resume waiting requests after the refresh completes. Require sign-in after revocation or an uncertain refresh response, such as a network failure after the server may have changed the cookie.

### Email OTP and Password Recovery

Password recovery is disabled when the entire SMTP and recovery configuration group is omitted. To enable it, set all seven values from [server/.env.example](server/.env.example). Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` for your SMTP provider and set `SMTP_FROM` to an authorized sender address. Use `SMTP_SECURE=true` for implicit TLS (typically port 465) or `SMTP_SECURE=false` for required STARTTLS (typically port 587). The server verifies the SMTP certificate in both modes.

Set `PASSWORD_RECOVERY_SECRET` to a separate random key of at least 32 bytes, using unpadded base64url encoding. Use the same recovery key across backend instances. Store the key and SMTP credentials in your deployment secret manager. Generate a new key with:

```sh
node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

Send each recovery POST with `Content-Type: application/json`, an allowlisted `Origin`, and `X-CSRF-Protection: 1`. Browser clients should use `credentials: 'include'` so a successful reset can clear the refresh cookie.

| Request | JSON body | Success | Per-IP limit per 15 minutes |
| --- | --- | --- | --- |
| `POST /api/auth/forgot-password` | `{"email":"user@example.com"}` | `202` with the same generic response for all valid email requests, including when delivery fails or capacity is full | 10 |
| `POST /api/auth/verify-otp` | `{"email":"user@example.com","otp":"012345"}` | `200` with `{ "resetToken": "…" }` | 30 |
| `POST /api/auth/reset-password` | `{"resetToken":"…","password":"…"}` | `204` and clears the caller's refresh cookie | 10 |

An OTP is a six-digit string and may start with zero. It expires after five minutes and allows five verification attempts. Each account has a 60-second resend cooldown, including after a delivery failure. A successful verification consumes the OTP and issues a single-use reset token that expires after five minutes. A resend leaves any existing reset token usable until it expires, is redeemed, or is replaced by another successful OTP verification. Keep reset tokens in memory and out of URLs and logs.

Use a password of at least 15 characters and at most 72 UTF-8 bytes. A successful reset immediately invalidates all access and refresh credentials issued before the reset. Sign in again with the new password. Invalid or expired recovery credentials return `401 INVALID_RECOVERY`. Recovery returns `503 AUTH_UNAVAILABLE` while disabled or the database is unavailable.

Route limits are per backend instance and apply alongside the existing auth limits. The account cooldown and attempt budget are stored in the database and apply across instances and IP addresses. Email delivery runs in the background with bounded capacity. A process restart can interrupt delivery, in which case an eligible user can request another code after the cooldown.

### First Admin Bootstrap

Before opening registration to the public, designate one operator to create the first Admin. Register a Reporter through `POST /api/auth/register` using operator-generated credentials, verify control of the account through a separate trusted channel, and confirm that no Admin exists.

In an authenticated MongoDB administration interface, confirm the database name and the account's ObjectId and normalized email. Update the `users` collection using a filter that matches the exact `_id` and `email`, `active: true`, and `role: "Reporter"`. Set `role` to `"Admin"` and refresh `updatedAt`. Use no upsert and confirm exactly one document was modified. If the update matches no account, stop and verify the account details before trying again.

In `refreshsessions`, match that same `userId` as an ObjectId and `revokedAt: null`, then set `revokedAt` to the current time for every matching session. Have the operator sign in again after revocation. Record the account ID, operator, time, update result, and session revocation without recording credentials or tokens.

### Incident API

`POST /api/incidents/:reference/comments` accepts a JSON body such as `{ "content": "Replacement ordered" }`. Content is trimmed and must contain 1 to 2,000 characters. The response is `201` with an item containing `id`, `author` (`id` and `name`), `content`, `createdAt`, and `updatedAt`. The comment and its activity entry commit together.

`GET /api/incidents/:reference/comments` returns `{ items, total, page, limit }`, newest first, with ID breaking timestamp ties. It uses the activity endpoint's pagination and visibility rules. Both routes require Bearer authentication. Admins can read archived comments using `archived=true`. Creation on archived incidents and access to incidents outside the caller's scope return `404`. Invalid input returns `400`, and an archive query from a non-Admin returns `403`. Guest tracking does not expose comments.

`GET /api/incidents/:reference/activity` returns `{ items, total, page, limit }` for incidents visible to the authenticated account. Reporters see incidents they reported. Engineers also see incidents assigned to them. Admins see all active incidents and can use `archived=true` to read archived history. The default page is 1 and the default limit is 20. The maximum page and limit are 1,000 and 100. Entries are ordered newest first, with ID breaking timestamp ties.

Entries include an ID, action, actor type, actor ID for accounts, timestamp (`createdAt`), and available `previous` and `next` values. For example, an `assigned` entry can have `previous: { "engineerId": null }` and `next: { "engineerId": "507f1f77bcf86cd799439011" }`. History covers creation, assignment, reassignment, metadata and severity edits, status transitions, reopening, archival, restoration, and comment creation. Guest contact data, tracking and authentication credentials, and comment text are excluded. Existing incidents have an empty history until their first audited mutation.

Audited writes require a MongoDB replica set or sharded deployment because the incident mutation and its activity entries commit in one transaction. An activity write failure rolls back the mutation. Startup creates incident, activity, and comment indexes before HTTP begins listening.

Protected incident requests use `Authorization: Bearer <accessToken>`. Send JSON for creation and PATCH requests.

| Method and path | Access and behavior |
| --- | --- |
| `POST /api/incidents` | Any signed-in role. The session supplies the reporter. New incidents start as Open with Low severity. |
| `GET /api/incidents` and `GET /api/incidents/:reference` | Reporters see their own incidents. Engineers see incidents they reported or that are assigned to them. Admins see all active incidents. Unavailable or out-of-scope references return 404. |
| `PATCH /api/incidents/:reference` | Admins can edit title, description, category and severity. Reporters can edit the description of their own Open incidents. |
| `PATCH /api/incidents/:reference/assignment` | Admins assign or reassign an active Engineer using `{"engineerId":"<account ID>"}`. |
| `PATCH /api/incidents/:reference/status` | Admins and the assigned Engineer can advance the workflow using a body such as `{"status":"Investigating"}`. |
| `POST /api/incidents/:reference/archive` and `POST /api/incidents/:reference/restore` | Admins can archive or restore an incident without changing its status or assignment. Archived incidents are excluded from normal reads and updates. Admins can use `?archived=true` on list or detail requests to read archived records. |

A creation request looks like `{"title":"Printer offline","description":"Floor 2 printer stopped responding","category":"hardware"}`.
The response is HTTP 201 with the incident, including its generated `reference`, reporter and Engineer IDs, status, severity and timestamps. For example, `{"reference":"INC-ABCDEF1234567890","title":"Printer offline","description":"Floor 2 printer stopped responding","category":"hardware","status":"Open","severity":"Low","reporterId":"123456789012345678901234","engineerId":null,"createdAt":"2026-01-01T00:00:00.000Z","updatedAt":"2026-01-01T00:00:00.000Z","archivedAt":null}`.

The workflow goes from Open → Investigating → In Progress → Resolved → Closed. Only Admins can reopen Resolved or Closed incidents. An invalid transition or a change superseded by a concurrent write returns 409. Severity values are Low, Medium, High and Critical.

Listings return `{ "items": [...], "total": 42, "page": 1, "limit": 20 }`. Use `page` (default 1, max 1000), `limit` (default 20, max 100), `search` (up to 80 characters, matched literally against title and reference), `status`, `severity`, and `category`. Admins can filter by `engineerId` or `unassigned=true`. Sort by `createdAt` or `updatedAt` using `direction=asc` or `direction=desc`. The default is newest creation first, with incident ID breaking ties.

### Public Guest Reporting

Send `POST /api/public/incidents` with a JSON body such as `{"name":"Guest Reporter","email":"guest@example.test","title":"Printer offline","description":"Floor 2 printer stopped responding","category":"hardware"}`. The HTTP 201 response returns `{"reference":"INC-ABCDEF1234567890","trackingToken":"<opaque token>"}`. Save both values privately. The token is issued once and its digest is stored.

Send those same two fields as JSON in `POST /api/public/incidents/track`. Keep the token out of URLs. A matching active guest incident returns `title`, `category`, `status`, `createdAt` and `updatedAt`. Unknown, mismatched or archived credentials return the same 404. Both public routes use `Cache-Control: no-store`. The per-IP limits over 15 minutes are 10 submissions and 30 tracking requests.

### Dashboard API

`GET /api/dashboard/summary` requires Bearer authentication and uses the same incident visibility as the incident list. All calculations exclude archived incidents. The response contains `total`, `status` counts for all five statuses, `critical`, and an Admin-only `unassigned` count. For example, an Admin with one open, unassigned Critical incident receives `total: 1`, `critical: 1`, `unassigned: 1`, and `status.Open: 1`.

`distributions` contains `status` and `severity` count objects and a `category` array of `{ category, count }`. The `recent` array contains up to 10 entries, newest first, with reference, title, status, severity, category, and creation time. `trend` has 30 `{ date, count }` entries ordered by UTC date, including the current UTC day. Empty scopes return zero counts, empty recent and category arrays, and all status, severity, and trend buckets.

### Admin user management API

These routes require an active Admin and Bearer authentication.

- `GET /api/admin/users` returns `{ items, total, page, limit }` sorted by display name and ID. Each item contains `id`, `name`, `email`, `role`, `active`, `createdAt`, and `updatedAt`. Optional filters are `search` (case-insensitive literal match on name or email), `role` (`Admin`, `Engineer`, or `Reporter`), and `active` (`true` or `false`). Pagination defaults to page 1 and limit 20, with maximums of 1,000 and 100.
- `GET /api/admin/users/engineers` returns `{ items }` containing `id` and `name` for active Engineers, sorted by name and ID. Use these IDs with the incident assignment endpoint.
- `PATCH /api/admin/users/:id` accepts a JSON object with `role`, `active` (boolean), or both, and returns the updated user with the same fields as the list. Invalid input returns `400`, an unknown account returns `404`, and an attempt to demote or deactivate your own Admin account returns `409`. Unauthenticated requests return `401` and requests from other roles return `403`.

Role changes affect authorization on the next request. Deactivation invalidates existing access and refresh credentials and clears pending recovery state. A reactivated user must sign in again. Incidents retain existing assignments when an Engineer is deactivated or changes role. Assigned-Engineer permissions require an active Engineer account. An Admin can reassign the incident through `PATCH /api/incidents/:reference/assignment`.

### Automated Tests

Run the offline backend tests from the repository root:

```sh
npm --prefix server test
```

If Windows PowerShell blocks `npm.ps1`, use the Windows command shim with the same npm arguments:

```powershell
npm.cmd --prefix server test
```

Offline tests use real bcrypt and JWT operations, temporary loopback HTTP ports, controlled clocks, repository doubles, and simulated startup. Model tests check schema declarations and query construction. HTTP tests check response headers and cookie attributes through Node HTTP, while actual browser delivery and MongoDB behavior require the independent checks below. The offline suite needs no Atlas credentials, live database, or local environment file.

### Independent Live Verification

Use a fresh private shell and a separately provisioned disposable database, ideally on a test deployment. Generate a fresh verification ID and use `ihc02_<32 lowercase hexadecimal characters>` as the database name. This format fits the 38-byte Atlas limit. Provision a dedicated database user with read/write and index creation permissions on that database only. Use test fixtures exclusively. Before running the backend or seeding, verify the target cluster and exact database in the test administration interface and confirm the user has no access to application databases.

Export the exact disposable name as `INCIDENTHUB_LIVE_DB` and supply the dedicated URI, with the database name in its path, as `INCIDENTHUB_LIVE_URI` through a private process environment or masked credential prompt. Keep the URI and credentials out of shell history, logs, and screenshots. Generate a fresh process-only signing key using the PowerShell instructions above. Run the following from the repository root. It checks the URI's database locally before connecting, supplies configuration directly to `startServer`, and binds the verification API to loopback.

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
import { parseAuthEnv, parseEnv } from './server/src/config/env.js';
import { startServer } from './server/src/server.js';

try {
  const dbName = process.env.INCIDENTHUB_LIVE_DB ?? '';
  const mongoUri = process.env.INCIDENTHUB_LIVE_URI;
  if (!/^ihc02_[a-f0-9]{32}$/.test(dbName) || Buffer.byteLength(dbName, 'utf8') > 38 || !mongoUri ||
      new mongoose.mongo.MongoClient(mongoUri).options.dbName !== dbName) {
    throw new Error('Invalid disposable target');
  }
  const env = {
    NODE_ENV: 'development', PORT: '5058', MONGODB_URI: mongoUri,
    CORS_ORIGINS: 'http://localhost:5173',
    JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET,
    JWT_ACCESS_ISSUER: 'incidenthub-verification',
    JWT_ACCESS_AUDIENCE: 'incidenthub-verification-api',
  };
  const base = parseEnv(env);
  const running = await startServer({ ...base, host: '127.0.0.1', auth: parseAuthEnv(env, base) });
  console.log(`Verification API listening on localhost:5058 for ${dbName}`);
  const stop = async () => {
    try { await running.close(); }
    catch { console.error('Verification shutdown failed.'); process.exitCode = 1; }
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch {
  console.error('Verification startup failed. Check the disposable target, auth configuration, index permissions, and port.');
  process.exitCode = 1;
}
'@ | node --input-type=module
```

Use a private HTTP client against `http://localhost:5058`. Supply `Origin: http://localhost:5173` and `X-CSRF-Protection: 1` for POSTs and `Content-Type: application/json` for registration and login. Keep response tokens in memory. Record only case names, status codes, and pass/fail outcomes.

1. In the disposable database, inspect index metadata. `users` needs a unique `{ email: 1 }` index. `refreshsessions` needs a unique `{ currentDigest: 1 }` index, a `{ consumedDigests: 1 }` lookup index, and an `{ expiresAt: 1 }` TTL index with `expireAfterSeconds: 0`.
2. Send two simultaneous registrations for one new fixture email, varying case or surrounding whitespace. Expect one `201` and one `409`, with one normalized Reporter document. Attempt registration with a `role` field and expect `400`.
3. Sign in, save the original cookie in memory, then refresh once. Expect the cookie to change and the session expiry to stay fixed. Resubmit the original cookie and expect `401`. Confirm the replacement cookie and its Bearer JWT now fail. With a fresh sign-in, send two simultaneous refreshes with its original cookie. Expect at most one `200`, a single consumed digest added to history, and revocation that prevents later use of either response's credentials. Check only digest field presence and history length, and keep digest values out of evidence.
4. With a fresh sign-in, log out and expect `204` with the expiration header. Confirm later refresh and Bearer requests return `401`. In a separate session, set only its fixture session's `expiresAt` to the past. Confirm `401` for refresh and `/me` even if the TTL monitor has yet to delete the session.
5. With another fixture session, change the specific account's role in the disposable database and confirm `/me` shows the current role using the already-issued JWT. Set that account to inactive and confirm `/me`, refresh and login return `401`. If validating the first Admin procedure, apply it only to a designated disposable Reporter and check the old sessions are revoked.

For browser verification, use a local test page served from `http://localhost:5173` and an isolated browser profile. Verify allowed preflight, credentialed login, browser cookie storage and rotation, and removal after logout. From a separate unlisted origin, verify the browser rejects the preflight and sends no credentialed POST. For a production topology, repeat using its isolated HTTPS API and frontend origins and confirm Secure-cookie delivery under the browser's settings. Record browser results separately from live database checks and offline tests.

Stop the verification API before cleanup. In the test administration interface, recheck the cluster and exact disposable database name from this run, remove only that database and its dedicated credentials, and close the private shell and browser profile. Leave all application databases untouched.

## AI-Assisted Development

CodeZero by Frigga Cloud will be used during development.
All AI-assisted activities and independent verification will
be documented in the docs directory.

## Project Status

Under active development.

## Documentation

- [Project Plan](docs/project-plan.md)
- [CodeZero Development Experience](docs/codezero-experience.md)
- [Testing Report](docs/testing-report.md)

## Author

Pavan Kumar Reddy K P
