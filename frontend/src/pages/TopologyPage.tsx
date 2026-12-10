import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge,
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Network, Plus, Save, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost, apiPut } from "../lib/api";
import type { Asset, TopologyEdge, TopologyNode } from "../types";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Input, Select } from "../components/ui/input";
import { Dialog } from "../components/ui/dialog";
import { Skeleton } from "../components/ui/skeleton";
import { PageHeader } from "../components/ui/status";
import { cn } from "../lib/utils";

const NODE_COLORS: Record<string, string> = {
  router: "hsl(275 100% 35%)",
  switch: "hsl(203 100% 37%)",
  firewall: "hsl(11 83% 45%)",
  server: "hsl(108 96% 26%)",
  vm: "hsl(26 87% 50%)",
  container: "hsl(196 100% 39%)",
  storage: "hsl(215 8% 45%)",
  segment: "hsl(215 8% 55%)",
  device: "hsl(215 8% 45%)",
};

function TopoNode({ data, selected }: NodeProps) {
  const { label, nodeType, meta } = data as {
    label: string;
    nodeType: string;
    meta: Record<string, string>;
  };
  const color = NODE_COLORS[nodeType] ?? NODE_COLORS.device;
  return (
    <div
      className={cn(
        "rounded-lg border-2 bg-[hsl(var(--card))] px-3 py-2 text-center shadow-lg transition-shadow",
        selected && "ring-2 ring-[hsl(var(--primary))]",
      )}
      style={{ borderColor: color, minWidth: 140 }}
    >
      <Handle type="target" position={Position.Top} id="in" className="!h-2 !w-2 !border-0 !bg-[hsl(var(--muted-foreground))]" />
      <Handle type="source" position={Position.Bottom} id="out" className="!h-2 !w-2 !border-0 !bg-[hsl(var(--muted-foreground))]" />
      <p className="text-xs font-semibold">{label}</p>
      <p className="text-[10px] uppercase tracking-wide" style={{ color }}>
        {nodeType}
      </p>
      {meta?.subnet && <p className="mt-0.5 font-mono text-[9px] text-[hsl(var(--muted-foreground))]">{meta.subnet}</p>}
      {meta?.vlan && <p className="text-[9px] text-[hsl(var(--muted-foreground))]">VLAN {meta.vlan}</p>}
    </div>
  );
}

const nodeTypes = { topo: TopoNode };

function TopologyInner() {
  const qc = useQueryClient();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [selected, setSelected] = useState<TopologyNode | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ label: "", node_type: "server" });
  const [newNode, setNewNode] = useState({ label: "", node_type: "server", x: 300, y: 300 });
  const wrapperRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["topology"],
    queryFn: () => apiGet<{ nodes: TopologyNode[]; edges: TopologyEdge[] }>("/topology"),
  });

  useEffect(() => {
    if (!data) return;
    setNodes(
      data.nodes.map((n) => ({
        id: String(n.id),
        type: "topo",
        position: { x: n.x, y: n.y },
        data: { label: n.label, nodeType: n.node_type, meta: n.meta },
      })),
    );
    setEdges(
      data.edges.map((e) => ({
        id: String(e.id),
        source: String(e.source),
        target: String(e.target),
        label: e.label ?? undefined,
        sourceHandle: "out",
        targetHandle: "in",
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        style: { stroke: "hsl(215 8% 60%)" },
        labelStyle: { fill: "hsl(215 8% 36%)", fontSize: 10 },
      })),
    );
  }, [data, setNodes, setEdges]);

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target) return;
      apiPost<TopologyEdge>("/topology/edges", {
        source: Number(conn.source),
        target: Number(conn.target),
        sourceHandle: conn.sourceHandle ?? "out",
        targetHandle: conn.targetHandle ?? "in",
      }).then(() => qc.invalidateQueries({ queryKey: ["topology"] }));
    },
    [qc],
  );

  const onNodeDragStop = useCallback((_e: unknown, node: Node) => {
    apiPut(`/topology/nodes/${node.id}`, { x: node.position.x, y: node.position.y });
  }, []);

  const onEdgeClick = useCallback((_e: React.MouseEvent, edge: Edge) => {
    if (confirm(`Remove connection ${edge.source} → ${edge.target}?`)) {
      apiDelete(`/topology/edges/${edge.id}`).then(() =>
        qc.invalidateQueries({ queryKey: ["topology"] }),
      );
    }
  }, [qc]);

  const onNodeClick = useCallback(
    (_e: React.MouseEvent, node: Node) => {
      const raw = data?.nodes.find((n) => n.id === Number(node.id));
      setSelected(raw ?? null);
    },
    [data],
  );

  const addMut = useMutation({
    mutationFn: () => apiPost<TopologyNode>("/topology/nodes", newNode),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["topology"] });
      setAddOpen(false);
      setNewNode({ label: "", node_type: "server", x: 300, y: 300 });
    },
  });

  const editMut = useMutation({
    mutationFn: () =>
      apiPut<TopologyNode>(`/topology/nodes/${selected!.id}`, {
        label: editForm.label,
        node_type: editForm.node_type,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["topology"] });
      setEditOpen(false);
      setSelected(null);
    },
  });

  const deleteNode = (id: number) => {
    apiDelete(`/topology/nodes/${id}`).then(() => {
      qc.invalidateQueries({ queryKey: ["topology"] });
      setSelected(null);
    });
  };

  const saveLayout = () => {
    const positions = nodes.map((n) => ({ id: Number(n.id), x: n.position.x, y: n.position.y }));
    apiPost("/topology/layout", { positions }).then(() =>
      qc.invalidateQueries({ queryKey: ["topology"] }),
    );
  };

  const { data: asset } = useQuery({
    queryKey: ["asset", selected?.asset_id],
    queryFn: () => apiGet<Asset>(`/assets/${selected!.asset_id}`),
    enabled: !!selected?.asset_id,
  });

  return (
    <div className="flex h-full">
      <div className="flex-1" ref={wrapperRef}>
        <div className="flex items-center justify-between px-6 pt-6">
          <PageHeader
            title="Network Topology"
            crumbs={[{ label: "Console Home", to: "/" }, { label: "Topology" }]}
            description="Drag to rearrange, click a node for details, connect handles to link devices."
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={saveLayout}>
              <Save size={14} /> Save layout
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus size={14} /> Add node
            </Button>
          </div>
        </div>
        <div className="h-[calc(100vh-160px)] px-6 pb-6">
          {isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeDragStop={onNodeDragStop}
              onEdgeClick={onEdgeClick}
              onNodeClick={onNodeClick}
              nodeTypes={nodeTypes}
              fitView
              proOptions={{ hideAttribution: true }}
            >
              <Background color="hsl(180 4% 88%)" gap={24} />
              <Controls />
            </ReactFlow>
          )}
        </div>
      </div>

      {selected && (
        <div className="w-72 shrink-0 border-l border-[hsl(var(--border))] bg-[hsl(var(--card))] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">{selected.label}</h3>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setEditForm({ label: selected.label, node_type: selected.node_type });
                  setEditOpen(true);
                }}
              >
                Edit
              </Button>
              <Button variant="ghost" size="icon" onClick={() => setSelected(null)}>✕</Button>
            </div>
          </div>
          <p className="mb-3 text-xs text-[hsl(var(--muted-foreground))]">
            Type: {selected.node_type}
            {selected.meta?.subnet ? ` · ${selected.meta.subnet}` : ""}
            {selected.meta?.vlan ? ` · VLAN ${selected.meta.vlan}` : ""}
          </p>
          {asset ? (
            <Card>
              <CardContent className="space-y-1 p-3 text-xs">
                <p className="font-medium text-sm">{asset.name}</p>
                <p className="text-[hsl(var(--muted-foreground))]">{asset.operating_system ?? asset.asset_type}</p>
                <p className="font-mono">{(asset.ip_addresses ?? [])[0]?.address ?? "no IP"}</p>
                <p>Status: {asset.status}</p>
              </CardContent>
            </Card>
          ) : (
            <p className="text-xs text-[hsl(var(--muted-foreground))]">Not linked to an inventory asset.</p>
          )}
          <Button
            variant="destructive"
            size="sm"
            className="mt-3 w-full"
            onClick={() => confirm(`Delete node "${selected.label}" and its connections?`) && deleteNode(selected.id)}
          >
            <Trash2 size={14} /> Delete node
          </Button>
        </div>
      )}

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Edit node">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            editMut.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Label *</label>
            <Input required value={editForm.label} onChange={(e) => setEditForm({ ...editForm, label: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Type</label>
            <Select
              className="w-full"
              value={editForm.node_type}
              onChange={(e) => setEditForm({ ...editForm, node_type: e.target.value })}
            >
              {["router", "switch", "firewall", "server", "vm", "container", "storage", "segment"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={editMut.isPending}>Save</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add topology node">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            addMut.mutate();
          }}
        >
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Label *</label>
            <Input required value={newNode.label} onChange={(e) => setNewNode({ ...newNode, label: e.target.value })} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[hsl(var(--muted-foreground))]">Type</label>
            <Select
              className="w-full"
              value={newNode.node_type}
              onChange={(e) => setNewNode({ ...newNode, node_type: e.target.value })}
            >
              {["router", "switch", "firewall", "server", "vm", "container", "storage", "segment"].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={addMut.isPending}>Add node</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function TopologyPage() {
  return (
    <ReactFlowProvider>
      <TopologyInner />
    </ReactFlowProvider>
  );
}
