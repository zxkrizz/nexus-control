from fastapi import APIRouter

from app.api.routes import (
    alerts, assets, auth, automation, dashboard, discovery, docs, incidents, ingest, maintenance, monitoring, topology,
)

api_router = APIRouter(prefix="/api")
api_router.include_router(auth.router, tags=["auth"])
api_router.include_router(alerts.router, tags=["alerts"])
api_router.include_router(ingest.router, tags=["ingest"])
api_router.include_router(discovery.router, tags=["discovery"])
api_router.include_router(dashboard.router, tags=["dashboard"])
api_router.include_router(assets.router, tags=["assets"])
api_router.include_router(assets.network_router, tags=["network"])
api_router.include_router(assets.container_router, tags=["containers"])
api_router.include_router(monitoring.router, tags=["monitoring"])
api_router.include_router(topology.router, tags=["topology"])
api_router.include_router(docs.router, tags=["documentation"])
api_router.include_router(automation.router, tags=["automation"])
api_router.include_router(incidents.router, tags=["incidents"])
api_router.include_router(maintenance.router, tags=["maintenance"])
