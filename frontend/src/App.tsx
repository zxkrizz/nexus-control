import { lazy as reactLazy, Suspense, useEffect, useState } from "react";
const lazy = reactLazy;
import { Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { CommandPalette } from "./components/CommandPalette";
import { Tour } from "./components/Tour";
import { ToastHost } from "./components/ui/toast";
import { applyTheme, getTheme } from "./lib/theme";
import { apiGet } from "./lib/api";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { AuditPage } from "./pages/AuditPage";
import { Skeleton } from "./components/ui/skeleton";
import type { User } from "./types";

const AssetsPage = lazy(() => import("./pages/AssetsPage").then((m) => ({ default: m.AssetsPage })));
const AssetDetailPage = lazy(() => import("./pages/AssetDetailPage").then((m) => ({ default: m.AssetDetailPage })));
const TopologyPage = lazy(() => import("./pages/TopologyPage").then((m) => ({ default: m.TopologyPage })));
const ServicesPage = lazy(() => import("./pages/ServicesPage").then((m) => ({ default: m.ServicesPage })));
const ResourcesPage = lazy(() => import("./pages/ResourcesPage").then((m) => ({ default: m.ResourcesPage })));
const ContainersPage = lazy(() => import("./pages/ContainersPage").then((m) => ({ default: m.ContainersPage })));
const DocsPage = lazy(() => import("./pages/DocsPage").then((m) => ({ default: m.DocsPage })));
const DocDetailPage = lazy(() => import("./pages/DocDetailPage").then((m) => ({ default: m.DocDetailPage })));
const AutomationPage = lazy(() => import("./pages/AutomationPage").then((m) => ({ default: m.AutomationPage })));
const IncidentsPage = lazy(() => import("./pages/IncidentsPage").then((m) => ({ default: m.IncidentsPage })));
const IncidentDetailPage = lazy(() => import("./pages/IncidentDetailPage").then((m) => ({ default: m.IncidentDetailPage })));
const MaintenancePage = lazy(() => import("./pages/MaintenancePage").then((m) => ({ default: m.MaintenancePage })));
const AlertsPage = lazy(() => import("./pages/AlertsPage").then((m) => ({ default: m.AlertsPage })));
const DiscoveryPage = lazy(() => import("./pages/DiscoveryPage").then((m) => ({ default: m.DiscoveryPage })));

const qc = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

applyTheme(getTheme());

function PageFallback() {
  return (
    <div className="space-y-3 p-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40" />
      <Skeleton className="h-40" />
    </div>
  );
}

function Shell({ user }: { user: User }) {
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <TopBar
        user={user}
        onToggleNav={() => {
          if (window.matchMedia("(max-width: 767px)").matches) setMobileOpen((v) => !v);
          else setNavCollapsed((c) => !c);
        }}
      />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          collapsed={navCollapsed}
          onToggle={() => setNavCollapsed((c) => !c)}
          role={user.role}
          mobileOpen={mobileOpen}
          onClose={() => setMobileOpen(false)}
        />
        <main className="flex-1 overflow-y-auto">
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/assets" element={<AssetsPage />} />
                <Route path="/assets/:id" element={<AssetDetailPage />} />
                <Route path="/topology" element={<TopologyPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/resources" element={<ResourcesPage />} />
                <Route path="/containers" element={<ContainersPage />} />
                <Route path="/docs" element={<DocsPage />} />
                <Route path="/docs/:id" element={<DocDetailPage />} />
                <Route path="/automation" element={<AutomationPage />} />
                <Route path="/incidents" element={<IncidentsPage />} />
                <Route path="/incidents/:id" element={<IncidentDetailPage />} />
                <Route path="/maintenance" element={<MaintenancePage />} />
                <Route path="/alerts" element={<AlertsPage />} />
                <Route path="/discovery" element={<DiscoveryPage />} />
                <Route path="/audit" element={<AuditPage />} />
                <Route
                  path="*"
                  element={
                    <div className="p-6 text-sm text-[hsl(var(--muted-foreground))]">
                      Page not found.{" "}
                      <a className="text-[hsl(var(--primary))] hover:underline" href="/">
                        Back to Console Home
                      </a>
                    </div>
                  }
                />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Tour />
      <ToastHost />
    </div>
  );
}

function Root() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<User>("/auth/me"),
    retry: false,
    staleTime: 60_000,
  });
  if (me.isError) return <LoginPage onDone={() => me.refetch()} />;
  if (!me.data) return <PageFallback />;
  return <Shell user={me.data} />;
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <Root />
    </QueryClientProvider>
  );
}
