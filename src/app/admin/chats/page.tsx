import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { formatMoment } from "@/lib/format";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlagTags, ROLE_WORD } from "@/components/admin/ChatFlagTags";

export const metadata = { title: "Admin: suhbatlar" };

/**
 * The chats where a message was marked by src/lib/chatFlags.ts (a phone number, a card number, a Telegram name, payment
 * words), newest first. `?all=1` lists every chat, for a spot check. Three queries in all, however many chats are shown.
 */
export default async function AdminChats(props: { searchParams: Promise<{ all?: string }> }) {
  await requirePageRole("ADMIN");
  const showAll = (await props.searchParams).all === "1";

  // The newest chats first. In the marked view only marked messages are counted, so the time below is the last MARKED message.
  const groups = await prisma.message.groupBy({
    by: ["conversationId"],
    where: showAll ? undefined : { flags: { isEmpty: false } },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: { _max: { createdAt: "desc" } },
    take: 100,
  });
  const ids = groups.map((g) => g.conversationId);

  // The marked messages of those chats (the kinds only, never the text), and the people and orders, each in one query.
  const [flagged, conversations] = ids.length
    ? await Promise.all([
        prisma.message.findMany({ where: { conversationId: { in: ids }, flags: { isEmpty: false } }, select: { conversationId: true, flags: true } }),
        prisma.conversation.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            orderId: true,
            userA: { select: { name: true, role: true } },
            userB: { select: { name: true, role: true } },
            order: { select: { id: true, service: { select: { title: true } } } },
          },
        }),
      ])
    : [[], []];

  const marked = new Map<string, { kinds: Set<string>; count: number }>();
  for (const m of flagged) {
    const entry = marked.get(m.conversationId) ?? { kinds: new Set<string>(), count: 0 };
    for (const f of m.flags) entry.kinds.add(f);
    entry.count += 1;
    marked.set(m.conversationId, entry);
  }
  const byId = new Map(conversations.map((c) => [c.id, c]));

  return (
    <>
      <h1>Suhbatlar</h1>
      <p className="mt-2 flex flex-wrap gap-2">
        <ButtonLink href="/admin/chats" variant="chip" aria-current={showAll ? undefined : "true"}>Belgilanganlar</ButtonLink>
        <ButtonLink href="/admin/chats?all=1" variant="chip" aria-current={showAll ? "true" : undefined}>Hammasi</ButtonLink>
      </p>
      <div className="mt-6 space-y-4">
        {groups.length === 0 ? (
          showAll ? (
            <EmptyState title="Hozircha suhbatlar yoʻq" />
          ) : (
            <EmptyState
              title="Belgilangan suhbatlar yoʻq"
              description="Xabarda telefon raqami, karta raqami, Telegram nomi yoki toʻlov soʻzlari boʻlsa, suhbat shu yerda paydo boʻladi."
            />
          )
        ) : (
          groups.map((g) => {
            const c = byId.get(g.conversationId);
            if (!c) return null;
            const m = marked.get(g.conversationId);
            const last = g._max.createdAt;
            return (
              <Card key={g.conversationId} data-testid="chat-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {c.userA.name} ({ROLE_WORD[c.userA.role] ?? c.userA.role}) va {c.userB.name} ({ROLE_WORD[c.userB.role] ?? c.userB.role})
                    </p>
                    <p className="mt-1 text-ink-soft">{c.order ? c.order.service.title : "Buyurtmasiz suhbat"}</p>
                    <p className="mt-2 flex flex-wrap gap-2">
                      <FlagTags flags={[...(m?.kinds ?? [])]} />
                      <span className={tagClasses("paper")}>{m?.count ?? 0} ta belgilangan xabar</span>
                      {last && <span className={tagClasses("paper")}>{showAll ? "Oxirgi xabar" : "Oxirgi belgilangan xabar"}: {formatMoment(last)}</span>}
                    </p>
                  </div>
                  <ButtonLink href={`/admin/chats/${c.id}`} prefetch={false} variant="secondary" size="sm">Oʻqish</ButtonLink>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
