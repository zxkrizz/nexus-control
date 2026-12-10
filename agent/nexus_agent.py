"""Nexus Control agent: pushes host metrics to /api/ingest/metrics.

Cross-platform (Windows via ctypes, Linux via /proc, psutil when available).

Usage:
    python nexus_agent.py run     --url http://host:8000 --key KEY [--asset-id N] [--interval 30]
    python nexus_agent.py test    --url ... --key ...          # single push, then exit
    python nexus_agent.py install --url ... --key ...         # systemd unit (Linux) / startup (Windows)
    python nexus_agent.py uninstall
"""
import argparse
import ctypes
import json
import os
import platform
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

SERVICE = "nexus-agent"
IS_WINDOWS = platform.system() == "Windows"


def config_path() -> Path:
    if IS_WINDOWS:
        base = Path(os.environ.get("PROGRAMDATA", Path.home() / "AppData" / "Roaming"))
    else:
        base = Path("/etc")
    return base / "nexus-agent" / "config.json"


def load_config() -> dict:
    p = config_path()
    if p.exists():
        return json.loads(p.read_text())
    return {}


def save_config(cfg: dict) -> None:
    p = config_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(cfg, indent=2))


def _win_cpu() -> float:
    kernel32 = ctypes.windll.kernel32
    idle, kern, user = ctypes.c_ulonglong(), ctypes.c_ulonglong(), ctypes.c_ulonglong()
    kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user))
    total = kern.value + user.value
    busy = total - idle.value
    return round(busy / total * 100.0, 2) if total else 0.0


def _win_mem() -> float:
    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_ulong),
            ("dwMemoryLoad", ctypes.c_ulong),
            ("ullTotalPhys", ctypes.c_ulonglong),
            ("ullAvailPhys", ctypes.c_ulonglong),
            ("ullTotalPageFile", ctypes.c_ulonglong),
            ("ullAvailPageFile", ctypes.c_ulonglong),
            ("ullTotalVirtual", ctypes.c_ulonglong),
            ("ullAvailVirtual", ctypes.c_ulonglong),
            ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
        ]

    stat = MEMORYSTATUSEX()
    stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat))
    return round(float(stat.dwMemoryLoad), 2)


def _linux_cpu() -> float:
    try:
        with open("/proc/stat") as fh:
            fields = [float(x) for x in fh.readline().split()[1:]]
        idle = fields[3] + (fields[4] if len(fields) > 4 else 0)
        total = sum(fields)
        return round((total - idle) / total * 100.0, 2) if total else 0.0
    except OSError:
        return 0.0


def _linux_mem() -> float:
    try:
        info = {}
        with open("/proc/meminfo") as fh:
            for line in fh:
                key, _, rest = line.partition(":")
                info[key] = float(rest.split()[0])
        return round((1 - info["MemAvailable"] / info["MemTotal"]) * 100.0, 2)
    except (OSError, KeyError, ZeroDivisionError):
        return 0.0


def read_metrics() -> dict:
    try:
        import psutil

        return {"cpu": psutil.cpu_percent(interval=0.5), "memory": psutil.virtual_memory().percent}
    except ImportError:
        pass
    if IS_WINDOWS:
        return {"cpu": _win_cpu(), "memory": _win_mem()}
    return {"cpu": _linux_cpu(), "memory": _linux_mem()}


def push(url: str, key: str, asset_id: int | None, metrics: dict) -> None:
    for kind, value in metrics.items():
        body = json.dumps({"asset_id": asset_id, "kind": kind, "value": round(value, 2)}).encode()
        req = urllib.request.Request(
            f"{url}/api/ingest/metrics",
            data=body,
            headers={"Content-Type": "application/json", "X-API-Key": key},
        )
        try:
            urllib.request.urlopen(req, timeout=5).read()
        except Exception as exc:  # noqa: BLE001
            print(f"ingest {kind} failed: {exc}", file=sys.stderr)


def run_loop(url: str, key: str, asset_id: int | None, interval: int) -> None:
    while True:
        push(url, key, asset_id, read_metrics())
        time.sleep(interval)


def install(url: str, key: str, asset_id: int | None, interval: int) -> None:
    save_config({"url": url, "key": key, "asset_id": asset_id, "interval": interval})
    if IS_WINDOWS:
        startup = Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup"
        startup.mkdir(parents=True, exist_ok=True)
        bat = startup / f"{SERVICE}.bat"
        bat.write_text(f'@echo off\r\npython "{Path(__file__).resolve()}" run --config\r\n')
        print(f"installed startup entry: {bat}")
    else:
        unit = Path("/etc/systemd/system") / f"{SERVICE}.service"
        unit.write_text(
            f"[Unit]\nDescription=Nexus Control agent\nAfter=network.target\n\n"
            f"[Service]\nExecStart=/usr/bin/env python3 {Path(__file__).resolve()} run --config\n"
            f"Restart=always\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n"
        )
        subprocess.run(["systemctl", "daemon-reload"], check=False)
        subprocess.run(["systemctl", "enable", "--now", SERVICE], check=False)
        print(f"installed systemd unit: {unit}")


def uninstall() -> None:
    if IS_WINDOWS:
        bat = Path(os.environ["APPDATA"]) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / f"{SERVICE}.bat"
        bat.unlink(missing_ok=True)
        print("removed startup entry")
    else:
        unit = Path("/etc/systemd/system") / f"{SERVICE}.service"
        subprocess.run(["systemctl", "disable", "--now", SERVICE], check=False)
        unit.unlink(missing_ok=True)
        subprocess.run(["systemctl", "daemon-reload"], check=False)
        print("removed systemd unit")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="nexus-agent")
    ap.add_argument("cmd", choices=["run", "test", "install", "uninstall"])
    ap.add_argument("--url", default="http://127.0.0.1:8000")
    ap.add_argument("--key", default="nexus-dev-key")
    ap.add_argument("--asset-id", type=int, default=None)
    ap.add_argument("--interval", type=int, default=30)
    ap.add_argument("--config", action="store_true", help="use stored config instead of flags")
    args = ap.parse_args(argv)

    cfg = load_config() if args.config else {}
    url = cfg.get("url", args.url)
    key = cfg.get("key", args.key)
    asset_id = cfg.get("asset_id", args.asset_id)
    interval = cfg.get("interval", args.interval)

    if args.cmd == "run":
        run_loop(url, key, asset_id, interval)
    elif args.cmd == "test":
        push(url, key, asset_id, read_metrics())
        print("pushed one sample")
    elif args.cmd == "install":
        install(url, key, asset_id, interval)
    else:
        uninstall()
    return 0


if __name__ == "__main__":
    sys.exit(main())
