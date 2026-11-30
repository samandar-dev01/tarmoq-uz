"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type MouseEvent, type Ref } from "react";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CitySelect } from "@/components/search/CitySelect";
import { useLocale, useT } from "@/i18n/client";
import { tk, translate } from "@/i18n/dictionary";
import { addRecent, loadRecent, removeRecent, saveRecent, type RecentSearch } from "@/lib/recentSearches";
import { phraseSuggestions, POPULAR_SEARCHES, readCity, searchHref, type City } from "@/lib/searchPhrases";
import { normalize, type Suggestion } from "@/lib/suggestMatch";

export type SearchOverlayHandle = { open: () => void };

type Props = {
  ref: Ref<SearchOverlayHandle>;
  query: string;
  onQuery: (query: string) => void;
  city: City | "";
  onCity: (city: City | "") => void;
  onOpenChange: (open: boolean) => void;
};

/** One line of the list under the field; `kept` is what the history will call it. */
type Row = { key: string; label: string; kept: string; href: string; icon: IconName; note?: string; userContent?: boolean };

const KIND_NOTE = { creator: tk("Ijodkor"), service: tk("Paket") } as const;
/** Marks the history entry the open screen adds, so the browser's own Back button closes it. */
const FLAG = "tarmoqSearch";
const flagged = () => !!(window.history.state as Record<string, unknown> | null)?.[FLAG];

const ROW = "flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-ctl px-3 text-left";

/** A link that opens through the screen (history and recent searches), unless the visitor asked for a new tab. */
function followWith(go: () => void) {
  return (e: MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go();
  };
}

/**
 * The search screen: the whole window, opened from the home page's search field. With nothing typed it offers the
 * visitor's own recent searches and a few popular ones; while typing, matching phrases, creators and packages
 * (the WAI-ARIA combobox pattern). A native modal <dialog> keeps the focus inside it and closes on Escape.
 */
export function SearchOverlay({ ref, query, onQuery, city, onCity, onOpenChange }: Props) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const listId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState<RecentSearch[]>([]);
  // Creators and packages from the server, and the city they were asked in.
  const [found, setFound] = useState<{ city: string; list: Suggestion[] }>({ city: "", list: [] });
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  // Read by event handlers, which must know at once (state arrives with the next render).
  const showing = useRef(false);
  const leaving = useRef(false);

  /** Closes the screen and puts the page back. */
  function finish() {
    const el = dialog.current;
    if (!el) return;
    showing.current = false;
    leaving.current = false;
    if (el.open) el.close();
    document.documentElement.style.overflow = "";
    setOpen(false);
    setActive(-1);
    onOpenChange(false);
    // The focus goes back to the field that opened the screen; with a finger that would bring the keyboard up again.
    if (window.matchMedia("(pointer: coarse)").matches) (document.activeElement as HTMLElement | null)?.blur();
  }

  /** The close and back buttons, and Escape. A second press while the history is still going back does nothing. */
  function leave() {
    if (leaving.current) return;
    if (flagged()) {
      leaving.current = true;
      window.history.back();
    } else finish();
  }

  useImperativeHandle(ref, () => ({
    // Everything here happens inside the visitor's tap, so a phone shows its keyboard.
    open() {
      const el = dialog.current;
      if (!el || el.open) return;
      el.showModal();
      input.current?.focus();
      document.documentElement.style.overflow = "hidden";
      if (!flagged()) window.history.pushState({ [FLAG]: true }, "");
      showing.current = true;
      setRecent(loadRecent());
      setOpen(true);
      onOpenChange(true);
    },
  }));

  // The browser's Back button (or swipe) leaves the screen, not the page.
  const finishLatest = useRef(finish);
  finishLatest.current = finish;
  useEffect(() => {
    const back = () => {
      if (dialog.current?.open && !flagged()) finishLatest.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      document.documentElement.style.overflow = "";
    };
  }, []);

  const typed = query.trim();
  const read = readCity(typed);
  // The server compares names, so a city written in full is taken out of the words and asked for by itself.
  const words = read.city ? read.text : typed;
  const inCity = read.city ?? city;
  const asked = open && words.length >= 2 ? `${words}|${inCity}` : "";
  // A city written in the words wins over the one chosen: the search page reads it from the sentence.
  const chosen = read.city ? "" : city;

  useEffect(() => {
    if (!asked) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const [q, place] = asked.split("|") as [string, string];
        const params = new URLSearchParams({ q, ...(place ? { city: place } : {}) });
        const res = await fetch(`/api/suggest?${params}`, { signal: stop.signal });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestions: Suggestion[] };
        setFound({ city: place, list: data.suggestions });
      } catch {
        // A lost connection or a newer keystroke: the search itself still works.
      }
    }, 200);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [asked]);

  const place = (c: City) => translate(locale, c);
  const labelWith = (label: string, where: City | "" | null) => (where && !label.includes(place(where)) ? `${label} · ${place(where)}` : label);
  const rows: Row[] = [];
  if (typed) {
    const phrases = phraseSuggestions(locale, typed, city);
    for (const p of phrases) rows.push({ key: p.href, label: p.label, kept: labelWith(p.label, p.city), href: p.href, icon: "search", note: p.city ? place(p.city) : undefined });
    const said = new Set(phrases.map((p) => normalize(p.label)));
    // An earlier answer stays up while the next one is on its way, as far as it still fits what is typed.
    const fitting = asked && found.city === inCity ? found.list.filter((s) => normalize(s.label).includes(normalize(words))) : [];
    for (const s of fitting) {
      // The server's directions are already covered by the phrases above.
      if (s.kind === "category" || said.has(normalize(s.label))) continue;
      const note = [t(KIND_NOTE[s.kind]), s.city].filter(Boolean).join(" · ");
      rows.push({ key: `${s.kind}-${s.href}-${s.label}`, label: s.label, kept: s.label, href: s.href, icon: s.kind === "creator" ? "person" : "search", note, userContent: true });
    }
    rows.push({ key: "typed", label: t("«{search}» boʻyicha qidirish", { search: typed }), kept: labelWith(typed, chosen), href: searchHref(locale, { q: typed, city: chosen }), icon: "search" });
  }

  /** Remembers the search and opens its page, in place of the history entry this screen added. */
  function go(search: RecentSearch) {
    saveRecent(addRecent(loadRecent(), search));
    const replace = flagged();
    finish();
    if (replace) router.replace(search.href);
    else router.push(search.href);
  }

  const pick = (row: Row) => go({ label: row.kept, href: row.href });
  const submitTyped = () => go({ label: labelWith(typed, chosen), href: searchHref(locale, { q: typed, city: chosen }) });

  const onKeyDown = (e: KeyboardEvent) => {
    if (!typed) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      // -1 is the field itself: the arrows go round through it.
      setActive((a) => ((a + step + rows.length + 2) % (rows.length + 1)) - 1);
    } else if (e.key === "Enter" && active >= 0 && rows[active]) {
      e.preventDefault();
      pick(rows[active]!);
    }
  };

  useEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const drop = (href: string) => {
    const next = removeRecent(recent, href);
    saveRecent(next);
    setRecent(next);
    // The button that was pressed is gone: the field takes the focus back.
    input.current?.focus();
  };

  const heading = "px-3 pb-1 pt-5 font-sans text-sm font-bold tracking-normal text-ink-soft";

  return (
    <dialog
      ref={dialog}
      aria-label={t("Qidiruv")}
      data-search-screen
      // Escape: leave through the history, so the entry this screen added goes too.
      onCancel={(e) => {
        if (!e.cancelable) return; // the browser is closing it anyway: onClose tidies up
        e.preventDefault();
        leave();
      }}
      // A browser may close a dialog by itself (a second Escape): the page is put back all the same.
      onClose={() => {
        if (!showing.current) return; // closed by us
        const back = flagged() && !leaving.current;
        finish();
        if (back) window.history.back();
      }}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none flex-col overflow-hidden border-0 bg-paper p-0 text-left text-ink open:flex open:animate-screen-in"
    >
      <div className="shrink-0 border-b border-line bg-paper">
        <form
          action={searchHref(locale, {})}
          method="get"
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
          className="mx-auto w-full max-w-3xl px-3 pb-3 pt-3 sm:px-6 sm:pt-6"
        >
          <div className="flex items-center gap-2">
            <button type="button" onClick={leave} aria-label={t("Orqaga")} className={buttonClasses({ variant: "ghost", size: "icon", className: "shrink-0 sm:hidden" })}>
              <Icon name="back" size={24} />
            </button>
            <div className="flex min-w-0 flex-1 items-center rounded-ctl border border-line-strong bg-surface focus-within:border-cobalt focus-within:shadow-[0_0_0_3px_rgb(var(--c-cobalt)/0.3)]">
              <Icon name="search" size={22} className="ml-4 hidden shrink-0 text-cobalt-dark sm:block" />
              <input
                ref={input}
                type="search"
                name="q"
                value={query}
                onChange={(e) => {
                  onQuery(e.target.value);
                  setActive(-1);
                }}
                onKeyDown={onKeyDown}
                maxLength={100}
                autoComplete="off"
                autoCapitalize="none"
                enterKeyHint="search"
                aria-label={t("Sizga nima kerak?")}
                placeholder={t("Xizmat, yoʻnalish yoki ism")}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={rows.length > 0}
                aria-controls={listId}
                aria-activedescendant={active >= 0 && rows[active] ? `${listId}-${active}` : undefined}
                className="h-12 w-full min-w-0 appearance-none bg-transparent px-4 text-base text-ink placeholder:text-ink-mute focus:outline-none sm:h-14 sm:text-lg [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  aria-label={t("Matnni oʻchirish")}
                  onClick={() => {
                    onQuery("");
                    setActive(-1);
                    input.current?.focus();
                  }}
                  className={buttonClasses({ variant: "ghost", size: "icon", className: "mr-1 shrink-0" })}
                >
                  <Icon name="close" />
                </button>
              )}
            </div>
            <button type="button" onClick={leave} aria-label={t("Yopish")} className={buttonClasses({ variant: "ghost", size: "icon", className: "hidden shrink-0 sm:inline-flex" })}>
              <Icon name="close" size={24} />
            </button>
          </div>
          <div className="mt-2 flex items-center gap-2 sm:pr-[3.25rem]">
            <div className="min-w-0 flex-1">
              <CitySelect id="search-screen-city" value={city} onChange={onCity} />
            </div>
            <Button type="submit" className="min-h-12 shrink-0 sm:px-8">{t("Qidirish")}</Button>
          </div>
        </form>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto w-full max-w-3xl px-3 pb-10 sm:px-6">
          {!typed && (
            <>
              {recent.length > 0 && (
                <section aria-labelledby={`${listId}-recent`}>
                  <h2 id={`${listId}-recent`} className={heading}>{t("Oxirgi qidiruvlar")}</h2>
                  <ul>
                    {recent.map((r) => (
                      <li key={r.href} className="flex items-center gap-1">
                        <a href={r.href} onClick={followWith(() => go(r))} className={`${ROW} hover:bg-ink/5`}>
                          <Icon name="clock" className="shrink-0 text-ink-mute" />
                          <span data-user-content className="truncate">{r.label}</span>
                        </a>
                        <button type="button" onClick={() => drop(r.href)} aria-label={t("Tarixdan oʻchirish: {search}", { search: r.label })} className={buttonClasses({ variant: "ghost", size: "icon", className: "shrink-0" })}>
                          <Icon name="close" size={18} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <section aria-labelledby={`${listId}-popular`}>
                <h2 id={`${listId}-popular`} className={heading}>{t("Mashhur qidiruvlar")}</h2>
                <ul>
                  {POPULAR_SEARCHES.map((p) => {
                    const where = p.city ?? city;
                    const label = translate(locale, p.label);
                    const href = searchHref(locale, { q: p.q, category: p.category, city: where });
                    return (
                      <li key={p.label} className="flex">
                        <a href={href} onClick={followWith(() => go({ label: labelWith(label, p.city ? "" : city), href }))} className={`${ROW} hover:bg-ink/5`}>
                          <Icon name="trending" className="shrink-0 text-cobalt-dark" />
                          <span className="truncate">{label}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </>
          )}
          <ul id={listId} role="listbox" aria-label={t("Takliflar")} hidden={rows.length === 0} className="pt-2">
            {rows.map((row, i) => (
              <li
                key={row.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Pressing must not take the focus from the field first (a phone would drop its keyboard before the click lands).
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(row)}
                onMouseMove={() => setActive(i)}
                className={`${ROW} cursor-pointer ${i === active ? "bg-ink/10" : ""}`}
              >
                <Icon name={row.icon} className="shrink-0 text-ink-mute" />
                <span {...(row.userContent ? { "data-user-content": true } : {})} className="min-w-0 flex-1 truncate font-semibold">{row.label}</span>
                {row.note && <span className="max-w-[45%] shrink-0 truncate text-sm text-ink-soft">{row.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
