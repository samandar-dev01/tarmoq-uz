// What a creator does, in a few words, for their card: «Toʻy fotografi» rather than the name of a direction. Pure.
import { tk } from "../i18n/dictionary";
import { findSubcategory } from "./catalog";

const BY_DIRECTION: Record<string, string> = {
  "mobile-videography": tk("Mobilograf"),
  photography: tk("Fotograf"),
  "video-editing": tk("Video montajchi"),
  drone: tk("Dron operatori"),
};

const BY_SUBDIRECTION: Record<string, string> = {
  reels: tk("Reels mobilografi"),
  "mobile-events": tk("Tadbir mobilografi"),
  "business-ads": tk("Reklama mobilografi"),
  "product-video": tk("Mahsulot videografi"),
  "wedding-photo": tk("Toʻy fotografi"),
  portrait: tk("Portret fotografi"),
  "product-photo": tk("Mahsulot fotografi"),
  "event-photo": tk("Tadbir fotografi"),
  "short-edit": tk("Qisqa video montajchisi"),
  "wedding-edit": tk("Toʻy videosi montajchisi"),
  "youtube-edit": tk("YouTube montajchisi"),
  subtitles: tk("Subtitr va grafika ustasi"),
  "drone-events": tk("Tadbirlar dron operatori"),
  "real-estate": tk("Koʻchmas mulk dron operatori"),
  "drone-ads": tk("Reklama dron operatori"),
  travel: tk("Sayohat dron operatori"),
};

/**
 * The narrow profession when every package that names a subdirection names the same one, and it belongs to the creator's
 * direction; the direction's profession otherwise. Null for a direction this list does not know (show its name).
 * The words are translation keys.
 */
export function professionKey(direction: string, subdirections: readonly (string | null)[]): string | null {
  const named = [...new Set(subdirections.filter((s): s is string => !!s))];
  const only = named.length === 1 ? named[0]! : null;
  if (only && findSubcategory(only)?.category.slug === direction) return BY_SUBDIRECTION[only] ?? null;
  return BY_DIRECTION[direction] ?? null;
}
