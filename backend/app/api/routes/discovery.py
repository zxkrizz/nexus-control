import threading

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db
from app.models.discovery import DiscoveryCandidate, DiscoveryScan
from app.schemas.discovery import CandidateOut, ImportIn, ScanIn, ScanOut
from app.services import discovery as svc

router = APIRouter(prefix="/discovery")


@router.post("/scans", response_model=ScanOut, status_code=201)
def start_scan(data: ScanIn, db: Session = Depends(get_db)):
    scan = DiscoveryScan(target=data.target, status="running")
    db.add(scan)
    db.commit()

    def worker(scan_id: int) -> None:
        wdb = SessionLocal()
        try:
            svc.run_scan(wdb, wdb.get(DiscoveryScan, scan_id))
        finally:
            wdb.close()

    threading.Thread(target=worker, args=(scan.id,), daemon=True).start()
    return scan


@router.get("/scans", response_model=list[ScanOut])
def list_scans(db: Session = Depends(get_db)):
    return db.query(DiscoveryScan).order_by(DiscoveryScan.id.desc()).limit(20).all()


@router.get("/scans/{scan_id}")
def scan_detail(scan_id: int, db: Session = Depends(get_db)):
    scan = db.get(DiscoveryScan, scan_id)
    if not scan:
        raise HTTPException(404, "Scan not found")
    candidates = db.query(DiscoveryCandidate).filter(DiscoveryCandidate.scan_id == scan_id).all()
    return {
        "scan": ScanOut.model_validate(scan),
        "candidates": [CandidateOut.model_validate(c) for c in candidates],
    }


@router.post("/scans/{scan_id}/import", response_model=list[CandidateOut])
def import_scan(scan_id: int, data: ImportIn, db: Session = Depends(get_db)):
    svc.import_candidates(db, scan_id, data.candidate_ids)
    return db.query(DiscoveryCandidate).filter(DiscoveryCandidate.scan_id == scan_id).all()
