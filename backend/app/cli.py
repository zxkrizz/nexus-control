import argparse
import shutil
import sys
from pathlib import Path

from app.core.config import settings


def _db_path() -> Path:
    url = settings.database_url
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        raise SystemExit(f"backup/restore supports sqlite only, got {url}")
    return Path(url[len(prefix):])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="nexus")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_backup = sub.add_parser("backup", help="copy the database file to a destination")
    p_backup.add_argument("--out", required=True)

    p_restore = sub.add_parser("restore", help="replace the database file from a backup")
    p_restore.add_argument("--in", dest="src", required=True)

    sub.add_parser("verify", help="integrity-check the database and schema version")

    args = parser.parse_args(argv)
    db = _db_path()

    if args.cmd == "backup":
        if not db.exists():
            raise SystemExit(f"database not found: {db}")
        shutil.copy2(db, args.out)
        print(f"backed up {db} -> {args.out}")
    elif args.cmd == "restore":
        src = Path(args.src)
        if not src.exists():
            raise SystemExit(f"backup not found: {src}")
        shutil.copy2(src, db)
        print(f"restored {src} -> {db}")
    elif args.cmd == "verify":
        from sqlalchemy import inspect, text

        from app.database import engine

        with engine.connect() as conn:
            result = conn.execute(text("PRAGMA integrity_check")).fetchone()
            if result[0] != "ok":
                raise SystemExit(f"integrity check failed: {result[0]}")
        insp = inspect(engine)
        tables = insp.get_table_names()
        for required in ("assets", "incidents", "alert_rules", "users"):
            if required not in tables:
                raise SystemExit(f"missing table: {required}")
        with engine.connect() as conn:
            row = conn.execute(text("SELECT version_num FROM alembic_version")).fetchone()
        print(f"verify ok: integrity=ok tables={len(tables)} schema={row[0] if row else 'none'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
