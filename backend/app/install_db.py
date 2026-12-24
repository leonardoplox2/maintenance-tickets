"""Creates the tables, stored procedures and seed data. Safe to run more than once.

DELIMITER only exists in the mysql client, so every .sql file holds a single statement that is
sent to the server as is. Usage, from the backend folder: python -m app.install_db
"""

import pymysql

from app.core.config import PROJECT_ROOT
from app.core.database import connect

DATABASE_DIR = PROJECT_ROOT / "database"


def install(connection: pymysql.Connection) -> list[str]:
    installed = []
    with connection.cursor() as cursor:
        # shortcut: tables are created but never altered, add migrations once real data must survive
        # a schema change.
        for folder in ("schema", "procedures", "seed"):
            files = sorted((DATABASE_DIR / folder).glob("*.sql"))
            if not files:
                raise FileNotFoundError(f"No .sql files in {DATABASE_DIR / folder}")
            for file in files:
                if folder == "procedures":
                    # The file is named after its procedure.
                    cursor.execute(f"DROP PROCEDURE IF EXISTS `{file.stem}`")
                cursor.execute(file.read_text(encoding="utf-8"))
                installed.append(f"{folder}/{file.name}")
    return installed


if __name__ == "__main__":
    with connect() as db:
        for name in install(db):
            print("installed", name)
