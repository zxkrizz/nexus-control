from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.docs import DocRevision, Documentation
from app.schemas.docs import DocCreate, DocUpdate


def list_docs(db: Session, search: str | None = None, category: str | None = None, tag: str | None = None):
    q = db.query(Documentation)
    if search:
        like = f"%{search.lower()}%"
        q = q.filter(or_(Documentation.title.ilike(like), Documentation.content.ilike(like)))
    if category:
        q = q.filter(Documentation.category == category)
    if tag:
        q = q.filter(Documentation.tags.contains([tag]))
    return q.order_by(Documentation.updated_at.desc()).all()


def get_doc(db: Session, doc_id: int) -> Documentation:
    doc = db.query(Documentation).filter(Documentation.id == doc_id).first()
    if not doc:
        raise HTTPException(404, "Document not found")
    return doc


def create_doc(db: Session, data: DocCreate) -> Documentation:
    doc = Documentation(**data.model_dump())
    db.add(doc)
    db.flush()
    db.add(DocRevision(document_id=doc.id, version=1, title=doc.title, content=doc.content))
    db.commit()
    db.refresh(doc)
    return doc


def update_doc(db: Session, doc_id: int, data: DocUpdate) -> Documentation:
    doc = get_doc(db, doc_id)
    payload = data.model_dump(exclude_unset=True)
    content_changed = "content" in payload and payload["content"] != doc.content
    for k, v in payload.items():
        setattr(doc, k, v)
    if content_changed or "title" in payload:
        latest = db.query(func.max(DocRevision.version)).filter(DocRevision.document_id == doc.id).scalar() or 0
        db.add(DocRevision(document_id=doc.id, version=latest + 1, title=doc.title, content=doc.content))
    db.commit()
    db.refresh(doc)
    return doc


def delete_doc(db: Session, doc_id: int) -> None:
    doc = get_doc(db, doc_id)
    db.delete(doc)
    db.commit()


def restore_revision(db: Session, doc_id: int, revision_id: int) -> Documentation:
    doc = get_doc(db, doc_id)
    rev = db.query(DocRevision).filter(DocRevision.id == revision_id, DocRevision.document_id == doc_id).first()
    if not rev:
        raise HTTPException(404, "Revision not found")
    doc.content = rev.content
    doc.title = rev.title
    latest = db.query(func.max(DocRevision.version)).filter(DocRevision.document_id == doc.id).scalar() or 0
    db.add(DocRevision(document_id=doc.id, version=latest + 1, title=doc.title, content=doc.content))
    db.commit()
    db.refresh(doc)
    return doc
