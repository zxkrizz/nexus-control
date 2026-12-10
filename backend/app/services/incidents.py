from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.incidents import Incident, IncidentSeverity, IncidentStatus, IncidentUpdate
from app.schemas.incidents import IncidentCreate, IncidentUpdateIn

OPEN_STATUSES = (IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.MONITORING)


def list_incidents(db: Session, status: IncidentStatus | None = None, severity: IncidentSeverity | None = None, search: str | None = None):
    q = db.query(Incident)
    if status:
        q = q.filter(Incident.status == status)
    if severity:
        q = q.filter(Incident.severity == severity)
    if search:
        q = q.filter(Incident.title.ilike(f"%{search}%"))
    return q.order_by(Incident.started_at.desc()).all()


def get_incident(db: Session, incident_id: int) -> Incident:
    inc = db.query(Incident).filter(Incident.id == incident_id).first()
    if not inc:
        raise HTTPException(404, "Incident not found")
    return inc


def create_incident(db: Session, data: IncidentCreate) -> Incident:
    inc = Incident(**data.model_dump())
    db.add(inc)
    db.flush()
    db.add(IncidentUpdate(incident_id=inc.id, message="Incident created", status=inc.status))
    db.commit()
    db.refresh(inc)
    return inc


def update_incident(db: Session, incident_id: int, data: IncidentUpdateIn) -> Incident:
    inc = get_incident(db, incident_id)
    payload = data.model_dump(exclude_unset=True)
    message = payload.pop("update_message", None)
    prev_status = inc.status
    for k, v in payload.items():
        setattr(inc, k, v)
    if data.status == IncidentStatus.RESOLVED and inc.resolved_at is None:
        inc.resolved_at = datetime.now(timezone.utc)
    if data.status and data.status != prev_status:
        db.add(IncidentUpdate(
            incident_id=inc.id,
            message=message or f"Status changed: {prev_status.value} -> {data.status.value}",
            status=data.status,
        ))
    elif message:
        db.add(IncidentUpdate(incident_id=inc.id, message=message, status=inc.status))
    db.commit()
    db.refresh(inc)
    return inc


def delete_incident(db: Session, incident_id: int) -> None:
    inc = get_incident(db, incident_id)
    db.delete(inc)
    db.commit()


def stats(db: Session) -> dict:
    incs = db.query(Incident).all()
    open_count = sum(1 for i in incs if i.status in OPEN_STATUSES)
    by_sev = {s.value: sum(1 for i in incs if i.severity == s and i.status in OPEN_STATUSES) for s in IncidentSeverity}
    resolved = [i for i in incs if i.status == IncidentStatus.RESOLVED and i.resolved_at]
    mttr_hours = None
    if resolved:
        total = sum((i.resolved_at - i.started_at).total_seconds() for i in resolved)
        mttr_hours = round(total / len(resolved) / 3600, 2)
    return {"total": len(incs), "open": open_count, "by_severity": by_sev, "mttr_hours": mttr_hours}
