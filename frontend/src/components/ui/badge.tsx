import * as React from "react";
import { cn } from "../../lib/utils";

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "success" | "warning" | "destructive" | "info";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        {
          neutral: "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))]",
          success: "bg-[hsl(var(--success))]/15 text-[hsl(var(--success-text))]",
          warning: "bg-[hsl(var(--warning))]/15 text-[hsl(var(--warning-text))]",
          destructive: "bg-[hsl(var(--destructive))]/15 text-[hsl(var(--destructive-text))]",
          info: "bg-[hsl(var(--primary))]/15 text-[hsl(var(--info-text))]",
        }[tone],
        className,
      )}
      {...props}
    />
  );
}
