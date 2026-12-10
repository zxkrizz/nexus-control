from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.maintenance import MaintenanceStatus, MaintenanceWindow
from app.schemas.maintenance import MaintenanceCreate, MaintenanceUpdate


def list_windows(db: Session, status: MaintenanceStatus | None = None, upcoming: bool = False):
    q = db.query(MaintenanceWindow)
    if status:
        q = q.filter(MaintenanceWindow.status == status)
    if upcoming:
        now = datetime.now(timezone.utc)
        q = q.filter(MaintenanceWindow.starts_at >= now, MaintenanceWindow.status == MaintenanceStatus.SCHEDULED)
    return q.order_by(MaintenanceWindow.starts_at).all()


def get_window(db: Session, window_id: int) -> MaintenanceWindow:
    w = db.query(MaintenanceWindow).filter(MaintenanceWindow.id == window_id).first()
    if not w:
        raise HTTPException(404, "Maintenance window not found")
    return w


def create_window(db: Session, data: MaintenanceCreate) -> MaintenanceWindow:
    w = MaintenanceWindow(**data.model_dump())
    db.add(w)
    db.commit()
    db.refresh(w)
    return w


def update_window(db: Session, window_id: int, data: MaintenanceUpdate) -> MaintenanceWindow:
    w = get_window(db, window_id)
    payload = data.model_dump(exclude_unset=True)
    starts = payload.get("starts_at", w.starts_at)
    ends = payload.get("ends_at", w.ends_at)
    if ends <= starts:
        raise HTTPException(422, "ends_at must be after starts_at")
    for k, v in payload.items():
        setattr(w, k, v)
    db.commit()
    db.refresh(w)
    return w


def delete_window(db: Session, window_id: int) -> None:
    w = get_window(db, window_id)
    db.delete(w)
    db.commit()
