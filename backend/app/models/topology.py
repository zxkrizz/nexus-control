from datetime import datetime

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models.infra import utcnow


class TopologyNode(Base):
    __tablename__ = "topology_nodes"

    id: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str] = mapped_column(String(128))
    node_type: Mapped[str] = mapped_column(String(32), default="device")  # router|switch|firewall|server|vm|container|storage|segment
    asset_id: Mapped[int | None] = mapped_column(ForeignKey("assets.id"), nullable=True, index=True)
    x: Mapped[float] = mapped_column(Float, default=0)
    y: Mapped[float] = mapped_column(Float, default=0)
    meta: Mapped[dict] = mapped_column(JSON, default=dict)  # vlan, subnet, etc.
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class TopologyEdge(Base):
    __tablename__ = "topology_edges"

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[int] = mapped_column(ForeignKey("topology_nodes.id"), index=True)
    target: Mapped[int] = mapped_column(ForeignKey("topology_nodes.id"), index=True)
    label: Mapped[str | None] = mapped_column(String(64), nullable=True)
    edge_type: Mapped[str] = mapped_column(String(32), default="default")
