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

For local development, copy `server/.env.example` to `server/.env` and fill in `MONGODB_URI`. Keep the local file and credentials out of version control. In production, set the variables through your deployment environment. Process-provided variables take precedence over values in `server/.env`.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `development` (default), `test`, or `production`. Set `production` for deployment. |
| `PORT` | Integer from `1` to `65535`. Defaults to `5000`. |
| `MONGODB_URI` | Required connection string beginning with `mongodb://` or `mongodb+srv://`. |
| `CORS_ORIGINS` | Comma-separated frontend HTTP or HTTPS origins, such as `http://localhost:5173`. Include any non-default port and omit trailing slashes, paths, wildcards, credentials, queries, and fragments. An empty list denies browser cross-origin requests. |

### Start the Backend

For development with file watching:

```sh
npm --prefix server run dev
```

For production, set `NODE_ENV=production` and supply the production configuration before running:

```sh
npm --prefix server start
```

The HTTP port opens after MongoDB connects. If startup fails, check the environment variables, Atlas network access, and whether the configured HTTP port is already in use.

### Health Endpoint

With the backend running on the default port, request `GET /api/health`:

```sh
curl -i http://localhost:5000/api/health
```

The endpoint returns `200` with `{"status":"ok"}` while MongoDB is connected, or `503` with `{"status":"unavailable"}` if MongoDB becomes unavailable after startup. Both responses include `Cache-Control: no-store`.

### Automated Tests

Run the offline backend tests from the repository root:

```sh
npm --prefix server test
```

If Windows PowerShell blocks `npm.ps1`, use the Windows command shim with the same npm arguments:

```powershell
npm.cmd --prefix server test
```

The tests use temporary local HTTP ports and simulated database connections. They run without Atlas credentials, a live database, or a local environment file.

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
