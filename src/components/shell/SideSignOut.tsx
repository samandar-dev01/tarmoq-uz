"use client";
import type { ReactNode } from "react";
import { useSignOut } from "@/components/auth/useSignOut";
import { useT } from "@/i18n/client";

/** Chiqish as a row of the side menu. It says «Chiqilmoqda…» from the press until the page changes, and ignores a second press. */
export function SideSignOut({ icon }: { icon: ReactNode }) {
  const t = useT();
  const { signOut, signingOut } = useSignOut();
  return (
    <button
      type="button"
      onClick={signOut}
      aria-busy={signingOut || undefined}
      className="flex min-h-11 w-full items-center gap-3 rounded-ctl px-3 text-left text-[0.9375rem] font-semibold text-ink-soft transition-colors duration-150 hover:bg-ink/10 hover:text-ink"
    >
      {icon}
      {signingOut ? t("Chiqilmoqda…") : t("Chiqish")}
    </button>
  );
}
