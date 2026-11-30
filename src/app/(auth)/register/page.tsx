import { JoinChoice } from "@/components/auth/JoinChoice";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { Card } from "@/components/ui/Card";
import { Container } from "@/components/ui/Container";
import { getT } from "@/i18n/server";
import { parseJoinChoice } from "@/lib/authRole";
import { googleEnabled } from "@/lib/googleAuth";
import { safeNext } from "@/lib/safeNext";

type Props = { searchParams: Promise<{ role?: string | string[]; next?: string | string[] }> };

export async function generateMetadata(props: Props) {
  const t = await getT();
  return { title: parseJoinChoice((await props.searchParams).role) ? t("Roʻyxatdan oʻtish") : t("Qoʻshilish") };
}

export default async function RegisterPage(props: Props) {
  const searchParams = await props.searchParams;
  const choice = parseJoinChoice(searchParams.role);
  const next = safeNext(Array.isArray(searchParams.next) ? searchParams.next[0] : searchParams.next);
  // First how the account will be used, then its details.
  if (!choice) return <JoinChoice next={next} />;
  const t = await getT();
  // Someone on the way to order a package registers as a client: the account type is not asked.
  const forOrder = choice === "client" && !!next?.startsWith("/orders/new");
  return (
    <Container size="sm">
      <h1>{forOrder ? t("Mijoz hisobini yarating") : t("Hisob yarating")}</h1>
      <p className="mt-2 text-ink-soft">{t("Bir daqiqa ichida tayyor boʻladi. Bank kartasi shart emas.")}</p>
      <Card padding="lg" className="mt-6">
        {/* key: following a link to another choice starts the form over. */}
        <RegisterForm key={choice} choice={choice} next={next} clientOnly={forOrder} googleEnabled={googleEnabled()} />
      </Card>
    </Container>
  );
}
