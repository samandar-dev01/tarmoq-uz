"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type ProfileTab = { id: string; label: string; panel: ReactNode };

/**
 * The tabs of a creator's page (Portfolio, Xizmatlar, Izohlar, Maʼlumot). Every panel is drawn by the server into the page and
 * only hidden here, so showing another one asks the server for nothing (no new query, no new visit counted), and the page's
 * text is all there for a search engine. `initial` is the tab the server chose, so the first paint already shows it (a shared
 * package link must land on the packages). The address's `#id` can name a tab too; changing tab writes it back without
 * scrolling. Arrow keys, Home and End move between tabs, as the tab pattern asks.
 */
export function ProfileTabs({ tabs, initial, label }: { tabs: ProfileTab[]; initial: string; label: string }) {
  const [active, setActive] = useState(initial);
  const base = useId();
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const root = useRef<HTMLDivElement>(null);
  const idOf = (kind: "tab" | "panel", id: string) => `${base}-${kind}-${id}`;

  // A link with `#reviews` (say) opens that tab. Read after the first paint so the server's HTML and the browser's agree.
  useEffect(() => {
    const wanted = window.location.hash.slice(1);
    if (tabs.some((t) => t.id === wanted)) setActive(wanted);
  }, [tabs]);

  // A link on the same page to a tab (the header's "Buyurtma berish" points at `#services`) opens that tab and brings the
  // tabs into view. Caught on the click, not on `hashchange`, so it also works when the address already ends in that `#id`.
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href^='#']");
      const id = link?.getAttribute("href")?.slice(1);
      if (!id || !tabs.some((t) => t.id === id)) return;
      e.preventDefault();
      choose(id);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      root.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      buttons.current[id]?.focus({ preventScroll: true });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  });

  function choose(id: string, focus = false) {
    setActive(id);
    window.history.replaceState(null, "", `#${id}`);
    if (focus) buttons.current[id]?.focus();
  }

  function onKeyDown(e: KeyboardEvent, index: number) {
    const last = tabs.length - 1;
    const to = e.key === "ArrowRight" ? (index === last ? 0 : index + 1) : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
    if (to === null) return;
    e.preventDefault();
    choose(tabs[to]!.id, true);
  }

  return (
    <div ref={root} className="scroll-mt-24">
      {/* Anchors for `#portfolio`, `#services`…: a link to a tab lands on the tabs even before the page's scripts run (the
          tab itself is then opened from the address once they do). */}
      {tabs.map((tab) => (
        <span key={tab.id} id={tab.id} aria-hidden="true" className="block scroll-mt-24" />
      ))}
      <div role="tablist" aria-label={label} className="flex justify-between gap-2 overflow-x-auto border-b border-line sm:justify-start sm:gap-10">
        {tabs.map((tab, i) => {
          const on = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttons.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={idOf("tab", tab.id)}
              aria-selected={on}
              aria-controls={idOf("panel", tab.id)}
              tabIndex={on ? 0 : -1}
              onClick={() => choose(tab.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className="relative inline-flex min-h-11 shrink-0 items-center px-0.5 pb-0.5 text-[0.9375rem] font-bold text-ink-mute transition-colors sm:px-1 sm:text-[1.0625rem] duration-150 after:absolute after:inset-x-0 after:-bottom-px after:h-[3px] after:rounded-full after:bg-transparent hover:text-ink aria-selected:text-ink aria-selected:after:bg-brand"
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div key={tab.id} role="tabpanel" id={idOf("panel", tab.id)} aria-labelledby={idOf("tab", tab.id)} hidden={tab.id !== active} className="pt-8">
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
