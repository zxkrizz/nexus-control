import pytest

from app.services.url_policy import validate_target_url


@pytest.fixture(autouse=True)
def untrusted(monkeypatch):
    import app.services.url_policy as up

    monkeypatch.setattr(up.settings, "trusted_internal_monitoring", False)


def test_public_allowed():
    allowed, _ = validate_target_url("https://example.com/health")
    assert allowed


def test_localhost_blocked():
    allowed, reason = validate_target_url("http://localhost:8080")
    assert not allowed
    assert "localhost" in reason


def test_private_blocked():
    for url in ("http://10.0.0.1", "http://172.16.5.5", "http://192.168.1.1", "http://127.0.0.1"):
        allowed, _ = validate_target_url(url)
        assert not allowed, url


def test_metadata_blocked():
    allowed, _ = validate_target_url("http://169.254.169.254/latest/meta-data/")
    assert not allowed


def test_scheme_blocked():
    allowed, _ = validate_target_url("ftp://example.com")
    assert not allowed


def test_trusted_mode_allows(monkeypatch):
    import app.services.url_policy as up

    monkeypatch.setattr(up.settings, "trusted_internal_monitoring", True)
    allowed, _ = validate_target_url("http://192.168.1.1:8006")
    assert allowed
