import { useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";

type Toast = { id: number; msg: string; tone: "success" | "error" };

let pushFn: (t: Omit<Toast, "id">) => void = () => {};

export function toast(msg: string, tone: "success" | "error" = "success") {
  pushFn({ msg, tone });
}

export function ToastHost() {
  const [items, setItems] = useState<Toast[]>([]);

  useEffect(() => {
    pushFn = (t) => {
      const id = Date.now() + Math.random();
      setItems((s) => [...s, { ...t, id }]);
      setTimeout(() => setItems((s) => s.filter((i) => i.id !== id)), 3500);
    };
    return () => {
      pushFn = () => {};
    };
  }, []);

  return (
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-72 flex-col gap-2" role="status" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto flex items-center gap-2 rounded-md border border-[hsl(var(--border))] bg-card px-3 py-2 text-sm shadow-lg"
        >
          {t.tone === "success" ? (
            <CheckCircle2 size={15} className="shrink-0 text-[hsl(var(--success))]" />
          ) : (
            <XCircle size={15} className="shrink-0 text-[hsl(var(--destructive))]" />
          )}
          <span className="truncate">{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
