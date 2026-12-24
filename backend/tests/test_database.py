"""Checks the rules that MySQL enforces on its own, without going through the API."""

import threading
import time

import pymysql
import pytest

from app.core.database import connect
from app.install_db import install

STATUSES = ("PENDING", "IN_PROGRESS", "RESOLVED")
ALLOWED = {("PENDING", "IN_PROGRESS"), ("IN_PROGRESS", "RESOLVED"), ("RESOLVED", "IN_PROGRESS")}
INVALID = [(a, b) for a in STATUSES for b in STATUSES if (a, b) not in ALLOWED]

NOT_NULL, FK_PARENT, FK_CHILD, NO_TABLE, SIGNAL, CHECK = 1048, 1451, 1452, 1146, 1644, 3819


def query(db, sql, *args):
    with db.cursor() as cursor:
        cursor.execute(sql, args)
        return cursor.fetchall()


def call(db, procedure, *args):
    return query(db, f"CALL {procedure}({', '.join(['%s'] * len(args))})", *args)


def transition(db, ticket_id, to_status, comment=None, actor="Ana Torres"):
    call(db, "sp_transition_ticket_status", ticket_id, to_status, comment, actor)


def create_ticket(db, status="PENDING"):
    ticket_id = call(
        db, "sp_create_ticket", "UPS alarm", "SEDE-ARE", "It beeps every 30 seconds.", "Jorge Salas"
    )[0]["id"]
    if status != "PENDING":
        transition(db, ticket_id, "IN_PROGRESS")
    if status == "RESOLVED":
        transition(db, ticket_id, "RESOLVED", "Replaced two batteries.")
    return ticket_id


def ticket(db, ticket_id):
    return query(db, "SELECT * FROM tickets WHERE id = %s", ticket_id)[0]


def history(db, ticket_id):
    return query(db, "SELECT * FROM ticket_history WHERE ticket_id = %s ORDER BY id", ticket_id)


def assert_fails(code, message, action, *args):
    with pytest.raises(pymysql.MySQLError) as error:
        action(*args)
    assert error.value.args[0] == code
    assert message in error.value.args[1]


# Referential integrity and check constraints


def test_history_without_a_ticket_is_rejected(db):
    insert = """INSERT INTO ticket_history (ticket_id, event_type, comment, actor, created_at)
                VALUES (999999, 'COMMENT', 'Orphan', 'Ana Torres', UTC_TIMESTAMP(6))"""
    assert_fails(FK_CHILD, "fk_ticket_history_ticket", query, db, insert)


def test_ticket_with_history_cannot_be_deleted(db):
    ticket_id = create_ticket(db)
    assert_fails(
        FK_PARENT, "fk_ticket_history_ticket", query, db, "DELETE FROM tickets WHERE id = %s", ticket_id
    )


def test_resolved_ticket_without_diagnosis_is_rejected_even_without_the_procedure(db):
    ticket_id = create_ticket(db)
    update = "UPDATE tickets SET status = 'RESOLVED', resolved_at = UTC_TIMESTAMP(6) WHERE id = %s"
    assert_fails(CHECK, "ck_tickets_diagnosis", query, db, update, ticket_id)


@pytest.mark.parametrize(
    "event, from_status, to_status, comment",
    [
        ("CREATED", None, None, None),
        ("STATUS_CHANGED", "PENDING", None, None),
        ("COMMENT", None, None, None),
        ("COMMENT", None, None, "  "),
        ("ASSIGNED", "PENDING", "IN_PROGRESS", "Assigned"),
    ],
)
def test_history_that_does_not_match_its_event_is_rejected(db, event, from_status, to_status, comment):
    ticket_id = create_ticket(db)
    insert = """INSERT INTO ticket_history
                (ticket_id, event_type, from_status, to_status, comment, actor, created_at)
                VALUES (%s, %s, %s, %s, %s, 'Ana Torres', UTC_TIMESTAMP(6))"""
    assert_fails(
        CHECK, "ck_ticket_history_event", query, db, insert, ticket_id, event, from_status, to_status, comment
    )


# sp_create_ticket


def test_create_saves_the_ticket_and_its_first_event(db):
    ticket_id = create_ticket(db)

    saved, events = ticket(db, ticket_id), history(db, ticket_id)
    assert (saved["status"], saved["reported_by"], saved["diagnosis"]) == ("PENDING", "Jorge Salas", None)
    assert [(e["event_type"], e["from_status"], e["to_status"], e["actor"]) for e in events] == [
        ("CREATED", None, "PENDING", "Jorge Salas")
    ]
    assert saved["created_at"] == saved["updated_at"] == events[0]["created_at"]


def test_dates_are_utc_whatever_the_session_time_zone(db):
    query(db, "SET time_zone = '-05:00'")
    ticket_id = create_ticket(db)
    sql = "SELECT ABS(TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP())) AS seconds FROM tickets WHERE id = %s"
    assert query(db, sql, ticket_id)[0]["seconds"] < 60


def test_text_is_stored_literally(db):
    title = "Robert'); DROP TABLE tickets;-- ñ 日本 🔧"
    ticket_id = call(db, "sp_create_ticket", title, "ATM-1", "Text", "Zoë")[0]["id"]
    assert ticket(db, ticket_id)["title"] == title


def test_create_saves_nothing_if_the_history_fails(db):
    query(db, "RENAME TABLE ticket_history TO ticket_history_hidden")
    try:
        assert_fails(NO_TABLE, "ticket_history", create_ticket, db)
    finally:
        query(db, "RENAME TABLE ticket_history_hidden TO ticket_history")
    assert query(db, "SELECT COUNT(*) AS n FROM tickets")[0]["n"] == 0


# sp_transition_ticket_status


def test_ticket_goes_through_the_whole_workflow_and_can_be_reopened(db):
    ticket_id = create_ticket(db)
    transition(db, ticket_id, "IN_PROGRESS")
    transition(db, ticket_id, "RESOLVED", "  Replaced two batteries.  ")

    resolved = ticket(db, ticket_id)
    assert (resolved["status"], resolved["diagnosis"]) == ("RESOLVED", "Replaced two batteries.")
    assert resolved["resolved_at"] is not None

    transition(db, ticket_id, "IN_PROGRESS", "The alarm is back.")
    reopened = ticket(db, ticket_id)
    assert (reopened["status"], reopened["diagnosis"], reopened["resolved_at"]) == ("IN_PROGRESS", None, None)

    assert [(e["event_type"], e["from_status"], e["to_status"], e["comment"]) for e in history(db, ticket_id)] == [
        ("CREATED", None, "PENDING", None),
        ("STATUS_CHANGED", "PENDING", "IN_PROGRESS", None),
        ("STATUS_CHANGED", "IN_PROGRESS", "RESOLVED", "Replaced two batteries."),
        ("STATUS_CHANGED", "RESOLVED", "IN_PROGRESS", "The alarm is back."),
    ]


@pytest.mark.parametrize("from_status, to_status", INVALID)
def test_invalid_transition_changes_nothing(db, from_status, to_status):
    ticket_id = create_ticket(db, from_status)
    before = ticket(db, ticket_id), history(db, ticket_id)

    assert_fails(SIGNAL, "INVALID_TRANSITION", transition, db, ticket_id, to_status, "With a comment")
    assert (ticket(db, ticket_id), history(db, ticket_id)) == before


@pytest.mark.parametrize(
    "from_status, to_status, error",
    [("IN_PROGRESS", "RESOLVED", "DIAGNOSIS_REQUIRED"), ("RESOLVED", "IN_PROGRESS", "REASON_REQUIRED")],
)
@pytest.mark.parametrize("comment", [None, "", "   "])
def test_missing_comment_changes_nothing(db, from_status, to_status, error, comment):
    ticket_id = create_ticket(db, from_status)
    before = ticket(db, ticket_id), history(db, ticket_id)

    assert_fails(SIGNAL, error, transition, db, ticket_id, to_status, comment)
    assert (ticket(db, ticket_id), history(db, ticket_id)) == before


def test_status_does_not_change_if_the_history_fails(db):
    ticket_id = create_ticket(db)
    before = ticket(db, ticket_id)

    # The ticket is updated first, then the history rejects the missing actor.
    assert_fails(NOT_NULL, "actor", transition, db, ticket_id, "IN_PROGRESS", None, None)
    assert ticket(db, ticket_id) == before
    assert len(history(db, ticket_id)) == 1


def test_only_one_of_two_simultaneous_transitions_succeeds(db):
    ticket_id = create_ticket(db, "IN_PROGRESS")
    results = []

    def resolve(actor):
        with connect() as connection:
            try:
                transition(connection, ticket_id, "RESOLVED", f"Diagnosis by {actor}", actor)
                results.append("OK")
            except pymysql.MySQLError as error:
                results.append(error.args[1])

    # Hold the row so both calls are waiting for it at the same time, then let them compete.
    query(db, "START TRANSACTION")
    query(db, "SELECT id FROM tickets WHERE id = %s FOR UPDATE", ticket_id)
    threads = [threading.Thread(target=resolve, args=(name,)) for name in ("Ana Torres", "Luis Vega")]
    for thread in threads:
        thread.start()
    time.sleep(1)
    assert results == []
    query(db, "COMMIT")
    for thread in threads:
        thread.join(timeout=20)

    assert sorted(results) == ["INVALID_TRANSITION", "OK"]
    assert [e["to_status"] for e in history(db, ticket_id)].count("RESOLVED") == 1


# sp_add_ticket_comment and sp_assign_ticket


def test_comment_is_added_to_the_history(db):
    ticket_id = create_ticket(db)
    before = ticket(db, ticket_id)
    call(db, "sp_add_ticket_comment", ticket_id, "Batteries requested.", "Ana Torres")

    event = history(db, ticket_id)[-1]
    assert (event["event_type"], event["comment"], event["actor"]) == (
        "COMMENT",
        "Batteries requested.",
        "Ana Torres",
    )
    assert ticket(db, ticket_id) == before


def test_assignment_is_recorded_only_when_it_changes(db):
    ticket_id = create_ticket(db)
    for operator_id in (1, 1, 2, None):
        call(db, "sp_assign_ticket", ticket_id, operator_id, "Marta Rojas")

    assert ticket(db, ticket_id)["assigned_operator_id"] is None
    assert [e["comment"] for e in history(db, ticket_id) if e["event_type"] == "ASSIGNED"] == [
        "Assigned to Ana Torres",
        "Assigned to Luis Vega",
        "Unassigned",
    ]


def test_unknown_operator_changes_nothing(db):
    ticket_id = create_ticket(db)
    assert_fails(SIGNAL, "OPERATOR_NOT_FOUND", call, db, "sp_assign_ticket", ticket_id, 999, "Ana Torres")
    assert ticket(db, ticket_id)["assigned_operator_id"] is None
    assert len(history(db, ticket_id)) == 1


@pytest.mark.parametrize(
    "procedure, args",
    [
        ("sp_transition_ticket_status", ("IN_PROGRESS", None, "Ana Torres")),
        ("sp_add_ticket_comment", ("Hello", "Ana Torres")),
        ("sp_assign_ticket", (1, "Ana Torres")),
    ],
)
def test_unknown_ticket(db, procedure, args):
    assert_fails(SIGNAL, "TICKET_NOT_FOUND", call, db, procedure, 999999, *args)


# Installer


def test_installing_again_keeps_the_data(db):
    ticket_id = create_ticket(db, "RESOLVED")
    before = ticket(db, ticket_id), history(db, ticket_id)
    install(db)

    assert (ticket(db, ticket_id), history(db, ticket_id)) == before
    assert query(db, "SELECT COUNT(*) AS n FROM operators")[0]["n"] == 3
    assert query(db, "SELECT COUNT(*) AS n FROM status_transitions")[0]["n"] == 3
