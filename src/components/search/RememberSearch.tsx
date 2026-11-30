"use client";
import { useEffect } from "react";
import { useLocale } from "@/i18n/client";
import { translate } from "@/i18n/dictionary";
import { addRecent, loadRecent, saveRecent } from "@/lib/recentSearches";
import { searchHref, type City } from "@/lib/searchPhrases";

/** Adds the words of the search being shown to the visitor's recent searches (their own browser only). */
export function RememberSearch({ q, city }: { q: string; city?: City }) {
  const locale = useLocale();
  useEffect(() => {
    const href = searchHref(locale, { q, city: city ?? "" });
    const list = loadRecent();
    // Already there (the search screen put it there under its own name): leave it as it is.
    if (list[0]?.href === href) return;
    saveRecent(addRecent(list, { label: city ? `${q} · ${translate(locale, city)}` : q, href }));
  }, [q, city, locale]);
  return null;
}
