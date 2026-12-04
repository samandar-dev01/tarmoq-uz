import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { totalUnseen, unseenChats } from "@/lib/adminUnread";
import { formatMoment } from "@/lib/format";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlagTags, ROLE_WORD } from "@/components/admin/ChatFlagTags";
import { RefreshOnMount } from "@/components/admin/RefreshOnMount";

export const metadata = { title: "Admin: suhbatlar" };

/**
 * The chats where a message was marked by src/lib/chatFlags.ts (a phone number, a card number, a Telegram name, payment
 * words), newest first. `?all=1` lists every chat, for a spot check. `?page=2` and on are the older ones. Three queries in
 * all, however many chats are shown.
 */
const PER_PAGE = 100;

export default async function AdminChats(props: { searchParams: Promise<{ all?: string; page?: string }> }) {
  const admin = await requirePageRole("ADMIN");
  // What this admin has not seen, for the button on each chat and the numbers on the two choices.
  const unseen = await unseenChats(admin.id);
  const unseenIn = new Map(unseen.map((c) => [c.id, c.count]));
  const newMarked = totalUnseen(unseen.filter((c) => c.marked));
  const newAll = totalUnseen(unseen);
  const params = await props.searchParams;
  const showAll = params.all === "1";
  // Anything that is not a small whole number is the first page.
  const page = /^[1-9]\d{0,3}$/.test(params.page ?? "") ? Number(params.page) : 1;
  const pageHref = (n: number) => {
    const query = [showAll ? "all=1" : "", n > 1 ? `page=${n}` : ""].filter(Boolean).join("&");
    return query ? `/admin/chats?${query}` : "/admin/chats";
  };

  // The newest chats first. In the marked view only marked messages are counted, so the time below is the last MARKED message.
  // One more than a page is read, only to know whether there is an older page.
  const found = await prisma.message.groupBy({
    by: ["conversationId"],
    where: showAll ? undefined : { flags: { isEmpty: false } },
    _count: { _all: true },
    _max: { createdAt: true },
    orderBy: [{ _max: { createdAt: "desc" } }, { conversationId: "desc" }],
    skip: (page - 1) * PER_PAGE,
    take: PER_PAGE + 1,
  });
  const groups = found.slice(0, PER_PAGE);
  const hasOlder = found.length > PER_PAGE;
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
      <RefreshOnMount />
      <h1>Suhbatlar</h1>
      <p className="mt-2 flex flex-wrap gap-2">
        <ButtonLink href="/admin/chats" variant="chip" aria-current={showAll ? undefined : "true"}>Belgilanganlar{newMarked > 0 && ` · ${newMarked} yangi`}</ButtonLink>
        <ButtonLink href="/admin/chats?all=1" variant="chip" aria-current={showAll ? "true" : undefined}>Hammasi{newAll > 0 && ` · ${newAll} yangi`}</ButtonLink>
      </p>
      <div className="mt-6 space-y-4">
        {groups.length === 0 ? (
          page > 1 ? (
            <EmptyState title="Bu sahifada suhbat yoʻq" />
          ) : showAll ? (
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
            const fresh = unseenIn.get(c.id) ?? 0;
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
                  {fresh > 0 ? (
                    // Opens at the first message not seen yet.
                    <ButtonLink href={`/admin/chats/${c.id}#yangi`} prefetch={false} variant="danger" size="sm" data-testid="chat-unseen">{fresh} ta yangi xabar</ButtonLink>
                  ) : (
                    <ButtonLink href={`/admin/chats/${c.id}`} prefetch={false} variant="secondary" size="sm">Oʻqish</ButtonLink>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>
      {(page > 1 || hasOlder) && (
        <nav aria-label="Sahifalar" className="mt-6 flex flex-wrap items-center gap-3">
          {page > 1 && <ButtonLink href={pageHref(page - 1)} variant="secondary" size="sm">Oldingi sahifa</ButtonLink>}
          <span className="text-sm text-ink-mute">{page}-sahifa</span>
          {hasOlder && <ButtonLink href={pageHref(page + 1)} variant="secondary" size="sm">Keyingi sahifa</ButtonLink>}
        </nav>
      )}
    </>
  );
}
