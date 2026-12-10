from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.alerts import AlertRule, AlertState, Notification
from app.schemas.alerts import AlertRuleIn, AlertRuleOut, NotificationOut
from app.schemas.common import Page
from app.services import alerts as svc

router = APIRouter(prefix="/alerts")


@router.get("", response_model=list[AlertRuleOut])
def list_rules(db: Session = Depends(get_db)):
    return db.query(AlertRule).order_by(AlertRule.id).all()


@router.post("", response_model=AlertRuleOut, status_code=201)
def create_rule(data: AlertRuleIn, db: Session = Depends(get_db)):
    rule = AlertRule(**data.model_dump())
    db.add(rule)
    db.commit()
    return rule


@router.put("/{rule_id}", response_model=AlertRuleOut)
def update_rule(rule_id: int, data: AlertRuleIn, db: Session = Depends(get_db)):
    rule = db.get(AlertRule, rule_id)
    for k, v in data.model_dump().items():
        setattr(rule, k, v)
    db.commit()
    return rule


@router.delete("/{rule_id}", status_code=204)
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(AlertRule, rule_id)
    if rule:
        db.delete(rule)
        db.commit()


@router.post("/{rule_id}/test")
def test_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(AlertRule, rule_id)
    if not rule:
        raise HTTPException(404, "Rule not found")
    return svc.assess(db, rule)


@router.get("/{rule_id}/states")
def rule_states(rule_id: int, db: Session = Depends(get_db)):
    return db.query(AlertState).filter(AlertState.rule_id == rule_id).all()


@router.get("/notifications", response_model=Page[NotificationOut])
def list_notifications(page: int = 1, page_size: int = 50, db: Session = Depends(get_db)):
    q = db.query(Notification).order_by(Notification.id.desc())
    total = q.count()
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return Page[NotificationOut](
        items=[NotificationOut.model_validate(n) for n in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, -(-total // page_size)),
    )
