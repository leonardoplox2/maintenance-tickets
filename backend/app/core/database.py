import pymysql
from pymysql.cursors import DictCursor

from app.core.config import settings


def connect() -> pymysql.Connection:
    return pymysql.connect(
        host=settings.db_host,
        port=settings.db_port,
        user=settings.db_user,
        password=settings.db_password,
        database=settings.db_name,
        charset="utf8mb4",
        cursorclass=DictCursor,
        # The stored procedures open and close their own transactions.
        autocommit=True,
        # Reject invalid values instead of silently changing them. Procedures keep the mode
        # that was active when they were installed.
        sql_mode="TRADITIONAL",
        connect_timeout=10,
    )
