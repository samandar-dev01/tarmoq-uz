// The visitor's latest searches, kept in their own browser (localStorage) and nowhere else. Pure, apart from the two
// functions at the end that touch the storage, which never throw: a browser that refuses it simply has no history.
import { safeNext } from "./safeNext";

export type RecentSearch = { label: string; href: string };

export const RECENT_KEY = "tarmoq:recent-searches";
export const RECENT_MAX = 5;

// Only a search or a creator's page is ever stored, so nothing else is followed even if the stored text was changed.
const ALLOWED = /^(\/ru)?\/(search(\?|$)|providers\/)/;

function entry(value: unknown): RecentSearch | null {
  if (!value || typeof value !== "object") return null;
  const { label, href } = value as Record<string, unknown>;
  if (typeof label !== "string" || typeof href !== "string") return null;
  const text = label.trim().slice(0, 100);
  return text && safeNext(href) && ALLOWED.test(href) ? { label: text, href } : null;
}

/** What is stored, read leniently: anything that is not a list of searches counts as no history. */
export function parseRecent(raw: string | null | undefined): RecentSearch[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.flatMap((value) => entry(value) ?? []).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

const same = (a: RecentSearch, b: RecentSearch) => a.href === b.href || a.label.toLocaleLowerCase("uz") === b.label.toLocaleLowerCase("uz");

/** The history with this search at the top, once, and no more than five. */
export function addRecent(list: readonly RecentSearch[], search: RecentSearch): RecentSearch[] {
  const next = entry(search);
  return next ? [next, ...list.filter((other) => !same(other, next))].slice(0, RECENT_MAX) : [...list];
}

export const removeRecent = (list: readonly RecentSearch[], href: string): RecentSearch[] => list.filter((other) => other.href !== href);

export function loadRecent(): RecentSearch[] {
  try {
    return parseRecent(window.localStorage.getItem(RECENT_KEY));
  } catch {
    return [];
  }
}

export function saveRecent(list: readonly RecentSearch[]): void {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Storage is full or switched off: the search itself still works.
  }
}
