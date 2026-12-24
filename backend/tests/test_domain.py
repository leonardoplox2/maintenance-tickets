import pytest

from app.domain.errors import InvalidTransitionError, MissingCommentError
from app.domain.tickets import TRANSITIONS, TicketStatus, validate_transition

P, W, R = TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED


@pytest.mark.parametrize("current, target, comment", [(P, W, None), (W, R, "Diagnosis"), (R, W, "Reason")])
def test_allowed_transitions(current, target, comment):
    validate_transition(current, target, comment)


@pytest.mark.parametrize("current, target", [(P, P), (P, R), (W, P), (W, W), (R, P), (R, R)])
@pytest.mark.parametrize("comment", [None, "Diagnosis"])
def test_invalid_transitions(current, target, comment):
    with pytest.raises(InvalidTransitionError):
        validate_transition(current, target, comment)


@pytest.mark.parametrize("current, target, code", [(W, R, "DIAGNOSIS_REQUIRED"), (R, W, "REASON_REQUIRED")])
@pytest.mark.parametrize("comment", [None, "", " \n\t"])
def test_missing_comment(current, target, code, comment):
    with pytest.raises(MissingCommentError) as error:
        validate_transition(current, target, comment)
    assert error.value.code == code


def test_domain_and_database_define_the_same_transitions(db):
    with db.cursor() as cursor:
        cursor.execute("SELECT from_status, to_status, requires_comment FROM status_transitions")
        rows = cursor.fetchall()
        cursor.execute("SHOW COLUMNS FROM tickets LIKE 'status'")
        column_type = cursor.fetchone()["Type"]

    in_database = {(r["from_status"], r["to_status"]): bool(r["requires_comment"]) for r in rows}
    assert in_database == TRANSITIONS
    assert column_type == f"enum({','.join(repr(status.value) for status in TicketStatus)})"
