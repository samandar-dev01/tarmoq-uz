import { AccountMenu } from "@/components/AccountMenu";
import { HeaderBell, type Unread } from "@/components/UnreadLinks";
import { HideOnAuthPages } from "@/components/HideOnAuthPages";
import { OffSideMenuPages, OnSideMenuPages } from "@/components/SideMenuPages";
import { buttonClasses } from "@/components/ui/Button";
import { LangToggle } from "@/components/ui/LangToggle";
import { NavLink } from "@/components/ui/NavLink";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { Translator } from "@/i18n/dictionary";
import { russianLive } from "@/i18n/config";
import type { Locale } from "@/i18n/config";
import { localHref } from "@/i18n/paths";
import { avatarUrl } from "@/lib/avatar";
import { canBrowseCreators } from "@/lib/authRole";
import { accountMenuLinks, HELP, ROLE_LABEL } from "@/lib/shellNav";
import type { Theme } from "@/lib/themePure";
import type { getCurrentUser } from "@/lib/auth";
import { HeaderSearch } from "./HeaderSearch";
import { Logo } from "./Logo";
import { DrawerButton } from "./SidebarDrawer";

type User = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/**
 * The bar across the top of the page: the logo (with the menu button before it where the side menu is a drawer), the search
 * field, the colour-scheme and language buttons, a visitor's two ways in (from `md` up; on a phone they sit under the bar), and
 * for a signed-in person the bell and the account menu.
 */
export function TopBar({ user, unread, theme, locale, t }: { user: User | null; unread: Unread | null; theme: Theme; locale: Locale; t: Translator }) {
  // Shell links carry Uzbek labels and unprefixed paths (src/lib/shellNav.ts): translated and given their address here.
  const entry = (link: { href: string; label: string }) => ({ href: localHref(locale, link.href), label: t(link.label) });
  const framed = (className = "") => buttonClasses({ variant: "outline", size: "sm", className });
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/80 backdrop-blur-md">
      <div className="flex items-center gap-2 px-4 py-3 sm:px-6 xl:gap-4">
        <OnSideMenuPages>
          <DrawerButton label={t("Menyu")} />
          {/* The side menu carries the logo from `xl` up; below it the bar does, and the words wait for a width that has room. */}
          <Logo href={localHref(locale, "/")} label={t("Tarmoq.uz: bosh sahifa")} className="xl:hidden" wordmarkClassName="max-sm:hidden" />
        </OnSideMenuPages>
        {/* On a public page there is no side menu, so the bar carries the logo at every width. */}
        <OffSideMenuPages>
          <Logo href={localHref(locale, "/")} label={t("Tarmoq.uz: bosh sahifa")} />
        </OffSideMenuPages>
        {/* A creator does not see other creators, so a creator has no search for them either; an admin works from the admin area. */}
        {canBrowseCreators(user) && user?.role !== "ADMIN" && <HeaderSearch label={t("Qidiruv")} placeholder={t("Ism, xizmat yoki kalit soʻz")} />}
        <div className="ml-auto flex items-center gap-2">
          {!user && (
            // Two ways in, never one: a client and a creator each get their own button. On a phone they are under the bar.
            // Not on the sign-in and sign-up pages: the page itself offers both.
            <HideOnAuthPages>
              <div className="hidden items-center gap-2 md:flex">
                <NavLink href="/login?role=client" variant="plain" className={framed()}>{t("Mijoz sifatida kirish")}</NavLink>
                <NavLink href="/login?role=provider" variant="plain" className={framed()}>{t("Ijodkor sifatida kirish")}</NavLink>
              </div>
            </HideOnAuthPages>
          )}
          {/* One colour-scheme button, always in view, beside the account menu on a phone. */}
          <ThemeToggle initial={theme} />
          {/* The one language button. Not drawn at all while Russian is off (src/i18n/config.ts). */}
          {russianLive() && <LangToggle initial={locale} />}
          {user && unread && <HeaderBell initial={unread} />}
          {user && (
            <AccountMenu
              name={user.name}
              photo={avatarUrl(user)}
              roleLabel={t(ROLE_LABEL[user.role])}
              links={accountMenuLinks(user).map(entry)}
              help={user.role === "ADMIN" ? undefined : { href: HELP.href, label: t(HELP.label) }}
            />
          )}
        </div>
      </div>
    </header>
  );
}
