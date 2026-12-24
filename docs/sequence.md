# Sequence Analysis

How a maintenance ticket is created and moved through its workflow, from the user's click to MySQL
and back. Covers requirement **R2.8**.

## Participants

| Participant | Responsibility |
|-------------|----------------|
| User / Operator | The user reports an incident. The operator manages its status. |
| Frontend | React SPA. Collects input, offers only the valid actions, shows results and errors. |
| API | FastAPI. Router (HTTP and input validation) → Service (use case) → Domain (state machine) → Repository (calls MySQL). |
| Database | MySQL 8. Stored procedures write the ticket and its history in one transaction. |

## Workflow rules

| From | To | Condition |
|------|----|-----------|
| `PENDING` | `IN_PROGRESS` | Allowed, comment optional |
| `IN_PROGRESS` | `RESOLVED` | Diagnosis required |
| `RESOLVED` | `IN_PROGRESS` | Reopening, reason required |

Every other transition is rejected, including `PENDING` → `RESOLVED` with a diagnosis. Reopening is
our addition; the challenge does not require it.

The transition request has a single `comment` field. It holds the diagnosis when resolving, the
reason when reopening, and an optional note when starting work.

## 1. Create a ticket

The ticket and its `CREATED` event are saved together or not at all.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant FE as Frontend (React)
    participant API as API (FastAPI)
    participant DB as Database (MySQL)

    User->>FE: Fill in the form and click "Create ticket"
    FE->>API: POST /api/v1/tickets<br/>{ title, asset_code, description, reported_by }
    API->>API: Router validates the input

    alt Invalid input
        API-->>FE: 422 VALIDATION_ERROR
        FE-->>User: Show the error next to each field
    else Valid input
        API->>DB: CALL sp_create_ticket(...)
        activate DB
        Note over DB: START TRANSACTION
        DB->>DB: INSERT tickets (status = PENDING)
        DB->>DB: INSERT ticket_history (CREATED, NULL to PENDING)
        Note over DB: COMMIT (any error causes ROLLBACK)
        DB-->>API: New ticket id
        deactivate DB
        API->>DB: SELECT the new ticket
        DB-->>API: Ticket row
        API-->>FE: 201 Created with the ticket
        FE-->>User: Show the card in the Pending column
    end
```

## 2. Valid transition with history

Example: an operator resolves a ticket that is `IN_PROGRESS`. The other two valid transitions follow
the same path.

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant FE as Frontend (React)
    participant API as API (FastAPI)
    participant DB as Database (MySQL)

    Operator->>FE: Click "Resolve" and enter the diagnosis
    FE->>API: POST /api/v1/tickets/{id}/transitions<br/>{ to_status: RESOLVED, comment, actor }
    API->>API: Router validates the input
    API->>DB: SELECT the ticket
    DB-->>API: Ticket (status = IN_PROGRESS)
    API->>API: Domain checks the transition and the diagnosis

    API->>DB: CALL sp_transition_ticket_status(...)
    activate DB
    Note over DB: START TRANSACTION
    DB->>DB: SELECT the ticket FOR UPDATE (locks the row)
    DB->>DB: Check the locked status against status_transitions
    DB->>DB: UPDATE tickets (status, diagnosis, resolved_at)
    DB->>DB: INSERT ticket_history<br/>(STATUS_CHANGED, IN_PROGRESS to RESOLVED, diagnosis)
    Note over DB: COMMIT (any error causes ROLLBACK)
    DB-->>API: Success
    deactivate DB

    API->>DB: SELECT the updated ticket
    DB-->>API: Ticket (status = RESOLVED)
    API-->>FE: 200 OK with the updated ticket
    FE->>API: GET /api/v1/tickets/{id}/history
    API->>DB: SELECT the ticket history
    DB-->>API: History rows
    API-->>FE: 200 OK with the history
    FE-->>Operator: Move the card, update the timeline, show a toast
```

## 3. Invalid transition rejected

The frontend does not offer invalid actions, but the API cannot rely on that: a request may come from
an outdated tab or from another HTTP client. There are two lines of defense, and neither changes any
data when it rejects a request.

```mermaid
sequenceDiagram
    autonumber
    actor Operator
    participant FE as Frontend (React)
    participant API as API (FastAPI)
    participant DB as Database (MySQL)

    Operator->>FE: Request a status change
    FE->>API: POST /api/v1/tickets/{id}/transitions<br/>{ to_status: RESOLVED, comment, actor }
    API->>DB: SELECT the ticket
    DB-->>API: Ticket with its current status

    alt Rejected by the domain (ticket is PENDING)
        API->>API: Domain: PENDING to RESOLVED is not allowed
        Note over API,DB: No stored procedure is called
    else Rejected by the database (another operator was faster)
        API->>API: Domain: IN_PROGRESS to RESOLVED is allowed
        Note over API,DB: Another operator resolves the ticket at this moment
        API->>DB: CALL sp_transition_ticket_status(...)
        activate DB
        Note over DB: START TRANSACTION
        DB->>DB: SELECT the ticket FOR UPDATE (now RESOLVED)
        DB->>DB: RESOLVED to RESOLVED is not in status_transitions
        Note over DB: ROLLBACK
        DB-->>API: SIGNAL INVALID_TRANSITION
        deactivate DB
    end

    API-->>FE: 409 INVALID_TRANSITION
    Note over DB: The rejected request changed nothing
    FE-->>Operator: Show the error and reload the ticket
```

## Error responses

All errors use the same body: `{ "error": { "code", "message", "details" } }`.

| Situation | HTTP | Code |
|-----------|------|------|
| Ticket does not exist | 404 | `TICKET_NOT_FOUND` |
| Transition not allowed from the current status | 409 | `INVALID_TRANSITION` |
| Resolving without a diagnosis | 422 | `DIAGNOSIS_REQUIRED` |
| Reopening without a reason | 422 | `REASON_REQUIRED` |
| Missing or malformed input | 422 | `VALIDATION_ERROR` |
| Assigning an operator that does not exist | 422 | `OPERATOR_NOT_FOUND` |
| Unexpected failure | 500 | `INTERNAL_ERROR` (details are only logged on the server) |
| Health check without a database | 503 | `DATABASE_UNAVAILABLE` |

The transition is checked before the comment, so `PENDING` → `RESOLVED` always returns 409, with or
without a diagnosis.

## Design decisions

- **Rules are checked twice.** The domain gives fast, clear answers and is easy to unit test. The
  stored procedure repeats the check on a locked row, because the status can change between the API's
  read and its write. An automated test will confirm that both definitions match.
- **The stored procedure owns the transaction.** The status update and its history record are
  committed together, so a ticket can never change status without leaving a trace.
- **409 and 422 mean different things.** 409: the request conflicts with the current status of the
  ticket. 422: the request itself is incomplete.
