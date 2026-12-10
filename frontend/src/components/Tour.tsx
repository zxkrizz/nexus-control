import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";

const KEY = "nexus-tour-done";

export function Tour() {
  const { t } = useTranslation();
  const [done, setDone] = useState(() => localStorage.getItem?.(KEY) === "1");
  const [step, setStep] = useState(0);
  if (done) return null;
  const steps = [t("tour.step1"), t("tour.step2"), t("tour.step3")];
  const finish = () => {
    localStorage.setItem?.(KEY, "1");
    setDone(true);
  };
  return (
    <div role="region" aria-label="Onboarding" className="fixed bottom-4 right-4 z-50 w-72 rounded-lg border border-[hsl(var(--border))] bg-card p-4 shadow-2xl">
      <p className="text-sm font-semibold">{t("tour.title")}</p>
      <p className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{steps[step]}</p>
      <div className="mt-3 flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={finish}>
          {t("tour.done")}
        </Button>
        <Button size="sm" onClick={() => (step < steps.length - 1 ? setStep(step + 1) : finish())}>
          {t("tour.next")}
        </Button>
      </div>
    </div>
  );
}
