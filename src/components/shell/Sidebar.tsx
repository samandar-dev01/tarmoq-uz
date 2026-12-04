import { MessagesLink } from "@/components/UnreadLinks";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { NavLink } from "@/components/ui/NavLink";
import type { Translator } from "@/i18n/dictionary";
import { localHref } from "@/i18n/paths";
import type { Locale } from "@/i18n/config";
import { sidebarLinks, type SideEntry } from "@/lib/shellNav";
import type { AppRole } from "@/lib/token";
import { Logo } from "./Logo";
import { PremiumCard } from "./PremiumCard";
import { SideSignOut } from "./SideSignOut";
import { DrawerClose } from "./SidebarDrawer";

const ROW = "flex min-h-11 w-full items-center gap-3 rounded-ctl px-3 text-[0.9375rem] font-semibold";

/**
 * What is inside the side menu: the logo, the rows that fit who is looking (src/lib/shellNav.ts decides them), a visitor's two
 * ways in (only inside the drawer: on a wide screen they are in the top bar), and the Premium card. Drawn on the server.
 */
export function Sidebar({ viewer, unreadMessages, t, locale }: { viewer: { role: AppRole; isOwner?: boolean } | null; unreadMessages: number; t: Translator; locale: Locale; }) {
  const entries = sidebarLinks(viewer);
  const icon = (name: SideEntry["icon"]) => <Icon name={name} size={20} className="shrink-0" />;

  const row = (entry: SideEntry) => {
    switch (entry.kind) {
      case "link":
        return entry.badge === "messages" ? (
          <MessagesLink href={localHref(locale, entry.href)} label={t(entry.label)} count={unreadMessages}>
            {icon(entry.icon)}
          </MessagesLink>
        ) : (
          <NavLink variant="side" href={localHref(locale, entry.href)} exact={entry.exact}>
            {icon(entry.icon)}
            {t(entry.label)}
          </NavLink>
        );
      case "external":
        // Help is the support team's Telegram, outside the site: a new tab.
        return (
          <NavLink variant="side" href={entry.href} target="_blank" rel="noopener noreferrer">
            {icon(entry.icon)}
            {t(entry.label)}
          </NavLink>
        );
      case "soon":
        // Not built yet: shown, marked, and not pressable (no address, not in the tab order).
        return (
          <span role="link" aria-disabled="true" className={`${ROW} cursor-not-allowed text-ink-mute`}>
            {icon(entry.icon)}
            {t(entry.label)}
            <span className="ml-auto rounded-full bg-saffron px-2 py-0.5 text-xs font-bold text-night">{t("Tez orada")}</span>
          </span>
        );
      case "signout":
        return <SideSignOut icon={icon(entry.icon)} />;
    }
  };

  const framed = buttonClasses({ variant: "outline", size: "sm", className: "w-full" });
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-5">
        <Logo href={localHref(locale, "/")} label={t("Tarmoq.uz: bosh sahifa")} />
        <DrawerClose label={t("Menyuni yopish")} />
      </div>
      <nav aria-label={t("Asosiy menyu")} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => (
            <li key={entry.kind === "signout" ? "signout" : `${entry.kind}:${entry.label}`}>{row(entry)}</li>
          ))}
        </ul>
      </nav>
      {!viewer && (
        // Two ways in, one for a client and one for a creator. In the drawer only: on a wide screen they are in the top bar.
        <div className="flex flex-col gap-2 px-3 pb-3 xl:hidden">
          <NavLink href="/login?role=client" variant="plain" className={framed}>{t("Mijoz sifatida kirish")}</NavLink>
          <NavLink href="/login?role=provider" variant="plain" className={framed}>{t("Ijodkor sifatida kirish")}</NavLink>
        </div>
      )}
      {viewer?.role !== "ADMIN" && <PremiumCard t={t} />}
    </div>
  );
}
