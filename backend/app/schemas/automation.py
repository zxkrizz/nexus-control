from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ScriptBase(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    description: str = ""
    category: str = Field(default="General", max_length=64)
    language: str = Field(default="bash", pattern="^(powershell|bash|python|terraform|yaml)$")
    code: str = ""
    tags: list[str] = Field(default_factory=list)


class ScriptCreate(ScriptBase):
    pass


class ScriptUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    description: str | None = None
    category: str | None = Field(default=None, max_length=64)
    language: str | None = None
    code: str | None = None
    tags: list[str] | None = None


class ScriptVersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    script_id: int
    version: int
    created_at: datetime


class ScriptOut(ScriptBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    version: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class ScriptDetail(ScriptOut):
    versions: list[ScriptVersionOut] = Field(default_factory=list)
