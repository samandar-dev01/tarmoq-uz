import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { canBrowseCreators, getCurrentUser } from "@/lib/auth";
import { authHref, LAST_ROLE_COOKIE, parseEntryRole } from "@/lib/authRole";
import { CATALOG, catalogName } from "@/lib/catalog";
import { avatarUrl } from "@/lib/avatar";
import { HeaderBell, MessagesLink } from "@/components/UnreadLinks";
import { unreadCounts } from "@/lib/notifications";
import { AccountMenu } from "@/components/AccountMenu";
import { BrowseLink } from "@/components/BrowseLink";
import { CategoryBar } from "@/components/CategoryBar";
import { MobileMenu } from "@/components/MobileMenu";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import { NavLink } from "@/components/ui/NavLink";
import { LangToggle } from "@/components/ui/LangToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { russianLive } from "@/i18n/config";
import { tk, translator } from "@/i18n/dictionary";
import { localHref } from "@/i18n/paths";
import { getLocale } from "@/i18n/server";
import { accountMenuLinks, HELP, headerLinks, ROLE_LABEL } from "@/lib/shellNav";
import { getTheme } from "@/lib/theme";

// The phone menu says what each place is for.
const PHONE_LINKS = [
  { href: "/search", label: tk("Xizmatlarni koʻrish"), icon: "search" },
  { href: "/search?view=creators", label: tk("Ijodkorlarni topish"), icon: "person" },
] as const;

export async function Header() {
  const user = await getCurrentUser();
  const theme = await getTheme();
  const locale = await getLocale();
  const t = translator(locale);
  // Shell links carry Uzbek labels and unprefixed paths (src/lib/shellNav.ts): translated and given their address here.
  const entry = (link: { href: string; label: string }) => ({ href: localHref(locale, link.href), label: t(link.label) });
  // With the language button the bar holds one more 44 px control. While Russian is off there is no button.
  const live = russianLive();
  // How much room a signed-in person's bar has on a phone: with the language button, the wordmark and the gap step down
  // under 380 px. A visitor's bar on a phone is only the name and the menu button.
  const tight = !!user && live;
  // The sign-in link opens the tab used last time in this browser (the client's otherwise); the other tab is on that page.
  const signInHref = user ? null : authHref("/login", parseEntryRole((await cookies()).get(LAST_ROLE_COOKIE)?.value));
  // A signed-in person's unread messages and notifications, for the badges.
  const unread = user ? await unreadCounts(user.id) : null;
  // The plain links of a wide screen. A signed-in person has the account menu for everything else (and on a phone for all of it).
  const links = headerLinks(user).map(entry).map((link) =>
    unread && link.href === "/messages" ? (
      <MessagesLink key={link.href} href={link.href} label={link.label} count={unread.messages} />
    ) : (
      // The fallback is for a page drawn before its address is known; it is the same link, unmarked.
      <Suspense key={link.href} fallback={<NavLink href={link.href} active={false}>{link.label}</NavLink>}>
        <BrowseLink href={link.href} label={link.label} />
      </Suspense>
    ),
  );
  // One colour-scheme button and (while Russian is on) one language button: in the bar, or on a visitor's phone in the menu.
  const toggles = (
    <>
      <ThemeToggle initial={theme} />
      {live && <LangToggle initial={locale} />}
    </>
  );
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-md">
        <Container pad="none" className={`flex items-center justify-between py-3 ${tight ? "gap-2 min-[380px]:gap-4" : "gap-4"}`}>
          <Link href={localHref(locale, "/")} aria-label={t("Tarmoq.uz: bosh sahifa")} className="flex min-h-11 items-center gap-2.5 rounded-ctl">
            {/* The mark: three connected nodes that form a T. */}
            <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
              <rect x="0.5" y="0.5" width="31" height="31" rx="10" fill="rgb(var(--c-cobalt))" stroke="rgb(var(--c-line) / var(--c-line-strong-a))" />
              <path d="M9 11.5h14M16 11.5V23" stroke="rgb(var(--c-cover-ink))" strokeWidth="3" strokeLinecap="round" />
              <circle cx="9" cy="11.5" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
              <circle cx="23" cy="11.5" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
              <circle cx="16" cy="23" r="2.8" fill="rgb(var(--c-saffron))" stroke="rgb(var(--c-cover-night))" strokeWidth="1.5" />
            </svg>
            <span className={`font-display font-bold tracking-tight ${tight ? "text-base min-[380px]:text-xl" : "text-xl"}`}>
              tarmoq<span className="text-cobalt-dark">.uz</span>
            </span>
          </Link>
          {user && unread ? (
            <div className="flex items-center gap-2">
              <nav aria-label={t("Asosiy menyu")} className="hidden items-center gap-2 md:flex">{links}</nav>
              {toggles}
              <HeaderBell initial={unread} />
              <AccountMenu name={user.name} photo={avatarUrl(user)} roleLabel={t(ROLE_LABEL[user.role])} links={accountMenuLinks(user).map(entry)} help={user.role === "ADMIN" ? undefined : { href: HELP.href, label: t(HELP.label) }} />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {/* On a wide screen everything is in view. */}
              <nav aria-label={t("Asosiy menyu")} className="hidden items-center gap-1 md:flex">{links}</nav>
              <div className="hidden items-center md:flex">{toggles}</div>
              <NavLink href={signInHref!} className="hidden md:inline-flex">{t("Kirish")}</NavLink>
              <ButtonLink href="/register" size="sm" className="hidden md:inline-flex">{t("Qoʻshilish")}</ButtonLink>
              {/* On a phone the name and one button; the rest slides in. */}
              <Suspense>
                <MobileMenu
                  links={PHONE_LINKS.map((l) => ({ ...entry(l), icon: l.icon }))}
                  help={{ href: HELP.href, label: t(HELP.label) }}
                  joinHref="/register"
                  signInHref={signInHref!}
                >
                  {live && (
                    <div className="flex min-h-12 items-center justify-between gap-3 px-3 font-semibold">
                      {t("Til")}
                      <LangToggle initial={locale} />
                    </div>
                  )}
                  <div className="flex min-h-12 items-center justify-between gap-3 px-3 font-semibold">
                    {t("Koʻrinish")}
                    <ThemeToggle initial={theme} />
                  </div>
                </MobileMenu>
              </Suspense>
            </div>
          )}
        </Container>
      </header>
      {/* The directions on the search and creator pages, for those who look for creators (not for a creator, and an admin
          works from the admin area). */}
      {canBrowseCreators(user) && user?.role !== "ADMIN" && (
        <CategoryBar
          label={t("Yoʻnalishlar menyusi")}
          categories={CATALOG.map((c) => ({
            name: catalogName(locale, c),
            href: localHref(locale, `/search?category=${c.slug}`),
            items: c.subcategories.map((s) => ({ name: catalogName(locale, s), href: localHref(locale, `/search?sub=${s.slug}&category=${c.slug}`) })),
          }))}
        />
      )}
    </>
  );
}
