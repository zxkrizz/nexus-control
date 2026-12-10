from app.models.discovery import DiscoveryCandidate
from app.services import automation_runs as runs_svc
from app.services import discovery as disc


def test_parse_range():
    assert disc.parse_range("10.0.0.1-10.0.0.3") == ["10.0.0.1", "10.0.0.2", "10.0.0.3"]
    assert "10.0.0.1" in disc.parse_range("10.0.0.0/30")


def test_scan_finds_and_dedupes(client, db_session, monkeypatch):
    from app.models.discovery import DiscoveryScan
    from app.models.infra import Asset, IpAddress

    monkeypatch.setattr(disc, "probe", lambda ip: (ip in ("10.0.0.1", "10.0.0.2"), "icmp"))
    monkeypatch.setattr(disc, "_hostname", lambda ip: f"node-{ip.split('.')[-1]}")
    monkeypatch.setattr(disc, "_arp_table", lambda: {})

    existing = Asset(name="known", hostname="node-2", asset_type="physical_server")
    db_session.add(existing)
    db_session.flush()
    db_session.add(IpAddress(asset_id=existing.id, address="10.0.0.2"))
    db_session.commit()

    scan = DiscoveryScan(target="10.0.0.1-10.0.0.3", status="running")
    db_session.add(scan)
    db_session.commit()
    disc.run_scan(db_session, scan, hosts=["10.0.0.1", "10.0.0.2", "10.0.0.3"])

    assert scan.status == "done"
    assert scan.found == 2
    cands = db_session.query(DiscoveryCandidate).filter_by(scan_id=scan.id).all()
    by_ip = {c.ip: c for c in cands}
    assert by_ip["10.0.0.2"].asset_id == existing.id  # dedupe by hostname/IP
    assert by_ip["10.0.0.1"].asset_id is None

    created = disc.import_candidates(db_session, scan.id, [c.id for c in cands if c.asset_id is None])
    assert len(created) == 1
    assert created[0].name == "node-1"


def test_scan_finds_proxmox_node(client, db_session, monkeypatch):
    from app.models.discovery import DiscoveryCandidate, DiscoveryScan

    monkeypatch.setattr(disc, "probe", lambda ip: (ip == "192.168.50.10", "icmp"))
    monkeypatch.setattr(disc, "_hostname", lambda ip: "proxmox-01" if ip == "192.168.50.10" else None)
    monkeypatch.setattr(disc, "_arp_table", lambda: {"192.168.50.10": "aa-bb-cc-dd-ee-ff"})

    scan = DiscoveryScan(target="192.168.50.0/29", status="running")
    db_session.add(scan)
    db_session.commit()
    disc.run_scan(db_session, scan, hosts=["192.168.50.10", "192.168.50.11"])

    cand = db_session.query(DiscoveryCandidate).filter_by(scan_id=scan.id, ip="192.168.50.10").first()
    assert cand.hostname == "proxmox-01"
    assert cand.mac == "aa-bb-cc-dd-ee-ff"
    created = disc.import_candidates(db_session, scan.id, [cand.id])
    assert created[0].name == "proxmox-01"


def test_script_run_history_and_dry_run(client):
    r = client.post(
        "/api/automation",
        json={"name": "echo-hi", "language": "python", "code": "print('hi from script')", "category": "Test"},
    )
    sid = r.json()["id"]
    run = client.post(f"/api/automation/{sid}/run", json={}).json()
    assert run["status"] == "success"
    assert "hi from script" in run["stdout"]
    assert run["exit_code"] == 0
    assert run["duration_ms"] is not None

    dry = client.post(f"/api/automation/{sid}/run", json={"dry_run": True}).json()
    assert dry["status"] == "dry_run"
    assert "[dry-run]" in dry["stdout"]

    history = client.get(f"/api/automation/{sid}/runs").json()
    assert len(history) == 2
    assert client.get(f"/api/automation/runs/{run['id']}").json()["id"] == run["id"]


def test_cron_and_schedule(client, db_session):
    assert runs_svc.cron_matches("* * * * *", runs_svc.datetime.now())
    assert not runs_svc.cron_matches("0 0 1 1 *", runs_svc.datetime.now())

    r = client.post("/api/automation", json={"name": "sched", "language": "python", "code": "print(1)", "category": "Test"})
    sid = r.json()["id"]
    s = client.post("/api/automation/schedules", json={"script_id": sid, "cron": "* * * * *"}).json()
    ran = runs_svc.run_due(db_session, runs_svc.datetime.now())
    assert ran >= 1
    rows = client.get(f"/api/automation/{sid}/runs").json()
    assert any(x["mode"] == "schedule" for x in rows)
    client.delete(f"/api/automation/schedules/{s['id']}")
