from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.infra import Asset, AssetStatus, AssetType, Container
from app.models.incidents import Incident, IncidentStatus
from app.models.maintenance import MaintenanceStatus, MaintenanceWindow
from app.models.monitoring import Metric, MonitoringCheck, Service
from app.services.monitoring import uptime_pct

OPEN = (IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.MONITORING)


def dashboard(db: Session) -> dict:
    assets = db.query(Asset).all()
    by_type = {t.value: sum(1 for a in assets if a.asset_type == t) for t in AssetType}
    by_status = {s.value: sum(1 for a in assets if a.status == s) for s in AssetStatus}
    health = {
        "healthy": by_status[AssetStatus.ONLINE.value],
        "degraded": by_status[AssetStatus.DEGRADED.value],
        "critical": by_status[AssetStatus.OFFLINE.value] + by_status[AssetStatus.RETIRED.value],
        "maintenance": by_status[AssetStatus.MAINTENANCE.value],
    }
    total_ram = sum(a.ram_gb or 0 for a in assets)
    total_storage = sum(a.storage_gb or 0 for a in assets)
    used_storage = sum((a.storage_gb or 0) * 0.62 for a in assets)

    services = db.query(Service).filter(Service.enabled == True).all()  # noqa: E712
    since_uptime = datetime.now(timezone.utc) - timedelta(hours=24)
    checks = (
        db.query(MonitoringCheck)
        .filter(
            MonitoringCheck.service_id.in_([s.id for s in services]),
            MonitoringCheck.timestamp >= since_uptime,
        )
        .order_by(MonitoringCheck.id.desc())
        .all()
    )
    last_by_service: dict[int, MonitoringCheck] = {}
    totals: dict[int, list[bool]] = {}
    for c in checks:
        if c.service_id not in last_by_service:
            last_by_service[c.service_id] = c
        totals.setdefault(c.service_id, []).append(c.success)
    service_states = []
    for svc in services:
        last = last_by_service.get(svc.id)
        succ = totals.get(svc.id)
        service_states.append({
            "id": svc.id, "name": svc.name, "url": svc.url,
            "status": "up" if last and last.success else ("down" if last else "unknown"),
            "response_time_ms": last.response_time_ms if last else None,
            "uptime_pct": (sum(1 for s in succ if s) / len(succ) * 100) if succ else None,
            "is_demo": svc.is_demo,
        })

    now = datetime.now(timezone.utc)
    recent_assets = sorted(assets, key=lambda a: a.updated_at, reverse=True)[:6]
    recent_incidents = db.query(Incident).order_by(Incident.started_at.desc()).limit(5).all()
    upcoming = (
        db.query(MaintenanceWindow)
        .filter(MaintenanceWindow.starts_at >= now, MaintenanceWindow.status == MaintenanceStatus.SCHEDULED)
        .order_by(MaintenanceWindow.starts_at)
        .limit(5)
        .all()
    )

    # Latest CPU/memory snapshot across assets (simulated source).
    def latest(kind: str):
        rows = (
            db.query(Metric)
            .filter(Metric.kind == kind)
            .order_by(Metric.timestamp.desc())
            .limit(200)
            .all()
        )
        if not rows:
            return None
        return round(sum(r.value for r in rows) / len(rows), 1)

    cpu_hist = _history(db, "cpu", 24)
    mem_hist = _history(db, "memory", 24)

    return {
        "counts": {
            "total_assets": len(assets),
            "by_type": by_type,
            "containers": db.query(Container).count(),
            "services": len(services),
            "services_up": sum(1 for s in service_states if s["status"] == "up"),
        },
        "resources": {
            "total_ram_gb": round(total_ram, 1),
            "total_storage_gb": round(total_storage, 1),
            "used_storage_gb": round(used_storage, 1),
            "available_storage_gb": round(total_storage - used_storage, 1),
            "cpu_pct": latest("cpu"),
            "memory_pct": latest("memory"),
        },
        "health": health,
        "cpu_history": cpu_hist,
        "memory_history": mem_hist,
        "recent_assets": [
            {"id": a.id, "name": a.name, "asset_type": a.asset_type.value, "status": a.status.value,
             "updated_at": a.updated_at.isoformat(), "is_demo": a.is_demo}
            for a in recent_assets
        ],
        "recent_incidents": [
            {"id": i.id, "title": i.title, "severity": i.severity.value, "status": i.status.value,
             "started_at": i.started_at.isoformat()}
            for i in recent_incidents
        ],
        "service_states": service_states,
        "upcoming_maintenance": [
            {"id": m.id, "title": m.title, "starts_at": m.starts_at.isoformat(), "ends_at": m.ends_at.isoformat()}
            for m in upcoming
        ],
        "open_incidents": db.query(Incident).filter(Incident.status.in_(OPEN)).count(),
    }


def _history(db: Session, kind: str, hours: int) -> list[dict]:
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    rows = (
        db.query(Metric)
        .filter(Metric.kind == kind, Metric.timestamp >= since)
        .order_by(Metric.timestamp)
        .all()
    )
    # downsample to ~48 points
    if len(rows) > 48:
        step = len(rows) // 48
        rows = rows[::step]
    return [{"timestamp": r.timestamp.isoformat(), "value": r.value} for r in rows]
