# Data Structure

Data model for maintenance tickets and their history. Covers requirement **R2.9** and defines the
integrity rules for **R2.4** and **R2.6**.

## Entity relationship diagram

```mermaid
erDiagram
    operators |o--o{ tickets : "is assigned to"
    tickets ||--|{ ticket_history : "has"

    operators {
        bigint id PK
        varchar(100) name
        varchar(255) email UK
    }

    tickets {
        bigint id PK
        varchar(120) title
        varchar(30) asset_code
        varchar(2000) description
        enum status "PENDING, IN_PROGRESS, RESOLVED"
        varchar(2000) diagnosis "nullable"
        varchar(100) reported_by
        bigint assigned_operator_id FK "nullable"
        datetime(6) created_at
        datetime(6) updated_at
        datetime(6) resolved_at "nullable"
    }

    ticket_history {
        bigint id PK
        bigint ticket_id FK "not null"
        enum event_type "CREATED, STATUS_CHANGED, COMMENT, ASSIGNED"
        enum from_status "nullable"
        enum to_status "nullable"
        varchar(2000) comment "nullable"
        varchar(100) actor
        datetime(6) created_at
    }

    status_transitions {
        enum from_status PK
        enum to_status PK
        boolean requires_comment
    }
```

`status_transitions` has no line because it is a rule table: the stored procedure reads it, but no
other table references it.

## Relationships

| Relationship | Cardinality | Enforced by |
|--------------|-------------|-------------|
| Ticket → History | 1 to N | `ticket_history.ticket_id` is a `NOT NULL` foreign key with `ON DELETE RESTRICT` |
| Operator → Ticket | 0..1 to N | `tickets.assigned_operator_id` is a nullable foreign key with `ON DELETE RESTRICT` |

The foreign key guarantees that every history record belongs to an existing ticket. It cannot
guarantee that every ticket has history; `sp_create_ticket` does that by inserting the ticket and its
`CREATED` event in the same transaction.

## Tables

All tables use InnoDB and `utf8mb4`. All dates are stored in UTC. Every `id` is
`BIGINT UNSIGNED AUTO_INCREMENT`.

### tickets

The current state of each incident.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | BIGINT UNSIGNED | No | Primary key |
| `title` | VARCHAR(120) | No | Short summary |
| `asset_code` | VARCHAR(30) | No | Affected equipment or site, for example `ATM-0451` |
| `description` | VARCHAR(2000) | No | What the user observed |
| `status` | ENUM | No | Defaults to `PENDING` |
| `diagnosis` | VARCHAR(2000) | Yes | Present only while the ticket is `RESOLVED` |
| `reported_by` | VARCHAR(100) | No | Name of the person who reported it |
| `assigned_operator_id` | BIGINT UNSIGNED | Yes | Foreign key to `operators.id` |
| `created_at` | DATETIME(6) | No | |
| `updated_at` | DATETIME(6) | No | Last status or assignment change |
| `resolved_at` | DATETIME(6) | Yes | Present only while the ticket is `RESOLVED` |

### ticket_history

Everything that happened to a ticket. The application only inserts rows here; it never updates or
deletes them.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | BIGINT UNSIGNED | No | Primary key, also gives the timeline order |
| `ticket_id` | BIGINT UNSIGNED | No | Foreign key to `tickets.id` |
| `event_type` | ENUM | No | See the table below |
| `from_status` | ENUM | Yes | Status before the event |
| `to_status` | ENUM | Yes | Status after the event |
| `comment` | VARCHAR(2000) | Yes | Diagnosis, reason, comment, or assignment text |
| `actor` | VARCHAR(100) | No | Name of the person who acted |
| `created_at` | DATETIME(6) | No | |

| Event | `from_status` | `to_status` | `comment` |
|-------|---------------|-------------|-----------|
| `CREATED` | NULL | `PENDING` | NULL |
| `STATUS_CHANGED` | Previous status | New status | Diagnosis, reopening reason, or optional note |
| `COMMENT` | NULL | NULL | Comment text, required |
| `ASSIGNED` | NULL | NULL | Text naming the new operator or saying the ticket was unassigned, required |

### operators

Fictional seed data, used for ticket assignment.

| Column | Type | Null | Notes |
|--------|------|------|-------|
| `id` | BIGINT UNSIGNED | No | Primary key |
| `name` | VARCHAR(100) | No | |
| `email` | VARCHAR(255) | No | Unique |

### status_transitions

The allowed transitions. The primary key is (`from_status`, `to_status`).

| `from_status` | `to_status` | `requires_comment` |
|---------------|-------------|--------------------|
| `PENDING` | `IN_PROGRESS` | FALSE |
| `IN_PROGRESS` | `RESOLVED` | TRUE |
| `RESOLVED` | `IN_PROGRESS` | TRUE |

## Check constraints

These rules hold even if someone writes to the tables without using the stored procedures.

- **tickets**: `diagnosis` and `resolved_at` have a value if, and only if, the status is `RESOLVED`.
  The diagnosis cannot be blank.
- **ticket_history**: `from_status`, `to_status` and `comment` must match the event type, as shown in
  the event table above.

## Indexes

| Index | Purpose |
|-------|---------|
| `tickets (status, created_at)` | Filter by status, alone or with a date range |
| `tickets (created_at)` | Filter by date range only |
| `tickets (assigned_operator_id)` | Required by the foreign key |
| `ticket_history (ticket_id, id)` | Read one ticket's timeline in order; also supports the foreign key |

## Design decisions

- **Current state and history are separate.** The board reads one row per ticket, without rebuilding
  its status from past events. The history explains how the ticket got there.
- **The diagnosis is stored in two places on purpose.** `tickets.diagnosis` is the current one.
  Reopening a ticket clears it, so resolving again requires a new diagnosis. Earlier ones remain in
  `ticket_history.comment`.
- **`ON DELETE RESTRICT` instead of `CASCADE`.** Deleting a ticket must not silently erase its audit
  trail.
- **One history table for all events.** Status changes, comments and assignments form a single
  timeline, so one query returns it in order. The cost is some nullable columns, which the check
  constraints keep consistent.
- **Allowed transitions are data.** The stored procedure looks up a row instead of repeating the
  rules in `IF` statements, and a test can compare the table with the Python definition.
- **`ENUM` for statuses.** The set is small and stable, and MySQL in strict mode rejects unknown
  values. The cost is that adding a status requires a schema change.
- **`DATETIME(6)` instead of `TIMESTAMP`.** `TIMESTAMP` converts values using the session time zone
  and ends in 2038. We write UTC explicitly.
- **`actor` and `reported_by` are plain names.** The challenge does not include login, so there are no
  user accounts to reference. These names are not verified; with authentication they would become
  foreign keys.
