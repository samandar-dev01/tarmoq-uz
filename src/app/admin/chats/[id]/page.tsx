import { Fragment } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { formatMoment, formatUZS } from "@/lib/format";
import { REQUEST_STATUS, revisionsText } from "@/lib/orderUi";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { FlagTags, ROLE_WORD } from "@/components/admin/ChatFlagTags";
import { ClientActions } from "@/components/admin/AdminActions";

export const metadata = { title: "Admin: suhbat" };
const SHOWN = 500;

/**
 * One chat, read-only, for the admin. The admin is not one of the two people in it, so this page does NOT use the chat
 * endpoints or markRead: opening it marks nothing as read for them. Every real opening is written to the audit log
 * (CHAT_VIEWED), so the owner can see who read which chat. The text is printed as plain text (React escapes it); it is
 * never written to a log.
 */
export default async function AdminChat(props: { params: Promise<{ id: string }> }) {
  const admin = await requirePageRole("ADMIN");
  const { id } = await props.params;

  // A prefetch (the browser loading the page ahead of a click, which may also happen on hover) is not a reading: it must
  // leave no audit row and read no messages. Links to this page also say prefetch={false}.
  if ((await headers()).has("next-router-prefetch")) return null;

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    select: {
      id: true,
      userA: { select: { id: true, name: true, email: true, role: true, isActive: true, providerProfile: { select: { status: true } } } },
      userB: { select: { id: true, name: true, email: true, role: true, isActive: true, providerProfile: { select: { status: true } } } },
      order: { select: { id: true, service: { select: { title: true } } } },
    },
  });
  if (!conversation) notFound();

  // When this admin last had the chat open, read BEFORE this opening is written down: what came after it is new to them.
  const lastView = await prisma.auditLog.findFirst({
    where: { actorId: admin.id, action: "CHAT_VIEWED", entity: "Conversation", entityId: id },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  await logAudit({ actorId: admin.id, action: "CHAT_VIEWED", entity: "Conversation", entityId: id });

  // The creator's custom offers sit beside the messages: a message only names an offer's package and price.
  const [latest, offers] = await Promise.all([
    prisma.message.findMany({
      where: { conversationId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: SHOWN,
      select: { id: true, body: true, flags: true, createdAt: true, sender: { select: { name: true, role: true } } },
    }),
    prisma.offer.findMany({
      where: { conversationId: id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true, providerId: true, description: true, price: true, deliveryDays: true, revisions: true, status: true, createdAt: true,
        service: { select: { title: true } },
      },
    }),
  ]);
  const messages = latest.reverse();
  const unseen = messages.filter((m) => m.sender.role !== "ADMIN" && (!lastView || m.createdAt > lastView.createdAt));
  const stopped = (u: { isActive: boolean; providerProfile: { status: string } | null }) => !u.isActive || u.providerProfile?.status === "SUSPENDED";
  const closed = stopped(conversation.userA) || stopped(conversation.userB);
  const nameOf = (userId: string) => (userId === conversation.userA.id ? conversation.userA.name : conversation.userB.name);

  return (
    <>
      <h1>Suhbat</h1>
      <p className="mt-2"><ButtonLink href="/admin/chats?all=1" variant="link" className="text-sm">Hamma suhbatlar</ButtonLink></p>

      <Card className="mt-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {[conversation.userA, conversation.userB].map((u) => (
            <div key={u.email} className="min-w-0">
              <p className="font-bold">{u.name} <span className="font-normal text-ink-soft">({ROLE_WORD[u.role] ?? u.role})</span></p>
              <p className="break-all text-sm text-ink-soft">{u.email}</p>
              <p className="mt-1"><span className={tagClasses(stopped(u) ? "pomegranate" : "turquoise")}>{!u.isActive ? "bloklangan" : stopped(u) ? "toʻxtatilgan" : "faol"}</span></p>
              {u.role === "CLIENT" && <div className="mt-3"><ClientActions id={u.id} active={u.isActive} /></div>}
            </div>
          ))}
        </div>
        <p className="mt-4 text-ink-soft">
          {conversation.order ? (
            <>Buyurtma: <ButtonLink href={`/orders/${conversation.order.id}`} variant="link" className="font-bold">{conversation.order.service.title}</ButtonLink></>
          ) : (
            "Buyurtmasiz suhbat"
          )}
        </p>
        {closed && <p className="mt-2 font-semibold text-pomegranate-deep">Suhbat yopiq: ikkalasi ham yangi xabar yubora olmaydi.</p>}
        <p className="mt-2 text-sm text-ink-soft">
          Ijodkorni toʻxtatish: <ButtonLink href="/admin/providers" variant="link">Ijodkorlar sahifasida</ButtonLink>
        </p>
      </Card>

      {offers.length > 0 && (
        <section className="mt-6" aria-labelledby="offers-title">
          <h2 id="offers-title">Maxsus takliflar</h2>
          <div className="mt-3 space-y-3">
            {offers.map((o) => (
              <Card key={o.id} padding="sm" data-testid="chat-offer">
                <p className="flex flex-wrap justify-between gap-2 font-bold">
                  <span className="min-w-0 break-words">{o.service.title}</span>
                  <span className="tabular-nums">{formatUZS(o.price)}</span>
                </p>
                <p className="mt-1 text-sm text-ink-mute">{nameOf(o.providerId)} · {formatMoment(o.createdAt)}</p>
                <p className="mt-2 whitespace-pre-wrap break-words">{o.description}</p>
                <p className="mt-2 text-sm text-ink-soft">
                  {o.deliveryDays} kunda topshiriladi · {revisionsText("uz", o.revisions)} · {REQUEST_STATUS[o.status]}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      {latest.length === SHOWN && <p className="mt-4 text-sm text-ink-mute">Faqat oxirgi {SHOWN} ta xabar koʻrsatilmoqda.</p>}
      <div className="mt-6 space-y-3">
        {messages.length === 0 ? (
          <EmptyState title="Bu suhbatda hozircha xabarlar yoʻq" />
        ) : (
          messages.map((m) => (
            <Fragment key={m.id}>
              {m.id === unseen[0]?.id && (
                // The list's red button leads here (#yangi).
                <div id="yangi" data-testid="new-from" className="flex scroll-mt-24 items-center gap-3 text-sm font-bold text-pomegranate-deep">
                  <span aria-hidden="true" className="h-0.5 flex-1 bg-pomegranate" />
                  Yangi xabarlar: {unseen.length} ta
                  <span aria-hidden="true" className="h-0.5 flex-1 bg-pomegranate" />
                </div>
              )}
              <Card tone={m.flags.length > 0 ? "saffron" : "white"} padding="sm" data-testid="chat-message" data-marked={m.flags.length > 0 ? "true" : undefined}>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{m.sender.name}</p>
                  <span className="text-sm text-ink-mute">{formatMoment(m.createdAt)}</span>
                  <FlagTags flags={m.flags} />
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words">{m.body}</p>
              </Card>
            </Fragment>
          ))
        )}
      </div>
    </>
  );
}
