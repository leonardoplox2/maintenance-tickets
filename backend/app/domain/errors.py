class DomainError(Exception):
    """A request the business rules reject. The HTTP status is decided in app.core.errors."""

    def __init__(self, code: str, message: str, details: dict | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.details = details


class TicketNotFoundError(DomainError):
    def __init__(self, ticket_id: int):
        super().__init__("TICKET_NOT_FOUND", f"Ticket {ticket_id} does not exist.", {"ticket_id": ticket_id})


class OperatorNotFoundError(DomainError):
    def __init__(self, operator_id: int):
        super().__init__(
            "OPERATOR_NOT_FOUND", f"Operator {operator_id} does not exist.", {"operator_id": operator_id}
        )


class InvalidTransitionError(DomainError):
    def __init__(self, message: str, details: dict):
        super().__init__("INVALID_TRANSITION", message, details)


class MissingCommentError(DomainError):
    pass


class InvalidDateRangeError(DomainError):
    def __init__(self):
        super().__init__("VALIDATION_ERROR", "date_from cannot be later than date_to.")
