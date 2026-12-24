from collections.abc import Iterator
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import Depends

from app.core.config import settings
from app.core.database import connect
from app.repositories.tickets import TicketRepository
from app.services.tickets import TicketService


def get_ticket_service() -> Iterator[TicketService]:
    # shortcut: one connection per request, add a pool if opening it becomes noticeable.
    with connect() as connection:
        yield TicketService(TicketRepository(connection), ZoneInfo(settings.app_timezone))


TicketServiceDep = Annotated[TicketService, Depends(get_ticket_service)]
