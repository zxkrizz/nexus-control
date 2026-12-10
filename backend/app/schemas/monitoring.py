from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.monitoring import ServiceStatus


class ServiceBase(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    url: str = Field(min_length=1, max_length=512)
    description: str = ""
    interval_seconds: int = Field(default=60, ge=10, le=3600)
    expected_status: int = Field(default=200, ge=100, le=599)
    timeout_seconds: float = Field(default=5.0, gt=0, le=60)
    enabled: bool = True


class ServiceCreate(ServiceBase):
    pass


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    url: str | None = Field(default=None, min_length=1, max_length=512)
    description: str | None = None
    interval_seconds: int | None = Field(default=None, ge=10, le=3600)
    expected_status: int | None = Field(default=None, ge=100, le=599)
    timeout_seconds: float | None = Field(default=None, gt=0, le=60)
    enabled: bool | None = None


class ServiceOut(ServiceBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    last_check: "MonitoringCheckOut | None" = None
    uptime_pct: float | None = None


class MonitoringCheckOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    service_id: int
    timestamp: datetime
    response_time_ms: float | None
    http_status: int | None
    success: bool
    error: str | None
    is_simulated: bool


ServiceOut.model_rebuild()


class MetricOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    asset_id: int | None
    kind: str
    value: float
    timestamp: datetime
    source: str
