from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.domain.tickets import EventType, TicketStatus

MAX_ID = 2**63 - 1

Id = Annotated[int, Field(ge=1, le=MAX_ID)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
# MySQL returns dates without an offset. We store UTC, so say it explicitly in the response.
UtcDatetime = Annotated[datetime, AfterValidator(lambda value: value.replace(tzinfo=UTC))]


class RequestModel(BaseModel):
    # An unknown field is probably a typing mistake, so reject it instead of ignoring it.
    model_config = ConfigDict(extra="forbid")


class TicketCreate(RequestModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    asset_code: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]
    description: LongText
    reported_by: Name


class TransitionCreate(RequestModel):
    to_status: TicketStatus
    # May be blank here: whether it is required depends on the transition, which the domain decides.
    comment: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] | None = Field(
        default=None, description="Diagnosis when resolving, reason when reopening, optional note otherwise."
    )
    actor: Name


class CommentCreate(RequestModel):
    comment: LongText
    actor: Name


class AssignmentUpdate(RequestModel):
    operator_id: Id | None = Field(description="Use null to unassign the ticket.")
    actor: Name


class Ticket(BaseModel):
    id: int
    title: str
    asset_code: str
    description: str
    status: TicketStatus
    diagnosis: str | None
    reported_by: str
    assigned_operator_id: int | None
    assigned_operator_name: str | None
    created_at: UtcDatetime
    updated_at: UtcDatetime
    resolved_at: UtcDatetime | None


class HistoryEvent(BaseModel):
    id: int
    ticket_id: int
    event_type: EventType
    from_status: TicketStatus | None
    to_status: TicketStatus | None
    comment: str | None
    actor: str
    created_at: UtcDatetime


class Operator(BaseModel):
    id: int
    name: str
    email: str


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: dict | list | None


class ErrorResponse(BaseModel):
    error: ErrorDetail
