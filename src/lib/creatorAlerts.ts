// Telegram alerts for creators, sent by the site's own bot (the one that alerts the admin, ./notify).
//
// Connecting: the creator's cabinet asks /api/account/telegram for a one-time t.me link. Pressing "Start" there makes
// Telegram call /api/telegram/webhook, which saves the chat on the account.
// Sending: a route that has just CHANGED AN ORDER AND SAVED IT calls `void alertCreator(...)`. Never call it inside a
// transaction (the change may still be undone) and never await it (Telegram must not slow or fail a request).
//
// Off until TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET are both set. Messages are Uzbek only.
import { timingSafeEqual } from "node:crypto";
import { consumeToken, hashToken } from "./authTokens";
import { prisma } from "./db";
import { oneLine, sendToChat } from "./notify";
import type { NoticeKind } from "./notificationsPure";
import { siteUrl } from "./site";

export function alertConfig(): { token: string; secret: string } | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  return token && secret ? { token, secret } : null;
}

/** Compares the webhook's secret-token header in constant time. */
export function secretMatches(given: string | null, secret: string): boolean {
  const a = Buffer.from(given ?? "");
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---- sending ------------------------------------------------------------------------------------------------------

/** The order events a creator is told about, and the first line of each message. */
export const ALERT_TEXT = {
  order_new: "Yangi buyurtma",
  payment: "Toʻlov tasdiqlandi. Ishni boshlashingiz mumkin",
  revision: "Mijoz tuzatish soʻradi",
  dispute: "Buyurtma boʻyicha nizo ochildi",
  completed: "Mijoz ishni qabul qildi",
  cancelled: "Buyurtma bekor qilindi",
} as const satisfies Partial<Record<NoticeKind, string>>;

export type AlertKind = keyof typeof ALERT_TEXT;

/** What happened, the package title and the link. No names, phones, emails, prices or anything a client typed. */
export function alertMessage(kind: AlertKind, packageTitle: string, orderId: string): string {
  return [ALERT_TEXT[kind], `Paket: ${oneLine(packageTitle, 120)}`, `${siteUrl()}/orders/${orderId}`].join("\n");
}

/** Tells the order's creator, if they connected Telegram and were not the one who did it. Never rejects. */
export async function alertCreator(orderId: string, actorId: string, kind: AlertKind): Promise<void> {
  const config = alertConfig();
  if (!config) return;
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      select: { providerId: true, service: { select: { title: true } }, provider: { select: { telegramChatId: true, isActive: true } } },
    });
    if (!order || order.providerId === actorId || !order.provider.isActive) return;
    const chatId = order.provider.telegramChatId;
    if (!chatId) return;
    if ((await sendToChat(config.token, chatId, alertMessage(kind, order.service.title, orderId))) === "gone") {
      // The creator blocked the bot: the cabinet should say "not connected" again. Only if it is still that chat.
      await prisma.user.updateMany({ where: { id: order.providerId, telegramChatId: chatId }, data: { telegramChatId: null } });
    }
  } catch (e) {
    console.error(`[alerts] could not alert about order ${orderId}: ${e instanceof Error ? e.name : "unknown"}`);
  }
}

// ---- connecting ---------------------------------------------------------------------------------------------------

let knownBot: { token: string; username: string } | null = null;

/** The bot's public name, asked from Telegram once and remembered. Null when Telegram can not be reached. */
export async function botUsername(token: string): Promise<string | null> {
  if (knownBot?.token === token) return knownBot.username;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    const body = (await res.json().catch(() => null)) as { result?: { username?: unknown } } | null;
    const username = body?.result?.username;
    if (!res.ok || typeof username !== "string" || !/^\w+$/.test(username)) {
      console.error(`[alerts] Telegram did not name the bot (status ${res.status})`);
      return null;
    }
    knownBot = { token, username };
    return username;
  } catch (e) {
    // The request address holds the bot token, so only the kind of failure is logged.
    console.error(`[alerts] Telegram request failed: ${e instanceof Error ? e.name : "unknown"}`);
    return null;
  }
}

export const connectUrl = (username: string, token: string) => `https://t.me/${username}?start=${token}`;

/** Uses a connect link up and saves the chat on the creator's account. False when the link is no good. */
async function connectChat(raw: string, chatId: string): Promise<boolean> {
  const found = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(raw) }, select: { userId: true } });
  if (!found) return false;
  return prisma.$transaction(async (tx) => {
    // The account's row is held first, as signing out everywhere and a password reset do: a link they have just ended
    // can not be used a moment later.
    const held = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "User" WHERE "id" = ${found.userId} AND "role" = 'PROVIDER' AND "isActive" FOR UPDATE`;
    if (held.length !== 1) return false;
    const userId = await consumeToken(raw, "telegram", tx);
    if (!userId) return false;
    await tx.user.update({ where: { id: userId }, data: { telegramChatId: chatId } });
    await tx.auditLog.create({ data: { actorId: userId, action: "TELEGRAM_CONNECTED", entity: "User", entityId: userId } });
    return true;
  });
}

export const BOT_SAYS = {
  connected: "Tarmoq.uz: Telegram ulandi. Endi buyurtmalaringiz haqida shu yerga xabar keladi. Toʻxtatish uchun /stop yozing.",
  badLink: "Tarmoq.uz: havola eskirgan yoki ishlatilgan. Ijodkor kabinetida yangi havola oling.",
  howTo: "Tarmoq.uz: xabarlarni yoqish uchun ijodkor kabinetida «Telegramni ulash» tugmasini bosing.",
  stopped: "Tarmoq.uz: xabarlar toʻxtatildi. Qayta yoqish uchun ijodkor kabinetidan ulaning.",
} as const;

export type Reply = { chatId: string; text: string };

/**
 * One update from Telegram. Only a person writing to the bot privately counts: "/start <link token>" connects,
 * "/stop" disconnects. Everything else is left alone. Returns what to answer, or null for silence.
 */
export async function handleUpdate(update: unknown): Promise<Reply | null> {
  const message = (update as { message?: { text?: unknown; chat?: { id?: unknown; type?: unknown } } } | null)?.message;
  const id = message?.chat?.id;
  if (typeof id !== "number" || message?.chat?.type !== "private" || typeof message.text !== "string") return null;
  const chatId = String(id);
  const say = (text: string): Reply => ({ chatId, text });

  const [command, argument] = message.text.trim().split(/\s+/);
  if (command === "/stop") {
    await prisma.user.updateMany({ where: { telegramChatId: chatId }, data: { telegramChatId: null } });
    return say(BOT_SAYS.stopped);
  }
  if (command !== "/start") return null;
  if (!argument) return say(BOT_SAYS.howTo);
  return say((await connectChat(argument, chatId)) ? BOT_SAYS.connected : BOT_SAYS.badLink);
}
