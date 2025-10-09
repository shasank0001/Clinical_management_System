from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration loaded from environment variables."""

    app_name: str = "MediFlow Clinical Management"
    environment: str = "development"
    debug: bool = True

    database_url: str = "sqlite:///./mediflow.db"

    jwt_secret_key: str = "change-me"
    jwt_algorithm: str = "HS256"
    jwt_access_token_expires_minutes: int = 60

    initial_admin_email: str = "admin@clinic.com"
    initial_admin_password: str = "admin123"

    # Data retention settings (in days)
    visit_retention_days: int = 365  # Keep visit records for 1 year
    user_session_retention_days: int = 30  # Keep inactive user sessions for 30 days
    audit_log_retention_days: int = 90  # Keep audit logs for 90 days

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
