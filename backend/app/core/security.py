import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from app.models.auth import ROLE_ADMIN, ROLE_EDITOR, ROLE_VIEWER, ApiKey, User, UserSession

ITERATIONS = 120_000
SESSION_TTL_HOURS = 24 * 7
IDLE_HOURS = 12


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _naive(dt: datetime) -> datetime:
    return dt.replace(tzinfo=None)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), ITERATIONS).hex()
    return f"pbkdf2${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt, digest = stored.split("$")
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), ITERATIONS).hex()
    return secrets.compare_digest(candidate, digest)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(32)


def create_session(db, user: User) -> str:
    token = new_token()
    db.add(
        UserSession(
            user_id=user.id,
            token_hash=hash_token(token),
            expires_at=_naive(_now() + timedelta(hours=SESSION_TTL_HOURS)),
        )
    )
    db.commit()
    return token


def session_user(db, token: str) -> User | None:
    row = db.query(UserSession).filter(UserSession.token_hash == hash_token(token)).first()
    if not row:
        return None
    now = _now()
    idle = _naive(now) - _naive(row.last_seen or row.created_at)
    if idle > timedelta(hours=IDLE_HOURS) or _naive(row.expires_at) < _naive(now):
        db.delete(row)
        db.commit()
        return None
    row.last_seen = _naive(now)
    db.commit()
    return db.get(User, row.user_id)


def key_row(db, key: str):
    from app.models.auth import ApiKey

    return db.query(ApiKey).filter(ApiKey.key_hash == hash_token(key)).first()


def key_user(db, key: str) -> User | None:
    row = key_row(db, key)
    if not row:
        return None
    if row.expires_at and row.expires_at < _naive(_now()):
        return None
    row.last_used_at = _now()
    db.commit()
    return db.get(User, row.user_id)


def role_at_least(role: str, required: str) -> bool:
    order = {ROLE_VIEWER: 0, ROLE_EDITOR: 1, ROLE_ADMIN: 2}
    return order.get(role, -1) >= order[required]
