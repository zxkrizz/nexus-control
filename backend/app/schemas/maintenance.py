from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.maintenance import MaintenanceStatus


class MaintenanceBase(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    description: str = ""
    starts_at: datetime
    ends_at: datetime
    asset_ids: list[int] = Field(default_factory=list)
    status: MaintenanceStatus = MaintenanceStatus.SCHEDULED
    notes: str | None = None

    @model_validator(mode="after")
    def check_range(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class MaintenanceCreate(MaintenanceBase):
    pass


class MaintenanceUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=256)
    description: str | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    asset_ids: list[int] | None = None
    status: MaintenanceStatus | None = None
    notes: str | None = None


class MaintenanceOut(MaintenanceBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime
