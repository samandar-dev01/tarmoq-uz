// What the search screen offers before anything is asked of the server: the popular searches, and the phrases that appear
// while the visitor types. Pure, so the same input always gives the same list (tests/unit/searchPhrases.test.ts).
import type { Locale } from "../i18n/config";
import { tk, translate } from "../i18n/dictionary";
import { localHref } from "../i18n/paths";
import { CITIES } from "./constants";
import { cityOf } from "./searchWords";
import { normalize } from "./suggestMatch";

export type City = (typeof CITIES)[number];

/** What a search asks the search page for. */
export type SearchParams = { q?: string; category?: string; city?: City | "" };

/** The address of the search page for these words, direction and city, in the reader's language. */
export function searchHref(locale: Locale, { q, category, city }: SearchParams): string {
  const qs = new URLSearchParams();
  if (q?.trim()) qs.set("q", q.trim());
  if (category) qs.set("category", category);
  if (city) qs.set("city", city);
  const query = qs.toString();
  return localHref(locale, query ? `/search?${query}` : "/search");
}

/**
 * A phrase the site offers. A whole direction is searched by its direction (every creator has one); anything narrower is
 * searched by its words, which the search page reads (src/lib/searchWords.ts), because a package's subdirection is
 * optional and filtering by it would hide the packages without one.
 */
export type Phrase = { label: string; q?: string; category?: string; city?: City };

const words = (label: string): Phrase => ({ label, q: label });
const direction = (label: string, category: string): Phrase => ({ label, category });

// In the order they are offered: the broad one of a kind first, then the narrower ones.
const PHRASES: readonly Phrase[] = [
  direction(tk("Fotograf"), "photography"),
  words(tk("Toʻy fotografi")),
  words(tk("Mahsulot fotografi")),
  words(tk("Portret fotografi")),
  words(tk("Tadbir fotografi")),
  words(tk("Videograf")),
  words(tk("Toʻy videografi")),
  words(tk("Mahsulot videosi")),
  words(tk("Biznes uchun reklama videosi")),
  direction(tk("Mobilograf"), "mobile-videography"),
  words(tk("Reels uchun mobilograf")),
  direction(tk("Video montaj"), "video-editing"),
  words(tk("Reels montaj")),
  words(tk("Toʻy videosi montaji")),
  words(tk("YouTube montaji")),
  words(tk("Subtitr va grafika")),
  direction(tk("Dron operatori"), "drone"),
  direction(tk("Dron orqali tasvirga olish"), "drone"),
  words(tk("Toʻy uchun dron")),
  words(tk("Koʻchmas mulkni dronda olish")),
];

/** The examples under «Mashhur qidiruvlar». One that names a city keeps it whatever the city selector says. */
export const POPULAR_SEARCHES: readonly Phrase[] = [
  words(tk("Toʻy fotografi")),
  words(tk("Reels uchun mobilograf")),
  { label: tk("Samarqand videograf"), q: "videograf", city: "Samarqand" },
  direction(tk("Dron orqali tasvirga olish"), "drone"),
  direction(tk("Video montaj"), "video-editing"),
];

// What is offered when only a city has been typed.
const CITY_STARTERS = ["Fotograf", "Videograf", "Mobilograf", "Video montaj", "Dron operatori"];

export type CityRead = {
  /** The typed words without a city named in full. */
  text: string;
  /** A city named in the words («Samarqandda»). */
  city: City | null;
  /** A city the last word is the beginning of («samar»), while it is still being typed. */
  partial: City | null;
};

/** Finds a city in what has been typed, named in full or still being typed. */
export function readCity(query: string): CityRead {
  const typed = query.split(/\s+/).filter(Boolean);
  let city: City | null = null;
  const rest = typed.filter((word) => {
    const found = cityOf(word);
    if (found) city = found;
    return !found;
  });
  let partial: City | null = null;
  const last = city ? "" : normalize(rest.at(-1) ?? "");
  // Three letters are enough to tell the cities apart; fewer would take over ordinary words.
  if (last.length >= 3) partial = CITIES.find((c) => normalize(c).startsWith(last)) ?? null;
  return { text: rest.join(" "), city, partial };
}

export type PhraseSuggestion = { label: string; city: City | null; href: string };

/** The phrases that fit what has been typed, each in the city typed, or else the city chosen. */
export function phraseSuggestions(locale: Locale, query: string, selected: City | "" = "", limit = 6): PhraseSuggestion[] {
  const read = readCity(query);
  const city = read.city ?? read.partial ?? (selected || null);
  // A city still being typed is not one of the words a phrase has to hold.
  const asked = normalize(read.text).split(" ").filter(Boolean);
  if (read.partial) asked.pop();

  let found: readonly Phrase[];
  if (asked.length === 0) {
    if (!read.city && !read.partial) return [];
    found = CITY_STARTERS.flatMap((label) => PHRASES.filter((p) => p.label === label));
  } else {
    // Both languages are compared, so a Russian reader may type either.
    const names = (p: Phrase) => normalize(`${p.label} ${translate("ru", p.label)}`);
    const starts = PHRASES.filter((p) => asked.every((word) => names(p).split(" ").some((part) => part.startsWith(word))));
    found = starts.length > 0 ? starts : PHRASES.filter((p) => asked.every((word) => word.length >= 3 && names(p).includes(word)));
  }
  return found.slice(0, limit).map((p) => ({ label: translate(locale, p.label), city, href: searchHref(locale, { q: p.q, category: p.category, city: city ?? "" }) }));
}
