from fastapi import APIRouter, Depends, Query, Request
from app.api.routes.auth import _current, audit
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.infra import AssetStatus, AssetType, Environment
from app.schemas.common import Page
from app.schemas.infra import (
    AssetCreate, AssetOut, AssetUpdate, ContainerCreate, ContainerOut, ContainerUpdate,
    NetworkOut, VlanOut,
)
from app.services import assets as svc

router = APIRouter(prefix="/assets")
network_router = APIRouter(prefix="/network")
container_router = APIRouter(prefix="/containers")


@router.get("", response_model=Page[AssetOut])
def list_assets(
    db: Session = Depends(get_db),
    search: str | None = None,
    asset_type: AssetType | None = None,
    environment: Environment | None = None,
    status: AssetStatus | None = None,
    sort: str = "name",
    deleted: bool = False,
    order: str = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
):
    items, total = svc.list_assets(db, search, asset_type, environment, status, sort, order, page, page_size, deleted)
    return Page[AssetOut](
        items=[AssetOut.model_validate(a) for a in items],
        total=total, page=page, page_size=page_size,
        pages=max(1, -(-total // page_size)),
    )


@router.post("", response_model=AssetOut, status_code=201)
def create_asset(data: AssetCreate, request: Request, db: Session = Depends(get_db)):
    asset = svc.create_asset(db, data)
    audit(db, _current(request, db), "asset.create", "asset", asset.id, asset.name)
    return AssetOut.model_validate(asset)


@router.get("/{asset_id}", response_model=AssetOut)
def get_asset(asset_id: int, db: Session = Depends(get_db)):
    return AssetOut.model_validate(svc.get_asset(db, asset_id))


@router.get("/{asset_id}/related", response_model=list[AssetOut])
def related(asset_id: int, db: Session = Depends(get_db)):
    return [AssetOut.model_validate(a) for a in svc.related_assets(db, asset_id)]


@router.put("/{asset_id}", response_model=AssetOut)
def update_asset(asset_id: int, data: AssetUpdate, request: Request, db: Session = Depends(get_db)):
    asset = svc.update_asset(db, asset_id, data)
    audit(db, _current(request, db), "asset.update", "asset", asset.id, asset.name)
    return AssetOut.model_validate(asset)


@router.patch("/{asset_id}", response_model=AssetOut)
def patch_asset(asset_id: int, data: AssetUpdate, db: Session = Depends(get_db)):
    return AssetOut.model_validate(svc.update_asset(db, asset_id, data))


@router.delete("/{asset_id}", status_code=204)
def delete_asset(asset_id: int, purge: bool = False, db: Session = Depends(get_db)):
    if purge:
        svc.purge_asset(db, asset_id)
    else:
        svc.delete_asset(db, asset_id)


@router.post("/{asset_id}/restore", response_model=AssetOut)
def restore_asset(asset_id: int, db: Session = Depends(get_db)):
    return AssetOut.model_validate(svc.restore_asset(db, asset_id))


@router.get("/export/csv", response_class=PlainTextResponse)
def export_csv(db: Session = Depends(get_db)):
    return svc.export_csv(db)


@router.get("/export/json")
def export_json(db: Session = Depends(get_db)):
    from app.models.infra import Asset

    return [AssetOut.model_validate(a).model_dump() for a in db.query(Asset).all()]


@router.post("/import/csv", status_code=201)
async def import_csv(request: Request, db: Session = Depends(get_db)):
    body = (await request.body()).decode("utf-8")
    return svc.import_csv(db, body)


@network_router.get("/networks", response_model=list[NetworkOut])
def list_networks(db: Session = Depends(get_db)):
    from app.models.infra import Network

    return db.query(Network).order_by(Network.cidr).all()


@network_router.get("/vlans", response_model=list[VlanOut])
def list_vlans(db: Session = Depends(get_db)):
    from app.models.infra import Vlan

    return db.query(Vlan).order_by(Vlan.vlan_id).all()


@container_router.get("", response_model=list[ContainerOut])
def list_containers(
    db: Session = Depends(get_db),
    host: str | None = None,
    status: str | None = None,
    search: str | None = None,
):
    return [ContainerOut.model_validate(c) for c in svc.list_containers(db, host, status, search)]


@container_router.post("", response_model=ContainerOut, status_code=201)
def create_container(data: ContainerCreate, db: Session = Depends(get_db)):
    return ContainerOut.model_validate(svc.create_container(db, data))


@container_router.get("/{container_id}", response_model=ContainerOut)
def get_container(container_id: int, db: Session = Depends(get_db)):
    return ContainerOut.model_validate(svc.get_container(db, container_id))


@container_router.put("/{container_id}", response_model=ContainerOut)
def update_container(container_id: int, data: ContainerUpdate, db: Session = Depends(get_db)):
    return ContainerOut.model_validate(svc.update_container(db, container_id, data))


@container_router.delete("/{container_id}", status_code=204)
def delete_container(container_id: int, db: Session = Depends(get_db)):
    svc.delete_container(db, container_id)
