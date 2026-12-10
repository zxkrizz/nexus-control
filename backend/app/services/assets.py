import csv
import io
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import or_
from sqlalchemy.orm import Session, selectinload

from app.models.infra import Asset, AssetStatus, AssetType, Container, Environment, IpAddress, utcnow
from app.schemas.infra import AssetCreate, AssetUpdate


def list_assets(
    db: Session,
    search: str | None = None,
    asset_type: AssetType | None = None,
    environment: Environment | None = None,
    status: AssetStatus | None = None,
    sort: str = "name",
    order: str = "asc",
    page: int = 1,
    page_size: int = 50,
    deleted: bool = False,
):
    q = db.query(Asset).options(selectinload(Asset.ip_addresses))
    q = q.filter(Asset.deleted_at.isnot(None) if deleted else Asset.deleted_at.is_(None))
    if search:
        like = f"%{search.lower()}%"
        q = q.filter(
            or_(
                Asset.name.ilike(like),
                Asset.hostname.ilike(like),
                Asset.description.ilike(like),
                Asset.operating_system.ilike(like),
            )
        )
    if asset_type:
        q = q.filter(Asset.asset_type == asset_type)
    if environment:
        q = q.filter(Asset.environment == environment)
    if status:
        q = q.filter(Asset.status == status)
    total = q.count()
    col = getattr(Asset, sort if sort in {c.key for c in Asset.__table__.columns} else "name")
    q = q.order_by(col.desc() if order == "desc" else col.asc())
    items = q.offset((page - 1) * page_size).limit(page_size).all()
    return items, total


def get_asset(db: Session, asset_id: int) -> Asset:
    asset = db.query(Asset).options(selectinload(Asset.ip_addresses)).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(404, "Asset not found")
    return asset


def create_asset(db: Session, data: AssetCreate) -> Asset:
    if db.query(Asset).filter(Asset.name == data.name).first():
        raise HTTPException(409, f"Asset '{data.name}' already exists")
    ips = data.ip_addresses
    payload = data.model_dump(exclude={"ip_addresses"})
    asset = Asset(**payload)
    for ip in ips:
        asset.ip_addresses.append(IpAddress(address=ip.address, kind=ip.kind, is_primary=ip.is_primary))
    db.add(asset)
    db.commit()
    db.refresh(asset)
    return asset


def update_asset(db: Session, asset_id: int, data: AssetUpdate) -> Asset:
    asset = get_asset(db, asset_id)
    payload = data.model_dump(exclude_unset=True)
    if "name" in payload and payload["name"] != asset.name:
        if db.query(Asset).filter(Asset.name == payload["name"]).first():
            raise HTTPException(409, f"Asset '{payload['name']}' already exists")
    for key, value in payload.items():
        setattr(asset, key, value)
    db.commit()
    db.refresh(asset)
    return asset


def delete_asset(db: Session, asset_id: int) -> None:
    asset = get_asset(db, asset_id)
    asset.deleted_at = utcnow()
    db.commit()


def restore_asset(db: Session, asset_id: int) -> Asset:
    asset = get_asset(db, asset_id)
    asset.deleted_at = None
    db.commit()
    return asset


def purge_asset(db: Session, asset_id: int) -> None:
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if asset:
        db.delete(asset)
        db.commit()


def related_assets(db: Session, asset_id: int) -> list[Asset]:
    asset = get_asset(db, asset_id)
    q = db.query(Asset).options(selectinload(Asset.ip_addresses)).filter(Asset.id != asset_id)
    if asset.parent_id:
        q = q.filter(or_(Asset.id == asset.parent_id, Asset.parent_id == asset.id))
    else:
        q = q.filter(Asset.parent_id == asset.id)
    return q.all()


FIELDNAMES = [
    "name", "hostname", "asset_type", "description", "manufacturer", "model",
    "operating_system", "cpu_info", "cpu_cores", "ram_gb", "storage_gb",
    "location", "environment", "status", "tags", "ip_addresses",
]


def export_csv(db: Session) -> str:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=FIELDNAMES)
    writer.writeheader()
    for asset in db.query(Asset).options(selectinload(Asset.ip_addresses)).all():
        writer.writerow({
            "name": asset.name,
            "hostname": asset.hostname or "",
            "asset_type": asset.asset_type.value,
            "description": asset.description,
            "manufacturer": asset.manufacturer or "",
            "model": asset.model or "",
            "operating_system": asset.operating_system or "",
            "cpu_info": asset.cpu_info or "",
            "cpu_cores": asset.cpu_cores or "",
            "ram_gb": asset.ram_gb or "",
            "storage_gb": asset.storage_gb or "",
            "location": asset.location or "",
            "environment": asset.environment.value,
            "status": asset.status.value,
            "tags": ";".join(asset.tags or []),
            "ip_addresses": ";".join(ip.address for ip in asset.ip_addresses),
        })
    return buf.getvalue()


def import_csv(db: Session, text: str) -> dict:
    reader = csv.DictReader(io.StringIO(text))
    created, updated, errors = 0, 0, []
    for row in reader:
        try:
            name = (row.get("name") or "").strip()
            if not name:
                errors.append("Row missing name")
                continue
            asset_type = AssetType((row.get("asset_type") or "").strip())
            payload = dict(
                name=name,
                hostname=(row.get("hostname") or "").strip() or None,
                asset_type=asset_type,
                description=row.get("description") or "",
                manufacturer=(row.get("manufacturer") or "").strip() or None,
                model=(row.get("model") or "").strip() or None,
                operating_system=(row.get("operating_system") or "").strip() or None,
                cpu_info=(row.get("cpu_info") or "").strip() or None,
                cpu_cores=int(row["cpu_cores"]) if row.get("cpu_cores") else None,
                ram_gb=float(row["ram_gb"]) if row.get("ram_gb") else None,
                storage_gb=float(row["storage_gb"]) if row.get("storage_gb") else None,
                location=(row.get("location") or "").strip() or None,
                environment=Environment((row.get("environment") or "lab").strip()),
                status=AssetStatus((row.get("status") or "online").strip()),
                tags=[t for t in (row.get("tags") or "").split(";") if t],
            )
            existing = db.query(Asset).filter(Asset.name == name).first()
            if existing:
                for k, v in payload.items():
                    setattr(existing, k, v)
                updated += 1
            else:
                asset = Asset(**payload)
                for ip in (row.get("ip_addresses") or "").split(";"):
                    ip = ip.strip()
                    if ip:
                        asset.ip_addresses.append(IpAddress(address=ip))
                db.add(asset)
                created += 1
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{row.get('name', '?')}: {exc}")
    db.commit()
    return {"created": created, "updated": updated, "errors": errors}


def list_containers(db: Session, host: str | None = None, status: str | None = None, search: str | None = None):
    q = db.query(Container)
    if host:
        q = q.join(Asset, Container.asset_id == Asset.id).filter(Asset.name == host)
    if status:
        q = q.filter(Container.status == status)
    if search:
        q = q.filter(or_(Container.name.ilike(f"%{search}%"), Container.image.ilike(f"%{search}%")))
    return q.order_by(Container.name).all()


def create_container(db: Session, data) -> Container:
    c = Container(**data.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def update_container(db: Session, container_id: int, data) -> Container:
    c = db.query(Container).filter(Container.id == container_id).first()
    if not c:
        raise HTTPException(404, "Container not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    return c


def delete_container(db: Session, container_id: int) -> None:
    c = db.query(Container).filter(Container.id == container_id).first()
    if not c:
        raise HTTPException(404, "Container not found")
    db.delete(c)
    db.commit()


def get_container(db: Session, container_id: int) -> Container:
    c = db.query(Container).filter(Container.id == container_id).first()
    if not c:
        raise HTTPException(404, "Container not found")
    return c
