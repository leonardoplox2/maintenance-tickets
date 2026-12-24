import os
from pathlib import Path

import pytest
from dotenv import load_dotenv

# Point the application at the disposable database before anything reads the settings, so the tests
# can never delete development data.
load_dotenv(Path(__file__).resolve().parents[2] / ".env")
os.environ["DB_HOST"] = os.environ.get("TEST_DB_HOST", "127.0.0.1")
os.environ["DB_PORT"] = os.environ["TEST_DB_PORT"]

from app.core.database import connect  # noqa: E402
from app.install_db import install  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def installed_database():
    with connect() as connection:
        install(connection)


@pytest.fixture
def db():
    with connect() as connection:
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM ticket_history")
            cursor.execute("DELETE FROM tickets")
        yield connection
