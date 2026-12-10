"""Discovery: probe an IP range with ICMP/TCP, resolve names, dedupe against inventory."""
import ipaddress
import re
import socket
import subprocess
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy.orm import Session

from app.models.discovery import DiscoveryCandidate, DiscoveryScan
from app.models.infra import Asset, IpAddress


def parse_range(target: str) -> list[str]:
    if "/" in target:
        net = ipaddress.ip_network(target, strict=False)
        hosts = [str(h) for h in net.hosts()]
        return hosts[:4096] or [str(net.network_address)]
    m = re.match(r"^(\d+\.\d+\.\d+\.\d+)-(\d+\.\d+\.\d+\.\d+)$", target)
    if m:
        a = ipaddress.ip_address(m.group(1))
        b = ipaddress.ip_address(m.group(2))
        ia, ib = int(a), int(b)
        return [str(ipaddress.ip_address(ia + i)) for i in range(ib - ia + 1)]
    return [target]


def _ping(ip: str, timeout: float = 0.4) -> bool:
    cmd = ["ping", "-n", "1", "-w", "400", ip] if _is_windows() else ["ping", "-c", "1", "-W", "1", ip]
    try:
        return subprocess.run(cmd, capture_output=True, timeout=timeout + 1).returncode == 0
    except Exception:  # noqa: BLE001
        return False


def _is_windows() -> bool:
    import platform

    return platform.system() == "Windows"


def _tcp_open(ip: str, port: int, timeout: float = 0.3) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def _hostname(ip: str) -> str | None:
    try:
        return socket.gethostbyaddr(ip)[0]
    except OSError:
        return None


def _arp_table() -> dict[str, str]:
    out: dict[str, str] = {}
    try:
        res = subprocess.run(["arp", "-a"], capture_output=True, text=True, timeout=3)
        for line in res.stdout.splitlines():
            m = re.search(r"(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F-]{11,17})", line)
            if m:
                out[m.group(1)] = m.group(2)
    except Exception:  # noqa: BLE001
        pass
    return out


def probe(ip: str) -> tuple[bool, str]:
    """Return (alive, source). ICMP first, then common service ports."""
    if _ping(ip):
        return True, "icmp"
    for port in (22, 80, 443, 8006, 9100):
        if _tcp_open(ip, port):
            return True, "tcp"
    return False, ""


def run_scan(db: Session, scan: DiscoveryScan, hosts: list[str] | None = None) -> None:
    hosts = hosts if hosts is not None else parse_range(scan.target)
    arp = _arp_table()
    try:
        local = {socket.gethostbyname(socket.gethostname()), "127.0.0.1"}
    except OSError:
        local = {"127.0.0.1"}
    found = 0
    with ThreadPoolExecutor(max_workers=32) as pool:
        results = list(pool.map(probe, hosts))
    for ip, (alive, source) in zip(hosts, results):
        if not alive and ip not in arp:
            continue
        src = source or "arp"
        host = _hostname(ip) if ip not in local else socket.gethostname()
        asset = (
            db.query(Asset)
            .join(IpAddress, IpAddress.asset_id == Asset.id)
            .filter(IpAddress.address == ip)
            .first()
        ) or (host and db.query(Asset).filter(Asset.hostname == host).first())
        db.add(
            DiscoveryCandidate(
                scan_id=scan.id,
                ip=ip,
                hostname=host,
                mac=arp.get(ip),
                source=src,
                asset_id=asset.id if asset else None,
            )
        )
        found += 1
    scan.found = found
    scan.status = "done"
    from app.models.infra import utcnow

    scan.finished_at = utcnow()
    db.commit()


def import_candidates(db: Session, scan_id: int, candidate_ids: list[int]) -> list[Asset]:
    from app.models.infra import AssetType, Environment

    created: list[Asset] = []
    for cid in candidate_ids:
        cand = db.get(DiscoveryCandidate, cid)
        if not cand or cand.imported or cand.asset_id:
            continue
        asset = Asset(
            name=cand.hostname or cand.ip,
            hostname=cand.hostname,
            asset_type=AssetType.PHYSICAL_SERVER,
            environment=Environment.PRODUCTION,
            description=f"Imported from discovery scan #{scan_id} ({cand.source})",
        )
        db.add(asset)
        db.flush()
        db.add(IpAddress(asset_id=asset.id, address=cand.ip))
        cand.imported = True
        cand.asset_id = asset.id
        created.append(asset)
    db.commit()
    return created
