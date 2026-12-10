from fastapi import APIRouter, Depends, Request
from app.api.routes.auth import _current, audit
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.common import Page
from app.schemas.monitoring import MetricOut, MonitoringCheckOut, ServiceCreate, ServiceOut, ServiceUpdate
from app.services import monitoring as svc
from app.services.metrics import SimulatedMetricsProvider
from app.models.monitoring import Metric

router = APIRouter(prefix="/monitoring")


@router.get("/services", response_model=list[ServiceOut])
def list_services(search: str | None = None, enabled: bool | None = None, db: Session = Depends(get_db)):
    out = []
    for s in svc.list_services(db, search, enabled):
        summary = svc.service_summary(db, s)
        out.append(ServiceOut.model_validate({
            **{c: getattr(s, c) for c in ("id", "name", "url", "description", "interval_seconds",
                                           "expected_status", "timeout_seconds", "enabled", "is_demo",
                                           "created_at", "updated_at")},
            "last_check": summary["last_check"],
            "uptime_pct": summary["uptime_pct"],
        }))
    return out


@router.post("/services", response_model=ServiceOut, status_code=201)
def create_service(data: ServiceCreate, db: Session = Depends(get_db)):
    return ServiceOut.model_validate(svc.create_service(db, data))


@router.get("/services/{service_id}", response_model=ServiceOut)
def get_service(service_id: int, db: Session = Depends(get_db)):
    s = svc.get_service(db, service_id)
    summary = svc.service_summary(db, s)
    return ServiceOut.model_validate({
        **{c: getattr(s, c) for c in ("id", "name", "url", "description", "interval_seconds",
                                       "expected_status", "timeout_seconds", "enabled", "is_demo",
                                       "created_at", "updated_at")},
        "last_check": summary["last_check"],
        "uptime_pct": summary["uptime_pct"],
    })


@router.put("/services/{service_id}", response_model=ServiceOut)
def update_service(service_id: int, data: ServiceUpdate, request: Request, db: Session = Depends(get_db)):
    audit(db, _current(request, db), "service.update", "service", service_id, f"enabled={data.enabled}" if data.enabled is not None else None)
    return ServiceOut.model_validate(svc.update_service(db, service_id, data))


@router.delete("/services/{service_id}", status_code=204)
def delete_service(service_id: int, db: Session = Depends(get_db)):
    svc.delete_service(db, service_id)


@router.get("/services/{service_id}/checks", response_model=list[MonitoringCheckOut])
def checks(service_id: int, limit: int = 50, db: Session = Depends(get_db)):
    return [MonitoringCheckOut.model_validate(c) for c in svc.recent_checks(db, service_id, limit)]


@router.post("/services/{service_id}/check", response_model=MonitoringCheckOut)
def check_now(service_id: int, db: Session = Depends(get_db)):
    return MonitoringCheckOut.model_validate(svc.run_check(db, svc.get_service(db, service_id)))


@router.get("/metrics", response_model=Page[MetricOut])
def metrics(
    kind: str = "cpu",
    asset_id: int | None = None,
    hours: int = 24,
    page: int = 1,
    page_size: int = 500,
    cursor: int | None = None,
    db: Session = Depends(get_db),
):
    from datetime import datetime, timedelta, timezone

    since = datetime.now(timezone.utc) - timedelta(hours=hours)
    q = db.query(Metric).filter(Metric.kind == kind, Metric.timestamp >= since)
    if asset_id is not None:
        q = q.filter(Metric.asset_id == asset_id)
    if cursor is not None:
        q = q.filter(Metric.id < cursor)
    total = q.count()
    rows = q.order_by(Metric.id.desc()).limit(page_size).all()
    next_cursor = rows[-1].id if rows else None
    return Page[MetricOut](
        items=[MetricOut.model_validate(m) for m in rows],
        total=total, page=page, page_size=page_size, pages=max(1, -(-total // page_size)),
        next_cursor=next_cursor,
    )


@router.get("/metrics/latest", response_model=list[MetricOut])
def latest_metrics(kind: str = "cpu", db: Session = Depends(get_db)):
    rows = db.query(Metric).filter(Metric.kind == kind).order_by(Metric.timestamp.desc()).limit(24).all()
    return [MetricOut.model_validate(m) for m in rows]
