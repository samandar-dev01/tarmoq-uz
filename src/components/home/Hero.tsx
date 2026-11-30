import { HeroSearch } from "@/components/search/HeroSearch";
import { Container } from "@/components/ui/Container";
import { translator } from "@/i18n/dictionary";
import type { Locale } from "@/i18n/config";

/**
 * The top of the home page answers one question, «what do you need?»: a headline, one line, and the search. Nothing
 * here asks anyone to sign up. Real creators come right under it (src/app/page.tsx).
 */
export function Hero({ locale }: { locale: Locale }) {
  const t = translator(locale);

  return (
    // A calm warm ground with two soft washes of colour, closed by a thin woven band (the local touch).
    <section className="hero-ground relative">
      <Container size="xl" pad="none" className="pb-10 pt-9 text-center sm:pb-20 sm:pt-20">
        {/* The last word is the one that asks for action, so it carries the accent. */}
        <h1 className="mx-auto max-w-3xl animate-rise font-sans text-display">
          {t("Ijodingiz uchun kerakli insonni")} <span className="text-cobalt">{t("toping.")}</span>
        </h1>
        <p className="mx-auto mt-3 max-w-xl animate-rise text-base text-ink-soft [animation-delay:80ms] sm:mt-5 sm:text-lg">
          {t("Fotograf, videograf, mobilograf va boshqa ijodkorlarni shaharingizdan toping.")}
        </p>
        <div className="mx-auto mt-6 animate-rise [animation-delay:160ms] sm:mt-10">
          <HeroSearch />
        </div>
      </Container>
      <span aria-hidden="true" className="atlas-band absolute inset-x-0 bottom-0 h-1" />
    </section>
  );
}
