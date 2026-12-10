import * as React from "react";
import { cn } from "../../lib/utils";

export function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "secondary" | "ghost" | "destructive" | "outline";
  size?: "default" | "sm" | "icon";
}) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--primary))]/50",
        "disabled:pointer-events-none disabled:opacity-50",
        {
          default: "bg-[hsl(var(--primary))] text-[hsl(var(--primary-foreground))] hover:bg-[hsl(var(--primary))]/90",
          secondary: "bg-[hsl(var(--surface))] text-foreground hover:bg-[hsl(var(--accent))]",
          ghost: "hover:bg-[hsl(var(--accent))] text-muted-foreground hover:text-foreground",
          destructive: "bg-[hsl(var(--destructive))] text-white hover:bg-[hsl(var(--destructive))]/90",
          outline: "border border-[hsl(var(--border))] bg-transparent hover:bg-[hsl(var(--accent))]",
        }[variant],
        {
          default: "h-9 px-4",
          sm: "h-8 px-3 text-xs",
          icon: "h-8 w-8",
        }[size],
        className,
      )}
      {...props}
    />
  );
}
