from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="NEXUS_", env_file=".env", extra="ignore")

    app_name: str = "Nexus Control"
    app_version: str = "1.5.0"
    database_url: str = f"sqlite:///{BASE_DIR / 'nexus_control.db'}"
    seed_demo_data: bool = True
    # When false (default), monitoring refuses to check private/loopback/link-local
    # targets and cloud metadata endpoints.
    trusted_internal_monitoring: bool = False
    monitor_interval_seconds: int = 30
    metric_interval_seconds: int = 60
    metric_retention_days: int = 30
    downsample_after_days: int = 7
    admin_password: str = "admin"
    api_key: str = "nexus-dev-key"
    smtp_host: str = "localhost"
    smtp_port: int = 25
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "nexus@localhost"
    telegram_token: str = ""
    telegram_chat: str = ""


settings = Settings()
