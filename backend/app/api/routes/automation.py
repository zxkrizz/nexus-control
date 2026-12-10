from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.automation import AutomationScript, ScriptRun, ScriptSchedule, ScriptVersion
from app.schemas.automation import ScriptCreate, ScriptDetail, ScriptOut, ScriptUpdate
from app.schemas.discovery import RunIn, RunOut, ScheduleIn, ScheduleOut
from app.services import automation as svc
from app.services import automation_runs as runs_svc

router = APIRouter(prefix="/automation")


@router.get("", response_model=list[ScriptOut])
def list_scripts(search: str | None = None, language: str | None = None, category: str | None = None,
                 db: Session = Depends(get_db)):
    return [ScriptOut.model_validate(s) for s in svc.list_scripts(db, search, language, category)]


@router.post("", response_model=ScriptOut, status_code=201)
def create_script(data: ScriptCreate, db: Session = Depends(get_db)):
    return ScriptOut.model_validate(svc.create_script(db, data))


@router.get("/schedules", response_model=list[ScheduleOut])
def list_schedules(db: Session = Depends(get_db)):
    return db.query(ScriptSchedule).all()


@router.post("/schedules", response_model=ScheduleOut, status_code=201)
def create_schedule(data: ScheduleIn, db: Session = Depends(get_db)):
    row = ScriptSchedule(**data.model_dump())
    db.add(row)
    db.commit()
    return row


@router.delete("/schedules/{sched_id}", status_code=204)
def delete_schedule(sched_id: int, db: Session = Depends(get_db)):
    row = db.get(ScriptSchedule, sched_id)
    if row:
        db.delete(row)
        db.commit()


@router.get("/{script_id}", response_model=ScriptDetail)
def get_script(script_id: int, db: Session = Depends(get_db)):
    return ScriptDetail.model_validate(svc.get_script(db, script_id))


@router.put("/{script_id}", response_model=ScriptOut)
def update_script(script_id: int, data: ScriptUpdate, db: Session = Depends(get_db)):
    return ScriptOut.model_validate(svc.update_script(db, script_id, data))


@router.delete("/{script_id}", status_code=204)
def delete_script(script_id: int, db: Session = Depends(get_db)):
    svc.delete_script(db, script_id)


@router.post("/{script_id}/versions/{version}/restore", response_model=ScriptOut)
def restore(script_id: int, version: int, db: Session = Depends(get_db)):
    return ScriptOut.model_validate(svc.restore_version(db, script_id, version))


@router.post("/{script_id}/run", response_model=RunOut)
def run_script(script_id: int, data: RunIn, db: Session = Depends(get_db)):
    script = db.get(AutomationScript, script_id)
    if not script:
        raise HTTPException(404, "Script not found")
    code = script.code
    if data.version_id:
        ver = db.get(ScriptVersion, data.version_id)
        if ver:
            code = ver.code
    return runs_svc.execute(db, script, code, "dry_run" if data.dry_run else "run", "ui")


@router.get("/{script_id}/runs", response_model=list[RunOut])
def script_runs(script_id: int, db: Session = Depends(get_db)):
    return db.query(ScriptRun).filter(ScriptRun.script_id == script_id).order_by(ScriptRun.id.desc()).limit(50).all()


@router.get("/runs/{run_id}", response_model=RunOut)
def run_detail(run_id: int, db: Session = Depends(get_db)):
    row = db.get(ScriptRun, run_id)
    if not row:
        raise HTTPException(404, "Run not found")
    return row
