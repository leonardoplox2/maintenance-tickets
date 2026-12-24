"""Turns every error into the same body: {"error": {"code", "message", "details"}}."""

import logging
from http import HTTPStatus

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.domain.errors import DomainError, InvalidTransitionError, TicketNotFoundError

logger = logging.getLogger(__name__)

# Any other domain error means the request itself is incomplete or wrong: 422.
STATUS_BY_ERROR = {TicketNotFoundError: 404, InvalidTransitionError: 409}


def error_response(status: int, code: str, message: str, details=None, headers=None) -> JSONResponse:
    body = {"error": {"code": code, "message": message, "details": jsonable_encoder(details)}}
    return JSONResponse(body, status, headers)


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(DomainError)
    async def handle_domain_error(_: Request, error: DomainError):
        status = STATUS_BY_ERROR.get(type(error), 422)
        return error_response(status, error.code, error.message, error.details)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, error: RequestValidationError):
        # The first item of "loc" is where the value was sent: body, path or query.
        details = [
            {"field": ".".join(map(str, e["loc"][1:])) or e["loc"][0], "message": e["msg"]} for e in error.errors()
        ]
        return error_response(422, "VALIDATION_ERROR", "Some of the data is missing or invalid.", details)

    @app.exception_handler(HTTPException)
    async def handle_http_error(_: Request, error: HTTPException):
        return error_response(
            error.status_code, HTTPStatus(error.status_code).name, error.detail, headers=error.headers
        )

    # A middleware instead of a handler for Exception, because FastAPI runs that handler outside the
    # CORS middleware and the browser would hide the response from the frontend.
    @app.middleware("http")
    async def handle_unexpected_error(request: Request, call_next):
        try:
            return await call_next(request)
        except Exception:
            logger.exception("Unexpected error on %s %s", request.method, request.url.path)
            return error_response(500, "INTERNAL_ERROR", "Something went wrong. Please try again later.")
