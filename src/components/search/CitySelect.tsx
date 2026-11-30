"use client";
import { Icon } from "@/components/ui/Icon";
import { useLocale, useT } from "@/i18n/client";
import { translate } from "@/i18n/dictionary";
import { CITIES } from "@/lib/constants";
import type { City } from "@/lib/searchPhrases";

/** Where to look: every city, or one. A native select (the phone's own picker) with a pin beside it. */
export function CitySelect({ id, value, onChange, big = false }: { id: string; value: City | ""; onChange: (city: City | "") => void; big?: boolean }) {
  const t = useT();
  const locale = useLocale();
  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">{t("Shahar")}</label>
      <Icon name="pin" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
      <select
        id={id}
        name="city"
        value={value}
        onChange={(e) => onChange(e.target.value as City | "")}
        className={`block w-full min-w-0 cursor-pointer truncate rounded-ctl bg-transparent pl-10 text-base text-ink transition-colors duration-150 hover:bg-ink/5 focus:outline-none focus-visible:bg-ink/10 focus-visible:ring-2 focus-visible:ring-cobalt ${big ? "h-14" : "h-12"}`}
      >
        <option value="">{t("Barcha shaharlar")}</option>
        {CITIES.map((c) => <option key={c} value={c}>{translate(locale, c)}</option>)}
      </select>
    </div>
  );
}
