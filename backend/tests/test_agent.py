import importlib.util
import json
import os
from pathlib import Path

AGENT = Path(__file__).resolve().parents[2] / "agent" / "nexus_agent.py"


def _load():
    spec = importlib.util.spec_from_file_location("nexus_agent", AGENT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_read_metrics_shape():
    mod = _load()
    metrics = mod.read_metrics()
    assert set(metrics) == {"cpu", "memory"}
    assert all(isinstance(v, float) and 0 <= v <= 100 for v in metrics.values())


def test_config_roundtrip(tmp_path, monkeypatch):
    mod = _load()
    monkeypatch.setenv("PROGRAMDATA", str(tmp_path))
    monkeypatch.setattr(mod, "config_path", lambda: tmp_path / "cfg.json")
    mod.save_config({"url": "http://x", "key": "k", "asset_id": 3, "interval": 10})
    cfg = json.loads((tmp_path / "cfg.json").read_text())
    assert cfg == {"url": "http://x", "key": "k", "asset_id": 3, "interval": 10}
    assert mod.load_config() == cfg


def test_install_uninstall_roundtrip(monkeypatch, tmp_path):
    mod = _load()
    if mod.IS_WINDOWS:
        monkeypatch.setenv("APPDATA", str(tmp_path))
        mod.install("http://x", "k", None, 30)
        bat = tmp_path / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / "nexus-agent.bat"
        assert bat.exists()
        mod.uninstall()
        assert not bat.exists()
    else:
        mod.install("http://x", "k", None, 30)
        mod.uninstall()
