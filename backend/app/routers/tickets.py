from datetime import date
from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.domain.tickets import TicketStatus
from app.routers.dependencies import TicketServiceDep
from app.schemas.tickets import (
    MAX_ID,
    AssignmentUpdate,
    CommentCreate,
    ErrorResponse,
    HistoryEvent,
    Ticket,
    TicketCreate,
    TransitionCreate,
)

INVALID_INPUT = {422: {"model": ErrorResponse, "description": "Invalid or missing data"}}
NOT_FOUND = {404: {"model": ErrorResponse, "description": "The ticket does not exist"}}
CONFLICT = {409: {"model": ErrorResponse, "description": "The transition is not allowed from the current status"}}

router = APIRouter(prefix="/api/v1/tickets", tags=["tickets"], responses=INVALID_INPUT)

TicketId = Annotated[int, Path(ge=1, le=MAX_ID)]
# The limits keep the date arithmetic inside the range Python and MySQL support.
FilterDate = Annotated[date | None, Query(ge=date(2000, 1, 1), le=date(2100, 1, 1))]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_ticket(body: TicketCreate, service: TicketServiceDep) -> Ticket:
    return service.create(**body.model_dump())


@router.get("")
def list_tickets(
    service: TicketServiceDep,
    status: TicketStatus | None = None,
    date_from: FilterDate = None,
    date_to: FilterDate = None,
) -> list[Ticket]:
    """Newest first. Dates refer to the creation day, both included."""
    return service.search(status, date_from, date_to)


@router.get("/{ticket_id}", responses=NOT_FOUND)
def get_ticket(ticket_id: TicketId, service: TicketServiceDep) -> Ticket:
    return service.get(ticket_id)


@router.get("/{ticket_id}/history", responses=NOT_FOUND)
def get_history(ticket_id: TicketId, service: TicketServiceDep) -> list[HistoryEvent]:
    """Oldest first."""
    return service.history(ticket_id)


@router.post("/{ticket_id}/transitions", responses=NOT_FOUND | CONFLICT)
def change_status(ticket_id: TicketId, body: TransitionCreate, service: TicketServiceDep) -> Ticket:
    return service.change_status(ticket_id, **body.model_dump())


@router.post("/{ticket_id}/comments", status_code=status.HTTP_201_CREATED, responses=NOT_FOUND)
def add_comment(ticket_id: TicketId, body: CommentCreate, service: TicketServiceDep) -> HistoryEvent:
    return service.add_comment(ticket_id, **body.model_dump())


@router.patch("/{ticket_id}/assignment", responses=NOT_FOUND)
def assign_ticket(ticket_id: TicketId, body: AssignmentUpdate, service: TicketServiceDep) -> Ticket:
    return service.assign(ticket_id, **body.model_dump())
