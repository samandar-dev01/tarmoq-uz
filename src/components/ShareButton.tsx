"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useHydrated } from "@/components/ui/useHydrated";
import { useT } from "@/i18n/client";
import { copyText } from "@/lib/clipboard";

/**
 * "Share" on a package. A phone (and any browser that can) opens its own share sheet, with Telegram and the rest in it;
 * otherwise the link is copied. If even that is refused, the link is shown so it can be copied by hand.
 * `path` is a site path; the full address is made from the one the visitor is on.
 */
export function ShareButton({ path, title }: { path: string; title: string }) {
  const t = useT();
  const ready = useHydrated();
  const [copied, setCopied] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    const url = new URL(path, window.location.origin).href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        // Closing the sheet is a choice, not a failure. Anything else falls through to copying.
        if (e instanceof Error && e.name === "AbortError") return;
      }
    }
    const done = await copyText(url);
    setShown(done ? null : url);
    setCopied(done);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="relative flex shrink-0 flex-col items-end gap-1">
      <Button variant="secondary" size="sm" disabled={!ready} onClick={share} aria-label={t("Ulashish: {title}", { title })}>
        <Icon name="share" size={18} />
        {/* On the narrowest phones the picture alone, so the package's name keeps its room (the label above still names it). */}
        <span className="max-[359px]:hidden">{t("Ulashish")}</span>
      </Button>
      {/* Floats under the button, so nothing on the card moves when it appears. */}
      <span role="status" className="pointer-events-none absolute right-0 top-full z-10 mt-1 whitespace-nowrap">
        {copied && <span className="rounded-full border border-line bg-turquoise-tint px-3 py-1 text-sm font-semibold text-turquoise-deep shadow-lift-sm">{t("Havola nusxalandi")}</span>}
      </span>
      {shown && (
        <label className="block text-sm text-ink-soft">
          {t("Havolani nusxalab oling")}
          <input readOnly value={shown} onFocus={(e) => e.currentTarget.select()} className="mt-1 block min-h-11 w-56 max-w-full rounded-ctl border border-line-strong bg-surface px-3 text-ink" />
        </label>
      )}
    </div>
  );
}
