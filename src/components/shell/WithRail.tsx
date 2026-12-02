import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { cardClasses, tagClasses } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { translator } from "@/i18n/dictionary";
import { localHref } from "@/i18n/paths";
import { getLocale } from "@/i18n/server";
import { avatarUrl } from "@/lib/avatar";
import { canBrowseCreators, getCurrentUser } from "@/lib/auth";
import { categoryName } from "@/lib/constants";
import { getFeaturedProviders } from "@/lib/publicCache";
import { providerHref } from "@/lib/searchLinks";

/** How many creators the "Top ijodkorlar" card lists. */
const TOP_COUNT = 3;

/**
 * A page with a side panel on the right: a quick way to start an order and the best-rated creators. A page opts in by wrapping
 * its content in this (inside its `Container`); `exclude` is the slug of the creator whose page it is, so the list never shows
 * them next to themselves. The panel only appears from the `rail` width (tailwind.config.ts); below it the page is drawn
 * as it was. `quickOrder={false}` leaves out the "Tez buyurtma" card: on a creator's page the packages are the way to order from
 * that creator, and a second "Buyurtma berish" that leads to the creator list would say the same words and mean something else.
 * It is not drawn at all for someone who does not see other creators (a creator) or works from the admin area (an
 * admin): they get the page itself, with no empty column.
 */
export async function WithRail({ children, exclude, quickOrder = true }: { children: ReactNode; exclude?: string; quickOrder?: boolean }) {
  const user = await getCurrentUser();
  if (!canBrowseCreators(user) || user?.role === "ADMIN") return <>{children}</>;
  const locale = await getLocale();
  const t = translator(locale);
  const top = (await getFeaturedProviders()).filter((p) => p.slug !== exclude).slice(0, TOP_COUNT);
  return (
    <div className="rail:grid rail:grid-cols-[minmax(0,1fr)_20rem] rail:items-start rail:gap-8">
      <div className="min-w-0">{children}</div>
      <aside aria-label={t("Yon panel")} className="hidden space-y-5 rail:sticky rail:top-24 rail:block">
        {quickOrder && (
          <section className={cardClasses({ tone: "ink", padding: "md", radius: "hero" })}>
            <p className="flex items-center gap-2 font-display text-lg font-bold">
              <Icon name="bolt" className="text-saffron-deep" />
              {t("Tez buyurtma")}
            </p>
            <p className="mt-2 text-[0.9375rem] text-ink-soft">{t("Kerakli xizmatni tanlang va buyurtma qoldiring")}</p>
            <ButtonLink href={localHref(locale, "/search")} size="lg" className="mt-4 w-full">
              <Icon name="plus" size={18} />
              {t("Buyurtma berish")}
              <Icon name="arrow-right" size={18} />
            </ButtonLink>
          </section>
        )}
        {top.length > 0 && (
          <section className={cardClasses({ padding: "md", radius: "hero" })}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-lg font-bold">{t("Top ijodkorlar")}</p>
              <Link href={localHref(locale, "/search")} className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-sm text-sm font-semibold text-cobalt-dark underline-offset-4 hover:underline">
                {t("Barchasi")}
                <Icon name="arrow-right" size={14} />
              </Link>
            </div>
            <ul className="mt-1">
              {top.map((p) => (
                <li key={p.id}>
                  <Link href={providerHref(locale, p.slug)} className="-mx-2 flex items-center gap-3 rounded-ctl p-2 transition-colors duration-150 hover:bg-ink/10">
                    <Avatar name={p.user.name} src={avatarUrl(p.user)} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold">{p.user.name}</span>
                        {p.ratingCount > 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold">
                            <Icon name="star" size={14} className="fill-current text-star" />
                            {p.ratingAvg.toFixed(1)}
                          </span>
                        ) : (
                          <span className={tagClasses("saffron")}>{t("Yangi")}</span>
                        )}
                      </span>
                      <span className="block truncate text-sm text-ink-soft">{categoryName(locale, p.category)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>
    </div>
  );
}
