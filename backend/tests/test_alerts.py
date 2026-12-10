import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

from app.main import app  # noqa: F401 - ensures migrations ran via conftest client


def _login(client):
    assert client.post("/api/auth/login", json={"username": "admin", "password": "admin"}).status_code == 200
    client.headers["X-CSRF-Token"] = client.cookies.get("nexus_csrf", "")


def test_alert_lifecycle_creates_and_resolves_incident(client, db_session):
    from app.models.infra import Asset

    asset_id = client.post("/api/assets", json={"name": "life-asset", "asset_type": "physical_server"}).json()["id"]
    r = client.post(
        "/api/alerts",
        json={"name": "cpu-test", "metric": "cpu", "threshold": 50, "comparison": "gt", "window_minutes": 5, "channel": "none", "asset_id": asset_id},
    )
    assert r.status_code == 201, r.text
    rule_id = r.json()["id"]

    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 95})
    incidents = client.get("/api/incidents").json()
    assert any("cpu-test" in i["title"] for i in incidents)

    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 5})
    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 5})
    incidents = client.get("/api/incidents").json()
    triggered = [i for i in incidents if "cpu-test" in i["title"]]
    assert triggered and all(i["status"] == "resolved" for i in triggered)

    notes = client.get("/api/alerts/notifications").json()["items"]
    assert any(n["rule_id"] == rule_id for n in notes)

    assert client.delete(f"/api/alerts/{rule_id}").status_code == 204


def test_alert_webhook_channel(client, db_session):
    received = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            length = int(self.headers.get("Content-Length", 0))
            received.append(self.rfile.read(length))
            self.send_response(200)
            self.end_headers()

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]

    from app.models.infra import Asset

    asset = db_session.query(Asset).first()
    client.post(
        "/api/alerts",
        json={
            "name": "wh-test",
            "metric": "cpu",
            "threshold": 50,
            "window_minutes": 5,
            "channel": "webhook",
            "target": f"http://127.0.0.1:{port}/hook",
        },
    )
    client.post("/api/ingest/metrics", json={"asset_id": asset.id, "kind": "cpu", "value": 99})
    assert received, "webhook not called"
    notes = client.get("/api/alerts/notifications").json()["items"]
    assert any(n["channel"] == "webhook" and n["status"] == "sent" for n in notes)
    server.shutdown()


def test_alerts_crud_and_roles(client, db_session):
    _login(client)
    r = client.post("/api/alerts", json={"name": "crud", "metric": "memory", "threshold": 90})
    rid = r.json()["id"]
    assert client.put(f"/api/alerts/{rid}", json={"name": "crud", "metric": "memory", "threshold": 80, "enabled": False}).json()["enabled"] is False
    assert client.get("/api/alerts").json()
    assert client.delete(f"/api/alerts/{rid}").status_code == 204


def test_rule_test_endpoint_and_states(client, db_session):
    from app.models.infra import Asset

    asset_id = client.post("/api/assets", json={"name": "t-asset", "asset_type": "physical_server"}).json()["id"]
    r = client.post(
        "/api/alerts",
        json={"name": "t-test", "metric": "cpu", "threshold": 50, "window_minutes": 5, "asset_id": asset_id},
    )
    rid = r.json()["id"]
    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 90})
    rows = client.post(f"/api/alerts/{rid}/test", json={}).json()
    assert rows and rows[0]["breached"] is True
    states = client.get(f"/api/alerts/{rid}/states").json()
    assert states and states[0]["active"] is True
    client.delete(f"/api/alerts/{rid}")


def test_hysteresis_resolve_after(client, db_session):
    from app.models.infra import Asset

    asset_id = client.post("/api/assets", json={"name": "hys-asset", "asset_type": "physical_server"}).json()["id"]
    r = client.post(
        "/api/alerts",
        json={"name": "h-test", "metric": "cpu", "threshold": 50, "window_minutes": 5, "resolve_after": 2, "asset_id": asset_id},
    )
    rid = r.json()["id"]
    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 90})
    inc = [i for i in client.get("/api/incidents").json() if "h-test" in i["title"]][0]
    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 5})
    after_one = [i for i in client.get("/api/incidents").json() if i["id"] == inc["id"]][0]
    assert after_one["status"] != "resolved"
    client.post("/api/ingest/metrics", json={"asset_id": asset_id, "kind": "cpu", "value": 5})
    after_two = [i for i in client.get("/api/incidents").json() if i["id"] == inc["id"]][0]
    assert after_two["status"] == "resolved"
    client.delete(f"/api/alerts/{rid}")
