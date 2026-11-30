import { avatarUrl } from "@/lib/avatar";
import { LEVEL_LABEL, sellerLevel } from "@/lib/levels";
import { isOnline } from "@/lib/presence";
import Link from "next/link";
import { translator, type Translator } from "@/i18n/dictionary";
import { plural } from "@/i18n/plural";
import { getLocale } from "@/i18n/server";
import { categoryName, labelFor } from "@/lib/constants";
import { professionKey } from "@/lib/profession";
import { formatPriceFrom } from "@/lib/publicFormat";
import type { ProviderCardData } from "@/lib/providers";
import { providerHref } from "@/lib/searchLinks";
import { Avatar } from "@/components/ui/Avatar";
import { cardClasses } from "@/components/ui/Card";
import { CardPicture } from "@/components/ui/CardPicture";
import { CoverFallback } from "@/components/ui/CoverFallback";
import { Icon } from "@/components/ui/Icon";
import { previewsOf } from "@/lib/thumbnail";
import { Stars } from "@/components/ui/Stars";
import { PROFILE_STATUS_LABEL } from "@/lib/orderUi";

/**
 * The creator's own work on the card: one picture, two side by side, or one large with two beside it. A creator with no
 * picture yet gets the quiet panel, with their profile photo on it when they have one. A play mark says a picture
 * belongs to a video.
 */
function Cover({ p, t }: { p: ProviderCardData; t: Translator }) {
  const shots = previewsOf(p.portfolio);
  const layout = shots.length === 3 ? "grid-cols-3 grid-rows-2" : shots.length === 2 ? "grid-cols-2" : "grid-cols-1";
  const photo = avatarUrl(p.user);
  return (
    <>
      <CoverFallback />
      {/* Said in words, so an empty panel does not look like a picture that failed to load. */}
      {shots.length === 0 && !photo && <span className="absolute inset-x-0 bottom-4 px-4 text-center text-sm font-semibold text-cobalt-dark">{t("Portfolio hali qoʻshilmagan")}</span>}
      {shots.length === 0 && photo && (
        <span aria-hidden="true" className="absolute inset-0">
          <CardPicture src={photo} />
        </span>
      )}
      {shots.length > 0 && (
        <span aria-hidden="true" className={`absolute inset-0 grid gap-0.5 ${layout}`}>
          {shots.map((shot, i) => (
            <span key={shot.image} className={`relative overflow-hidden ${shots.length === 3 && i === 0 ? "col-span-2 row-span-2" : ""}`}>
              <CardPicture src={shot.image} />
              {shot.video && i === 0 && (
                <span className="absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-media/60">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="rgb(var(--c-on-accent))">
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                </span>
              )}
            </span>
          ))}
        </span>
      )}
    </>
  );
}

/**
 * A real creator as a card (home page, search): their work, name, what they do, where, what others say, from what price,
 * and one action. The action's link covers the whole card, so a press anywhere opens the profile.
 */
export async function ProviderCard({ p }: { p: ProviderCardData }) {
  const locale = await getLocale();
  const t = translator(locale);
  const href = providerHref(locale, p.slug);
  const profession = professionKey(p.category.slug, p.services.map((s) => s.subcategory));
  const level = sellerLevel(p);

  return (
    <article className={cardClasses({ interactive: true, padding: "none", className: "group relative flex h-full w-full flex-col overflow-hidden" })}>
      <div className="relative aspect-[4/3] overflow-hidden border-b border-line">
        <Cover p={p} t={t} />
        {/* Lists hold only profiles an admin has approved, so every card can say so. */}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-paper/95 py-1 pl-2 pr-2.5 text-xs font-bold text-cobalt-dark shadow-lift-sm">
          <Icon name="check" size={14} />
          {t(PROFILE_STATUS_LABEL.APPROVED)}
        </span>
        {level > 0 && <span className="absolute right-3 top-3 rounded-full bg-saffron px-3 py-1 text-xs font-bold text-night">{t(LEVEL_LABEL[level as 1 | 2 | 3])}</span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-3">
          <span className="relative shrink-0">
            <Avatar name={p.user.name} src={avatarUrl(p.user)} />
            {isOnline(p.user.lastSeenAt) && (
              <>
                <span aria-hidden="true" className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-turquoise" />
                <span className="sr-only">{t("Onlayn")}</span>
              </>
            )}
          </span>
          <div className="min-w-0">
            <h3 data-user-content className="truncate text-lg">{p.user.name}</h3>
            <p className="truncate text-[0.9375rem] text-ink-soft">{profession ? t(profession) : categoryName(locale, p.category)}</p>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[0.9375rem] text-ink-soft">
          <Icon name="pin" size={18} className="shrink-0" />
          <span className="truncate">
            {labelFor(locale, p.city)}
            {p.district ? `, ${p.district}` : ""}
          </span>
        </p>
        <div className="mt-1.5 flex min-h-6 items-center gap-1.5">
          {p.ratingCount > 0 ? (
            <>
              <Stars value={p.ratingAvg} />
              <span className="text-sm font-bold">{p.ratingAvg.toFixed(1)}</span>
              <span className="text-sm text-ink-soft">({plural(locale, p.ratingCount, "sharh", ["отзыв", "отзыва", "отзывов"])})</span>
            </>
          ) : (
            <span className="text-sm text-ink-soft">{t("Hali sharhlar yoʻq")}</span>
          )}
        </div>
        <p className="mt-auto border-t border-line pt-3 text-lg font-bold">{p.startingPrice > 0 ? formatPriceFrom(p.startingPrice, locale) : t("Kelishiladi")}</p>
        {/* Not the shared button look: a link that moves (transforms) on hover would shrink the area it stretches over. */}
        <Link
          href={href}
          aria-label={t("Profilni koʻrish: {name}", { name: p.user.name })}
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-ctl border border-line-strong text-[0.9375rem] font-bold transition-colors duration-150 after:absolute after:inset-0 group-hover:border-cobalt group-hover:bg-cobalt group-hover:text-on-accent"
        >
          {t("Profilni koʻrish")}
        </Link>
      </div>
    </article>
  );
}
