from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.infra import AssetStatus, AssetType, Environment


class IpAddressBase(BaseModel):
    address: str = Field(min_length=1, max_length=64)
    kind: str = Field(default="ipv4", pattern="^(ipv4|ipv6|mac)$")
    is_primary: bool = False


class IpAddressOut(IpAddressBase):
    model_config = ConfigDict(from_attributes=True)
    id: int


class AssetBase(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    hostname: str | None = Field(default=None, max_length=128)
    asset_type: AssetType
    description: str = ""
    manufacturer: str | None = Field(default=None, max_length=128)
    model: str | None = Field(default=None, max_length=128)
    operating_system: str | None = Field(default=None, max_length=128)
    cpu_info: str | None = Field(default=None, max_length=256)
    cpu_cores: int | None = Field(default=None, ge=0)
    ram_gb: float | None = Field(default=None, ge=0)
    storage_gb: float | None = Field(default=None, ge=0)
    location: str | None = Field(default=None, max_length=128)
    environment: Environment = Environment.LAB
    status: AssetStatus = AssetStatus.ONLINE
    tags: list[str] = Field(default_factory=list)
    parent_id: int | None = None
    ip_addresses: list[IpAddressBase] = Field(default_factory=list)


class AssetCreate(AssetBase):
    pass


class AssetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    hostname: str | None = Field(default=None, max_length=128)
    asset_type: AssetType | None = None
    description: str | None = None
    manufacturer: str | None = Field(default=None, max_length=128)
    model: str | None = Field(default=None, max_length=128)
    operating_system: str | None = Field(default=None, max_length=128)
    cpu_info: str | None = Field(default=None, max_length=256)
    cpu_cores: int | None = Field(default=None, ge=0)
    ram_gb: float | None = Field(default=None, ge=0)
    storage_gb: float | None = Field(default=None, ge=0)
    location: str | None = Field(default=None, max_length=128)
    environment: Environment | None = None
    status: AssetStatus | None = None
    tags: list[str] | None = None
    parent_id: int | None = None


class AssetOut(AssetBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime
    ip_addresses: list[IpAddressOut] = Field(default_factory=list)


class ContainerBase(BaseModel):
    name: str = Field(min_length=1, max_length=128)
    image: str = Field(min_length=1, max_length=256)
    image_tag: str = "latest"
    asset_id: int | None = None
    port_mappings: list[str] = Field(default_factory=list)
    network: str | None = Field(default=None, max_length=128)
    restart_policy: str = "unless-stopped"
    status: str = "running"


class ContainerCreate(ContainerBase):
    pass


class ContainerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=128)
    image: str | None = Field(default=None, max_length=256)
    image_tag: str | None = None
    asset_id: int | None = None
    port_mappings: list[str] | None = None
    network: str | None = None
    restart_policy: str | None = None
    status: str | None = None


class ContainerOut(ContainerBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class NetworkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    cidr: str
    name: str
    description: str
    vlan_id: int | None
    gateway: str | None


class VlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    vlan_id: int
    name: str
    description: str
    network_id: int | None
