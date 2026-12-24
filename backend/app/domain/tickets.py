"""State machine of a ticket. Plain Python: no HTTP and no SQL."""

from enum import StrEnum

from app.domain.errors import InvalidTransitionError, MissingCommentError


class TicketStatus(StrEnum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"


class EventType(StrEnum):
    CREATED = "CREATED"
    STATUS_CHANGED = "STATUS_CHANGED"
    COMMENT = "COMMENT"
    ASSIGNED = "ASSIGNED"


# (from, to): whether a comment is required. The status_transitions table holds the same rules, and a
# test compares both.
TRANSITIONS = {
    (TicketStatus.PENDING, TicketStatus.IN_PROGRESS): False,
    (TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED): True,
    (TicketStatus.RESOLVED, TicketStatus.IN_PROGRESS): True,
}


def missing_comment(target: TicketStatus) -> MissingCommentError:
    if target == TicketStatus.RESOLVED:
        return MissingCommentError("DIAGNOSIS_REQUIRED", "A diagnosis is required to resolve a ticket.")
    return MissingCommentError("REASON_REQUIRED", "A reason is required to reopen a ticket.")


def validate_transition(current: TicketStatus, target: TicketStatus, comment: str | None) -> None:
    if (current, target) not in TRANSITIONS:
        raise InvalidTransitionError(
            f"A ticket cannot go from {current} to {target}.", {"from_status": current, "to_status": target}
        )
    if TRANSITIONS[current, target] and not (comment and comment.strip()):
        raise missing_comment(target)
