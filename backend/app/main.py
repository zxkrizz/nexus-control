import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.router import api_router, api_v1
from app.api.routes.auth import _current
from app.core.config import settings
from app.core.middleware import PlatformMiddleware, problem, record_login_failure
from app.core.security import role_at_least
from app.database import SessionLocal, init_db
from app.models.auth import ROLE_EDITOR
from app.monitoring.scheduler import monitoring_loop, seed_metric_history
from app.seed import seed, seed_alerts, seed_auth

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("nexus")

PUBLIC_PATHS = ("/api/health", "/api/version", "/api/auth/")


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if not path.startswith("/api/") or path in PUBLIC_PATHS or path.startswith("/api/auth/"):
            return await call_next(request)
        db = SessionLocal()
        try:
            user = _current(request, db)
            if not user:
                return problem(401, "Unauthorized", "Not authenticated.")
            from app.core.permissions import can, module_for

            module = module_for(path)
            need = "write" if request.method in ("POST", "PUT", "PATCH", "DELETE") else "read"
            if not can(user, module, need, db):
                return problem(403, "Forbidden", f"Role '{user.role}' lacks '{need}' on '{module}'.")
            key = request.headers.get("X-API-Key")
            if key and need == "write":
                from app.core.security import key_row

                row = key_row(db, key)
                if row and "write" not in (row.scopes or []):
                    return problem(403, "Forbidden", "API key lacks write scope.")
        finally:
            db.close()
        return await call_next(request)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        if settings.seed_demo_data and seed(db):
            log.info("Seeded demo environment")
        seed_auth(db)
        seed_alerts(db)
    finally:
        db.close()
    seed_metric_history()
    stop = asyncio.Event()
    task = asyncio.create_task(monitoring_loop(stop))
    yield
    stop.set()
    task.cancel()


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

app.add_middleware(PlatformMiddleware)
app.add_middleware(AuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(api_v1)


@app.exception_handler(Exception)
async def unhandled_handler(request: Request, exc: Exception):
    return problem(500, "Internal Server Error", str(exc))


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={
            "type": "https://httpstatuses.com/422",
            "title": "Unprocessable Entity",
            "status": 422,
            "detail": jsonable_encoder(exc.errors()),
        },
    )


@app.get("/api/health")
def health():
    from sqlalchemy import text

    db = SessionLocal()
    try:
        db.execute(text("SELECT 1"))
        db_ok = "ok"
        row = db.execute(text("SELECT version_num FROM alembic_version")).first()
        schema = row[0] if row else "none"
    except Exception:  # noqa: BLE001
        db_ok = "error"
        schema = "none"
    finally:
        db.close()
    return {
        "status": "ok" if db_ok == "ok" else "degraded",
        "app": settings.app_name,
        "version": settings.app_version,
        "schema": schema,
        "db": db_ok,
    }


@app.get("/api/version")
def version():
    return {"app": settings.app_name, "version": settings.app_version}
