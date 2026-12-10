export type AssetType =
  | "physical_server"
  | "virtual_machine"
  | "container"
  | "workstation"
  | "network_device"
  | "storage"
  | "cloud";

export type AssetStatus = "online" | "offline" | "degraded" | "maintenance" | "retired";
export type Environment = "production" | "development" | "lab";

export interface IpAddress {
  id: number;
  address: string;
  kind: string;
  is_primary: boolean;
}

export interface Asset {
  id: number;
  name: string;
  hostname?: string | null;
  asset_type: AssetType;
  description: string;
  manufacturer?: string | null;
  model?: string | null;
  operating_system?: string | null;
  cpu_info?: string | null;
  cpu_cores?: number | null;
  ram_gb?: number | null;
  storage_gb?: number | null;
  location?: string | null;
  environment: Environment;
  status: AssetStatus;
  tags?: string[];
  parent_id?: number | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  ip_addresses?: IpAddress[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  pages: number;
}

export interface ContainerRecord {
  id: number;
  name: string;
  image: string;
  image_tag: string;
  asset_id: number | null;
  port_mappings: string[];
  network: string | null;
  restart_policy: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceRecord {
  id: number;
  name: string;
  url: string;
  description: string;
  interval_seconds: number;
  expected_status: number;
  timeout_seconds: number;
  enabled: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  last_check: MonitoringCheck | null;
  uptime_pct: number | null;
}

export interface MonitoringCheck {
  id: number;
  service_id: number;
  timestamp: string;
  response_time_ms: number | null;
  http_status: number | null;
  success: boolean;
  error: string | null;
  is_simulated: boolean;
}

export interface MetricPoint {
  id: number;
  asset_id: number | null;
  kind: string;
  value: number;
  timestamp: string;
  source: string;
}

export interface TopologyNode {
  id: number;
  label: string;
  node_type: string;
  asset_id: number | null;
  x: number;
  y: number;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface TopologyEdge {
  id: number;
  source: number;
  target: number;
  label: string | null;
  edge_type: string;
}

export interface DocRecord {
  id: number;
  title: string;
  category: string;
  tags: string[];
  content: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  revision_count: number;
}

export interface DocRevision {
  id: number;
  document_id: number;
  version: number;
  title: string;
  created_at: string;
}

export interface DocDetail extends DocRecord {
  revisions: DocRevision[];
}

export interface ScriptRecord {
  id: number;
  name: string;
  description: string;
  category: string;
  language: "powershell" | "bash" | "python" | "terraform" | "yaml";
  code: string;
  tags: string[];
  version: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ScriptVersion {
  id: number;
  script_id: number;
  version: number;
  created_at: string;
}

export interface ScriptDetail extends ScriptRecord {
  versions: ScriptVersion[];
}

export type IncidentSeverity = "critical" | "high" | "medium" | "low";
export type IncidentStatus = "open" | "investigating" | "monitoring" | "resolved";

export interface Incident {
  id: number;
  title: string;
  description: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  asset_ids?: number[];
  started_at: string;
  resolved_at: string | null;
  root_cause?: string | null;
  resolution_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentUpdate {
  id: number;
  incident_id: number;
  message: string;
  status: IncidentStatus | null;
  created_at: string;
}

export interface IncidentDetail extends Incident {
  updates: IncidentUpdate[];
}

export type MaintenanceStatus = "scheduled" | "in_progress" | "completed" | "cancelled";

export interface MaintenanceWindow {
  id: number;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string;
  asset_ids?: number[];
  status: MaintenanceStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardData {
  counts: {
    total_assets: number;
    by_type: Record<string, number>;
    containers: number;
    services: number;
    services_up: number;
  };
  resources: {
    total_ram_gb: number;
    total_storage_gb: number;
    used_storage_gb: number;
    available_storage_gb: number;
    cpu_pct: number | null;
    memory_pct: number | null;
  };
  health: Record<string, number>;
  cpu_history: { timestamp: string; value: number }[];
  memory_history: { timestamp: string; value: number }[];
  recent_assets: {
    id: number;
    name: string;
    asset_type: string;
    status: string;
    updated_at: string;
    is_demo: boolean;
  }[];
  recent_incidents: {
    id: number;
    title: string;
    severity: string;
    status: string;
    started_at: string;
  }[];
  service_states: {
    id: number;
    name: string;
    url: string;
    status: string;
    response_time_ms: number | null;
    uptime_pct: number | null;
    is_demo: boolean;
  }[];
  upcoming_maintenance: { id: number; title: string; starts_at: string; ends_at: string }[];
  open_incidents: number;
}

export interface User {
  id: number;
  username: string;
  role: "admin" | "editor" | "viewer";
}

export interface AlertRule {
  id: number;
  name: string;
  metric: string;
  threshold: number;
  comparison: string;
  window_minutes: number;
  channel: string;
  target: string | null;
  severity: string;
  resolve_after: number;
  asset_id: number | null;
  enabled: boolean;
  created_at: string;
}

export interface Notification {
  id: number;
  rule_id: number | null;
  channel: string;
  target: string | null;
  status: string;
  detail: string | null;
  created_at: string;
}

export interface DiscoveryScan {
  id: number;
  target: string;
  status: string;
  found: number;
  started_at: string;
  finished_at: string | null;
}

export interface DiscoveryCandidate {
  id: number;
  scan_id: number;
  ip: string;
  hostname?: string | null;
  mac: string | null;
  source: string;
  asset_id: number | null;
  imported: boolean;
}

export interface ScriptRun {
  id: number;
  script_id: number;
  version_id: number | null;
  mode: string;
  status: string;
  exit_code: number | null;
  duration_ms: number | null;
  stdout: string;
  stderr: string;
  triggered_by: string;
  started_at: string;
  finished_at: string | null;
}

export interface ScriptSchedule {
  id: number;
  script_id: number;
  cron: string;
  enabled: boolean;
  last_run_at: string | null;
  created_at: string;
}
