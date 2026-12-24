"""The only layer that talks to MySQL: stored procedures for writes, plain queries for reads."""

from datetime import datetime

import pymysql

from app.domain.errors import InvalidTransitionError, OperatorNotFoundError, TicketNotFoundError
from app.domain.tickets import TicketStatus, missing_comment

SIGNAL_ERROR = 1644

SELECT_TICKETS = """
    SELECT t.*, o.name AS assigned_operator_name
    FROM tickets t
    LEFT JOIN operators o ON o.id = t.assigned_operator_id
"""


class TicketRepository:
    def __init__(self, connection: pymysql.Connection):
        self._connection = connection

    def _query(self, sql: str, args: tuple = ()) -> list[dict]:
        with self._connection.cursor() as cursor:
            cursor.execute(sql, args)
            return list(cursor.fetchall())

    def find(self, ticket_id: int) -> dict:
        rows = self._query(f"{SELECT_TICKETS} WHERE t.id = %s", (ticket_id,))
        if not rows:
            raise TicketNotFoundError(ticket_id)
        return rows[0]

    def find_all(
        self, status: TicketStatus | None, created_from: datetime | None, created_before: datetime | None
    ) -> list[dict]:
        filters = [
            ("t.status = %s", status),
            ("t.created_at >= %s", created_from),
            ("t.created_at < %s", created_before),
        ]
        active = [(condition, value) for condition, value in filters if value is not None]
        where = f"WHERE {' AND '.join(condition for condition, _ in active)}" if active else ""
        # shortcut: returns every match, add pagination when the board holds thousands of tickets.
        return self._query(
            f"{SELECT_TICKETS} {where} ORDER BY t.created_at DESC, t.id DESC", tuple(value for _, value in active)
        )

    def find_history(self, ticket_id: int) -> list[dict]:
        return self._query("SELECT * FROM ticket_history WHERE ticket_id = %s ORDER BY id", (ticket_id,))

    def find_event(self, event_id: int) -> dict:
        return self._query("SELECT * FROM ticket_history WHERE id = %s", (event_id,))[0]

    def find_operators(self) -> list[dict]:
        return self._query("SELECT id, name, email FROM operators ORDER BY name")

    def create(self, title: str, asset_code: str, description: str, reported_by: str) -> int:
        rows = self._query("CALL sp_create_ticket(%s, %s, %s, %s)", (title, asset_code, description, reported_by))
        return rows[0]["id"]

    def change_status(self, ticket_id: int, to_status: TicketStatus, comment: str | None, actor: str) -> None:
        self._write(
            "CALL sp_transition_ticket_status(%s, %s, %s, %s)",
            (ticket_id, to_status, comment, actor),
            {
                "TICKET_NOT_FOUND": TicketNotFoundError(ticket_id),
                # The domain already accepted the change, so another operator got there first.
                "INVALID_TRANSITION": InvalidTransitionError(
                    f"The ticket was changed by someone else and can no longer go to {to_status}.",
                    {"to_status": to_status},
                ),
                "DIAGNOSIS_REQUIRED": missing_comment(to_status),
                "REASON_REQUIRED": missing_comment(to_status),
            },
        )

    def add_comment(self, ticket_id: int, comment: str, actor: str) -> int:
        rows = self._write(
            "CALL sp_add_ticket_comment(%s, %s, %s)",
            (ticket_id, comment, actor),
            {"TICKET_NOT_FOUND": TicketNotFoundError(ticket_id)},
        )
        return rows[0]["id"]

    def assign(self, ticket_id: int, operator_id: int | None, actor: str) -> None:
        self._write(
            "CALL sp_assign_ticket(%s, %s, %s)",
            (ticket_id, operator_id, actor),
            {
                "TICKET_NOT_FOUND": TicketNotFoundError(ticket_id),
                "OPERATOR_NOT_FOUND": OperatorNotFoundError(operator_id),
            },
        )

    def _write(self, sql: str, args: tuple, signals: dict[str, Exception]) -> list[dict]:
        """Turns the errors a stored procedure signals on purpose into domain errors."""
        try:
            return self._query(sql, args)
        except pymysql.MySQLError as error:
            if error.args[0] == SIGNAL_ERROR and error.args[1] in signals:
                raise signals[error.args[1]] from error
            raise
