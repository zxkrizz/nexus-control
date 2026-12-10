import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { apiPost } from "../lib/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";

export function LoginPage({ onDone }: { onDone: () => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const mut = useMutation({
    mutationFn: () => apiPost<{ username: string }>("/auth/login", { username, password }),
    onSuccess: () => {
      setError("");
      onDone();
    },
    onError: (e: Error) => setError(e.message),
  });

  return (
    <div className="flex h-screen items-center justify-center bg-[hsl(var(--background))]">
      <form
        className="w-80 space-y-3 rounded-lg border border-[hsl(var(--border))] bg-card p-6 shadow-lg"
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate();
        }}
      >
        <div className="flex items-center gap-2">
          <Lock size={16} className="text-[hsl(var(--primary))]" />
          <h1 className="text-lg font-semibold">Nexus Control</h1>
        </div>
        <p className="text-xs text-[hsl(var(--muted-foreground))]">Sign in to continue</p>
        <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" autoFocus />
        <Input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
        />
        {error && <p className="text-xs text-[hsl(var(--destructive))]">{error}</p>}
        <Button type="submit" className="w-full" disabled={mut.isPending}>
          Sign in
        </Button>
      </form>
    </div>
  );
}
