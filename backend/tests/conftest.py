import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

_tmp = tempfile.mkdtemp(prefix="nexus-test-")
os.environ["NEXUS_DATABASE_URL"] = f"sqlite:///{Path(_tmp) / 'test.db'}"
os.environ["NEXUS_SEED_DEMO_DATA"] = "true"
os.environ["NEXUS_TRUSTED_INTERNAL_MONITORING"] = "true"

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        r = c.post("/api/auth/login", json={"username": "admin", "password": "admin"})
        assert r.status_code == 200, r.text
        c.headers["X-CSRF-Token"] = c.cookies.get("nexus_csrf", "")
        yield c


@pytest.fixture()
def db_session():
    from app.database import SessionLocal

    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="session", autouse=True)
def _migrations():
    from app.database import init_db

    init_db()
    yield


@pytest.fixture(autouse=True)
def _clear_login_limit():
    from app.core.middleware import FAILURES

    FAILURES.clear()
    yield
    FAILURES.clear()
