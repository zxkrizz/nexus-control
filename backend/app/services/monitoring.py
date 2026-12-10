import time
from datetime import datetime, timedelta, timezone

import httpx
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.monitoring import MonitoringCheck, Service
from app.schemas.monitoring import ServiceCreate, ServiceUpdate
from app.services.url_policy import validate_target_url


def list_services(db: Session, search: str | None = None, enabled: bool | None = None):
    q = db.query(Service)
    if search:
        q = q.filter(Service.name.ilike(f"%{search}%"))
    if enabled is not None:
        q = q.filter(Service.enabled == enabled)
    return q.order_by(Service.name).all()


def get_service(db: Session, service_id: int) -> Service:
    svc = db.query(Service).filter(Service.id == service_id).first()
    if not svc:
        raise HTTPException(404, "Service not found")
    return svc


def create_service(db: Session, data: ServiceCreate) -> Service:
    allowed, reason = validate_target_url(data.url)
    if not allowed:
        raise HTTPException(422, f"URL rejected by monitoring policy: {reason}")
    if db.query(Service).filter(Service.name == data.name).first():
        raise HTTPException(409, f"Service '{data.name}' already exists")
    svc = Service(**data.model_dump())
    db.add(svc)
    db.commit()
    db.refresh(svc)
    return svc


def update_service(db: Session, service_id: int, data: ServiceUpdate) -> Service:
    svc = get_service(db, service_id)
    payload = data.model_dump(exclude_unset=True)
    if "url" in payload:
        allowed, reason = validate_target_url(payload["url"])
        if not allowed:
            raise HTTPException(422, f"URL rejected by monitoring policy: {reason}")
    if "name" in payload and payload["name"] != svc.name:
        if db.query(Service).filter(Service.name == payload["name"]).first():
            raise HTTPException(409, f"Service '{payload['name']}' already exists")
    for k, v in payload.items():
        setattr(svc, k, v)
    db.commit()
    db.refresh(svc)
    return svc


def delete_service(db: Session, service_id: int) -> None:
    svc = get_service(db, service_id)
    db.delete(svc)
    db.commit()


def run_check(db: Session, svc: Service, simulated: bool = False, simulated_result: dict | None = None) -> MonitoringCheck:
    if simulated:
        res = simulated_result or {"success": True, "response_time_ms": 42.0, "http_status": svc.expected_status, "error": None}
        check = MonitoringCheck(
            service_id=svc.id, timestamp=datetime.now(timezone.utc),
            response_time_ms=res.get("response_time_ms"), http_status=res.get("http_status"),
            success=res["success"], error=res.get("error"), is_simulated=True,
        )
        db.add(check)
        db.commit()
        db.refresh(check)
        return check

    start = time.perf_counter()
    try:
        resp = httpx.get(svc.url, timeout=svc.timeout_seconds, follow_redirects=True)
        elapsed = (time.perf_counter() - start) * 1000
        success = resp.status_code == svc.expected_status
        check = MonitoringCheck(
            service_id=svc.id, timestamp=datetime.now(timezone.utc),
            response_time_ms=round(elapsed, 2), http_status=resp.status_code,
            success=success, error=None if success else f"Expected {svc.expected_status}, got {resp.status_code}",
        )
    except Exception as exc:  # noqa: BLE001
        elapsed = (time.perf_counter() - start) * 1000
        check = MonitoringCheck(
            service_id=svc.id, timestamp=datetime.now(timezone.utc),
            response_time_ms=round(elapsed, 2), http_status=None,
            success=False, error=f"{type(exc).__name__}: {exc}",
        )
    db.add(check)
    db.commit()
    db.refresh(check)
    return check


def recent_checks(db: Session, service_id: int, limit: int = 50) -> list[MonitoringCheck]:
    get_service(db, service_id)
    return (
        db.query(MonitoringCheck)
        .filter(MonitoringCheck.service_id == service_id)
        .order_by(MonitoringCheck.timestamp.desc())
        .limit(limit)
        .all()
    )


def uptime_pct(db: Session, service_id: int, hours: int = 24) -> float | None:
    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    checks = (
        db.query(MonitoringCheck)
        .filter(MonitoringCheck.service_id == service_id, MonitoringCheck.timestamp >= since)
        .all()
    )
    if not checks:
        return None
    return round(100.0 * sum(1 for c in checks if c.success) / len(checks), 2)


def service_summary(db: Session, svc: Service) -> dict:
    last = (
        db.query(MonitoringCheck)
        .filter(MonitoringCheck.service_id == svc.id)
        .order_by(MonitoringCheck.timestamp.desc())
        .first()
    )
    return {
        "service": svc,
        "last_check": last,
        "uptime_pct": uptime_pct(db, svc.id),
    }
