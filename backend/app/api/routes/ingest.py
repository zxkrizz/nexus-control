from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.monitoring import Metric
from app.schemas.alerts import MetricIn
from app.services import alerts as alert_svc

router = APIRouter(prefix="/ingest")


@router.post("/metrics", status_code=201)
def ingest_metrics(data: MetricIn, db: Session = Depends(get_db)):
    metric = Metric(
        asset_id=data.asset_id,
        kind=data.kind,
        value=data.value,
        timestamp=data.timestamp,
    )
    db.add(metric)
    db.commit()
    alert_svc.evaluate(db)
    return {"ok": True, "kind": data.kind, "value": data.value}
