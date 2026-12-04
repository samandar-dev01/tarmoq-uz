import { CategoryBar } from "@/components/CategoryBar";
import { Footer } from "@/components/Footer";
import { HideOnAuthPages } from "@/components/HideOnAuthPages";
import { ReplaceLinksWarning } from "@/components/ReplaceLinksWarning";
import { buttonClasses } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import { NavLink } from "@/components/ui/NavLink";
import { translator } from "@/i18n/dictionary";
import { localHref } from "@/i18n/paths";
import { getLocale } from "@/i18n/server";
import { canBrowseCreators, getCurrentUser } from "@/lib/auth";
import { CATALOG, catalogName } from "@/lib/catalog";
import { unreadCounts } from "@/lib/notifications";
import { linkOnlyProfile } from "@/lib/portfolio";
import { PHOTO_CATEGORY } from "@/lib/portfolioPure";
import { getTheme } from "@/lib/theme";
import { Sidebar } from "./Sidebar";
import { DrawerProvider, ShellColumn, SidebarFrame } from "./SidebarDrawer";
import { TopBar } from "./TopBar";

/**
 * The frame around every page, for everyone: a side menu on the left (a drawer on a phone), and to its right the top bar,
 * the directions row, the page and the footer. It reads who is looking once, like the header it replaced, and hands it down.
 */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const [user, theme, locale] = await Promise.all([getCurrentUser(), getTheme(), getLocale()]);
  const t = translator(locale);
  // A signed-in person's unread messages and notifications, for the badges.
  const unread = user ? await unreadCounts(user.id) : null;
  const oldLinks = user?.role === "PROVIDER" ? await linkOnlyProfile(user.id) : null;
  const framed = buttonClasses({ variant: "outline", size: "sm", className: "flex-1" });
  return (
    <DrawerProvider>
      <div className="min-h-screen xl:flex">
        {/* The sign-in and sign-up pages are bare: the logo, the form and the footer. No menu, no Premium card, no search. */}
        <HideOnAuthPages>
          <SidebarFrame label={t("Yon menyu")}>
            <Sidebar viewer={user} unreadMessages={unread?.messages ?? 0} t={t} locale={locale} />
          </SidebarFrame>
        </HideOnAuthPages>
        <ShellColumn>
          <TopBar user={user} unread={unread} theme={theme} locale={locale} t={t} />
          {/* A visitor on a phone: sign in and sign up in plain view, not only behind the menu. It scrolls away with the page,
              so the bar that stays on top does not grow. The buttons share a row, and stack when a screen is too narrow. */}
          {!user && (
            <HideOnAuthPages>
              <nav aria-label={t("Kirish")} className="border-b border-line md:hidden">
                <Container pad="none" className="pb-1 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <NavLink href="/login?role=client" variant="plain" className={framed}>{t("Mijoz sifatida kirish")}</NavLink>
                    <NavLink href="/login?role=provider" variant="plain" className={framed}>{t("Ijodkor sifatida kirish")}</NavLink>
                  </div>
                  <p className="text-center text-sm text-ink-soft">
                    {t("Yangimisiz?")} <ButtonLink href="/register" variant="link" className="inline-flex min-h-11 items-center">{t("Roʻyxatdan oʻting")}</ButtonLink>
                  </p>
                </Container>
              </nav>
            </HideOnAuthPages>
          )}
          {/* The directions, for those who look for creators (not for a creator, and an admin works from the admin area). */}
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
          {oldLinks && <ReplaceLinksWarning draft={oldLinks.status === "DRAFT"} live={oldLinks.status === "APPROVED"} allowPhoto={oldLinks.category.slug === PHOTO_CATEGORY} />}
          <main className="flex-1">{children}</main>
          <Footer />
        </ShellColumn>
      </div>
    </DrawerProvider>
  );
}
