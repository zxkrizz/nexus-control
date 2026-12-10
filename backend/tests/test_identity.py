from datetime import timedelta

from app.core import totp
from app.main import app  # noqa: F401


def _login(client, username="admin", password="admin", code=None):
    body = {"username": username, "password": password}
    if code:
        body["code"] = code
    r = client.post("/api/auth/login", json=body)
    assert r.status_code == 200, r.text
    client.headers["X-CSRF-Token"] = client.cookies.get("nexus_csrf", "")
    return r


def test_module_permissions(client, db_session):
    from app.core.security import hash_password
    from app.models.auth import ROLE_VIEWER, User

    viewer = User(username="perm-viewer", password_hash=hash_password("v"), role=ROLE_VIEWER)
    db_session.add(viewer)
    db_session.commit()

    with _client() as c:
        _login(c, "perm-viewer", "v")
        assert c.get("/api/alerts").status_code == 200
        assert c.post("/api/alerts", json={"name": "x", "metric": "cpu", "threshold": 1}).status_code == 403
        assert c.get("/api/auth/audit").status_code == 403


def _client():
    from fastapi.testclient import TestClient

    return TestClient(app)


def test_totp_flow(db_session):
    from app.core.security import hash_password
    from app.models.auth import ROLE_ADMIN, User

    user = User(username="totp-user", password_hash=hash_password("t"), role=ROLE_ADMIN)
    db_session.add(user)
    db_session.commit()

    with _client() as c:
        _login(c, "totp-user", "t")
        setup = c.post("/api/auth/2fa/setup", json={}).json()
        code = totp.code_at(setup["secret"], int(__import__("time").time() // 30))
        assert c.post("/api/auth/2fa/enable", json={"code": code}).json()["ok"] is True

    with _client() as c:
        r = c.post("/api/auth/login", json={"username": "totp-user", "password": "t"})
        assert r.status_code == 401
        code = totp.code_at(setup["secret"], int(__import__("time").time() // 30))
        assert c.post("/api/auth/login", json={"username": "totp-user", "password": "t", "code": code}).status_code == 200


def test_scoped_keys_and_rotation(client):
    created = client.post("/api/auth/api-keys", json={"label": "ro", "scopes": ["read"]}).json()
    ro_key = created["token"]
    with _client() as c:
        assert c.get("/api/alerts", headers={"X-API-Key": ro_key}).status_code == 200
        assert c.post("/api/alerts", json={"name": "y", "metric": "cpu", "threshold": 1}, headers={"X-API-Key": ro_key}).status_code == 403

    rotated = client.post(f"/api/auth/api-keys/{created['id']}/rotate", json={}).json()
    with _client() as c:
        assert c.get("/api/alerts", headers={"X-API-Key": ro_key}).status_code == 401
        assert c.get("/api/alerts", headers={"X-API-Key": rotated["token"]}).status_code == 200


def test_session_idle_expiry(db_session):
    from app.core.security import hash_token
    from app.models.auth import UserSession

    with _client() as c:
        _login(c)
        token = c.cookies.get("nexus_session")
        row = db_session.query(UserSession).filter(UserSession.token_hash == hash_token(token)).first()
        assert row
        row.last_seen = row.last_seen - timedelta(hours=13)
        db_session.commit()
        c.cookies.set("nexus_session", token)
        assert c.get("/api/alerts").status_code == 401
