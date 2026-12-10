from datetime import datetime

from pydantic import BaseModel, Field


class AlertRuleIn(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    metric: str = Field(pattern="^(cpu|memory|disk|latency|service_down)$")
    threshold: float
    comparison: str = Field(default="gt", pattern="^(gt|lt)$")
    window_minutes: int = Field(default=5, ge=1, le=1440)
    channel: str = Field(default="none", pattern="^(none|webhook|email|telegram)$")
    target: str | None = None
    severity: str = Field(default="medium", pattern="^(critical|high|medium|low)$")
    resolve_after: int = Field(default=2, ge=1, le=10)
    asset_id: int | None = None
    enabled: bool = True


class AlertRuleOut(BaseModel):
    id: int
    name: str
    metric: str
    threshold: float
    comparison: str
    window_minutes: int
    channel: str
    target: str | None
    severity: str
    resolve_after: int
    asset_id: int | None
    enabled: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class NotificationOut(BaseModel):
    id: int
    rule_id: int | None
    channel: str
    target: str | None
    status: str
    detail: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class MetricIn(BaseModel):
    asset_id: int | None = None
    kind: str = Field(pattern="^(cpu|memory|disk|network_in|network_out)$")
    value: float
    timestamp: datetime | None = None
