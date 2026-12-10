from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import (
    create_session,
    hash_token,
    hash_password,
    key_user,
    new_token,
    role_at_least,
    session_user,
    verify_password,
)
from app.database import get_db
from app.models.auth import ROLE_ADMIN, ROLE_EDITOR, AuditLog, ApiKey, User, UserSession
from app.schemas.common import Page

router = APIRouter(prefix="/auth")

COOKIE = "nexus_session"


class LoginIn(BaseModel):
    username: str
    password: str
    code: str | None = None


class CodeIn(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class UserOut(BaseModel):
    id: int
    username: str
    role: str


class KeyIn(BaseModel):
    label: str
    scopes: list[str] = Field(default_factory=lambda: ["read", "write"])


class KeyOut(BaseModel):
    id: int
    label: str
    scopes: list[str] = []
    token: str | None = None


class AuditOut(BaseModel):
    id: int
    username: str
    action: str
    entity: str
    entity_id: int | None
    detail: str | None
    created_at: str


def audit(db: Session, user: User, action: str, entity: str, entity_id: int | None = None, detail: str | None = None) -> None:
    db.add(AuditLog(username=user.username, action=action, entity=entity, entity_id=entity_id, detail=detail))
    db.commit()


def _out(user: User) -> UserOut:
    return UserOut(id=user.id, username=user.username, role=user.role)


@router.post("/2fa/setup")
def twofa_setup(request: Request, db: Session = Depends(get_db)):
    from app.core.totp import new_secret, otpauth_uri

    user = _current(request, db)
    if not user:
        raise HTTPException(401, "Not authenticated")
    secret = new_secret()
    user.totp_secret = secret
    db.commit()
    return {"secret": secret, "uri": otpauth_uri(secret, user.username)}


@router.post("/2fa/enable")
def twofa_enable(data: CodeIn, request: Request, db: Session = Depends(get_db)):
    from app.core.totp import verify

    user = _current(request, db)
    if not user or not user.totp_secret or not verify(user.totp_secret, data.code):
        raise HTTPException(400, "Invalid code")
    user.totp_enabled = True
    db.commit()
    return {"ok": True}


@router.post("/2fa/disable")
def twofa_disable(data: CodeIn, request: Request, db: Session = Depends(get_db)):
    from app.core.totp import verify

    user = _current(request, db)
    if not user or not user.totp_secret or not verify(user.totp_secret, data.code):
        raise HTTPException(400, "Invalid code")
    user.totp_enabled = False
    db.commit()
    return {"ok": True}


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, response: Response, request: Request, db: Session = Depends(get_db)):
    from app.core.middleware import CSRF_COOKIE, login_locked, record_login_failure

    key = request.client.host if request.client else "unknown"
    if login_locked(key):
        raise HTTPException(429, "Login rate limit exceeded; try again later.")
    user = db.query(User).filter(User.username == data.username).first()
    if not user or not verify_password(data.password, user.password_hash):
        record_login_failure(key)
        raise HTTPException(401, "Invalid credentials")
    if user.totp_enabled:
        from app.core.totp import verify

        if not data.code or not verify(user.totp_secret or "", data.code):
            raise HTTPException(401, "2fa required")
    token = create_session(db, user)
    response.set_cookie(COOKIE, token, httponly=True, samesite="lax", max_age=7 * 24 * 3600)
    response.set_cookie(CSRF_COOKIE, new_token(), samesite="lax", max_age=7 * 24 * 3600)
    audit(db, user, "login", "session")
    return _out(user)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(COOKIE)
    if token:
        row = db.query(UserSession).filter(UserSession.token_hash == hash_token(token)).first()
        if row:
            db.delete(row)
            db.commit()
    response.delete_cookie(COOKIE)
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(request: Request, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user:
        raise HTTPException(401, "Not authenticated")
    return _out(user)


def _current(request: Request, db: Session) -> User | None:
    token = request.cookies.get(COOKIE)
    if token:
        user = session_user(db, token)
        if user:
            return user
    key = request.headers.get("X-API-Key")
    if key:
        return key_user(db, key)
    return None


@router.get("/audit", response_model=Page[AuditOut])
def audit_list(request: Request, page: int = 1, page_size: int = 50, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user or not role_at_least(user.role, ROLE_ADMIN):
        raise HTTPException(403, "Admin role required")
    q = db.query(AuditLog).order_by(AuditLog.id.desc())
    total = q.count()
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return Page[AuditOut](
        items=[
            AuditOut(
                id=a.id,
                username=a.username,
                action=a.action,
                entity=a.entity,
                entity_id=a.entity_id,
                detail=a.detail,
                created_at=a.created_at.isoformat(),
            )
            for a in items
        ],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, -(-total // page_size)),
    )


@router.get("/api-keys", response_model=list[KeyOut])
def list_keys(request: Request, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user or not role_at_least(user.role, ROLE_ADMIN):
        raise HTTPException(403, "Admin role required")
    return [KeyOut(id=k.id, label=k.label, scopes=k.scopes or []) for k in db.query(ApiKey).all()]


@router.post("/api-keys", response_model=KeyOut, status_code=201)
def create_key(data: KeyIn, request: Request, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user or not role_at_least(user.role, ROLE_ADMIN):
        raise HTTPException(403, "Admin role required")
    token = new_token()
    row = ApiKey(user_id=user.id, label=data.label, key_hash=hash_token(token), scopes=data.scopes)
    db.add(row)
    db.commit()
    audit(db, user, "api_key.create", "api_key", row.id, data.label)
    return KeyOut(id=row.id, label=row.label, scopes=row.scopes, token=token)


@router.post("/api-keys/{key_id}/rotate", response_model=KeyOut)
def rotate_key(key_id: int, request: Request, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user or not role_at_least(user.role, ROLE_ADMIN):
        raise HTTPException(403, "Admin role required")
    row = db.get(ApiKey, key_id)
    if not row:
        raise HTTPException(404, "Key not found")
    token = new_token()
    row.key_hash = hash_token(token)
    db.commit()
    audit(db, user, "api_key.rotate", "api_key", row.id, row.label)
    return KeyOut(id=row.id, label=row.label, scopes=row.scopes, token=token)


@router.delete("/api-keys/{key_id}", status_code=204)
def delete_key(key_id: int, request: Request, db: Session = Depends(get_db)):
    user = _current(request, db)
    if not user or not role_at_least(user.role, ROLE_ADMIN):
        raise HTTPException(403, "Admin role required")
    row = db.get(ApiKey, key_id)
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)
