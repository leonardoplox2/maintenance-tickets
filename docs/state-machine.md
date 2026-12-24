# State Machine

The rules that control a ticket's status. Covers requirements **R2.2** and **R2.3**.

```mermaid
stateDiagram-v2
    direction LR
    state "PENDING" as P
    state "IN_PROGRESS" as W
    state "RESOLVED" as R

    [*] --> P : Create ticket
    P --> W : Start work
    W --> R : Resolve [diagnosis]
    R --> W : Reopen [reason]
```

Square brackets show what the operator must provide. There is no final state, because a resolved
ticket can be reopened.

## All possible requests

| Current status | To `PENDING` | To `IN_PROGRESS` | To `RESOLVED` |
|----------------|--------------|------------------|---------------|
| `PENDING` | 409 | Allowed | 409 |
| `IN_PROGRESS` | 409 | 409 | Allowed with a diagnosis, otherwise 422 |
| `RESOLVED` | 409 | Allowed with a reason, otherwise 422 | 409 |

A diagnosis or reason that contains only spaces counts as missing.

## Effect of each transition

| Transition | Changes in the ticket | History event |
|------------|-----------------------|---------------|
| Create | Status is `PENDING` | `CREATED` |
| Start work | Status | `STATUS_CHANGED` with an optional note |
| Resolve | Status, sets `diagnosis` and `resolved_at` | `STATUS_CHANGED` with the diagnosis |
| Reopen | Status, clears `diagnosis` and `resolved_at` | `STATUS_CHANGED` with the reason |

Comments and assignments do not change the status and are allowed in any status.

## Design decisions

- **`PENDING` → `RESOLVED` is always rejected.** The challenge gives this transition without a
  diagnosis as its example of an invalid one. We also reject it with a diagnosis: a ticket must be
  worked on before it is resolved, so the history always shows who started the work and when.
- **Reopening goes to `IN_PROGRESS`, not `PENDING`.** The ticket is already known and needs more work.
  This transition is our addition to the challenge.
- **A repeated request is an error.** `RESOLVED` → `RESOLVED` returns 409 instead of silently
  succeeding. When two operators act at once, the second one learns that the ticket already changed.

See [Sequence analysis](sequence.md) for where these rules are checked.
