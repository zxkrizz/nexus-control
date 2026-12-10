from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.services.dashboard import dashboard

router = APIRouter(prefix="/dashboard")


@router.get("")
def get_dashboard(db: Session = Depends(get_db)):
    return dashboard(db)
