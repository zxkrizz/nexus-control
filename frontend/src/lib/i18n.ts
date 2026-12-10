import i18n from "i18next";
import { initReactI18next } from "react-i18next";

export const resources = {
  en: {
    translation: {
      grp: { monitoring: "Monitoring", inventory: "Inventory", operations: "Operations" },
      nav: {
        dashboard: "Dashboard",
        services: "Services",
        resources: "Resources",
        incidents: "Incidents",
        alerts: "Alerts",
        inventory: "Inventory",
        topology: "Topology",
        containers: "Containers",
        discovery: "Discovery",
        documentation: "Documentation",
        automation: "Automation",
        maintenance: "Maintenance",
        audit: "Audit",
      },
      common: {
        search: "Search",
        signIn: "Sign in",
        save: "Save",
        cancel: "Cancel",
        create: "Create",
        delete: "Delete",
        run: "Run",
        dryRun: "Dry-run",
        export: "Export",
        language: "Language",
        theme: "Theme",
      },
      pages: {
        dashboard: "Console Home",
        assets: "Infrastructure Inventory",
        topology: "Network Topology",
        services: "Service Monitoring",
        resources: "Resource Monitoring",
        containers: "Container Registry",
        docs: "Documentation Center",
        automation: "Automation Library",
        incidents: "Incident Management",
        maintenance: "Maintenance Management",
        audit: "Audit Log",
        alerts: "Alerts",
        discovery: "Discovery",
      },
      bulk: {
        selected: "{{count}} selected",
        setStatus: "Set status",
        delete: "Delete selected",
        confirmDelete: "Delete {{count}} assets?",
      },
      tour: {
        title: "Welcome to Nexus Control",
        step1: "Navigate modules from the sidebar.",
        step2: "Press Ctrl/Cmd+K for the command palette.",
        step3: "Toggle dark mode and language here.",
        next: "Next",
        done: "Done",
      },
    },
  },
  pl: {
    translation: {
      grp: { monitoring: "Monitoring", inventory: "Inwentarz", operations: "Operacje" },
      nav: {
        dashboard: "Pulpit",
        services: "Serwisy",
        resources: "Zasoby",
        incidents: "Incydenty",
        alerts: "Alerty",
        inventory: "Inwentarz",
        topology: "Topologia",
        containers: "Kontenery",
        discovery: "Discovery",
        documentation: "Dokumentacja",
        automation: "Automatyzacja",
        maintenance: "Konserwacja",
        audit: "Audit",
      },
      common: {
        search: "Szukaj",
        signIn: "Zaloguj",
        save: "Zapisz",
        cancel: "Anuluj",
        create: "Utwórz",
        delete: "Usuń",
        run: "Uruchom",
        dryRun: "Dry-run",
        export: "Eksport",
        language: "Język",
        theme: "Motyw",
      },
      pages: {
        dashboard: "Console Home",
        assets: "Inwentarz infrastruktury",
        topology: "Topologia sieci",
        services: "Monitoring serwisów",
        resources: "Monitoring zasobów",
        containers: "Rejestr kontenerów",
        docs: "Centrum dokumentacji",
        automation: "Biblioteka automatyzacji",
        incidents: "Zarządzanie incydentami",
        maintenance: "Zarządzanie konserwacją",
        audit: "Dziennik auditu",
        alerts: "Alerty",
        discovery: "Discovery",
      },
      bulk: {
        selected: "{{count}} wybranych",
        setStatus: "Ustaw status",
        delete: "Usuń wybrane",
        confirmDelete: "Usunąć {{count}} assetów?",
      },
      tour: {
        title: "Witaj w Nexus Control",
        step1: "Moduły nawiguješ z paska bocznego.",
        step2: "Ctrl/Cmd+K otwiera paletę poleceń.",
        step3: "Motyw i język przełączysz tutaj.",
        next: "Dalej",
        done: "Zakończ",
      },
    },
  },
};

const saved = typeof localStorage !== "undefined" ? localStorage.getItem?.("nexus-lang") : null;

i18n.use(initReactI18next).init({
  resources,
  lng: saved === "pl" ? "pl" : "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setLanguage(lang: "en" | "pl") {
  localStorage.setItem?.("nexus-lang", lang);
  i18n.changeLanguage(lang);
}

export default i18n;
