"""Seed a realistic demonstration environment on first launch."""

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.automation import AutomationScript, ScriptVersion
from app.models.docs import DocRevision, Documentation
from app.models.infra import (
    Asset, AssetStatus, AssetType, Container, Environment, IpAddress, Network, Vlan,
)
from app.models.incidents import Incident, IncidentSeverity, IncidentStatus, IncidentUpdate
from app.models.maintenance import MaintenanceStatus, MaintenanceWindow
from app.models.monitoring import Service
from app.models.topology import TopologyEdge, TopologyNode


def seed(db: Session) -> bool:
    if db.query(Asset.id).first():
        return False
    now = datetime.now(timezone.utc)

    # --- Networks & VLANs ---
    mgmt = Network(cidr="192.168.1.0/24", name="Management", description="Out-of-band management network", gateway="192.168.1.1")
    servers = Network(cidr="192.168.10.0/24", name="Servers", description="Server and VM network", gateway="192.168.10.1")
    iot = Network(cidr="192.168.20.0/24", name="IoT", description="IoT and smart home devices", gateway="192.168.20.1")
    db.add_all([mgmt, servers, iot])
    db.flush()
    db.add_all([
        Vlan(vlan_id=10, name="Management", network_id=mgmt.id, description="iLO, switch management"),
        Vlan(vlan_id=20, name="Servers", network_id=servers.id, description="Production workloads"),
        Vlan(vlan_id=30, name="IoT", network_id=iot.id, description="Isolated IoT segment"),
    ])

    # --- Assets ---
    prx = Asset(
        name="prx-niwait-node1", hostname="prx-niwait-node1.lab", asset_type=AssetType.PHYSICAL_SERVER,
        description="Primary Proxmox VE hypervisor", manufacturer="Lenovo", model="ThinkSystem SR630",
        operating_system="Proxmox VE 8.2", cpu_info="AMD EPYC 7313P", cpu_cores=16, ram_gb=128,
        storage_gb=7680, location="Rack A1", environment=Environment.PRODUCTION, status=AssetStatus.ONLINE,
        tags=["proxmox", "hypervisor", "core"], is_demo=True,
        ip_addresses=[IpAddress(address="192.168.10.10", is_primary=True), IpAddress(address="00:1B:21:XX:XX:01", kind="mac")],
    )
    ai = Asset(
        name="ai-workstation", hostname="ai-workstation.lab", asset_type=AssetType.VIRTUAL_MACHINE,
        description="GPU inference workstation VM", operating_system="Ubuntu 24.04 LTS",
        cpu_info="vCPU x8", cpu_cores=8, ram_gb=32, storage_gb=500, location="Rack A1 (VM)",
        environment=Environment.LAB, status=AssetStatus.ONLINE, parent_id=prx.id, tags=["ai", "gpu"],
        is_demo=True, ip_addresses=[IpAddress(address="192.168.10.21", is_primary=True)],
    )
    win = Asset(
        name="windows-lab", hostname="windows-lab.lab", asset_type=AssetType.VIRTUAL_MACHINE,
        description="Windows test bench VM", operating_system="Windows 11 Pro",
        cpu_cores=4, ram_gb=16, storage_gb=250, location="Rack A1 (VM)",
        environment=Environment.LAB, status=AssetStatus.ONLINE, parent_id=prx.id, tags=["windows", "lab"],
        is_demo=True, ip_addresses=[IpAddress(address="192.168.10.22", is_primary=True)],
    )
    mon = Asset(
        name="monitoring-server", hostname="monitoring.lab", asset_type=AssetType.VIRTUAL_MACHINE,
        description="Grafana + Prometheus + Alertmanager", operating_system="Debian 12",
        cpu_cores=4, ram_gb=8, storage_gb=200, location="Rack A1 (VM)",
        environment=Environment.PRODUCTION, status=AssetStatus.ONLINE, parent_id=prx.id,
        tags=["monitoring", "observability"], is_demo=True,
        ip_addresses=[IpAddress(address="192.168.10.30", is_primary=True)],
    )
    ws = Asset(
        name="ops-workstation", hostname="ops-ws", asset_type=AssetType.WORKSTATION,
        description="Primary engineering workstation", manufacturer="Dell", model="Precision 5680",
        operating_system="Fedora 40", cpu_cores=12, ram_gb=64, storage_gb=2000,
        location="Desk 3", environment=Environment.PRODUCTION, status=AssetStatus.ONLINE,
        tags=["workstation"], is_demo=True, ip_addresses=[IpAddress(address="192.168.1.50", is_primary=True)],
    )
    fw = Asset(
        name="fw-edge-01", hostname="fw-edge-01", asset_type=AssetType.NETWORK_DEVICE,
        description="Edge firewall / router", manufacturer="OPNsense", model="Hardware C3558",
        operating_system="OPNsense 24.7", location="Rack A2", environment=Environment.PRODUCTION,
        status=AssetStatus.ONLINE, tags=["firewall", "edge"], is_demo=True,
        ip_addresses=[IpAddress(address="192.168.1.1", is_primary=True)],
    )
    core_sw = Asset(
        name="sw-core-01", hostname="sw-core-01", asset_type=AssetType.NETWORK_DEVICE,
        description="Core 10G switch", manufacturer="MikroTik", model="CRS309",
        location="Rack A1", environment=Environment.PRODUCTION, status=AssetStatus.ONLINE,
        tags=["switch", "core"], is_demo=True, ip_addresses=[IpAddress(address="192.168.1.2", is_primary=True)],
    )
    nas = Asset(
        name="nas-primary", hostname="nas-primary", asset_type=AssetType.STORAGE,
        description="Primary NAS (PBS backups + media)", manufacturer="Synology", model="RS4021xs+",
        operating_system="DSM 7.2", cpu_cores=4, ram_gb=16, storage_gb=48000,
        location="Rack A3", environment=Environment.PRODUCTION, status=AssetStatus.ONLINE,
        tags=["nas", "backup"], is_demo=True, ip_addresses=[IpAddress(address="192.168.10.40", is_primary=True)],
    )
    cloud = Asset(
        name="aws-backup-vault", asset_type=AssetType.CLOUD,
        description="Offsite S3 backup bucket", manufacturer="AWS", model="S3",
        location="eu-central-1", environment=Environment.PRODUCTION, status=AssetStatus.ONLINE,
        tags=["cloud", "backup"], is_demo=True,
    )
    db.add_all([prx, ai, win, mon, ws, fw, core_sw, nas, cloud])
    db.flush()
    prx.parent_id = None

    # --- Containers ---
    db.add_all([
        Container(name="uptime-kuma", image="louislam/uptime-kuma", image_tag="1.23", asset_id=mon.id,
                  port_mappings=["3001:3001"], network="monitoring", status="running", created_at=now - timedelta(days=120)),
        Container(name="postgres", image="postgres", image_tag="16", asset_id=mon.id,
                  port_mappings=["5432:5432"], network="monitoring", status="running", created_at=now - timedelta(days=200)),
        Container(name="home-assistant", image="homeassistant/home-assistant", image_tag="2024.8", asset_id=prx.id,
                  port_mappings=["8123:8123"], network="iot", status="running", created_at=now - timedelta(days=300)),
        Container(name="pbs", image="proxmox/backup-server", image_tag="3.2", asset_id=prx.id,
                  port_mappings=["8007:8007"], network="management", status="running", created_at=now - timedelta(days=150)),
    ])

    # --- Services ---
    db.add_all([
        Service(name="Proxmox Web UI", url="https://prx-niwait-node1:8006", description="Hypervisor management",
                interval_seconds=60, expected_status=200, is_demo=True),
        Service(name="Home Assistant", url="http://192.168.20.10:8123", description="Smart home automation",
                interval_seconds=60, expected_status=200, is_demo=True),
        Service(name="Monitoring (Grafana)", url="http://192.168.10.30:3000", description="Dashboards",
                interval_seconds=60, expected_status=200, is_demo=True),
        Service(name="Uptime Kuma", url="http://192.168.10.30:3001", description="Uptime monitoring",
                interval_seconds=60, expected_status=200, is_demo=True),
        Service(name="Documentation", url="http://192.168.10.31:8080", description="Internal wiki",
                interval_seconds=120, expected_status=200, is_demo=True),
    ])

    # --- Topology ---
    internet = TopologyNode(label="Internet", node_type="segment", x=400, y=40, meta={"subnet": "0.0.0.0/0"})
    firewall = TopologyNode(label="fw-edge-01", node_type="firewall", asset_id=fw.id, x=400, y=160, meta={"vlan": 10, "subnet": "192.168.1.0/24"})
    core = TopologyNode(label="sw-core-01", node_type="switch", asset_id=core_sw.id, x=400, y=290, meta={"subnet": "192.168.1.0/24"})
    host = TopologyNode(label="prx-niwait-node1", node_type="server", asset_id=prx.id, x=400, y=430, meta={"subnet": "192.168.10.0/24"})
    ha = TopologyNode(label="CT: home-assistant", node_type="container", x=160, y=570, meta={"subnet": "192.168.20.0/24", "vlan": 30})
    ais = TopologyNode(label="VM: ai-workstation", node_type="vm", asset_id=ai.id, x=340, y=570)
    mons = TopologyNode(label="CT: monitoring", node_type="container", asset_id=mon.id, x=520, y=570)
    pbss = TopologyNode(label="CT: pbs", node_type="container", x=680, y=570, meta={"subnet": "192.168.10.0/24"})
    nasn = TopologyNode(label="nas-primary", node_type="storage", asset_id=nas.id, x=680, y=430)
    db.add_all([internet, firewall, core, host, ha, ais, mons, pbss, nasn])
    db.flush()
    db.add_all([
        TopologyEdge(source=internet.id, target=firewall.id, label="WAN"),
        TopologyEdge(source=firewall.id, target=core.id, label="VLAN 10"),
        TopologyEdge(source=core.id, target=host.id, label="10G"),
        TopologyEdge(source=host.id, target=ha.id, label="VLAN 30"),
        TopologyEdge(source=host.id, target=ais.id),
        TopologyEdge(source=host.id, target=mons.id),
        TopologyEdge(source=host.id, target=pbss.id),
        TopologyEdge(source=core.id, target=nasn.id, label="VLAN 20"),
    ])

    # --- Documentation ---
    docs = [
        Documentation(
            title="Proxmox Cluster Runbook", category="Runbooks", tags=["proxmox", "runbook"],
            content="# Proxmox Cluster Runbook\n\n## Add node\n\n```bash\npvecm add 192.168.10.11\n```\n\n## VM migration\n\n```bash\nqm migrate 101 pve2 --online\n```\n",
            is_demo=True,
        ),
        Documentation(
            title="VLAN Strategy", category="Networking", tags=["vlan", "network"],
            content="# VLAN Strategy\n\n| VLAN | Purpose | Subnet |\n|------|---------|--------|\n| 10 | Management | 192.168.1.0/24 |\n| 20 | Servers | 192.168.10.0/24 |\n| 30 | IoT | 192.168.20.0/24 |\n",
            is_demo=True,
        ),
        Documentation(
            title="Backup Policy", category="Backup", tags=["backup", "pbs"],
            content="# Backup Policy\n\n- Daily incremental to PBS (retention 14d)\n- Weekly full to NAS (retention 8w)\n- Monthly offsite to S3 (retention 12m)\n",
            is_demo=True,
        ),
        Documentation(
            title="Incident: NAS Fan Failure", category="Troubleshooting", tags=["nas", "hardware"],
            content="# NAS Fan Failure\n\nFan 2 triggered a warning. Replaced with a Noctua NF-R8. Monitor via IPMI.\n",
            is_demo=True,
        ),
    ]
    db.add_all(docs)
    db.flush()
    for d in docs:
        db.add(DocRevision(document_id=d.id, version=1, title=d.title, content=d.content))

    # --- Automation ---
    scripts = [
        AutomationScript(
            name="backup-verify.sh", description="Verify latest PBS snapshot", category="Backup",
            language="bash", tags=["pbs", "backup"], is_demo=True, version=1,
            code="#!/usr/bin/env bash\nset -euo pipefail\nproxmox-backup-client list --repo pbs@backup | tail -5\n",
        ),
        AutomationScript(
            name="vm-inventory.ps1", description="Export Hyper-V VM inventory to CSV", category="Virtualization",
            language="powershell", tags=["hyperv", "inventory"], is_demo=True, version=1,
            code="Get-VM | Select-Object Name, State, CPUUsage, MemoryAssigned | Export-Csv vm-inventory.csv\n",
        ),
        AutomationScript(
            name="disk-alert.py", description="Alert when any mount exceeds 90%", category="Monitoring",
            language="python", tags=["disk", "alert"], is_demo=True, version=1,
            code="import shutil\nfor part in shutil.disk_partitions():\n    u = shutil.disk_usage(part.mountpoint)\n    if u.used / u.total > 0.9:\n        print(f'ALERT {part.mountpoint} {u.used/u.total:.0%}')\n",
        ),
        AutomationScript(
            name="vlan.tf", description="Terraform: define lab VLANs", category="Networking",
            language="terraform", tags=["terraform", "vlan"], is_demo=True, version=1,
            code='resource "network_vlan" "lab" {\n  vlan_id = 30\n  name    = "iot-lab"\n}\n',
        ),
    ]
    db.add_all(scripts)
    db.flush()
    for s in scripts:
        db.add(ScriptVersion(script_id=s.id, version=1, code=s.code))

    # --- Incidents ---
    inc1 = Incident(
        title="NAS fan 2 warning", description="SMART/fan sensor warning on nas-primary.",
        severity=IncidentSeverity.MEDIUM, status=IncidentStatus.RESOLVED, asset_ids=[nas.id],
        started_at=now - timedelta(days=6), resolved_at=now - timedelta(days=5),
        root_cause="Dust-clogged fan bearing", resolution_notes="Replaced fan; sensor green for 48h.",
    )
    inc2 = Incident(
        title="Intermittent packet loss on VLAN 30", description="IoT segment drops ~2% packets during backup windows.",
        severity=IncidentSeverity.HIGH, status=IncidentStatus.INVESTIGATING, asset_ids=[core_sw.id, iot.id],
        started_at=now - timedelta(hours=20),
    )
    db.add_all([inc1, inc2])
    db.flush()
    db.add_all([
        IncidentUpdate(incident_id=inc1.id, message="Incident created", status=IncidentStatus.OPEN),
        IncidentUpdate(incident_id=inc1.id, message="Fan replaced, monitoring", status=IncidentStatus.MONITORING),
        IncidentUpdate(incident_id=inc1.id, message="Resolved after 48h clean", status=IncidentStatus.RESOLVED),
        IncidentUpdate(incident_id=inc2.id, message="Incident created", status=IncidentStatus.OPEN),
        IncidentUpdate(incident_id=inc2.id, message="Correlating with backup window", status=IncidentStatus.INVESTIGATING),
    ])

    # --- Maintenance ---
    db.add_all([
        MaintenanceWindow(
            title="Core switch firmware upgrade", description="Upgrade CRS309 to 7.15.",
            starts_at=now + timedelta(days=2), ends_at=now + timedelta(days=2, hours=3),
            asset_ids=[core_sw.id], status=MaintenanceStatus.SCHEDULED,
        ),
        MaintenanceWindow(
            title="PBS storage scrub", description="Monthly checksum scrub on PBS repo.",
            starts_at=now + timedelta(days=5), ends_at=now + timedelta(days=5, hours=6),
            asset_ids=[prx.id, nas.id], status=MaintenanceStatus.SCHEDULED,
        ),
    ])

    db.commit()
    return True


def seed_auth(db: Session) -> None:
    """Idempotent: ensure the admin user and the bootstrap API key exist."""
    from app.core.config import settings
    from app.core.security import hash_password, hash_token
    from app.models.auth import ROLE_ADMIN, ApiKey, User

    admin = db.query(User).filter(User.username == "admin").first()
    if not admin:
        admin = User(username="admin", password_hash=hash_password(settings.admin_password), role=ROLE_ADMIN)
        db.add(admin)
        db.flush()
    if not db.query(ApiKey).filter(ApiKey.label == "bootstrap").first():
        db.add(ApiKey(user_id=admin.id, label="bootstrap", key_hash=hash_token(settings.api_key)))
    db.commit()


def seed_alerts(db: Session) -> None:
    """Idempotent: ensure a baseline CPU alert rule exists."""
    from app.models.alerts import AlertRule

    if not db.query(AlertRule).filter(AlertRule.name == "CPU high").first():
        db.add(
            AlertRule(
                name="CPU high",
                metric="cpu",
                threshold=85.0,
                comparison="gt",
                window_minutes=5,
                channel="none",
                severity="medium",
            )
        )
        db.commit()
