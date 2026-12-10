from fastapi import APIRouter

from app.api.routes import (
    alerts, assets, auth, automation, dashboard, discovery, docs, events, incidents, ingest, maintenance, monitoring, topology,
)


def _build(prefix: str) -> APIRouter:
    router = APIRouter(prefix=prefix)
    router.include_router(auth.router, tags=["auth"])
    router.include_router(alerts.router, tags=["alerts"])
    router.include_router(ingest.router, tags=["ingest"])
    router.include_router(events.router, tags=["events"])
    router.include_router(discovery.router, tags=["discovery"])
    router.include_router(dashboard.router, tags=["dashboard"])
    router.include_router(assets.router, tags=["assets"])
    router.include_router(assets.network_router, tags=["network"])
    router.include_router(assets.container_router, tags=["containers"])
    router.include_router(monitoring.router, tags=["monitoring"])
    router.include_router(topology.router, tags=["topology"])
    router.include_router(docs.router, tags=["documentation"])
    router.include_router(automation.router, tags=["automation"])
    router.include_router(incidents.router, tags=["incidents"])
    router.include_router(maintenance.router, tags=["maintenance"])
    return router


api_router = _build("/api")
api_v1 = _build("/api/v1")
