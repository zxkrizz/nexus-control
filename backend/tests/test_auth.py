import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app
from app.migrations import run_migrations


def test_unauthenticated_read_rejected():
    with TestClient(app) as c:
        assert c.get("/api/assets").status_code == 401


def test_login_wrong_password():
    with TestClient(app) as c:
        assert c.post("/api/auth/login", json={"username": "admin", "password": "nope"}).status_code == 401


def test_login_and_me(client):
    me = client.get("/api/auth/me").json()
    assert me["username"] == "admin"
    assert me["role"] == "admin"


def test_api_key_auth():
    with TestClient(app) as c:
        r = c.get("/api/assets", headers={"X-API-Key": "nexus-dev-key"})
        assert r.status_code == 200


def test_viewer_cannot_write(db_session, client):
    from app.core.security import hash_password
    from app.models.auth import ROLE_VIEWER, User

    user = User(username="viewer1", password_hash=hash_password("v"), role=ROLE_VIEWER)
    db_session.add(user)
    db_session.commit()
    with TestClient(app) as c:
        assert c.post("/api/auth/login", json={"username": "viewer1", "password": "v"}).status_code == 200
        c.headers["X-CSRF-Token"] = c.cookies.get("nexus_csrf", "")
        assert c.get("/api/assets").status_code == 200
        assert c.post("/api/assets", json={"name": "x", "asset_type": "server"}).status_code == 403


def test_audit_records_asset_create(client):
    client.post("/api/assets", json={"name": "audit-asset", "asset_type": "server"})
    entries = client.get("/api/auth/audit").json()["items"]
    assert any(e["action"] == "asset.create" and e["entity_id"] for e in entries)


def test_migrations_idempotent():
    run_migrations()
    run_migrations()


def test_backup_restore_cli():
    from app import cli

    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "copy.db"
        assert cli.main(["backup", "--out", str(out)]) == 0
        assert out.exists()
        assert cli.main(["restore", "--in", str(out)]) == 0
