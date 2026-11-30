"use client";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { useHydrated } from "@/components/ui/useHydrated";
import { useAction } from "@/components/orders/useAction";
import { useT } from "@/i18n/client";
import type { Mode } from "@/lib/accountMode";

/** Switches the account between client and creator, and goes to where that side begins. */
export function ModeForm({ mode }: { mode: Mode }) {
  const { run, loading, error, router } = useAction();
  const t = useT();
  const ready = useHydrated();
  const to: Mode = mode === "CLIENT" ? "PROVIDER" : "CLIENT";
  return (
    <div className="mt-4 space-y-4">
      <p className="font-bold">{mode === "CLIENT" ? t("Hozir: mijoz rejimi") : t("Hozir: ijodkor rejimi")}</p>
      <p className="text-ink-soft">
        {mode === "CLIENT"
          ? t("Ijodkor rejimida xizmatlaringizni joylaysiz va buyurtma qabul qilasiz. Bu rejimda boshqa ijodkorlardan buyurtma berib boʻlmaydi.")
          : t("Mijoz rejimida ijodkorlarni topib, buyurtma berasiz. Ijodkor profilingiz saqlanadi, lekin siz qaytguningizcha qidiruvda koʻrinmaydi.")}
      </p>
      <p className="text-sm text-ink-soft">{t("Rejimni almashtirish uchun joriy rejimdagi barcha buyurtmalar yakunlangan boʻlishi kerak.")}</p>
      {error && <Alert variant="error">{error}</Alert>}
      <Button type="button" variant="secondary" loading={loading} disabled={!ready} onClick={() => void run("/api/account/mode", { json: { mode: to } }, (data: { next: string }) => router.push(data.next))}>
        {to === "PROVIDER" ? t("Ijodkor rejimiga oʻtish") : t("Mijoz rejimiga oʻtish")}
      </Button>
    </div>
  );
}
