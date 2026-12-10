from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DocBase(BaseModel):
    title: str = Field(min_length=1, max_length=256)
    category: str = Field(default="Infrastructure", max_length=64)
    tags: list[str] = Field(default_factory=list)
    content: str = ""


class DocCreate(DocBase):
    pass


class DocUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=256)
    category: str | None = Field(default=None, max_length=64)
    tags: list[str] | None = None
    content: str | None = None


class DocRevisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    document_id: int
    version: int
    title: str
    created_at: datetime


class DocOut(DocBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    revision_count: int = 0


class DocDetail(DocOut):
    revisions: list[DocRevisionOut] = Field(default_factory=list)
