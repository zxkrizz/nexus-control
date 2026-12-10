from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.incidents import IncidentSeverity, IncidentStatus


class IncidentBase(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    description: str = ""
    severity: IncidentSeverity = IncidentSeverity.MEDIUM
    status: IncidentStatus = IncidentStatus.OPEN
    asset_ids: list[int] = Field(default_factory=list)
    root_cause: str | None = None
    resolution_notes: str | None = None


class IncidentCreate(IncidentBase):
    pass


class IncidentUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=256)
    description: str | None = None
    severity: IncidentSeverity | None = None
    status: IncidentStatus | None = None
    asset_ids: list[int] | None = None
    root_cause: str | None = None
    resolution_notes: str | None = None
    update_message: str | None = None


class IncidentUpdateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    incident_id: int
    message: str
    status: IncidentStatus | None
    created_at: datetime


class IncidentOut(IncidentBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    started_at: datetime
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime


class IncidentDetail(IncidentOut):
    updates: list[IncidentUpdateOut] = Field(default_factory=list)
