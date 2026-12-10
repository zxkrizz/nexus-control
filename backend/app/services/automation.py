from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.automation import AutomationScript, ScriptVersion
from app.schemas.automation import ScriptCreate, ScriptUpdate


def list_scripts(db: Session, search: str | None = None, language: str | None = None, category: str | None = None):
    q = db.query(AutomationScript)
    if search:
        like = f"%{search.lower()}%"
        q = q.filter(or_(AutomationScript.name.ilike(like), AutomationScript.description.ilike(like), AutomationScript.code.ilike(like)))
    if language:
        q = q.filter(AutomationScript.language == language)
    if category:
        q = q.filter(AutomationScript.category == category)
    return q.order_by(AutomationScript.updated_at.desc()).all()


def get_script(db: Session, script_id: int) -> AutomationScript:
    s = db.query(AutomationScript).filter(AutomationScript.id == script_id).first()
    if not s:
        raise HTTPException(404, "Script not found")
    return s


def create_script(db: Session, data: ScriptCreate) -> AutomationScript:
    s = AutomationScript(**data.model_dump(), version=1)
    db.add(s)
    db.flush()
    db.add(ScriptVersion(script_id=s.id, version=1, code=s.code))
    db.commit()
    db.refresh(s)
    return s


def update_script(db: Session, script_id: int, data: ScriptUpdate) -> AutomationScript:
    s = get_script(db, script_id)
    payload = data.model_dump(exclude_unset=True)
    code_changed = "code" in payload and payload["code"] != s.code
    for k, v in payload.items():
        setattr(s, k, v)
    if code_changed:
        s.version += 1
        db.add(ScriptVersion(script_id=s.id, version=s.version, code=s.code))
    db.commit()
    db.refresh(s)
    return s


def delete_script(db: Session, script_id: int) -> None:
    s = get_script(db, script_id)
    db.delete(s)
    db.commit()


def restore_version(db: Session, script_id: int, version: int) -> AutomationScript:
    s = get_script(db, script_id)
    rev = db.query(ScriptVersion).filter(ScriptVersion.script_id == script_id, ScriptVersion.version == version).first()
    if not rev:
        raise HTTPException(404, "Version not found")
    s.code = rev.code
    s.version += 1
    db.add(ScriptVersion(script_id=s.id, version=s.version, code=s.code))
    db.commit()
    db.refresh(s)
    return s
