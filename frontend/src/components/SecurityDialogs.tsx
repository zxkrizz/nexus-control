import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Shield, Trash2, RefreshCw } from "lucide-react";
import { apiGet, apiPost, apiDelete } from "../lib/api";
import { toast } from "./ui/toast";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input } from "./ui/input";

export function TwoFactorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const setup = useMutation({
    mutationFn: () => apiPost<{ secret: string; uri: string }>("/auth/2fa/setup", {}),
    onSuccess: (d) => setSecret(d.secret),
  });
  const enable = useMutation({
    mutationFn: () => apiPost("/auth/2fa/enable", { code }),
    onSuccess: () => {
      toast("2FA enabled", "success");
      onClose();
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  const disable = useMutation({
    mutationFn: () => apiPost("/auth/2fa/disable", { code }),
    onSuccess: () => {
      toast("2FA disabled", "success");
      onClose();
    },
    onError: (e: Error) => toast(e.message, "error"),
  });
  return (
    <Dialog open={open} onClose={onClose} title="Two-factor authentication">
      <div className="space-y-3">
        {secret && <p className="break-all font-mono text-xs">{secret}</p>}
        <Input placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
        <div className="flex justify-end gap-2">
          {!secret && (
            <Button size="sm" variant="outline" onClick={() => setup.mutate()}>
              <Shield size={12} /> Start setup
            </Button>
          )}
          {secret && (
            <Button size="sm" disabled={code.length !== 6} onClick={() => enable.mutate()}>
              Enable
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={code.length !== 6} onClick={() => disable.mutate()}>
            Disable
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function ApiKeysDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<string[]>(["read", "write"]);
  const keys = useQuery({ queryKey: ["api-keys"], queryFn: () => apiGet<{ id: number; label: string; scopes: string[] }[]>("/auth/api-keys"), enabled: open });
  const create = useMutation({
    mutationFn: () => apiPost<{ token: string }>("/auth/api-keys", { label, scopes }),
    onSuccess: (d) => {
      toast(`Key token: ${d.token}`, "success");
      qc.invalidateQueries({ queryKey: ["api-keys"] });
    },
  });
  const rotate = useMutation({
    mutationFn: (id: number) => apiPost<{ token: string }>(`/auth/api-keys/${id}/rotate`, {}),
    onSuccess: (d) => toast(`Rotated: ${d.token}`, "success"),
  });
  const del = useMutation({
    mutationFn: (id: number) => apiDelete(`/auth/api-keys/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["api-keys"] }),
  });
  return (
    <Dialog open={open} onClose={onClose} title="API keys">
      <div className="space-y-3">
        {(keys.data ?? []).map((k) => (
          <div key={k.id} className="flex items-center gap-2 text-xs">
            <span className="font-medium">{k.label}</span>
            <span className="text-[hsl(var(--muted-foreground))]">{k.scopes.join(",")}</span>
            <button aria-label={`Rotate ${k.label}`} onClick={() => rotate.mutate(k.id)}>
              <RefreshCw size={12} />
            </button>
            <button aria-label={`Delete ${k.label}`} onClick={() => del.mutate(k.id)}>
              <Trash2 size={12} className="text-[hsl(var(--destructive))]" />
            </button>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <Input placeholder="Label" value={label} onChange={(e) => setLabel(e.target.value)} />
          {["read", "write"].map((s) => (
            <label key={s} className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={scopes.includes(s)}
                onChange={(e) => setScopes((p) => (e.target.checked ? [...p, s] : p.filter((x) => x !== s)))}
              />
              {s}
            </label>
          ))}
          <Button size="sm" disabled={!label} onClick={() => create.mutate()}>
            <KeyRound size={12} /> Create
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
