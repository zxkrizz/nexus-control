import jsonschema

from app.main import app


def _resolve(schema: dict, root: dict) -> dict:
    if isinstance(schema, dict):
        if "$ref" in schema:
            ref = schema["$ref"]
            assert ref.startswith("#/")
            node: object = root
            for part in ref[2:].split("/"):
                node = node[part]  # type: ignore[assignment]
            return _resolve(node, root)  # type: ignore[arg-type]
        return {k: _resolve(v, root) for k, v in schema.items()}
    if isinstance(schema, list):
        return [_resolve(v, root) for v in schema]
    return schema


def test_openapi_contract_get_endpoints(client):
    spec = app.openapi()
    root = spec
    checked = 0
    for path, ops in spec["paths"].items():
        if "{" in path:
            continue
        op = ops.get("get")
        if not op or "responses" not in op:
            continue
        r200 = op["responses"].get("200")
        if not r200 or "content" not in r200 or "application/json" not in r200["content"]:
            continue
        if path.endswith("/events"):
            continue
        schema = _resolve(r200["content"]["application/json"]["schema"], root)
        resp = client.get(path)
        assert resp.status_code == 200, path
        jsonschema.validate(resp.json(), schema)
        checked += 1
    assert checked >= 10
