# Maintenance Tickets

A web application to report maintenance problems, such as a broken ATM, and follow them until they are
solved. Each ticket moves through a state machine, and every change is saved in its history.

**Live application:** https://maintenance-tickets-lp.canadacentral.cloudapp.azure.com

![Board with tickets in the three statuses](docs/screenshot.png)

Built for the Fractal technical challenge DTP-L2-2026, Maintenance and Ticket Control.

## What it does

- Reports a problem with a title, the equipment or site, a description and the reporter's name.
- Moves a ticket from Pending to In progress to Resolved. Resolving needs a diagnosis.
- Reopens a resolved ticket with a reason.
- Rejects any other change, in the API and again in the database.
- Records who did what and when, including comments.
- Assigns tickets to operators, filters by status and creation date, and confirms each change with a
  notification on screen.

## Run it locally

You need [Docker](https://docs.docker.com/get-docker/) with Compose, and Git. Ports 5173, 8000 and 3307
must be free.

```bash
git clone https://github.com/leonardoplox2/maintenance-tickets.git
cd maintenance-tickets
cp .env.example .env
docker compose up -d --build --wait
```

Open http://localhost:5173. The tables, stored procedures and three sample operators are created
automatically. The interactive API documentation is at http://localhost:8000/docs.

Change `DB_PASSWORD` in `.env` before the first start if you want your own password. MySQL only reads it
when it creates the database.

To stop everything, run `docker compose down`. Tickets are kept in a Docker volume. Adding `-v` deletes
them.

### Run it without containers for the API and the frontend

This is the setup for changing the code, because both servers reload when a file changes. You also need
Python 3.12 and Node.js 24. If the containers above are running, stop them first with
`docker compose down`.

```bash
docker compose up -d --wait db

cd backend
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
python -m app.install_db
uvicorn app.main:app --reload
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

## Tests

The tests use a second MySQL database that lives in memory, so they never touch your tickets. They need
the `.venv` and `npm ci` steps above. Run one suite at a time, because both use that database.

```bash
docker compose --profile test up -d --wait db-test

cd backend
python -m pytest

cd ../frontend
npx playwright install chromium
npm run test:e2e
```

| Suite | Tests | Covers |
|-------|-------|--------|
| Backend, pytest | 93 | State machine, API, stored procedures, constraints, rollback and simultaneous requests, against a real MySQL |
| Frontend, Playwright | 30 | The whole workflow, errors, filters and keyboard use, on desktop and mobile sizes |

## How it works

```mermaid
flowchart LR
    U[User or operator] --> F["React + TypeScript"]
    F -->|JSON| R[FastAPI routers]
    subgraph API
        R --> S[Services]
        S --> D["Domain: state machine"]
        S --> P[Repositories]
    end
    P -->|stored procedures and queries| M[(MySQL)]
```

A status change is checked three times, each for a different reason:

1. **The interface** only offers the valid action, to help the operator.
2. **The domain layer** applies the rules and explains why a request is rejected.
3. **The stored procedure** locks the ticket and checks again. If two operators act at once, only one
   succeeds. It saves the ticket and its history event in one transaction, so neither exists without the
   other.

### API

| Method and path | Purpose |
|-----------------|---------|
| `POST /api/v1/tickets` | Create a ticket |
| `GET /api/v1/tickets?status=&date_from=&date_to=` | List tickets, all filters optional |
| `GET /api/v1/tickets/{id}` | Read a ticket |
| `GET /api/v1/tickets/{id}/history` | Read its history |
| `POST /api/v1/tickets/{id}/transitions` | Change its status |
| `POST /api/v1/tickets/{id}/comments` | Add a comment |
| `PATCH /api/v1/tickets/{id}/assignment` | Assign or unassign an operator |
| `GET /api/v1/operators` | List operators |
| `GET /health` | Check the API and its database |

Errors always have the same shape. Missing or invalid data returns 422, an unknown ticket 404 and a
transition that is not allowed 409:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "A ticket cannot go from PENDING to RESOLVED.",
    "details": { "from_status": "PENDING", "to_status": "RESOLVED" }
  }
}
```

## Why this stack

| Technology | Why | Instead of |
|------------|-----|------------|
| React, TypeScript and Vite | One screen with a few interactive parts. React state is enough, and types catch mistakes in the data from the API | Angular, which brings more structure than one screen needs |
| Python and FastAPI | Validates input from type declarations and generates the API documentation. The state machine stays in plain Python | .NET, which would also fit but needs more setup for a small API |
| MySQL | Transactions, foreign keys, check constraints and stored procedures, and it runs in a small container | SQL Server, which needs at least 2 GB of memory |
| Docker Compose | The same containers run on a laptop and on the server | Installing each program by hand |
| Azure virtual machine | Allowed by the challenge and has a student offer | Railway, which blocked the new account and asked for a paid plan |

## Documentation

| Topic | Where |
|-------|-------|
| Architecture and design decisions | [docs/architecture.md](docs/architecture.md) |
| Sequence analysis | [docs/sequence.md](docs/sequence.md) |
| Data structure and ERD | [docs/erd.md](docs/erd.md) |
| State machine | [docs/state-machine.md](docs/state-machine.md) |
| Interface mockup | [docs/mockup/README.md](docs/mockup/README.md) |
| Deployment on Azure | [docs/deployment.md](docs/deployment.md) |
| AI prompts | [PROMPTS.md](PROMPTS.md) |
| Stored procedures | [database/procedures](database/procedures) |

## Known limitations

- **No login.** The challenge does not ask for it. The operator is chosen from a list and the API trusts
  that name, so anyone with the link can use the application. A real system needs authentication before
  the history can serve as an audit trail.
- **Notifications are simulated.** Only the person who makes the change sees them.
- **No pagination.** The board loads every ticket that matches the filters.
- **One server without automatic backups.** If it stops, the whole application stops.
