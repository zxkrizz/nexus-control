def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_dashboard_seeded(client):
    r = client.get("/api/dashboard")
    assert r.status_code == 200
    data = r.json()
    assert data["counts"]["total_assets"] >= 9
    assert data["counts"]["containers"] == 4
    assert data["health"]["healthy"] >= 1
    assert len(data["service_states"]) >= 5


def test_asset_crud(client):
    payload = {
        "name": "test-vm-01", "hostname": "test-vm-01.lab", "asset_type": "virtual_machine",
        "description": "created by test", "ram_gb": 8, "storage_gb": 100,
        "environment": "lab", "status": "online", "tags": ["test"],
        "ip_addresses": [{"address": "192.168.10.99", "is_primary": True}],
    }
    r = client.post("/api/assets", json=payload)
    assert r.status_code == 201, r.text
    asset_id = r.json()["id"]

    r = client.get(f"/api/assets/{asset_id}")
    assert r.json()["name"] == "test-vm-01"
    assert r.json()["ip_addresses"][0]["address"] == "192.168.10.99"

    r = client.put(f"/api/assets/{asset_id}", json={"ram_gb": 16})
    assert r.json()["ram_gb"] == 16

    r = client.get("/api/assets", params={"search": "test-vm"})
    assert any(a["id"] == asset_id for a in r.json()["items"])

    r = client.post("/api/assets", json=payload)
    assert r.status_code == 409

    r = client.delete(f"/api/assets/{asset_id}")
    assert r.status_code == 204
    assert client.get(f"/api/assets/{asset_id}").status_code == 200  # soft delete keeps the row
    client.delete(f"/api/assets/{asset_id}?purge=true")
    assert client.get(f"/api/assets/{asset_id}").status_code == 404


def test_asset_validation(client):
    r = client.post("/api/assets", json={"name": "", "asset_type": "virtual_machine"})
    assert r.status_code == 422
    r = client.post("/api/assets", json={"name": "x", "asset_type": "not_a_type"})
    assert r.status_code == 422


def test_asset_csv_roundtrip(client):
    r = client.get("/api/assets/export/csv")
    assert r.status_code == 200
    assert "prx-niwait-node1" in r.text
    csv_text = (
        "name,hostname,asset_type,description,tags,ip_addresses\n"
        "csv-import-test,,physical_server,imported,tag1;tag2,10.0.0.1\n"
    )
    r = client.post("/api/assets/import/csv", content=csv_text)
    assert r.status_code == 201
    assert r.json()["created"] == 1
    r = client.get("/api/assets", params={"search": "csv-import-test"})
    assert r.json()["total"] == 1
    client.delete(f"/api/assets/{r.json()['items'][0]['id']}")


def test_incident_workflow(client):
    r = client.post("/api/incidents", json={
        "title": "Test incident", "severity": "high", "status": "open", "description": "d",
    })
    assert r.status_code == 201
    inc_id = r.json()["id"]

    r = client.put(f"/api/incidents/{inc_id}", json={"status": "investigating", "update_message": "looking"})
    assert r.json()["status"] == "investigating"

    r = client.put(f"/api/incidents/{inc_id}", json={"status": "resolved", "resolution_notes": "fixed"})
    assert r.json()["status"] == "resolved"
    assert r.json()["resolved_at"] is not None

    r = client.get(f"/api/incidents/{inc_id}")
    assert len(r.json()["updates"]) >= 3

    r = client.get("/api/incidents/stats")
    assert r.json()["total"] >= 3
    client.delete(f"/api/incidents/{inc_id}")


def test_monitoring_url_policy(client):
    r = client.post("/api/monitoring/services", json={"name": "bad-svc", "url": "http://localhost:8080"})
    # trusted mode enabled in tests, so localhost allowed
    assert r.status_code == 201
    svc_id = r.json()["id"]
    r = client.post(f"/api/monitoring/services/{svc_id}/check")
    assert r.status_code == 200  # real check executes (may fail, that's fine)
    client.delete(f"/api/monitoring/services/{svc_id}")


def test_monitoring_url_policy_blocked(client, monkeypatch):
    import app.services.url_policy as up

    monkeypatch.setattr(up.settings, "trusted_internal_monitoring", False)
    r = client.post("/api/monitoring/services", json={"name": "priv-svc", "url": "http://192.168.1.5:80"})
    assert r.status_code == 422
    r = client.post("/api/monitoring/services", json={"name": "meta-svc", "url": "http://169.254.169.254/latest"})
    assert r.status_code == 422
    r = client.post("/api/monitoring/services", json={"name": "pub-svc", "url": "https://example.com"})
    assert r.status_code == 201
    client.delete(f"/api/monitoring/services/{r.json()['id']}")


def test_docs_crud_and_history(client):
    r = client.post("/api/docs", json={"title": "Test doc", "category": "Runbooks", "content": "# v1"})
    assert r.status_code == 201
    doc_id = r.json()["id"]
    r = client.put(f"/api/docs/{doc_id}", json={"content": "# v2"})
    assert r.json()["revision_count"] >= 1
    r = client.get(f"/api/docs/{doc_id}")
    assert len(r.json()["revisions"]) >= 2
    client.delete(f"/api/docs/{doc_id}")


def test_automation_versions(client):
    r = client.post("/api/automation", json={"name": "test-script.sh", "language": "bash", "code": "echo 1"})
    assert r.status_code == 201
    sid = r.json()["id"]
    r = client.put(f"/api/automation/{sid}", json={"code": "echo 2"})
    assert r.json()["version"] == 2
    r = client.get(f"/api/automation/{sid}")
    assert len(r.json()["versions"]) == 2
    client.delete(f"/api/automation/{sid}")


def test_topology_persistence(client):
    r = client.get("/api/topology")
    assert r.status_code == 200
    data = r.json()
    assert len(data["nodes"]) >= 9
    assert len(data["edges"]) >= 8
    labels = {n["label"] for n in data["nodes"]}
    assert "fw-edge-01" in labels

    r = client.post("/api/topology/nodes", json={"label": "tmp-node", "x": 1, "y": 2})
    nid = r.json()["id"]
    r = client.post("/api/topology/edges", json={"source": nid, "target": data["nodes"][0]["id"]})
    assert r.status_code == 201
    eid = r.json()["id"]
    r = client.delete(f"/api/topology/edges/{eid}")
    assert r.status_code == 204
    r = client.delete(f"/api/topology/nodes/{nid}")
    assert r.status_code == 204


def test_maintenance(client):
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    r = client.post("/api/maintenance", json={
        "title": "Test window", "starts_at": now.isoformat(),
        "ends_at": (now + timedelta(hours=2)).isoformat(),
    })
    assert r.status_code == 201
    wid = r.json()["id"]
    r = client.put(f"/api/maintenance/{wid}", json={"status": "completed", "notes": "done"})
    assert r.json()["status"] == "completed"
    r = client.post("/api/maintenance", json={
        "title": "bad", "starts_at": now.isoformat(), "ends_at": now.isoformat(),
    })
    assert r.status_code == 422
    client.delete(f"/api/maintenance/{wid}")


def test_containers(client):
    r = client.get("/api/containers")
    assert r.status_code == 200
    names = {c["name"] for c in r.json()}
    assert {"uptime-kuma", "postgres", "home-assistant", "pbs"} <= names
    r = client.get("/api/containers", params={"status": "running"})
    assert all(c["status"] == "running" for c in r.json())


def test_metrics_endpoint(client):
    r = client.get("/api/monitoring/metrics", params={"kind": "cpu", "hours": 48})
    assert r.status_code == 200
    assert r.json()["total"] > 0
