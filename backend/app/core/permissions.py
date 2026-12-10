from sqlalchemy import String, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.infra import utcnow
from datetime import datetime

READ, WRITE, ADMIN = "read", "write", "admin"
LEVELS = {READ: 0, WRITE: 1, ADMIN: 2}

MODULE_BY_PREFIX = {
    "assets": "inventory",
    "network": "inventory",
    "containers": "inventory",
    "topology": "topology",
    "monitoring": "services",
    "alerts": "alerts",
    "discovery": "discovery",
    "docs": "docs",
    "automation": "automation",
    "incidents": "incidents",
    "maintenance": "maintenance",
    "dashboard": "dashboard",
    "ingest": "services",
}

ROLE_DEFAULT = {"viewer": READ, "editor": WRITE, "admin": ADMIN}
# modules where even editors need admin
ADMIN_ONLY = {"audit", "users", "keys"}


class UserPermission(Base):
    __tablename__ = "user_permissions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    module: Mapped[str] = mapped_column(String(64))
    level: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


def module_for(path: str) -> str:
    stripped = path.removeprefix("/api/v1").removeprefix("/api")
    parts = [p for p in stripped.split("/") if p]
    if not parts:
        return "dashboard"
    if parts[0] == "auth":
        return "audit" if len(parts) > 1 and parts[1] == "audit" else "users"
    return MODULE_BY_PREFIX.get(parts[0], "dashboard")


def can(user, module: str, need: str, db=None) -> bool:
    base = ROLE_DEFAULT.get(user.role, READ)
    if db is not None and module not in ADMIN_ONLY:
        override = (
            db.query(UserPermission)
            .filter(UserPermission.user_id == user.id, UserPermission.module == module)
            .first()
        )
        if override:
            base = override.level
    return LEVELS[base] >= LEVELS[need]
