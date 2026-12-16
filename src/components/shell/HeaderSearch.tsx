"use client";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { useLocale } from "@/i18n/client";
import { localHref, stripLocalePrefix } from "@/i18n/paths";

// The sign-in and sign-up pages are bare: nothing to search from there.
const BARE = ["/login", "/register"];

/**
 * The wide search field in the top bar: a plain form that opens the search page with what was typed (`q`, the same word the
 * search page reads). Not drawn on the home page and the search page, which already have their own search field, and only drawn
 * from the `xl` width (below it the top bar has no room; "Ijodkorlar" is in the footer and, in the workspace, in the side menu). The server does not draw it for a creator.
 */
export function HeaderSearch({ label, placeholder }: { label: string; placeholder: string }) {
  const path = stripLocalePrefix(usePathname());
  const locale = useLocale();
  if (path === "/" || path === "/search" || BARE.includes(path)) return null;
  return (
    <form role="search" action={localHref(locale, "/search")} method="get" className="hidden min-w-0 max-w-xl flex-1 xl:block">
      <label className="relative block">
        <span className="sr-only">{label}</span>
        <Icon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
        <input
          type="search"
          name="q"
          placeholder={placeholder}
          autoComplete="off"
          className="h-11 w-full rounded-full border border-line-strong bg-paper-deep/60 pl-11 pr-4 text-[0.9375rem] text-ink placeholder:text-ink-mute"
        />
      </label>
    </form>
  );
}
