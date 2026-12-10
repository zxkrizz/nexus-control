import enum
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, Text, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AssetType(str, enum.Enum):
    PHYSICAL_SERVER = "physical_server"
    VIRTUAL_MACHINE = "virtual_machine"
    CONTAINER = "container"
    WORKSTATION = "workstation"
    NETWORK_DEVICE = "network_device"
    STORAGE = "storage"
    CLOUD = "cloud"


class AssetStatus(str, enum.Enum):
    ONLINE = "online"
    OFFLINE = "offline"
    DEGRADED = "degraded"
    MAINTENANCE = "maintenance"
    RETIRED = "retired"


class Environment(str, enum.Enum):
    PRODUCTION = "production"
    DEVELOPMENT = "development"
    LAB = "lab"


class Network(Base):
    __tablename__ = "networks"

    id: Mapped[int] = mapped_column(primary_key=True)
    cidr: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(128), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    vlan_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    gateway: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    vlans: Mapped[list["Vlan"]] = relationship(back_populates="network")


class Vlan(Base):
    __tablename__ = "vlans"

    id: Mapped[int] = mapped_column(primary_key=True)
    vlan_id: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(128))
    network_id: Mapped[int | None] = mapped_column(ForeignKey("networks.id"), nullable=True)
    description: Mapped[str] = mapped_column(Text, default="")

    network: Mapped[Network | None] = relationship(back_populates="vlans")


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    hostname: Mapped[str | None] = mapped_column(String(128), nullable=True)
    asset_type: Mapped[AssetType] = mapped_column(Enum(AssetType), index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    manufacturer: Mapped[str | None] = mapped_column(String(128), nullable=True)
    model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    operating_system: Mapped[str | None] = mapped_column(String(128), nullable=True)
    cpu_info: Mapped[str | None] = mapped_column(String(256), nullable=True)
    cpu_cores: Mapped[int | None] = mapped_column(Integer, nullable=True)
    ram_gb: Mapped[float | None] = mapped_column(nullable=True)
    storage_gb: Mapped[float | None] = mapped_column(nullable=True)
    location: Mapped[str | None] = mapped_column(String(128), nullable=True)
    environment: Mapped[Environment] = mapped_column(Enum(Environment), default=Environment.LAB, index=True)
    status: Mapped[AssetStatus] = mapped_column(Enum(AssetStatus), default=AssetStatus.ONLINE, index=True)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("assets.id"), nullable=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    ip_addresses: Mapped[list["IpAddress"]] = relationship(
        back_populates="asset", cascade="all, delete-orphan", order_by="IpAddress.id"
    )
    parent: Mapped["Asset | None"] = relationship(remote_side="Asset.id")
    containers: Mapped[list["Container"]] = relationship(
        back_populates="asset", cascade="all, delete-orphan"
    )


class IpAddress(Base):
    __tablename__ = "ip_addresses"

    id: Mapped[int] = mapped_column(primary_key=True)
    asset_id: Mapped[int] = mapped_column(ForeignKey("assets.id"), index=True)
    address: Mapped[str] = mapped_column(String(64), index=True)
    kind: Mapped[str] = mapped_column(String(16), default="ipv4")  # ipv4 | ipv6 | mac
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)

    asset: Mapped[Asset] = relationship(back_populates="ip_addresses")


class Container(Base):
    __tablename__ = "containers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(128), index=True)
    image: Mapped[str] = mapped_column(String(256))
    image_tag: Mapped[str] = mapped_column(String(64), default="latest")
    asset_id: Mapped[int | None] = mapped_column(ForeignKey("assets.id"), nullable=True, index=True)
    port_mappings: Mapped[list] = mapped_column(JSON, default=list)  # ["8080:80", ...]
    network: Mapped[str | None] = mapped_column(String(128), nullable=True)
    restart_policy: Mapped[str] = mapped_column(String(32), default="unless-stopped")
    status: Mapped[str] = mapped_column(String(32), default="running", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    asset: Mapped[Asset | None] = relationship(back_populates="containers")
