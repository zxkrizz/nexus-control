import { z } from "zod";

export const assetSchema = z.object({
  name: z.string().min(1, "Name is required").max(128),
  hostname: z.string().max(128).optional(),
  description: z.string().max(2000).optional(),
  ram_gb: z.number().min(0).max(4096).nullish(),
  storage_gb: z.number().min(0).max(1048576).nullish(),
});

export const incidentSchema = z.object({
  title: z.string().min(3, "Title too short").max(256),
  description: z.string().max(4000).optional(),
  severity: z.enum(["critical", "high", "medium", "low"]),
});

export type FieldErrors = Record<string, string>;

export function zodErrors(err: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of err.issues) out[String(issue.path[0] ?? "_")] = issue.message;
  return out;
}
