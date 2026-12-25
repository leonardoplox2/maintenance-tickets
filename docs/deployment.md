# Deployment on Railway

Three services in one project: `MySQL`, `api` and `frontend`. The service names matter, because the
variables below refer to them. The settings live in the Railway dashboard: its `railway.json` files are
deprecated and stop working on 2027-01-01.

## 1. MySQL

Add the MySQL database from the Railway menu. The project targets MySQL 8, so check the image in
**Settings > Source** and set it to `mysql:8.4` **before the first deploy**. Do not turn on public access:
only the API needs the database, and it uses the private network.

## 2. API

| Setting | Value |
|---------|-------|
| Source | This repository, branch `main` |
| Root directory | `/` (the image also needs `database/`) |
| Watch paths | `/backend/**` and `/database/**` |
| Pre-deploy command | `python -m app.install_db` |
| Healthcheck path | `/health` |

| Variable | Value |
|----------|-------|
| `RAILWAY_DOCKERFILE_PATH` | `/backend/Dockerfile` |
| `DB_HOST` | `${{MySQL.MYSQLHOST}}` |
| `DB_PORT` | `${{MySQL.MYSQLPORT}}` |
| `DB_NAME` | `${{MySQL.MYSQLDATABASE}}` |
| `DB_USER` | `${{MySQL.MYSQLUSER}}` |
| `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |
| `FRONTEND_ORIGIN` | `https://${{frontend.RAILWAY_PUBLIC_DOMAIN}}` |
| `APP_TIMEZONE` | `America/Lima` |

No password is copied by hand. Railway fills in the references.

## 3. Frontend

| Setting | Value |
|---------|-------|
| Source | This repository, branch `main` |
| Root directory | `/frontend` |
| Watch paths | `/frontend/**` |
| Healthcheck path | `/` |

| Variable | Value |
|----------|-------|
| `VITE_API_URL` | `https://${{api.RAILWAY_PUBLIC_DOMAIN}}` |

Generate a public domain for `api` and for `frontend` in **Settings > Networking**. Both must exist before
the final build: Vite writes the API address into the JavaScript, and the API only accepts requests from
the frontend's domain. If a domain changes, redeploy both services.

## Known limits

- The API connects with the user that Railway creates, which is the administrator of that database.
  A production system would use a user limited to this schema.
- On the free plan, services sleep when idle, so the first request after a pause is slow.
