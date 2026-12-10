def test_health_reports_version_and_schema(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert body["db"] == "ok"
    assert body["version"]
    assert body["schema"] != "none"


def test_version_endpoint(client):
    body = client.get("/api/version").json()
    assert body["version"]
    assert body["app"]
