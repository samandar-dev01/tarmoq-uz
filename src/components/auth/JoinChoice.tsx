import Link from "next/link";
import { cardClasses } from "@/components/ui/Card";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Container } from "@/components/ui/Container";
import { Icon, type IconName } from "@/components/ui/Icon";
import { tk } from "@/i18n/dictionary";
import { getT } from "@/i18n/server";
import { authHref, joinHref, type EntryRole } from "@/lib/authRole";

// The two ways to use the site, given equal room.
const WAYS: { choice: EntryRole; icon: IconName; title: string; text: string }[] = [
  { choice: "client", icon: "person", title: tk("Mijozman"), text: tk("Ijodkorlarni toping, ishlarini koʻring va xizmat buyurtma qiling.") },
  { choice: "provider", icon: "camera", title: tk("Ijodkorman"), text: tk("Xizmatlaringizni joylang, portfelingizni koʻrsating va yangi mijozlarni toping.") },
];

/** The first step of joining: how will you use the site? Client or creator; it can be changed later in the settings. */
export async function JoinChoice({ next }: { next: string | null }) {
  const t = await getT();
  return (
    <Container size="lg">
      <h1 className="mx-auto max-w-2xl text-center font-sans font-extrabold">{t("Tarmoq.uz’dan qanday foydalanmoqchisiz?")}</h1>
      <ul className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2">
        {WAYS.map((way) => (
          <li key={way.choice} className="flex">
            <Link href={joinHref(way.choice, next)} className={cardClasses({ interactive: true, padding: "lg", radius: "hero", className: "group flex w-full items-start gap-4 hover:!border-cobalt sm:flex-col sm:items-center sm:text-center" })}>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-cobalt-tint text-cobalt-dark transition-colors duration-150 group-hover:bg-cobalt group-hover:text-on-accent">
                <Icon name={way.icon} size={28} />
              </span>
              <span>
                <span className="block text-xl font-bold">{t(way.title)}</span>
                <span className="mt-1.5 block text-ink-soft">{t(way.text)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-ink-soft">
        {t("Hisobingiz bormi?")} <ButtonLink href={authHref("/login", "client", next)} variant="link" className="inline-flex min-h-11 items-center">{t("Kiring")}</ButtonLink>
      </p>
    </Container>
  );
}
