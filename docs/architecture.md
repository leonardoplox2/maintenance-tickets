# Architecture

A layered monolith with a decoupled frontend. Covers requirement **R2.7**.

## Solution diagram

```mermaid
flowchart TB
    Browser["Browser<br/>User / Operator"]

    subgraph FE["Frontend service"]
        SPA["React + TypeScript SPA<br/>built with Vite, served as static files"]
    end

    subgraph BE["API service (FastAPI)"]
        Routers["Routers<br/>HTTP and input validation"]
        Services["Services<br/>use cases"]
        Domain["Domain<br/>state machine, pure Python"]
        Repositories["Repositories<br/>only layer that talks to MySQL"]
        Routers --> Services
        Services --> Domain
        Services --> Repositories
    end

    subgraph DB["Database service (MySQL 8)"]
        SP["Stored procedures<br/>atomic writes"]
        Tables[("Tables")]
        SP --> Tables
    end

    Browser -->|"loads the app"| SPA
    Browser -->|"HTTPS / JSON"| Routers
    Repositories -->|"CALL (writes)"| SP
    Repositories -->|"SELECT (reads)"| Tables
```

The React app runs in the browser, so the browser is what calls the API. That is why the API needs
CORS, limited to the frontend's domain. In production both share one address, and CORS still blocks any
other website.

## Layers

| Layer | Folder | Does | Does not |
|-------|--------|------|----------|
| Routers | `backend/app/routers` | Map URLs to use cases, validate input with Pydantic, set status codes | Contain business rules or SQL |
| Services | `backend/app/services` | Run each use case: read, apply the domain rules, write | Know about HTTP or SQL |
| Domain | `backend/app/domain` | Define statuses, transitions and domain errors | Import FastAPI or a MySQL driver |
| Repositories | `backend/app/repositories` | Call stored procedures, run parameterized queries, translate database errors | Decide business rules |
| Schemas | `backend/app/schemas` | Define request and response shapes | Contain logic |
| Core | `backend/app/core` | Settings from environment variables, database connection, error handlers, logging | Contain business rules |

An error handler in `core` turns domain errors into HTTP responses with one shared format. Unexpected
errors are logged on the server, and the client receives a generic message.

## Environments

The same three services run in both environments. Only the environment variables change.

| Service | Local (Docker Compose) | Production (Azure virtual machine) |
|---------|------------------------|----------------------|
| Frontend | Container | Container with the public URL and HTTPS |
| API | Container | Container reached through the frontend's web server |
| MySQL 8 | Container with a volume | Container with a volume, not reachable from the internet |

The deployment steps are in [deployment.md](deployment.md).

### Installing the database

`DELIMITER` is a command of the `mysql` client, not SQL, so scripts that use it only work in that
client. We avoid it: each stored procedure lives in its own file, and a small Python script sends each
file to the server as one statement. The same script runs locally and on the server, and it is safe to
run more than once.

```bash
cd backend
python -m app.install_db
```

It creates missing tables, replaces the stored procedures and adds missing seed rows. It never deletes
tickets, and it does not alter tables that already exist.

## Design decisions

- **Monolith instead of microservices.** There is one business area and one database. Splitting it
  would add network failures and distributed transactions without solving a problem we have.
- **Business rules outside the routers.** The state machine can be tested without a server or a
  database.
- **Stored procedures for writes, plain queries for reads.** Writes touch two tables and must be
  atomic. Reads have no such need, and filters are simpler to build as parameterized queries.
- **No ORM.** Writes go through stored procedures and there are only a few reads, so an ORM would add
  a layer with little to do.
- **Date filters use local days.** Dates are stored in UTC, but a ticket created at 8 p.m. in Lima is
  already on the next day in UTC. The service converts each day using `APP_TIMEZONE`, so filters match
  the day people see.
- **No global state library in the frontend.** There is one main screen, and React state is enough.

## Known limitation

The challenge does not ask for login. The operator is chosen from a list and the API trusts that name.
A real deployment would need authentication before anyone could rely on the history as an audit trail.

## Related documents

- [State machine](state-machine.md)
- [Sequence analysis](sequence.md)
- [Data structure](erd.md)
- [Interface mockup](mockup/README.md)
