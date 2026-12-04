import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

// When a chat is no longer active. It is worked out from the two accounts each time, so reinstating one opens its chats
// again with nothing to undo.

/** Who can no longer chat: a blocked account, or a creator whose profile is suspended. */
const STOPPED: Prisma.UserWhereInput = { OR: [{ isActive: false }, { providerProfile: { is: { status: "SUSPENDED" } } }] };

/** What both people are told when they try to write in such a chat. */
export const CHAT_CLOSED = "Bu suhbat endi faol emas. Yangi xabar yuborib boʻlmaydi.";

/** Which of these people are stopped: one query, for one chat or a whole list. */
export async function stoppedAmong(userIds: string[]): Promise<Set<string>> {
  const stopped = await prisma.user.findMany({ where: { id: { in: userIds }, ...STOPPED }, select: { id: true } });
  return new Set(stopped.map((u) => u.id));
}

/** True when either of the two is stopped. */
export const chatClosed = async (a: string, b: string): Promise<boolean> => (await stoppedAmong([a, b])).size > 0;
