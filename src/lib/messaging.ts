import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { HttpError } from "./errors";
import { detectChatFlags, hasAlertFlag } from "./chatFlags";
import { stoppedAmong } from "./chatClosed";
import { shownMessage } from "./contacts";
import { notifyOrder } from "./notifications";
import { notifyChatFlagged } from "./notify";
import type { NoticeKind } from "./notificationsPure";

/**
 * An order event: a line in the order's conversation, and a notification of its kind for the others on the order.
 * `typed` is the part of the line a person wrote themselves (a reason, a note). Only that part is checked for contact and
 * payment signs: the site's own sentences are never marked.
 */
export async function postOrderMessage(orderId: string, senderId: string, body: string, db: Prisma.TransactionClient = prisma, kind: NoticeKind = "update", typed?: string | null) {
  const conversation = await db.conversation.findUnique({ where: { orderId }, select: { id: true } });
  if (!conversation) return;
  const flags = typed ? detectChatFlags(typed) : [];
  await db.message.create({ data: { conversationId: conversation.id, senderId, body: body.slice(0, 2000), flags } });
  await notifyOrder(orderId, senderId, kind, db);
  // Sent at once, also from inside a caller's transaction: if that failed after all, the words were still typed.
  void alertOnFlag(conversation.id, flags);
}

/**
 * Tells the owner on Telegram about a marked message, every time: each one with a contact or payment sign sends its own
 * alert (a link alone does not count). Never throws and is never awaited by the sender's request.
 */
export async function alertOnFlag(conversationId: string, flags: string[]) {
  try {
    if (hasAlertFlag(flags)) await notifyChatFlagged({ conversationId, flags });
  } catch (err) {
    console.error(`[chat] flag alert failed: ${err instanceof Error ? err.name : "unknown"}`);
  }
}

export async function getParticipantConversation(conversationId: string, userId: string) {
  // Ownership is part of the query itself: a conversation the user is not in is never loaded.
  const c = await prisma.conversation.findFirst({
    where: { id: conversationId, OR: [{ userAId: userId }, { userBId: userId }] },
    include: { userA: { select: { id: true, name: true } }, userB: { select: { id: true, name: true } } },
  });
  if (!c) throw new HttpError(404, "Suhbat topilmadi.");
  const other = c.userAId === userId ? c.userB : c.userA;
  return { conversation: c, other };
}

/**
 * Only says whether this person is in the conversation (one cheap query, no names loaded). For the chat poll, which runs
 * every few seconds and does not need `getParticipantConversation`'s two user lookups. Same rule, same 404.
 */
export async function assertParticipant(conversationId: string, userId: string) {
  const c = await prisma.conversation.findFirst({
    where: { id: conversationId, OR: [{ userAId: userId }, { userBId: userId }] },
    select: { userAId: true, userA: { select: { id: true, lastSeenAt: true } }, userB: { select: { id: true, lastSeenAt: true } } },
  });
  if (!c) throw new HttpError(404, "Suhbat topilmadi.");
  // The other side, for the chat's online and typing line: it comes with the same query.
  return { other: c.userAId === userId ? c.userB : c.userA };
}

/** The newest of my messages the other person has opened, or null. */
export async function lastSeenByOther(conversationId: string, userId: string): Promise<string | null> {
  const m = await prisma.message.findFirst({
    where: { conversationId, senderId: userId, readAt: { not: null } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  return m?.id ?? null;
}

/** True when at least one of these messages came from the other person and has not been read yet. */
export function hasUnreadFromOthers(messages: { senderId: string; readAt: Date | null }[], userId: string): boolean {
  return messages.some((m) => m.senderId !== userId && m.readAt === null);
}

export async function listConversations(userId: string) {
  const where = { OR: [{ userAId: userId }, { userBId: userId }] };
  const [conversations, unread] = await Promise.all([
    prisma.conversation.findMany({
      where,
      include: {
        userA: { select: { id: true, name: true } },
        userB: { select: { id: true, name: true } },
        order: { select: { id: true, service: { select: { title: true } } } },
        // Named columns only: `flags` is for the admin and must not reach the people in the chat.
        messages: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, senderId: true, body: true, createdAt: true, readAt: true } },
      },
    }),
    prisma.message.groupBy({
      by: ["conversationId"],
      where: { conversation: where, senderId: { not: userId }, readAt: null },
      _count: { _all: true },
    }),
  ]);
  const unreadMap = new Map(unread.map((u) => [u.conversationId, u._count._all]));
  const stopped = await stoppedAmong([userId, ...conversations.map((c) => (c.userAId === userId ? c.userBId : c.userAId))]);
  return conversations
    .map((c) => ({
      id: c.id,
      other: c.userAId === userId ? c.userB : c.userA,
      orderId: c.order?.id ?? null,
      orderTitle: c.order?.service.title ?? null,
      last: c.messages[0] ? shownMessage(c.messages[0], userId) : null,
      unread: unreadMap.get(c.id) ?? 0,
      closed: stopped.has(userId) || stopped.has(c.userAId === userId ? c.userBId : c.userAId),
      sortKey: (c.messages[0]?.createdAt ?? c.createdAt).getTime(),
    }))
    .sort((a, b) => b.sortKey - a.sortKey);
}

export async function markRead(conversationId: string, userId: string) {
  await prisma.message.updateMany({
    where: { conversationId, senderId: { not: userId }, readAt: null },
    data: { readAt: new Date() },
  });
}
