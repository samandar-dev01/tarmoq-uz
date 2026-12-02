import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { profileSchema } from "@/lib/accountSchemas";
import { limitAccountAction } from "@/lib/accountGuard";
import { logAudit } from "@/lib/audit";
import { HttpError, handle, ok, readJson } from "@/lib/http";

/**
 * The person changes their own name, phone and Telegram username. Whose account it is comes from the session, never from
 * the request, and nothing but these fields is read from it: no role, no active flag, no email (that has its own route).
 * The account always keeps a phone or a Telegram username (the sign-up rule): saving with neither is refused.
 * The creator's public address (the slug) is made once and does NOT follow the name.
 */
export const PATCH = handle(async (req) => {
  const user = await requireUser();
  limitAccountAction("edit", user.id);
  const input = profileSchema.parse(await readJson(req));

  const data: { name: string; phone?: string | null; telegramUsername?: string | null } = { name: input.name };
  if (input.phone !== undefined) data.phone = input.phone === "" ? null : input.phone;
  if (input.telegramUsername !== undefined) data.telegramUsername = input.telegramUsername === "" ? null : input.telegramUsername;
  // What the account would hold after this save: a field the request leaves out stays as it is.
  const phoneAfter = data.phone === undefined ? user.phone : data.phone;
  const telegramAfter = data.telegramUsername === undefined ? user.telegramUsername : data.telegramUsername;
  if (!phoneAfter && !telegramAfter) {
    throw new HttpError(400, "Telefon raqamini yoki Telegram foydalanuvchi nomini kiriting", { field: "telegramUsername" });
  }
  const saved = await prisma.user.update({ where: { id: user.id }, data, select: { name: true, phone: true, telegramUsername: true } });

  const changed = [saved.name !== user.name && "name", saved.phone !== user.phone && "phone", saved.telegramUsername !== user.telegramUsername && "telegramUsername"].filter((f): f is string => !!f);
  if (changed.length) await logAudit({ actorId: user.id, action: "ACCOUNT_UPDATED", entity: "User", entityId: user.id, meta: { fields: changed } });
  return ok({ user: { name: saved.name, phone: saved.phone, telegramUsername: saved.telegramUsername } });
});
