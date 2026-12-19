import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { translator } from "@/i18n/dictionary";
import { getLocale } from "@/i18n/server";
import { canBrowseCreators, getCurrentUser } from "@/lib/auth";
import { categoryName, labelFor } from "@/lib/constants";
import { formatDay, formatUZS, shortName } from "@/lib/format";
import { PROFILE_STATUS_LABEL } from "@/lib/orderUi";
import { formatPriceFrom } from "@/lib/publicFormat";
import { breadcrumbJsonLd, creatorJsonLd, ogDefaults, pageAlternates } from "@/lib/seo";
import { packageAnchor, packageHref } from "@/lib/searchLinks";
import { OrderButton } from "@/components/orders/OrderButton";
import { ShareButton } from "@/components/ShareButton";
import { JsonLd } from "@/components/seo/JsonLd";
import { PackageCompare } from "@/components/PackageCompare";
import { avatarUrl } from "@/lib/avatar";
import { RememberCreator } from "@/components/RememberCreator";
import { ProfileTabs } from "@/components/ProfileTabs";
import { ReviewReply } from "@/components/ReviewReply";
import { WithRail } from "@/components/shell/WithRail";
import { LEVEL_LABEL, sellerLevel } from "@/lib/levels";
import { isOnline, usualResponseHours } from "@/lib/presence";
import { readQa } from "@/lib/serviceDetails";
import { Alert } from "@/components/ui/Alert";
import { Avatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card, cardClasses, tagClasses } from "@/components/ui/Card";
import { Container } from "@/components/ui/Container";
import { CoverFallback } from "@/components/ui/CoverFallback";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Stars } from "@/components/ui/Stars";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ package?: string | string[] }> };

/**
 * The profile with everything the page shows. `cache` shares ONE query between `generateMetadata` and the page of the
 * same request (they used to run it twice). Callers decide who may see the result; this only loads it.
 */
const getProfile = cache((slug: string) =>
  prisma.providerProfile.findUnique({
    where: { slug },
    include: {
      user: { select: { id: true, name: true, isActive: true, createdAt: true, avatarUpdatedAt: true, lastSeenAt: true } },
      category: { select: { name: true, nameRu: true } },
      services: { where: { isActive: true }, orderBy: { price: "asc" } },
      portfolio: { orderBy: { sortOrder: "asc" } },
    },
  }),
);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params;
  const locale = await getLocale();
  const t = translator(locale);
  // A creator is sent away from this page; even the title it would have carried (a name, a headline) stays out of the response.
  if (!canBrowseCreators(await getCurrentUser())) return { title: t("Ijodkor profili"), robots: { index: false, follow: false } };
  const p = await getProfile(params.slug);
  // A page that is not public (unknown, or shown only to its owner or an admin as a preview) must never be indexed.
  if (!p || p.status !== "APPROVED") return { title: t("Ijodkor profili"), robots: { index: false, follow: false } };
  // The name and the headline are the creator's own words and stay as written in both languages; the address is this language's own.
  const alternates = pageAlternates(locale, `/providers/${params.slug}`);
  // A shared package link previews that package (name and price). The page's one indexed address stays the profile.
  const asked = (await props.searchParams).package;
  const shared = p.services.find((s) => s.id === asked);
  const title = shared ? `${shared.title}: ${formatUZS(shared.price, locale)}` : p.user.name;
  const description = shared ? `${p.user.name}. ${shared.description}` : p.headline;
  const url = shared ? `${alternates.canonical}?package=${shared.id}` : alternates.canonical;
  return {
    title,
    description,
    alternates,
    openGraph: { ...ogDefaults(locale), title, description, url },
  };
}

export default async function ProviderPage(props: Props) {
  const params = await props.params;
  const locale = await getLocale();
  const t = translator(locale);
  const viewer = await getCurrentUser();
  /** The package a shared link points at, if any. */
  const sharedPackage = (await props.searchParams).package;
  // A creator sees their own public profile and no one else's. Decided before the lookup, so the answer is the same
  // for a profile that exists, one that is not approved and one that does not exist (no way to find out which are there).
  // The two lookups do not depend on each other, so a creator's check of "is this my own page" runs next to the profile load.
  const [own, profile] = await Promise.all([
    viewer && !canBrowseCreators(viewer)
      ? prisma.providerProfile.findUnique({ where: { userId: viewer.id }, select: { slug: true } })
      : null,
    getProfile(params.slug),
  ]);
  if (viewer && !canBrowseCreators(viewer) && own?.slug !== params.slug) redirect("/forbidden");
  if (!profile || !profile.user.isActive) notFound();

  const isOwner = viewer?.id === profile.userId;
  const isAdmin = viewer?.role === "ADMIN";
  // Only approved profiles are public; owner and admins may preview others.
  if (profile.status !== "APPROVED" && !isOwner && !isAdmin) notFound();

  const shownReviews = { providerUserId: profile.userId, isHidden: false };
  const [reviews, stars, talks, lastDelivery] = await Promise.all([
    prisma.review.findMany({ where: shownReviews, orderBy: { createdAt: "desc" }, take: 10, include: { author: { select: { name: true } } } }),
    prisma.review.groupBy({ by: ["rating"], where: shownReviews, _count: { _all: true } }),
    // For the usual answering time: the first messages of the latest conversations (never their text).
    prisma.conversation.findMany({
      where: { OR: [{ userAId: profile.userId }, { userBId: profile.userId }] },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { messages: { orderBy: { createdAt: "asc" }, take: 10, select: { senderId: true, createdAt: true } } },
    }),
    prisma.delivery.findFirst({ where: { order: { providerId: profile.userId } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);
  const responseHours = usualResponseHours(talks.map((c) => c.messages), profile.userId);
  const level = sellerLevel(profile);
  const starTotal = stars.reduce((n, s) => n + s._count._all, 0);
  // A visit by someone else is counted for the creator's statistics. A raw write, so the profile's "updated" date (which
  // the sitemap shows) does not move; not awaited and never allowed to break the page.
  if (profile.status === "APPROVED" && viewer?.id !== profile.userId && viewer?.role !== "ADMIN") {
    void prisma.$executeRaw`UPDATE "ProviderProfile" SET "viewCount" = "viewCount" + 1 WHERE id = ${profile.id}`.catch(() => {});
  }

  const canOrder = !viewer || viewer.role === "CLIENT";
  const approved = profile.status === "APPROVED";
  // What the creator wrote stays as written. Everything the site says, and the stored values it shows (city, category, languages), is in the reader's language.
  const city = labelFor(locale, profile.city);
  const category = categoryName(locale, profile.category);
  const languages = profile.languages.map((l) => labelFor(locale, l));
  // The preview note has the status in bold in the middle of the sentence: the sentence is translated whole, split at the status.
  const [noteBefore = "", noteAfter = ""] = t("Koʻrib chiqish rejimi. Bu profil hozir {status} holatida va ommaga koʻrinmaydi.", { status: "\u0000" }).split("\u0000");

  // The packages a shared link points at open the packages tab; otherwise the work comes first when there is any.
  const firstTab = profile.services.some((s) => s.id === sharedPackage) || profile.portfolio.length === 0 ? "services" : "portfolio";
  // Three numbers under the name: what stands behind the rating, the finished jobs, and the rating itself.
  const stats = [
    { label: t("Sharhlar"), value: String(profile.ratingCount) },
    { label: t("Bajarilgan ishlar"), value: String(profile.completedCount) },
    { label: t("Reyting"), value: profile.ratingCount > 0 ? profile.ratingAvg.toFixed(1) : t("Yangi"), star: profile.ratingCount > 0 },
  ];

  const portfolioPanel = (
    <section>
      <h2 className="sr-only">{t("Portfolio")}</h2>
      {profile.portfolio.length === 0 ? (
        <EmptyState title={t("Portfolioga hali ish qoʻshilmagan")} description={t("Ijodkor ishlarini qoʻshganda, ular shu yerda koʻrinadi.")} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 sm:gap-4">
          {profile.portfolio.map((item) => (
            <li key={item.id} className="relative aspect-[4/5] overflow-hidden rounded-card border border-line-strong bg-paper-deep">
              {/* No picture: the same quiet panel as the cards in search, never generated art that reads as a broken image. */}
              {item.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrl} alt={item.title} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <CoverFallback />
              )}
              <div className="absolute inset-x-0 bottom-0 bg-media/65 px-3 pb-2 pt-3 text-on-accent">
                <p className="line-clamp-2 text-sm font-bold">{item.title}</p>
                {item.videoUrl && (
                  <a href={item.videoUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
                    {t("Videoni koʻrish")}
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  const servicesPanel = (
    <div className="space-y-12">
      <section>
        <h2 className="sr-only">{t("Paketlar")}</h2>
        {profile.services.length === 0 ? (
          <EmptyState title={t("Hozircha paketlar yoʻq")} description={t("Bu ijodkor hali paket qoʻshmagan.")} />
        ) : (
          <ul className="space-y-4">
            {profile.services.map((s) => (
              <li
                key={s.id}
                id={packageAnchor(s.id)}
                aria-current={s.id === sharedPackage ? "true" : undefined}
                className={cardClasses({ padding: "none", className: "scroll-mt-24 overflow-hidden aria-[current=true]:ring-2 aria-[current=true]:ring-cobalt sm:flex" })}
              >
                <div className="min-w-0 flex-1 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="min-w-0 text-lg">{s.title}</h3>
                    {/* Only a public profile has a link that opens for others. */}
                    {approved && <ShareButton path={packageHref(locale, profile.slug, s.id)} title={s.title} />}
                  </div>
                  <p className="mt-1.5 text-ink-soft">{s.description}</p>
                  <p className="mt-3 flex flex-wrap gap-2">
                    <span className={tagClasses("paper")}>{t("{days} kunda topshiriladi", { days: s.deliveryDays })}</span>
                    <span className={tagClasses("paper")}>{t("{count} ta tuzatish", { count: s.revisions })}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-saffron/30 bg-saffron-tint p-5 sm:w-56 sm:shrink-0 sm:flex-col sm:flex-nowrap sm:items-stretch sm:justify-center sm:border-l-2 sm:border-t-0">
                  <span className="text-xl font-extrabold tabular-nums tracking-tight">{formatUZS(s.price, locale)}</span>
                  {canOrder && approved && <OrderButton serviceId={s.id} visitor={!viewer} />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PackageCompare packages={profile.services} order={canOrder && approved ? { visitor: !viewer } : undefined} />

      {profile.services.some((s) => readQa(s.faq).length > 0) && (
        <section>
          <h2>{t("Koʻp beriladigan savollar")}</h2>
          {profile.services.filter((s) => readQa(s.faq).length > 0).map((s) => (
            <div key={s.id} className="mt-4">
              <h3 data-user-content>{s.title}</h3>
              <ul className="mt-2 space-y-2">
                {readQa(s.faq).map((f, i) => (
                  <li key={i}>
                    <details className={cardClasses({ padding: "none" })}>
                      <summary data-user-content className="min-h-11 px-4 py-3 font-semibold">{f.question}</summary>
                      <p data-user-content className="whitespace-pre-line border-t border-line px-4 py-3 text-ink-soft">{f.answer}</p>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );

  const reviewsPanel = (
    <section>
      <h2 className="sr-only">{t("Sharhlar")}</h2>
      {reviews.length === 0 ? (
        <EmptyState title={t("Hali sharhlar yoʻq")} description={t("Sharhlar buyurtma yakunlangandan keyin shu yerda paydo boʻladi.")} />
      ) : (
        <>
          {/* How the shown reviews spread over the five marks. */}
          <ul className="max-w-sm space-y-1" aria-label={t("Baholar taqsimoti")}>
            {[5, 4, 3, 2, 1].map((mark) => {
              const n = stars.find((s) => s.rating === mark)?._count._all ?? 0;
              return (
                <li key={mark} className="flex items-center gap-3 text-sm">
                  <span className="w-16 shrink-0 text-ink-soft">{t("{n} yulduz", { n: mark })}</span>
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-paper-deep">
                    <span className="block h-full rounded-full bg-star" style={{ width: `${starTotal ? (n / starTotal) * 100 : 0}%` }} />
                  </span>
                  <span className="w-8 shrink-0 text-right tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
          <ul className="mt-4 space-y-4">
            {reviews.map((r) => (
              <li key={r.id} className={cardClasses({ padding: "md" })}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{shortName(r.author.name)}</span>
                  <Stars value={r.rating} />
                </div>
                <p className="mt-2 text-ink-soft">{r.comment}</p>
                <p className="mt-2 text-sm text-ink-mute">{formatDay(r.createdAt, locale)}</p>
                {r.reply ? (
                  <div className="mt-3 border-l-2 border-line-strong pl-3">
                    <p className="text-sm font-bold">{t("Ijodkor javobi")}</p>
                    <p data-user-content className="mt-1 whitespace-pre-line text-ink-soft">{r.reply}</p>
                  </div>
                ) : (
                  isOwner && <ReviewReply reviewId={r.id} />
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );

  const infoPanel = (
    <div className="space-y-8">
      {profile.bio.trim() && (
        <section>
          <h2>{t("Ijodkor haqida")}</h2>
          <p className="mt-3 max-w-2xl whitespace-pre-line text-[1.0625rem] leading-7 text-ink-soft">{profile.bio}</p>
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <Card>
          <h2 className="font-sans text-base tracking-normal">{t("Qisqacha")}</h2>
          <dl className="mt-3 space-y-3">
            {profile.equipment && (
              <div>
                <dt className="text-sm font-semibold text-ink-soft">{t("Jihozlar")}</dt>
                <dd className="mt-0.5">{profile.equipment}</dd>
              </div>
            )}
            {languages.length > 0 && (
              <div>
                <dt className="text-sm font-semibold text-ink-soft">{t("Ish tillari")}</dt>
                <dd className="mt-0.5">{languages.join(", ")}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm font-semibold text-ink-soft">{t("Boshlangʻich narx")}</dt>
              <dd className="mt-0.5 font-bold">{formatPriceFrom(profile.startingPrice, locale)}</dd>
            </div>
          </dl>
          {/* How active the creator is. */}
          <ul className="mt-4 space-y-1 border-t border-line pt-4 text-sm text-ink-soft">
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${isOnline(profile.user.lastSeenAt) ? "bg-turquoise" : "bg-ink-mute/40"}`} />
              {isOnline(profile.user.lastSeenAt) ? t("Onlayn") : profile.user.lastSeenAt ? t("Oxirgi faollik: {when}", { when: formatDay(profile.user.lastSeenAt, locale) }) : t("Oflayn")}
            </li>
            {responseHours !== null && <li>{t("Odatda {hours} soat ichida javob beradi", { hours: responseHours })}</li>}
            {lastDelivery && <li>{t("Oxirgi topshiriq: {when}", { when: formatDay(lastDelivery.createdAt, locale) })}</li>}
          </ul>
        </Card>
        <Card tone="turquoise">
          <h2 className="font-sans text-base tracking-normal">{t("Himoyalangan buyurtma")}</h2>
          <p className="mt-2 text-[0.9375rem]">{t("Shartlar yozma kelishiladi. Toʻlov siz ishni qabul qilmaguncha ushlab turiladi.")}</p>
        </Card>
      </div>
    </div>
  );

  return (
    <Container size="2xl">
      {/* From a wide screen, a side panel on the right (not for a creator, who sees no other creators). */}
      <WithRail exclude={profile.slug} quickOrder={false}>
        {/* Remembered for the home page's "seen lately" row (public profiles only, not one's own). */}
        {approved && !isOwner && <RememberCreator slug={profile.slug} />}
        {/* Only a public (approved) profile carries structured data. The rating is included only when real reviews are shown below. */}
        {approved && (
          <>
            <JsonLd
              data={creatorJsonLd({
                slug: profile.slug,
                name: profile.user.name,
                headline: profile.headline,
                bio: profile.bio,
                city,
                category,
                languages,
                services: profile.services.map((s) => ({ title: s.title, description: s.description, price: s.price })),
                ratingAvg: profile.ratingAvg,
                ratingCount: profile.ratingCount,
                visibleReviews: reviews.length,
              }, undefined, locale)}
            />
            <JsonLd
              data={breadcrumbJsonLd([
                { name: t("Bosh sahifa"), path: "/" },
                { name: t("Ijodkorlarni toping"), path: "/search" },
                { name: profile.user.name, path: `/providers/${profile.slug}` },
              ], undefined, locale)}
            />
          </>
        )}
        {!approved && (
          <div className="mb-6">
            <Alert variant="info">
              {noteBefore}<strong>{t(PROFILE_STATUS_LABEL[profile.status]).toLowerCase()}</strong>{noteAfter}
            </Alert>
          </div>
        )}

        {/* The hero: a soft blue glow behind the photo, the name with its seal, the place, the headline and three numbers. */}
        <div className="relative isolate overflow-hidden rounded-hero border border-line-strong bg-surface">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10"
            style={{
              background:
                "radial-gradient(44rem 22rem at 8% 0%, rgb(var(--c-cobalt) / var(--glow-hero)), transparent 70%), radial-gradient(28rem 16rem at 100% 100%, rgb(var(--c-saffron) / calc(var(--glow-hero) / 3)), transparent 70%)",
            }}
          />
          <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
            <Avatar name={profile.user.name} src={avatarUrl(profile.user)} size="2xl" className="ring-4 ring-cobalt/40" />
            <div className="min-w-0 flex-1">
              <h1>{profile.user.name}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-ink-soft">
                <Icon name="pin" size={16} className="shrink-0 text-cobalt-dark" />
                {city}
                {profile.district ? `, ${profile.district}` : ""}
              </p>
              <p className="mt-2 max-w-2xl text-lg">{profile.headline}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className={tagClasses("cobalt")}>{category}</span>
                {level > 0 && <span className={tagClasses("saffron")}>{t(LEVEL_LABEL[level as 1 | 2 | 3])}</span>}
                {profile.ratingCount === 0 && <span className={tagClasses("saffron")}>{t("Yangi ijodkor")}</span>}
              </div>
              <dl className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
                {stats.map((stat) => (
                  <div key={stat.label} className="flex flex-col">
                    <dt className="order-2 text-sm text-ink-soft">{stat.label}</dt>
                    <dd className="order-1 flex items-center gap-1.5 font-display text-2xl font-bold tabular-nums">
                      {stat.value}
                      {stat.star && <Icon name="star" size={20} className="fill-current text-star" />}
                    </dd>
                  </div>
                ))}
              </dl>
              {/* The actions: the owner edits the page; anyone else orders first (the point of the site) or writes to the creator. */}
              {(isOwner || (canOrder && approved)) && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {isOwner ? (
                    <ButtonLink href="/dashboard/provider/profile/wizard" variant="secondary">{t("Profilni tahrirlash")}</ButtonLink>
                  ) : (
                    <>
                    {/* One package: straight to its order. Several: open the packages tab to choose one. None: nothing to order. */}
                    {profile.services.length === 1 ? (
                      <OrderButton serviceId={profile.services[0]!.id} visitor={!viewer} />
                    ) : profile.services.length > 1 ? (
                      // A plain <a>, not ButtonLink: a jump within this page. ProfileTabs catches the click, opens the tab
                      // and scrolls to it; before the page's scripts run, the browser jumps to the tabs' `#services` anchor.
                      <a href="#services" className={buttonClasses({ variant: "primary" })}>{t("Buyurtma berish")}</a>
                    ) : null}
                    <ButtonLink
                      href={viewer ? `/messages/new?to=${profile.userId}` : `/login?role=client&next=${encodeURIComponent(`/messages/new?to=${profile.userId}`)}`}
                      variant="secondary"
                    >
                      {t("Xabar yozish")}
                    </ButtonLink>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8">
          <ProfileTabs
            label={t("Ijodkor sahifasi boʻlimlari")}
            initial={firstTab}
            tabs={[
              { id: "portfolio", label: t("Portfolio"), panel: portfolioPanel },
              { id: "services", label: t("Xizmatlar"), panel: servicesPanel },
              { id: "reviews", label: t("Izohlar"), panel: reviewsPanel },
              { id: "info", label: t("Maʼlumot"), panel: infoPanel },
            ]}
          />
        </div>
      </WithRail>
    </Container>
  );
}
