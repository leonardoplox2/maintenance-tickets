import logging

import pymysql
from fastapi import APIRouter

from app.core.database import connect
from app.core.errors import error_response

logger = logging.getLogger(__name__)

router = APIRouter(tags=["health"])


@router.get("/health", responses={503: {"description": "The database is not available"}})
def health():
    try:
        with connect() as connection:
            connection.ping()
    except pymysql.MySQLError:
        logger.exception("Health check failed")
        return error_response(503, "DATABASE_UNAVAILABLE", "The database is not available.")
    return {"status": "ok"}
