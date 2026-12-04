import { prisma } from "./db";

/** One chat holding messages this admin has not seen: how many, and whether the chat is on the marked list. */
export type UnseenChat = { id: string; count: number; marked: boolean };

/**
 * What an admin has not seen: for each chat, the messages that arrived after this admin last opened it. The "last opened"
 * is the chat's CHAT_VIEWED line in the audit log, so there is no table of its own to keep in step. A chat never opened is
 * unseen from its first message. Messages an admin sent (payment lines in an order's chat) do not count. Each admin has
 * their own count.
 */
export async function unseenChats(adminId: string): Promise<UnseenChat[]> {
  return prisma.$queryRaw<UnseenChat[]>`
    WITH seen AS (
      SELECT "entityId" AS id, MAX("createdAt") AS last_at FROM "AuditLog"
      WHERE "action" = 'CHAT_VIEWED' AND "entity" = 'Conversation' AND "actorId" = ${adminId}
      GROUP BY "entityId"
    ), unseen AS (
      SELECT m."conversationId" AS id, COUNT(*)::int AS count
      FROM "Message" m
      JOIN "User" u ON u."id" = m."senderId" AND u."role" <> 'ADMIN'
      LEFT JOIN seen s ON s.id = m."conversationId"
      WHERE s.last_at IS NULL OR m."createdAt" > s.last_at
      GROUP BY m."conversationId"
    )
    SELECT unseen.id, unseen.count,
      EXISTS (SELECT 1 FROM "Message" f WHERE f."conversationId" = unseen.id AND cardinality(f."flags") > 0) AS marked
    FROM unseen`;
}

export const totalUnseen = (chats: UnseenChat[]) => chats.reduce((sum, c) => sum + c.count, 0);
