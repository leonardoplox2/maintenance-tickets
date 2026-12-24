from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Values come from environment variables, or from .env in local development."""

    model_config = SettingsConfigDict(env_file=PROJECT_ROOT / ".env", extra="ignore")

    db_host: str
    db_port: int
    db_name: str
    db_user: str
    db_password: str

    # The only site allowed to call the API from a browser.
    frontend_origin: str
    # Time zone used to decide where a day starts and ends in the date filters.
    app_timezone: str = "America/Lima"


settings = Settings()
