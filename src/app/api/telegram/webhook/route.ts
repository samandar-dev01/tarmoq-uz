import { alertConfig, handleUpdate, secretMatches } from "@/lib/creatorAlerts";
import { HttpError, handle, ok, readJson } from "@/lib/http";

/**
 * Telegram passes on what people write to the bot. There is no session: the proof that Telegram is calling is the secret
 * given to it when the webhook was set up (README "Telegram alerts for creators"), which it sends back in a header.
 * The answer to the person travels in this response, so no second call to Telegram is made.
 * A failure answers non-2xx and Telegram sends the update again.
 */
export const POST = handle(async (req) => {
  const config = alertConfig();
  if (!config) throw new HttpError(404, "Topilmadi.");
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"), config.secret)) {
    throw new HttpError(401, "Buning uchun sizda ruxsat yoʻq.");
  }
  const reply = await handleUpdate(await readJson(req, 64 * 1024));
  return ok(reply ? { method: "sendMessage", chat_id: reply.chatId, text: reply.text } : {});
});
