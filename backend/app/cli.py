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
    return 0


if __name__ == "__main__":
    sys.exit(main())
