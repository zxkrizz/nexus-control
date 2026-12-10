import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../lib/api";
import { PageHeader } from "../components/ui/status";
import { Badge } from "../components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "../components/ui/table";
import type { Page } from "../types";

type Entry = {
  id: number;
  username: string;
  action: string;
  entity: string;
  entity_id: number | null;
  detail: string | null;
  created_at: string;
};

export function AuditPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ["audit", page],
    queryFn: () => apiGet<Page<Entry>>(`/auth/audit?page=${page}&page_size=50`),
  });

  return (
    <div className="p-6">
      <PageHeader
        title="Audit Log"
        description="Who changed what, and when."
        crumbs={[{ label: "Console Home", to: "/" }, { label: "Audit" }]}
      />
      <div className="rounded-md border border-[hsl(var(--border))] bg-card">
        <Table>
          <THead>
            <TR>
              <TH>Time</TH>
              <TH>User</TH>
              <TH>Action</TH>
              <TH>Entity</TH>
              <TH>Detail</TH>
            </TR>
          </THead>
          <TBody>
            {(data?.items ?? []).map((e) => (
              <TR key={e.id}>
                <TD className="whitespace-nowrap text-xs text-[hsl(var(--muted-foreground))]">
                  {new Date(e.created_at).toLocaleString()}
                </TD>
                <TD>{e.username}</TD>
                <TD><Badge tone="info">{e.action}</Badge></TD>
                <TD className="text-xs">{e.entity}{e.entity_id ? `#${e.entity_id}` : ""}</TD>
                <TD className="max-w-64 truncate text-xs text-[hsl(var(--muted-foreground))]">{e.detail ?? ""}</TD>
              </TR>
            ))}
            {!isLoading && !data?.items.length && (
              <TR><TD colSpan={5} className="py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">No audit entries</TD></TR>
            )}
          </TBody>
        </Table>
      </div>
      {data && data.pages > 1 && (
        <div className="mt-3 flex items-center gap-2 text-xs">
          <button className="text-[hsl(var(--primary))] disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Prev
          </button>
          <span>Page {data.page} / {data.pages}</span>
          <button className="text-[hsl(var(--primary))] disabled:opacity-40" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
