from datetime import datetime

from pydantic import BaseModel, Field


class ScanIn(BaseModel):
    target: str = Field(min_length=1, max_length=128)


class ScanOut(BaseModel):
    id: int
    target: str
    status: str
    found: int
    started_at: datetime
    finished_at: datetime | None

    model_config = {"from_attributes": True}


class CandidateOut(BaseModel):
    id: int
    ip: str
    hostname: str | None
    mac: str | None
    source: str
    asset_id: int | None
    imported: bool

    model_config = {"from_attributes": True}


class ImportIn(BaseModel):
    candidate_ids: list[int]


class RunOut(BaseModel):
    id: int
    script_id: int
    version_id: int | None
    mode: str
    status: str
    exit_code: int | None
    duration_ms: int | None
    stdout: str
    stderr: str
    triggered_by: str
    started_at: datetime
    finished_at: datetime | None

    model_config = {"from_attributes": True}


class RunIn(BaseModel):
    version_id: int | None = None
    dry_run: bool = False


class ScheduleIn(BaseModel):
    script_id: int
    cron: str = Field(min_length=5, max_length=64)
    enabled: bool = True


class ScheduleOut(BaseModel):
    id: int
    script_id: int
    cron: str
    enabled: bool
    last_run_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}
