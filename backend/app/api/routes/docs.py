from fastapi import APIRouter, Depends, Request
from app.api.routes.auth import _current, audit
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.docs import DocRevision, Documentation
from app.schemas.docs import DocCreate, DocDetail, DocOut, DocUpdate
from app.services import docs as svc

router = APIRouter(prefix="/docs")


def _doc_out(db: Session, d: Documentation) -> DocOut:
    count = db.query(func.count(DocRevision.id)).filter(DocRevision.document_id == d.id).scalar() or 0
    return DocOut.model_validate({**d.__dict__, "revision_count": count})


@router.get("", response_model=list[DocOut])
def list_docs(search: str | None = None, category: str | None = None, tag: str | None = None,
              db: Session = Depends(get_db)):
    return [_doc_out(db, d) for d in svc.list_docs(db, search, category, tag)]


@router.post("", response_model=DocOut, status_code=201)
def create_doc(data: DocCreate, request: Request, db: Session = Depends(get_db)):
    audit(db, _current(request, db), "doc.create", "document", None, data.title)
    return _doc_out(db, svc.create_doc(db, data))


@router.get("/categories", response_model=list[str])
def categories(db: Session = Depends(get_db)):
    rows = db.query(Documentation.category).distinct().all()
    return sorted(r[0] for r in rows)


@router.get("/{doc_id}", response_model=DocDetail)
def get_doc(doc_id: int, db: Session = Depends(get_db)):
    d = svc.get_doc(db, doc_id)
    return DocDetail.model_validate({**d.__dict__, "revisions": d.revisions})


@router.get("/{doc_id}/export")
def export_doc(doc_id: int, format: str = "html", db: Session = Depends(get_db)):
    from fastapi.responses import Response

    from app.services.docs_export import md_to_html, md_to_pdf

    doc = svc.get_doc(db, doc_id)
    if format == "pdf":
        return Response(
            content=md_to_pdf(doc.title, doc.content),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="doc-{doc_id}.pdf"'},
        )
    return Response(
        content=md_to_html(doc.title, doc.content),
        media_type="text/html",
        headers={"Content-Disposition": f'attachment; filename="doc-{doc_id}.html"'},
    )


@router.put("/{doc_id}", response_model=DocOut)
def update_doc(doc_id: int, data: DocUpdate, request: Request, db: Session = Depends(get_db)):
    audit(db, _current(request, db), "doc.update", "document", doc_id, data.title)
    return _doc_out(db, svc.update_doc(db, doc_id, data))


@router.delete("/{doc_id}", status_code=204)
def delete_doc(doc_id: int, db: Session = Depends(get_db)):
    svc.delete_doc(db, doc_id)


@router.post("/{doc_id}/revisions/{revision_id}/restore", response_model=DocOut)
def restore(doc_id: int, revision_id: int, db: Session = Depends(get_db)):
    return _doc_out(db, svc.restore_revision(db, doc_id, revision_id))
