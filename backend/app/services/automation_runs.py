import subprocess
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from app.models.automation import ScriptRun, ScriptSchedule
from app.models.automation import AutomationScript


def _command(language: str, code: str) -> list[str]:
    if language == "python":
        path = Path(tempfile.gettempdir()) / f"nexus-script-{int(time.time()*1000)}.py"
        path.write_text(code)
        return [sys.executable, str(path)]
    if language == "powershell":
        return ["powershell", "-NoProfile", "-Command", code]
    return ["bash", "-c", code]


def execute(db: Session, script: AutomationScript, code: str, mode: str, triggered_by: str) -> ScriptRun:
    run = ScriptRun(script_id=script.id, mode=mode, status="running", triggered_by=triggered_by)
    db.add(run)
    db.commit()
    if mode == "dry_run":
        run.status = "dry_run"
        run.stdout = f"[dry-run] would execute: {' '.join(_command(script.language, code))}"
        run.exit_code = 0
        run.finished_at = datetime.now(run.started_at.tzinfo)
        db.commit()
        return run
    start = time.time()
    try:
        proc = subprocess.run(_command(script.language, code), capture_output=True, text=True, timeout=60)
        run.exit_code = proc.returncode
        run.stdout = proc.stdout[-20000:]
        run.stderr = proc.stderr[-20000:]
        run.status = "success" if proc.returncode == 0 else "failed"
    except subprocess.TimeoutExpired:
        run.status = "timeout"
        run.exit_code = -1
        run.stderr = "timed out after 60s"
    run.duration_ms = int((time.time() - start) * 1000)
    run.finished_at = datetime.now(run.started_at.tzinfo)
    db.commit()
    return run


def cron_matches(expr: str, when: datetime) -> bool:
    fields = expr.split()
    if len(fields) != 5:
        return False
    minute, hour, dom, month, dow = fields
    def match(field: str, value: int) -> bool:
        for part in field.split(","):
            if part == "*":
                return True
            if part.startswith("*/"):
                if value % int(part[2:]) == 0:
                    return True
                continue
            if "-" in part:
                lo, hi = part.split("-")
                if int(lo) <= value <= int(hi):
                    return True
                continue
            if value == int(part):
                return True
        return False
    return (
        match(minute, when.minute)
        and match(hour, when.hour)
        and match(dom, when.day)
        and match(month, when.month)
        and match(dow, when.weekday())
    )


def run_due(db: Session, now: datetime) -> int:
    ran = 0
    for sched in db.query(ScriptSchedule).filter(ScriptSchedule.enabled.is_(True)).all():
        if not cron_matches(sched.cron, now):
            continue
        if sched.last_run_at and sched.last_run_at >= now.replace(second=0, microsecond=0):
            continue
        script = db.get(AutomationScript, sched.script_id)
        if not script:
            continue
        execute(db, script, script.code, "schedule", "schedule")
        sched.last_run_at = now
        ran += 1
    db.commit()
    return ran
