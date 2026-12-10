"""Dump the OpenAPI schema to ../openapi.json for the TypeScript client generator."""
import json
from pathlib import Path

from app.main import app

out = Path(__file__).resolve().parents[1] / "openapi.json"
out.write_text(json.dumps(app.openapi(), indent=2))
print(f"wrote {out}")
