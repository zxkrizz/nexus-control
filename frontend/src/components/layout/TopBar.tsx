import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Bell, Grid3x3, HelpCircle, Inbox, KeyRound, Menu, Moon, Search, Settings, Shield, Sun } from "lucide-react";
import { applyTheme } from "../../lib/theme";
import { setLanguage } from "../../lib/i18n";
import { ApiKeysDialog, TwoFactorDialog } from "../SecurityDialogs";

export function TopBar({ onToggleNav, user }: { onToggleNav: () => void; user: { username: string; role: string } }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const { t, i18n } = useTranslation();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [twoFa, set2fa] = useState(false);
  const [keysOpen, setKeys] = useState(false);

  return (
    <header className="flex h-10 shrink-0 items-center gap-3 bg-[hsl(var(--topbar))] px-3 text-white">
      <div className="flex items-center gap-2">
        <span className="rounded-sm bg-card px-1.5 py-0.5 text-[11px] font-bold italic text-[#232f3e]">
          aws
        </span>
        <button onClick={onToggleNav} className="rounded p-1 text-[#aab7b8] hover:bg-card/10 hover:text-white" aria-label="Toggle navigation">
          <Menu size={16} />
        </button>
        <Grid3x3 size={16} className="text-[#aab7b8]" />
      </div>

      <form
        className="mx-auto flex w-full max-w-2xl items-center"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(q.trim() ? `/assets?search=${encodeURIComponent(q.trim())}` : "/assets");
        }}
      >
        <div className="relative w-full">
          <Search size={14} className="absolute left-2.5 top-1.5 text-[#aab7b8]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("common.search")}
            className="h-7 w-full rounded-sm border border-[#5f6b7a] bg-[#1a242f] pl-8 pr-16 text-xs italic text-white placeholder:text-[#aab7b8] focus:border-[#ff9900] focus:outline-none"
          />
          <span className="absolute right-2 top-1 rounded-sm border border-[#5f6b7a] px-1 text-[10px] text-[#aab7b8]">
            [Option+S]
          </span>
        </div>
      </form>

      <div className="flex items-center gap-1 text-[#aab7b8]">
        {[Inbox, Bell, HelpCircle, Settings].map((Icon, i) => (
          <button key={i} className="rounded p-1 hover:bg-card/10 hover:text-white" aria-label="console action">
            <Icon size={15} />
          </button>
        ))}
      </div>

      <button
        className="rounded px-1.5 py-1 text-[11px] font-semibold hover:bg-card/10 hover:text-white"
        aria-label={t("common.language")}
        title={t("common.language")}
        onClick={() => setLanguage(i18n.language === "pl" ? "en" : "pl")}
      >
        {i18n.language === "pl" ? "PL" : "EN"}
      </button>
      <button
        className="rounded p-1 hover:bg-card/10 hover:text-white"
        aria-label={t("common.theme")}
        onClick={() => {
          const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
          applyTheme(next);
          setDark(next === "dark");
        }}
      >
        {dark ? <Sun size={15} /> : <Moon size={15} />}
      </button>

      <button className="flex items-center gap-1 rounded-sm bg-card px-2 py-1 text-xs font-medium text-[hsl(var(--foreground))] hover:bg-card/80">
        eu-central-1 <span className="text-[8px]">▼</span>
      </button>
      <button className="flex items-center gap-1 rounded-sm bg-card px-2 py-1 text-xs font-medium text-[hsl(var(--foreground))] hover:bg-card/80">
        admin@nexus.local @ 1234-5678-9012 <span className="text-[8px]">▼</span>
      </button>
      <button
        className="flex items-center gap-1 rounded-sm px-2 py-1 text-xs hover:bg-card/10"
        title="Sign out"
        onClick={async () => {
          const csrf = document.cookie.split("; ").find((c) => c.startsWith("nexus_csrf="))?.split("=")[1];
          await fetch("/api/auth/logout", {
            method: "POST",
            credentials: "include",
            headers: csrf ? { "X-CSRF-Token": csrf } : {},
          });
          window.location.reload();
        }}
      >
        {user.username} · {user.role}
      </button>
      <button
        className="rounded p-1 hover:bg-card/10 hover:text-white"
        aria-label="Two-factor authentication"
        title="Two-factor authentication"
        onClick={() => set2fa(true)}
      >
        <Shield size={15} />
      </button>
      {user.role === "admin" && (
        <button
          className="rounded p-1 hover:bg-card/10 hover:text-white"
          aria-label="API keys"
          title="API keys"
          onClick={() => setKeys(true)}
        >
          <KeyRound size={15} />
        </button>
      )}
      <TwoFactorDialog open={twoFa} onClose={() => set2fa(false)} />
      <ApiKeysDialog open={keysOpen} onClose={() => setKeys(false)} />
    </header>
  );
}
