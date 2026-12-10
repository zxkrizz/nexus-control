import json
import smtplib
import urllib.request
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.alerts import AlertRule, AlertState, Notification
from app.models.incidents import IncidentSeverity, IncidentStatus
from app.models.monitoring import Metric, MonitoringCheck, Service
from app.schemas.incidents import IncidentCreate, IncidentUpdateIn
from app.services import incidents as inc_svc


def _now() -> datetime:
    return datetime.now(timezone.utc)


def send_notification(rule: AlertRule, title: str, body: str) -> tuple[str, str | None]:
    if rule.channel == "none" or not rule.target:
        return "skipped", None
    try:
        if rule.channel == "webhook":
            req = urllib.request.Request(
                rule.target,
                data=json.dumps({"title": title, "body": body}).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                return "sent", str(resp.status)
        if rule.channel == "email":
            msg = f"Subject: {title}\n\n{body}"
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=5) as smtp:
                if settings.smtp_user:
                    smtp.starttls()
                    smtp.login(settings.smtp_user, settings.smtp_password)
                smtp.sendmail(settings.smtp_from, [rule.target], msg)
            return "sent", rule.target
        if rule.channel == "telegram":
            req = urllib.request.Request(
                f"https://api.telegram.org/bot{settings.telegram_token}/sendMessage",
                data=json.dumps({"chat_id": settings.telegram_chat, "text": f"{title}\n{body}"}).encode(),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                return "sent", str(resp.status)
    except Exception as exc:  # noqa: BLE001 - notification failures must not break evaluation
        return "failed", str(exc)[:200]
    return "skipped", None


def _log(db: Session, rule: AlertRule, status: str, detail: str | None) -> None:
    db.add(Notification(rule_id=rule.id, channel=rule.channel, target=rule.target, status=status, detail=detail))
    db.commit()


def _window_value(db: Session, rule: AlertRule, subject: str) -> float | None:
    since = _now() - timedelta(minutes=rule.window_minutes)
    if rule.metric in ("cpu", "memory", "disk"):
        asset_id = int(subject.split(":")[1])
        rows = (
            db.query(Metric)
            .filter(Metric.asset_id == asset_id, Metric.kind == rule.metric, Metric.timestamp >= since)
            .all()
        )
        if not rows:
            return None
        return sum(r.value for r in rows) / len(rows)
    if rule.metric == "latency":
        service_id = int(subject.split(":")[1])
        rows = (
            db.query(MonitoringCheck)
            .filter(
                MonitoringCheck.service_id == service_id,
                MonitoringCheck.timestamp >= since,
                MonitoringCheck.response_time_ms.isnot(None),
            )
            .all()
        )
        if not rows:
            return None
        return sum(r.response_time_ms for r in rows) / len(rows)
    return None


def _service_down(db: Session, rule: AlertRule, subject: str) -> bool:
    since = _now() - timedelta(minutes=rule.window_minutes)
    service_id = int(subject.split(":")[1])
    return (
        db.query(MonitoringCheck)
        .filter(
            MonitoringCheck.service_id == service_id,
            MonitoringCheck.timestamp >= since,
            MonitoringCheck.success.is_(False),
        )
        .first()
        is not None
    )


def _subjects(db: Session, rule: AlertRule) -> list[str]:
    if rule.asset_id:
        return [f"asset:{rule.asset_id}"]
    if rule.metric in ("cpu", "memory", "disk"):
        q = db.query(Metric.asset_id).filter(Metric.kind == rule.metric, Metric.asset_id.isnot(None)).distinct()
        return [f"asset:{r[0]}" for r in q.all()]
    services = db.query(Service).all()
    return [f"service:{s.id}" for s in services]


def _breached(db: Session, rule: AlertRule, subject: str) -> bool:
    if rule.metric == "service_down":
        return _service_down(db, rule, subject)
    value = _window_value(db, rule, subject)
    if value is None:
        return False
    return value > rule.threshold if rule.comparison == "gt" else value < rule.threshold


def assess(db: Session, rule: AlertRule) -> list[dict]:
    """Per-subject breach report without mutating state (used by /alerts/{id}/test)."""
    out = []
    for subject in _subjects(db, rule):
        if rule.metric == "service_down":
            value = None
            breached = _service_down(db, rule, subject)
        else:
            value = _window_value(db, rule, subject)
            breached = value is not None and (
                value > rule.threshold if rule.comparison == "gt" else value < rule.threshold
            )
        out.append({"subject": subject, "value": value, "breached": breached})
    return out


def evaluate(db: Session) -> int:
    """Evaluate all enabled rules; create/resolve incidents and notify. Returns transitions."""
    transitions = 0
    for rule in db.query(AlertRule).filter(AlertRule.enabled.is_(True)).all():
        for row in assess(db, rule):
            subject = row["subject"]
            breached = row["breached"]
            state = (
                db.query(AlertState)
                .filter(AlertState.rule_id == rule.id, AlertState.subject == subject)
                .first()
            )
            if not state:
                state = AlertState(rule_id=rule.id, subject=subject, active=False)
                db.add(state)
                db.commit()
            if breached and not state.active:
                state.active = True
                state.ok_count = 0
                state.triggered_at = _now()
                inc = inc_svc.create_incident(
                    db,
                    IncidentCreate(
                        title=f"[{rule.metric}] {subject} breach: {rule.name}",
                        description=f"Rule '{rule.name}' triggered on {subject} "
                        f"({rule.comparison} {rule.threshold} over {rule.window_minutes}m).",
                        severity=IncidentSeverity(rule.severity),
                        asset_ids=[int(subject.split(":")[1])] if subject.startswith("asset:") else None,
                    ),
                )
                state.incident_id = inc.id
                status, detail = send_notification(rule, f"ALERT {rule.name}", f"{subject} breached threshold.")
                _log(db, rule, status, detail)
                transitions += 1
            elif not breached and state.active:
                state.ok_count += 1
                db.commit()
                if state.ok_count >= rule.resolve_after:
                    state.active = False
                    state.ok_count = 0
                    if state.incident_id:
                        inc_svc.update_incident(
                            db,
                            state.incident_id,
                            IncidentUpdateIn(
                                status=IncidentStatus.RESOLVED,
                                resolution_notes=f"Rule '{rule.name}' recovered on {subject}.",
                            ),
                        )
                    status, detail = send_notification(rule, f"RESOLVED {rule.name}", f"{subject} recovered.")
                    _log(db, rule, status, detail)
                    transitions += 1
            elif breached and state.active:
                state.ok_count = 0
    return transitions
