from datetime import datetime, timedelta, timezone

from app.services import retention
from app.models.infra import AssetType


def test_downsample_and_retention(db_session):
    from app.models.infra import Asset
    from app.models.monitoring import Metric

    asset = Asset(name="retention-probe", asset_type=AssetType.PHYSICAL_SERVER)
    db_session.add(asset)
    db_session.commit()
    now = datetime.now(timezone.utc)
    old = now - timedelta(days=10)
    for i in range(24):
        db_session.add(Metric(asset_id=asset.id, kind="cpu", value=50.0 + i, timestamp=old + timedelta(hours=i)))
    db_session.add(Metric(asset_id=asset.id, kind="cpu", value=1.0, timestamp=now - timedelta(days=40)))
    db_session.commit()

    result = retention.downsample(db_session, now=now)
    assert result["hourly"] >= 1
    assert result["raw_collapsed"] >= 1
    assert db_session.query(Metric).filter(Metric.timestamp < now - timedelta(days=30)).count() == 0
    hourly = db_session.query(Metric).filter(Metric.kind == "cpu_1h").count()
    assert hourly >= 1
    raw_old = db_session.query(Metric).filter(Metric.kind == "cpu", Metric.timestamp < now - timedelta(days=7)).count()
    assert raw_old == 0


def test_soft_delete_restore_purge(client, db_session):
    created = client.post("/api/assets", json={"name": "trash-me", "asset_type": "physical_server"}).json()
    aid = created["id"]
    assert client.delete(f"/api/assets/{aid}").status_code == 204
    visible = client.get("/api/assets?search=trash-me").json()["items"]
    assert not visible
    trashed = client.get("/api/assets?deleted=true&search=trash-me").json()["items"]
    assert len(trashed) == 1
    assert client.post(f"/api/assets/{aid}/restore").status_code == 200
    assert client.get("/api/assets?search=trash-me").json()["items"]
    client.delete(f"/api/assets/{aid}?purge=true")
    assert not client.get("/api/assets?deleted=true&search=trash-me").json()["items"]


def test_export_json(client):
    rows = client.get("/api/assets/export/json").json()
    assert isinstance(rows, list) and rows


def test_check_constraint(db_session):
    import pytest

    from app.models.alerts import AlertRule

    db_session.add(AlertRule(name="neg", metric="cpu", threshold=-1, comparison="gt", window_minutes=5, channel="none", severity="medium"))
    with pytest.raises(Exception):
        db_session.commit()


def test_cli_verify():
    from app import cli

    assert cli.main(["verify"]) == 0
