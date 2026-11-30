"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Field } from "@/components/ui/Field";
import { useHydrated } from "@/components/ui/useHydrated";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/dictionary";
import { authHref, joinHref, type EntryRole } from "@/lib/authRole";

// What the form says back about the choice made on the screen before it.
const CHOSEN: Record<EntryRole, { title: string; hint: string }> = {
  client: { title: tk("Mijozman"), hint: tk("Ijodkor topib, xizmat buyurtma qilaman.") },
  provider: { title: tk("Ijodkorman"), hint: tk("Xizmatlarimni taklif qilaman.") },
};

// `googleEnabled` is false until the owner has set the Google keys, so no button shows that could not work.
// `clientOnly` leaves the account type unsaid and unchangeable (the person is on the way to order a package).
export function RegisterForm({ choice, next, clientOnly = false, googleEnabled = false }: { choice: EntryRole; next: string | null; clientOnly?: boolean; googleEnabled?: boolean }) {
  const router = useRouter();
  const ready = useHydrated();
  const t = useT();
  const role = choice === "provider" ? "PROVIDER" : "CLIENT";
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    const f = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.get("name"),
          email: f.get("email"),
          phone: f.get("phone"),
          password: f.get("password"),
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFieldErrors(data.fieldErrors ?? (data.details?.field ? { [data.details.field]: [data.error] } : {}));
        setError(data.error ?? t("Hisob yaratib boʻlmadi."));
        return;
      }
      // `next` (already checked on the server) is a client destination, such as the package they wanted to order.
      router.replace(role === "PROVIDER" ? "/dashboard/provider/profile/wizard" : next ?? "/search");
      router.refresh();
    } catch {
      setError(t("Internet aloqasida muammo. Aloqani tekshirib, qayta urinib koʻring."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {error && <Alert variant="error">{error}</Alert>}
      {!clientOnly && (
        <div className="flex items-center justify-between gap-3 rounded-card border border-cobalt/30 bg-cobalt-tint p-4">
          <p>
            <span className="block font-bold">{t(CHOSEN[choice].title)}</span>
            <span className="mt-0.5 block text-sm text-ink-soft">{t(CHOSEN[choice].hint)}</span>
          </p>
          <ButtonLink href={joinHref(null, next)} variant="link" className="inline-flex min-h-11 shrink-0 items-center px-1">{t("Oʻzgartirish")}</ButtonLink>
        </div>
      )}
      <Field label={t("Ism-familiya")} name="name" autoComplete="name" required error={fieldErrors.name?.[0]} />
      <Field label={t("Email")} name="email" type="email" autoComplete="email" required error={fieldErrors.email?.[0]} />
      <Field label={t("Telefon (ixtiyoriy)")} name="phone" type="tel" autoComplete="tel" placeholder="+998 90 123 45 67" error={fieldErrors.phone?.[0]} />
      <Field label={t("Parol")} name="password" type="password" autoComplete="new-password" required minLength={8} hint={t("Kamida 8 ta belgi")} error={fieldErrors.password?.[0]} />
      <Button type="submit" size="lg" loading={loading} disabled={!ready} className="w-full">
        {loading ? t("Yaratilmoqda…") : t("Roʻyxatdan oʻtish")}
      </Button>
      {/* The account type chosen decides which kind of account Google makes. */}
      {googleEnabled && <GoogleButton door={role === "PROVIDER" ? "provider" : "client"} next={next} />}
      <p className="text-center text-ink-soft">
        {t("Hisobingiz bormi?")} <ButtonLink href={authHref("/login", role === "PROVIDER" ? "provider" : "client", next)} variant="link">{t("Kiring")}</ButtonLink>
      </p>
    </form>
  );
}
