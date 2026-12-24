import logging
import threading
import time
from datetime import UTC, datetime

import pymysql
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app
from app.repositories.tickets import TicketRepository

NEW_TICKET = {
    "title": "ATM out of service",
    "asset_code": "ATM-0451",
    "description": "The screen does not respond.",
    "reported_by": "Carla Medina",
}


@pytest.fixture
def client(db):
    return TestClient(app)


def create(client, **changes):
    response = client.post("/api/v1/tickets", json=NEW_TICKET | changes)
    assert response.status_code == 201, response.text
    return response.json()


def move(client, ticket_id, to_status, comment=None, actor="Ana Torres"):
    body = {"to_status": to_status, "comment": comment, "actor": actor}
    return client.post(f"/api/v1/tickets/{ticket_id}/transitions", json=body)


def snapshot(client, ticket_id):
    url = f"/api/v1/tickets/{ticket_id}"
    return client.get(url).json(), client.get(f"{url}/history").json()


def assert_error(response, status, code):
    assert response.status_code == status, response.text
    assert set(response.json()) == {"error"}
    error = response.json()["error"]
    assert set(error) == {"code", "message", "details"}
    assert error["code"] == code
    return error


# Main flow


def test_ticket_goes_from_pending_to_resolved_with_history(client):
    ticket = create(client)
    assert ticket["status"] == "PENDING"

    assert move(client, ticket["id"], "IN_PROGRESS").json()["status"] == "IN_PROGRESS"
    resolved = move(client, ticket["id"], "RESOLVED", " Card reader replaced. ")
    assert resolved.status_code == 200
    assert resolved.json()["diagnosis"] == "Card reader replaced."
    assert resolved.json()["resolved_at"] is not None

    saved, history = snapshot(client, ticket["id"])
    assert saved == resolved.json()
    assert [(e["event_type"], e["from_status"], e["to_status"], e["comment"], e["actor"]) for e in history] == [
        ("CREATED", None, "PENDING", None, "Carla Medina"),
        ("STATUS_CHANGED", "PENDING", "IN_PROGRESS", None, "Ana Torres"),
        ("STATUS_CHANGED", "IN_PROGRESS", "RESOLVED", "Card reader replaced.", "Ana Torres"),
    ]


def test_reopened_ticket_needs_a_new_diagnosis(client):
    ticket_id = create(client)["id"]
    move(client, ticket_id, "IN_PROGRESS")
    move(client, ticket_id, "RESOLVED", "First diagnosis")

    assert_error(move(client, ticket_id, "IN_PROGRESS"), 422, "REASON_REQUIRED")
    assert move(client, ticket_id, "IN_PROGRESS", "It failed again").json()["diagnosis"] is None
    assert_error(move(client, ticket_id, "RESOLVED"), 422, "DIAGNOSIS_REQUIRED")
    assert "First diagnosis" in [e["comment"] for e in snapshot(client, ticket_id)[1]]


def test_dates_include_the_utc_offset(client):
    created = datetime.fromisoformat(create(client)["created_at"])
    assert created.tzinfo is not None
    assert abs((datetime.now(UTC) - created).total_seconds()) < 60


# Rejected transitions


@pytest.mark.parametrize("comment", [None, "A diagnosis does not make it valid"])
def test_pending_to_resolved_returns_409_and_changes_nothing(client, comment):
    ticket_id = create(client)["id"]
    before = snapshot(client, ticket_id)

    error = assert_error(move(client, ticket_id, "RESOLVED", comment), 409, "INVALID_TRANSITION")
    assert error["details"] == {"from_status": "PENDING", "to_status": "RESOLVED"}
    assert snapshot(client, ticket_id) == before


@pytest.mark.parametrize("comment", [None, "", " \n "])
def test_resolving_without_diagnosis_returns_422_and_changes_nothing(client, comment):
    ticket_id = create(client)["id"]
    move(client, ticket_id, "IN_PROGRESS")
    before = snapshot(client, ticket_id)

    assert_error(move(client, ticket_id, "RESOLVED", comment), 422, "DIAGNOSIS_REQUIRED")
    assert snapshot(client, ticket_id) == before


def test_simultaneous_requests_are_settled_by_the_database(client, db):
    ticket_id = create(client)["id"]
    move(client, ticket_id, "IN_PROGRESS")
    responses = []

    # While the row is locked, both requests pass the domain check and wait in the stored procedure.
    with db.cursor() as cursor:
        cursor.execute("START TRANSACTION")
        cursor.execute("SELECT id FROM tickets WHERE id = %s FOR UPDATE", (ticket_id,))
        threads = [
            threading.Thread(target=lambda: responses.append(move(client, ticket_id, "RESOLVED", "Fixed")))
            for _ in range(2)
        ]
        for thread in threads:
            thread.start()
        time.sleep(1)
        assert responses == []
        cursor.execute("COMMIT")
    for thread in threads:
        thread.join(timeout=20)

    success, rejected = sorted(responses, key=lambda r: r.status_code)
    assert success.status_code == 200
    assert_error(rejected, 409, "INVALID_TRANSITION")
    assert [e["to_status"] for e in snapshot(client, ticket_id)[1]].count("RESOLVED") == 1


# Input validation


@pytest.mark.parametrize(
    "changes, field",
    [
        ({"title": ""}, "title"),
        ({"title": "   "}, "title"),
        ({"title": "x" * 121}, "title"),
        ({"asset_code": None}, "asset_code"),
        ({"description": "x" * 2001}, "description"),
        ({"reported_by": 5}, "reported_by"),
        ({"status": "RESOLVED"}, "status"),
    ],
)
def test_invalid_ticket_names_the_field(client, changes, field):
    response = client.post("/api/v1/tickets", json=NEW_TICKET | changes)
    details = assert_error(response, 422, "VALIDATION_ERROR")["details"]
    assert [d["field"] for d in details] == [field]
    assert client.get("/api/v1/tickets").json() == []


@pytest.mark.parametrize("body", ["{not json", '{"title": "\\ud800"}', "[]", ""])
def test_malformed_body(client, body):
    headers = {"Content-Type": "application/json"}
    assert_error(client.post("/api/v1/tickets", content=body, headers=headers), 422, "VALIDATION_ERROR")


@pytest.mark.parametrize("ticket_id", ["abc", "0", "99999999999999999999999"])
def test_malformed_ticket_id(client, ticket_id):
    assert_error(client.get(f"/api/v1/tickets/{ticket_id}"), 422, "VALIDATION_ERROR")
    assert_error(move(client, ticket_id, "IN_PROGRESS"), 422, "VALIDATION_ERROR")


def test_unknown_status(client):
    assert_error(move(client, create(client)["id"], "CLOSED"), 422, "VALIDATION_ERROR")


def test_text_with_sql_is_stored_literally(client):
    title = "'); DROP TABLE tickets;-- 🔧"
    assert create(client, title=title)["title"] == title


# Missing resources


def test_unknown_ticket(client):
    url = "/api/v1/tickets/999999"
    responses = [
        client.get(url),
        client.get(f"{url}/history"),
        move(client, 999999, "IN_PROGRESS"),
        client.post(f"{url}/comments", json={"comment": "Hello", "actor": "Ana Torres"}),
        client.patch(f"{url}/assignment", json={"operator_id": 1, "actor": "Ana Torres"}),
    ]
    for response in responses:
        assert_error(response, 404, "TICKET_NOT_FOUND")


def test_unknown_route_and_method_use_the_same_format(client):
    assert_error(client.get("/nothing"), 404, "NOT_FOUND")
    assert_error(client.delete("/api/v1/tickets"), 405, "METHOD_NOT_ALLOWED")


# Comments, assignment and operators


def test_comment(client):
    ticket_id = create(client)["id"]
    body = {"comment": "Parts requested.", "actor": "Ana Torres"}
    response = client.post(f"/api/v1/tickets/{ticket_id}/comments", json=body)

    assert response.status_code == 201
    assert response.json()["event_type"] == "COMMENT"
    assert snapshot(client, ticket_id)[1][-1] == response.json()

    blank = client.post(f"/api/v1/tickets/{ticket_id}/comments", json=body | {"comment": " "})
    assert_error(blank, 422, "VALIDATION_ERROR")


def test_assignment(client):
    ticket_id = create(client)["id"]
    url = f"/api/v1/tickets/{ticket_id}/assignment"
    operator = client.get("/api/v1/operators").json()[0]

    assigned = client.patch(url, json={"operator_id": operator["id"], "actor": "Luis Vega"}).json()
    assert (assigned["assigned_operator_id"], assigned["assigned_operator_name"]) == (operator["id"], operator["name"])

    unknown = client.patch(url, json={"operator_id": 999, "actor": "Luis Vega"})
    assert_error(unknown, 422, "OPERATOR_NOT_FOUND")
    # Leaving the field out must not unassign the ticket by accident.
    assert_error(client.patch(url, json={"actor": "Luis Vega"}), 422, "VALIDATION_ERROR")

    unassigned = client.patch(url, json={"operator_id": None, "actor": "Luis Vega"}).json()
    assert unassigned["assigned_operator_id"] is None
    assert [e["comment"] for e in snapshot(client, ticket_id)[1][1:]] == [
        f"Assigned to {operator['name']}",
        "Unassigned",
    ]


# Filters


def test_list_is_newest_first_and_filters_by_status(client):
    first, second = create(client)["id"], create(client)["id"]
    move(client, first, "IN_PROGRESS")

    def ids(**params):
        return [t["id"] for t in client.get("/api/v1/tickets", params=params).json()]

    assert ids() == [second, first]
    assert ids(status="IN_PROGRESS") == [first]
    assert ids(status="RESOLVED") == []
    assert_error(client.get("/api/v1/tickets?status=OPEN"), 422, "VALIDATION_ERROR")


def test_date_filter_uses_whole_days_in_the_local_time_zone(client, db):
    # In Lima (UTC-5), December 24 goes from 05:00 UTC that day to 05:00 UTC the next day.
    instants = ["2026-12-24 04:59:59", "2026-12-24 05:00:00", "2026-12-25 04:59:59", "2026-12-25 05:00:00"]
    tickets = [create(client)["id"] for _ in instants]
    with db.cursor() as cursor:
        cursor.executemany("UPDATE tickets SET created_at = %s WHERE id = %s", list(zip(instants, tickets)))

    def ids(**params):
        return sorted(t["id"] for t in client.get("/api/v1/tickets", params=params).json())

    assert ids(date_from="2026-12-24", date_to="2026-12-24") == tickets[1:3]
    assert ids(date_from="2026-12-25") == tickets[3:]
    assert ids(date_to="2026-12-23") == tickets[:1]
    assert ids(status="RESOLVED", date_from="2026-12-24") == []


@pytest.mark.parametrize("query", ["date_from=yesterday", "date_to=9999-12-31", "date_from=2026-12-25&date_to=2026-12-24"])
def test_invalid_dates(client, query):
    assert_error(client.get(f"/api/v1/tickets?{query}"), 422, "VALIDATION_ERROR")


# Unexpected failures, CORS and health


def test_unexpected_error_hides_the_details_and_logs_them(client, monkeypatch, caplog):
    def fail(*_):
        raise pymysql.ProgrammingError(1064, "SELECT secret FROM hidden_table")

    monkeypatch.setattr(TicketRepository, "find_all", fail)
    with caplog.at_level(logging.ERROR):
        response = client.get("/api/v1/tickets", headers={"Origin": settings.frontend_origin})

    assert_error(response, 500, "INTERNAL_ERROR")
    assert "secret" not in response.text
    assert "hidden_table" in caplog.text
    # Without this header the browser would report a network error instead of our message.
    assert response.headers["access-control-allow-origin"] == settings.frontend_origin


def test_cors_only_allows_the_frontend(client):
    def allowed(origin):
        return client.get("/api/v1/operators", headers={"Origin": origin}).headers.get("access-control-allow-origin")

    assert allowed(settings.frontend_origin) == settings.frontend_origin
    assert allowed("https://evil.example") is None


def test_health(client, monkeypatch):
    assert client.get("/health").json() == {"status": "ok"}

    monkeypatch.setattr(settings, "db_port", 1)
    assert_error(client.get("/health"), 503, "DATABASE_UNAVAILABLE")
