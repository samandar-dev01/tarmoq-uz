/**
 * Telegram (the Bot API is free): the admin's notifications, and the sender that creator alerts (./creatorAlerts) use too.
 *
 * Entirely optional: with no TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID set, every call here is a no-op, so
 * local development, tests and deployments without Telegram behave exactly as before.
 * Nothing in this file throws. A notification problem must never break the user's request.
 */

import { formatUZS } from "./format";

const TIMEOUT_MS = 4000;

/**
 * User-controlled text ends up in a plain-text message, so make it one line with no control characters
 * and a bounded length. That way a name cannot fake extra lines or links in the message.
 */
export function oneLine(value: string | null | undefined, max = 80): string {
  const cleaned = (value ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ") // control characters; \s below also collapses U+2028/2029
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}

/** APP_URL if set, else the public URL Render provides to every web service, else nothing. */
const baseUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");

/** Name and city only. No email, phone or prices ever go into a Telegram message. */
export function profileSubmittedMessage(p: { name: string; city?: string | null }): string {
  const who = oneLine(p.name) || "(no name)";
  const city = oneLine(p.city, 40);
  const base = baseUrl();
  return [
    `New creator profile to review: ${who}${city ? `, ${city}` : ""}`,
    base ? `Review: ${base}/admin/providers` : "Review at /admin/providers",
  ].join("\n");
}

/** Sends a plain-text message to the admin's chat. Resolves true if Telegram accepted it, never rejects. */
export async function sendTelegram(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return false;
  return (await sendToChat(token, chatId, text)) === "sent";
}

/** "gone": this chat can not be written to any more (the bot was blocked, the Telegram account was deleted). */
export type Sent = "sent" | "gone" | "failed";

/** Sends one plain-text message to one chat. Never rejects. */
export async function sendToChat(token: string, chatId: string, text: string): Promise<Sent> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // No parse_mode: the text is sent as-is, so nothing in it can be read as markup.
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).replaceAll(token, "***").slice(0, 200);
      console.error(`[notify] Telegram answered ${res.status}: ${detail}`);
      return res.status === 403 ? "gone" : "failed";
    }
    return "sent";
  } catch (err) {
    // Log the kind of failure only. The request URL contains the bot token, so never log it.
    const code = (err as { cause?: { code?: string } } | null)?.cause?.code;
    console.error(`[notify] Telegram request failed: ${err instanceof Error ? err.name : "unknown"}${code ? ` (${code})` : ""}`);
    return "failed";
  }
}

export const notifyProfileSubmitted = (p: { name: string; city?: string | null }) =>
  sendTelegram(profileSubmittedMessage(p));

/** A creator who is already listed, or waiting for review, put up a new file: nobody has looked at it yet. */
export function portfolioUploadedMessage(p: { name: string; slug: string }): string {
  const base = baseUrl();
  const path = `/providers/${p.slug}`;
  return [
    `A creator uploaded a new portfolio file: ${oneLine(p.name) || "(no name)"}`,
    "Check that it shows no phone number or Telegram name.",
    base ? `Watch: ${base}${path}` : `Watch at ${path}`,
  ].join("\n");
}

export const notifyPortfolioUploaded = (p: { name: string; slug: string }) => sendTelegram(portfolioUploadedMessage(p));

/** The space set aside for portfolio files is used up, so a creator's upload was refused. */
export const notifyPortfolioFull = () =>
  sendTelegram("Portfolio storage is full: a creator's upload was refused. Free some space or raise PORTFOLIO_TOTAL_MB.");

/** Amount and order code only. No names, emails or phone numbers ever go into a Telegram message. */
export function paymentClaimedMessage(p: { amount: number; reference: string }): string {
  const base = baseUrl();
  return [
    `A client says they sent ${formatUZS(p.amount)} (order code ${oneLine(p.reference, 12)}).`,
    "Check your bank app, then confirm or reject it.",
    base ? `Open: ${base}/admin/payments` : "Open /admin/payments",
  ].join("\n");
}

export const notifyPaymentClaimed = (p: { amount: number; reference: string }) =>
  sendTelegram(paymentClaimedMessage(p));

/** Whop took money that did not start an order: the admin gives it back. The order code only. */
export function paymentNeedsRefundMessage(p: { reference: string }): string {
  const base = baseUrl();
  return [
    `An online payment arrived but did not start its order (order code ${oneLine(p.reference, 12)}).`,
    "Check it in the Whop dashboard and refund it.",
    base ? `Open: ${base}/admin/payments` : "Open /admin/payments",
  ].join("\n");
}

export const notifyPaymentNeedsRefund = (p: { reference: string }) => sendTelegram(paymentNeedsRefundMessage(p));

/** Both sides agreed to cancel a paid order: the admin sends the money back. The order code only. */
export function cancelAgreedMessage(p: { reference: string }): string {
  const base = baseUrl();
  return [
    `Both sides agreed to cancel a paid order (order code ${oneLine(p.reference, 12)}).`,
    "Refund the client, then resolve it as a refund.",
    base ? `Open: ${base}/admin/orders` : "Open /admin/orders",
  ].join("\n");
}

export const notifyCancelAgreed = (p: { reference: string }) => sendTelegram(cancelAgreedMessage(p));

/**
 * A chat was marked for the first time. Only the KINDS of thing found go in ("phone, card"), never the words, a name or
 * a number from the chat: Telegram keeps what it is sent. The owner reads the chat itself behind the sign-in at /admin/chats.
 */
export function chatFlaggedMessage(p: { conversationId: string; flags: string[] }): string {
  const base = baseUrl();
  const path = `/admin/chats/${p.conversationId}`;
  return [
    `A chat was marked: ${p.flags.map((f) => oneLine(f, 20)).join(", ")}.`,
    "Someone may be moving a payment off the site.",
    base ? `Read it: ${base}${path}` : `Read it at ${path}`,
  ].join("\n");
}

export const notifyChatFlagged = (p: { conversationId: string; flags: string[] }) => sendTelegram(chatFlaggedMessage(p));
