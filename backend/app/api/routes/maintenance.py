from fastapi import APIRouter, Depends, Request
from app.api.routes.auth import _current, audit
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.maintenance import MaintenanceStatus
from app.schemas.maintenance import MaintenanceCreate, MaintenanceOut, MaintenanceUpdate
from app.services import maintenance as svc

router = APIRouter(prefix="/maintenance")


@router.get("", response_model=list[MaintenanceOut])
def list_windows(status: MaintenanceStatus | None = None, upcoming: bool = False,
                 db: Session = Depends(get_db)):
    return [MaintenanceOut.model_validate(w) for w in svc.list_windows(db, status, upcoming)]


@router.post("", response_model=MaintenanceOut, status_code=201)
def create_window(data: MaintenanceCreate, request: Request, db: Session = Depends(get_db)):
    audit(db, _current(request, db), "maintenance.create", "maintenance_window", None, data.title)
    return MaintenanceOut.model_validate(svc.create_window(db, data))


@router.get("/{window_id}", response_model=MaintenanceOut)
def get_window(window_id: int, db: Session = Depends(get_db)):
    return MaintenanceOut.model_validate(svc.get_window(db, window_id))


@router.put("/{window_id}", response_model=MaintenanceOut)
def update_window(window_id: int, data: MaintenanceUpdate, db: Session = Depends(get_db)):
    return MaintenanceOut.model_validate(svc.update_window(db, window_id, data))


@router.delete("/{window_id}", status_code=204)
def delete_window(window_id: int, db: Session = Depends(get_db)):
    svc.delete_window(db, window_id)
