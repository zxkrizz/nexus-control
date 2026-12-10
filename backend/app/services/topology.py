from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.topology import TopologyEdge, TopologyNode
from app.schemas.topology import TopologyEdgeCreate, TopologyNodeCreate, TopologyNodeUpdate


def get_topology(db: Session) -> dict:
    nodes = db.query(TopologyNode).order_by(TopologyNode.id).all()
    edges = db.query(TopologyEdge).order_by(TopologyEdge.id).all()
    return {"nodes": nodes, "edges": edges}


def create_node(db: Session, data: TopologyNodeCreate) -> TopologyNode:
    node = TopologyNode(**data.model_dump())
    db.add(node)
    db.commit()
    db.refresh(node)
    return node


def update_node(db: Session, node_id: int, data: TopologyNodeUpdate) -> TopologyNode:
    node = db.query(TopologyNode).filter(TopologyNode.id == node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(node, k, v)
    db.commit()
    db.refresh(node)
    return node


def delete_node(db: Session, node_id: int) -> None:
    node = db.query(TopologyNode).filter(TopologyNode.id == node_id).first()
    if not node:
        raise HTTPException(404, "Node not found")
    db.query(TopologyEdge).filter(
        (TopologyEdge.source == node_id) | (TopologyEdge.target == node_id)
    ).delete(synchronize_session=False)
    db.delete(node)
    db.commit()


def create_edge(db: Session, data: TopologyEdgeCreate) -> TopologyEdge:
    for nid in (data.source, data.target):
        if not db.query(TopologyNode).filter(TopologyNode.id == nid).first():
            raise HTTPException(422, f"Node {nid} not found")
    edge = TopologyEdge(**data.model_dump())
    db.add(edge)
    db.commit()
    db.refresh(edge)
    return edge


def delete_edge(db: Session, edge_id: int) -> None:
    edge = db.query(TopologyEdge).filter(TopologyEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(404, "Edge not found")
    db.delete(edge)
    db.commit()


def save_layout(db: Session, positions: list[dict]) -> int:
    count = 0
    for p in positions:
        node = db.query(TopologyNode).filter(TopologyNode.id == p["id"]).first()
        if node:
            node.x = p["x"]
            node.y = p["y"]
            count += 1
    db.commit()
    return count
