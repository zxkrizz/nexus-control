from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class TopologyNodeBase(BaseModel):
    label: str = Field(min_length=1, max_length=128)
    node_type: str = Field(default="device", max_length=32)
    asset_id: int | None = None
    x: float = 0
    y: float = 0
    meta: dict[str, Any] = Field(default_factory=dict)


class TopologyNodeCreate(TopologyNodeBase):
    pass


class TopologyNodeUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=1, max_length=128)
    node_type: str | None = None
    asset_id: int | None = None
    x: float | None = None
    y: float | None = None
    meta: dict[str, Any] | None = None


class TopologyNodeOut(TopologyNodeBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class TopologyEdgeBase(BaseModel):
    source: int
    target: int
    label: str | None = Field(default=None, max_length=64)
    edge_type: str = "default"


class TopologyEdgeCreate(TopologyEdgeBase):
    pass


class TopologyEdgeOut(TopologyEdgeBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class TopologyOut(BaseModel):
    nodes: list[TopologyNodeOut]
    edges: list[TopologyEdgeOut]
