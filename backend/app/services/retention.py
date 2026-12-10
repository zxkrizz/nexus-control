from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.monitoring import Metric

LAST_RUN: datetime | None = None


def due(now: datetime) -> bool:
    global LAST_RUN
    if LAST_RUN is None or (now - LAST_RUN) >= timedelta(hours=24):
        LAST_RUN = now
        return True
    return False


def downsample(db: Session, now: datetime | None = None) -> dict:
    """Collapse raw metrics older than DOWNSAMPLE_AFTER_DAYS into hourly averages."""
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(days=settings.downsample_after_days)
    rows = (
        db.query(
            Metric.asset_id,
            Metric.kind,
            func.strftime("%Y-%m-%dT%H:00:00", Metric.timestamp).label("hour"),
            func.avg(Metric.value).label("avg"),
            func.count(Metric.id).label("n"),
        )
        .filter(Metric.timestamp < cutoff)
        .group_by(Metric.asset_id, Metric.kind, "hour")
        .all()
    )
    created = 0
    for r in rows:
        hour = datetime.fromisoformat(r.hour).replace(tzinfo=timezone.utc)
        db.add(
            Metric(
                asset_id=r.asset_id,
                kind=f"{r.kind}_1h",
                value=round(float(r.avg), 2),
                timestamp=hour,
            )
        )
        created += 1
    deleted = db.query(Metric).filter(Metric.timestamp < cutoff).delete()
    db.flush()
    purged = db.query(Metric).filter(Metric.timestamp < now - timedelta(days=settings.metric_retention_days)).delete()
    db.commit()
    return {"hourly": created, "raw_collapsed": deleted, "purged": purged}
