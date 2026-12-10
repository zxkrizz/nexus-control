from fastapi import APIRouter, Depends, Request
from app.api.routes.auth import _current, audit
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.incidents import IncidentSeverity, IncidentStatus
from app.schemas.incidents import IncidentCreate, IncidentDetail, IncidentOut, IncidentUpdateIn
from app.services import incidents as svc

router = APIRouter(prefix="/incidents")


@router.get("", response_model=list[IncidentOut])
def list_incidents(status: IncidentStatus | None = None, severity: IncidentSeverity | None = None,
                   search: str | None = None, db: Session = Depends(get_db)):
    return [IncidentOut.model_validate(i) for i in svc.list_incidents(db, status, severity, search)]


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    return svc.stats(db)


@router.post("", response_model=IncidentOut, status_code=201)
def create_incident(data: IncidentCreate, request: Request, db: Session = Depends(get_db)):
    inc = svc.create_incident(db, data)
    audit(db, _current(request, db), "incident.create", "incident", inc.id, inc.title)
    return IncidentOut.model_validate(inc)


@router.get("/{incident_id}", response_model=IncidentDetail)
def get_incident(incident_id: int, db: Session = Depends(get_db)):
    return IncidentDetail.model_validate(svc.get_incident(db, incident_id))


@router.put("/{incident_id}", response_model=IncidentOut)
def update_incident(incident_id: int, data: IncidentUpdateIn, request: Request, db: Session = Depends(get_db)):
    audit(db, _current(request, db), "incident.update", "incident", incident_id, data.status.value if data.status else None)
    return IncidentOut.model_validate(svc.update_incident(db, incident_id, data))


@router.delete("/{incident_id}", status_code=204)
def delete_incident(incident_id: int, db: Session = Depends(get_db)):
    svc.delete_incident(db, incident_id)
