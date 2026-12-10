from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from app.database import engine

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _cfg() -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    return cfg


def run_migrations() -> None:
    """Create or upgrade the schema. Stamps head for pre-alembic databases."""
    insp = inspect(engine)
    if not insp.has_table("alembic_version"):
        if insp.has_table("assets"):
            command.stamp(_cfg(), "head")
        else:
            command.upgrade(_cfg(), "head")
    else:
        command.upgrade(_cfg(), "head")
