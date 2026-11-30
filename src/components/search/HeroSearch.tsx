"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CitySelect } from "@/components/search/CitySelect";
import { SearchOverlay, type SearchOverlayHandle } from "@/components/search/SearchOverlay";
import { Typewriter } from "@/components/search/Typewriter";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { useHydrated } from "@/components/ui/useHydrated";
import { useLocale, useT } from "@/i18n/client";
import { translate } from "@/i18n/dictionary";
import { CITIES } from "@/lib/constants";
import { addRecent, loadRecent, saveRecent } from "@/lib/recentSearches";
import { readCity, searchHref, type City } from "@/lib/searchPhrases";
import { SEARCH_EXAMPLES } from "@/lib/searchWords";

const LESS_MOTION = "(prefers-reduced-motion: reduce)";
const watchMotion = (changed: () => void) => {
  const query = window.matchMedia(LESS_MOTION);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
};

/**
 * The home page's search: what, where, go. Pressing the field opens the search screen (SearchOverlay). It is a plain
 * form underneath, so without JavaScript it still searches. While the field is empty and not in use, example searches
 * are typed over it, unless the visitor asked for less motion.
 */
export function HeroSearch() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const ready = useHydrated();
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const screen = useRef<SearchOverlayHandle>(null);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState<City | "">("");
  const [focused, setFocused] = useState(false);
  const [searching, setSearching] = useState(false);
  const lessMotion = useSyncExternalStore(watchMotion, () => window.matchMedia(LESS_MOTION).matches, () => true);
  const typing = ready && !lessMotion && !focused && !searching && query === "";
  const placeholder = t("Masalan, toʻy fotografi, reels montaj, dron tasvirga olish...");

  // Whatever was typed, chosen or focused before the script arrived is kept.
  useEffect(() => {
    const field = input.current;
    if (field?.value) setQuery(field.value);
    if (field && document.activeElement === field) setFocused(true);
    const chosen = form.current?.querySelector("select")?.value as City | "" | undefined;
    if (chosen && CITIES.includes(chosen)) setCity(chosen);
  }, []);

  const openScreen = (words?: string) => {
    if (words !== undefined) setQuery(words);
    screen.current?.open();
  };

  return (
    <>
      <form
        ref={form}
        action={searchHref(locale, {})}
        method="get"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const words = query.trim();
          // A city written in the words wins over the one chosen (the search page reads it from the sentence).
          const where = readCity(words).city ? "" : city;
          const href = searchHref(locale, { q: words, city: where });
          if (words) saveRecent(addRecent(loadRecent(), { label: where ? `${words} · ${translate(locale, where)}` : words, href }));
          router.push(href);
        }}
        // One block: what on the first row, where and go on the second; all on one row on a wide screen.
        className="flex flex-col gap-1 rounded-hero border border-line-strong bg-surface p-2 text-left shadow-lift-lg transition-[border-color,box-shadow] duration-200 ease-snap focus-within:border-cobalt focus-within:shadow-[0_0_0_4px_rgb(var(--c-cobalt)/0.22)] md:flex-row md:items-center md:gap-2"
      >
        <div className="flex min-w-0 flex-1 items-center">
          <Icon name="search" size={24} className="ml-3 shrink-0 text-cobalt-dark" />
          <div className="relative min-w-0 flex-1">
            <input
              ref={input}
              type="search"
              name="q"
              value={query}
              maxLength={100}
              autoComplete="off"
              enterKeyHint="search"
              aria-label={t("Sizga nima kerak?")}
              aria-haspopup="dialog"
              placeholder={placeholder}
              onClick={() => openScreen()}
              // Typing (or pasting) into the field carries on in the search screen.
              onChange={(e) => openScreen(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || (e.key === "Enter" && !query.trim())) {
                  e.preventDefault();
                  openScreen();
                }
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              className={`h-14 w-full appearance-none truncate rounded-ctl bg-transparent px-3 text-base text-ink placeholder:text-ink-mute focus:outline-none sm:h-16 sm:text-lg [&::-webkit-search-cancel-button]:hidden ${typing ? "placeholder:!text-transparent" : ""}`}
            />
            {typing && <Typewriter still={placeholder} phrases={SEARCH_EXAMPLES.map((example) => t(example))} />}
          </div>
        </div>
        <div className="flex items-center gap-2 border-t border-line pt-1 md:border-l md:border-t-0 md:pl-2 md:pt-0">
          <div className="min-w-0 flex-1 md:w-60 md:flex-none">
            <CitySelect id="home-city" value={city} onChange={setCity} big />
          </div>
          <Button type="submit" size="lg" className="shrink-0 max-[379px]:px-4 sm:px-10">{t("Qidirish")}</Button>
        </div>
      </form>
      <SearchOverlay ref={screen} query={query} onQuery={setQuery} city={city} onCity={setCity} onOpenChange={setSearching} />
    </>
  );
}
