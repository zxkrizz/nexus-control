from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.topology import (
    TopologyEdgeCreate, TopologyEdgeOut, TopologyNodeCreate, TopologyNodeOut,
    TopologyNodeUpdate, TopologyOut,
)
from app.services import topology as svc

router = APIRouter(prefix="/topology")


class LayoutIn(BaseModel):
    positions: list[dict]


@router.get("", response_model=TopologyOut)
def get_topology(db: Session = Depends(get_db)):
    data = svc.get_topology(db)
    return TopologyOut(nodes=[TopologyNodeOut.model_validate(n) for n in data["nodes"]],
                       edges=[TopologyEdgeOut.model_validate(e) for e in data["edges"]])


@router.post("/nodes", response_model=TopologyNodeOut, status_code=201)
def create_node(data: TopologyNodeCreate, db: Session = Depends(get_db)):
    return TopologyNodeOut.model_validate(svc.create_node(db, data))


@router.put("/nodes/{node_id}", response_model=TopologyNodeOut)
def update_node(node_id: int, data: TopologyNodeUpdate, db: Session = Depends(get_db)):
    return TopologyNodeOut.model_validate(svc.update_node(db, node_id, data))


@router.delete("/nodes/{node_id}", status_code=204)
def delete_node(node_id: int, db: Session = Depends(get_db)):
    svc.delete_node(db, node_id)


@router.post("/edges", response_model=TopologyEdgeOut, status_code=201)
def create_edge(data: TopologyEdgeCreate, db: Session = Depends(get_db)):
    return TopologyEdgeOut.model_validate(svc.create_edge(db, data))


@router.delete("/edges/{edge_id}", status_code=204)
def delete_edge(edge_id: int, db: Session = Depends(get_db)):
    svc.delete_edge(db, edge_id)


@router.post("/layout")
def save_layout(data: LayoutIn, db: Session = Depends(get_db)):
    return {"updated": svc.save_layout(db, data.positions)}
