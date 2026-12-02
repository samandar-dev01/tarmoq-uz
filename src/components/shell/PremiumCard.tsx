import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Translator } from "@/i18n/dictionary";

/**
 * The Premium card at the foot of the side menu. Premium is not built yet, so the card says so ("Tez orada") and its button is
 * switched off: nothing here can be pressed, and it makes no promise about what Premium will cost or give.
 */
export function PremiumCard({ t }: { t: Translator }) {
  return (
    <section aria-label={t("Premium obuna")} className="relative m-3 overflow-hidden rounded-card border border-line-strong bg-cobalt-tint p-4">
      <Icon name="gem" size={40} className="absolute right-3 top-3 text-saffron-deep" />
      <p className="pr-12 font-display font-bold leading-snug">{t("Premium obuna")}</p>
      <p className="mt-1 pr-12 text-sm text-ink-soft">{t("Koʻproq imkoniyatlar")}</p>
      <p className="mt-3">
        <span className="inline-flex items-center rounded-full bg-saffron px-2.5 py-0.5 text-xs font-bold text-night">{t("Tez orada")}</span>
      </p>
      <Button size="sm" disabled aria-disabled="true" className="mt-3 w-full">
        {t("Faollashtirish")}
        <Icon name="arrow-right" size={16} />
      </Button>
    </section>
  );
}
