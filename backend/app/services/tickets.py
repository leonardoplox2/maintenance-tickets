from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.domain.errors import InvalidDateRangeError
from app.domain.tickets import TicketStatus, validate_transition
from app.repositories.tickets import TicketRepository


class TicketService:
    def __init__(self, repository: TicketRepository, time_zone: ZoneInfo):
        self._repository = repository
        self._time_zone = time_zone

    def create(self, title: str, asset_code: str, description: str, reported_by: str) -> dict:
        return self.get(self._repository.create(title, asset_code, description, reported_by))

    def get(self, ticket_id: int) -> dict:
        return self._repository.find(ticket_id)

    def search(self, status: TicketStatus | None, date_from: date | None, date_to: date | None) -> list[dict]:
        if date_from and date_to and date_from > date_to:
            raise InvalidDateRangeError()
        return self._repository.find_all(
            status,
            self._start_of_day(date_from) if date_from else None,
            # date_to is included, so the range ends where the next day starts.
            self._start_of_day(date_to + timedelta(days=1)) if date_to else None,
        )

    def history(self, ticket_id: int) -> list[dict]:
        self.get(ticket_id)
        return self._repository.find_history(ticket_id)

    def change_status(self, ticket_id: int, to_status: TicketStatus, comment: str | None, actor: str) -> dict:
        ticket = self.get(ticket_id)
        validate_transition(TicketStatus(ticket["status"]), to_status, comment)
        self._repository.change_status(ticket_id, to_status, comment, actor)
        return self.get(ticket_id)

    def add_comment(self, ticket_id: int, comment: str, actor: str) -> dict:
        return self._repository.find_event(self._repository.add_comment(ticket_id, comment, actor))

    def assign(self, ticket_id: int, operator_id: int | None, actor: str) -> dict:
        self._repository.assign(ticket_id, operator_id, actor)
        return self.get(ticket_id)

    def operators(self) -> list[dict]:
        return self._repository.find_operators()

    def _start_of_day(self, day: date) -> datetime:
        """The database stores UTC without an offset, but people filter by their local day."""
        return datetime.combine(day, time.min, self._time_zone).astimezone(UTC).replace(tzinfo=None)
