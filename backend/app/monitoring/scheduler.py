import asyncio
import logging
from datetime import datetime, timedelta, timezone

from app.core.config import settings
from app.database import SessionLocal
from app.models.monitoring import Service
from app.services import alerts as alert_svc
from app.services import automation_runs as runs_svc
from app.services import events as events_svc
from app.services import retention
from app.services.metrics import SimulatedMetricsProvider, record_metrics
from app.services.monitoring import run_check
from app.services.url_policy import validate_target_url

log = logging.getLogger("nexus.monitoring")
provider = SimulatedMetricsProvider()


async def monitoring_loop(stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            await asyncio.wait_for(stop.wait(), timeout=settings.monitor_interval_seconds)
            break
        except asyncio.TimeoutError:
            pass
        try:
            run_all_checks()
            tick_metrics()
            events_svc.publish("tick")
            db = SessionLocal()
            try:
                if alert_svc.evaluate(db):
                    events_svc.publish("alert")
                runs_svc.run_due(db, datetime.now(timezone.utc))
                if retention.due(datetime.now(timezone.utc)):
                    retention.downsample(db)
            finally:
                db.close()
        except Exception:  # noqa: BLE001
            log.exception("monitoring tick failed")


def run_all_checks() -> None:
    db = SessionLocal()
    try:
        services = db.query(Service).filter(Service.enabled == True).all()  # noqa: E712
        for svc in services:
            if svc.is_demo:
                # Demo services point at placeholder URLs; simulate unless trusted mode.
                run_check(db, svc, simulated=True,
                          simulated_result={"success": True, "response_time_ms": 18.0 + (svc.id * 7) % 40,
                                            "http_status": svc.expected_status, "error": None})
            else:
                allowed, reason = validate_target_url(svc.url)
                if not allowed:
                    run_check(db, svc, simulated=True,
                              simulated_result={"success": False, "response_time_ms": None,
                                                "http_status": None, "error": f"Policy: {reason}"})
                else:
                    run_check(db, svc)
    finally:
        db.close()


def tick_metrics() -> None:
    db = SessionLocal()
    try:
        from app.models.infra import Asset

        asset_ids = [a.id for a in db.query(Asset.id).limit(12).all()]
        if asset_ids:
            record_metrics(db, provider, asset_ids)
    finally:
        db.close()


def seed_metric_history() -> None:
    """Backfill 24h of simulated metrics on first launch."""
    db = SessionLocal()
    try:
        from app.models.infra import Asset
        from app.models.monitoring import Metric

        if db.query(Metric.id).first():
            return
        asset_ids = [a.id for a in db.query(Asset.id).limit(12).all()]
        now = datetime.now(timezone.utc)
        for asset_id in asset_ids:
            for kind in ("cpu", "memory", "disk", "network_in", "network_out"):
                for ts, val in provider.history(asset_id, kind, 60, timedelta(minutes=24)):
                    db.add(Metric(asset_id=asset_id, kind=kind, value=val, timestamp=ts, source="simulated"))
        db.commit()
    finally:
        db.close()
