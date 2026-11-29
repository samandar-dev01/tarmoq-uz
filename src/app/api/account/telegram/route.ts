import { requireRole, whileSignedIn } from "@/lib/auth";
import { limitAccountAction } from "@/lib/accountGuard";
import { logAudit } from "@/lib/audit";
import { saveToken, unusedLinks } from "@/lib/authTokens";
import { alertConfig, botUsername, connectUrl } from "@/lib/creatorAlerts";
import { HttpError, handle, ok } from "@/lib/http";

/** Makes the one-time link (15 minutes) that connects the creator's Telegram to this account. */
export const POST = handle(async () => {
  const user = await requireRole("PROVIDER");
  const config = alertConfig();
  if (!config) throw new HttpError(404, "Topilmadi.");
  limitAccountAction("edit", user.id);
  const username = await botUsername(config.token);
  if (!username) throw new HttpError(503, "Telegram bilan bogʻlanib boʻlmadi. Birozdan keyin qayta urinib koʻring.");
  // Not from a session that has been ended meanwhile: this link decides where the account's alerts go.
  const token = await whileSignedIn((tx, userId) => saveToken(tx, userId, "telegram"));
  return ok({ url: connectUrl(username, token) });
});

/** Disconnect: no more alerts, and an unused link stops working too. */
export const DELETE = handle(async () => {
  const user = await requireRole("PROVIDER");
  limitAccountAction("edit", user.id);
  await whileSignedIn(async (tx, userId) => {
    await tx.user.update({ where: { id: userId }, data: { telegramChatId: null } });
    await tx.authToken.deleteMany({ where: unusedLinks(userId, "telegram") });
  });
  await logAudit({ actorId: user.id, action: "TELEGRAM_DISCONNECTED", entity: "User", entityId: user.id });
  return ok({ connected: false });
});
