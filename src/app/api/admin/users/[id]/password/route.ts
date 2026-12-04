import { prisma } from "@/lib/db";
import { hashPassword, requireRole } from "@/lib/auth";
import { HttpError, handle, ok } from "@/lib/http";
import { logAudit } from "@/lib/audit";
import { unusedLinks } from "@/lib/authTokens";
import { rateLimit } from "@/lib/rateLimit";
import { makeTempPassword } from "@/lib/tempPassword";

type Ctx = { params: Promise<{ id: string }> };

/**
 * An admin gives a client or a creator who forgot their password a new one. The server makes a random temporary password,
 * saves only its hash, ends every session of that person (the token version is raised), and answers with the password in
 * clear text, ONCE: it is not stored anywhere readable, so the admin has to pass it on now. The audit log records who reset
 * whose password and when, never the password.
 *
 * An admin account can not be reset from here (an admin could otherwise take over another admin), and neither can a
 * deactivated one. Two-step sign-in, if the person has it on, still asks for its code: this only replaces the password.
 */
export const POST = handle(async (_req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const admin = await requireRole("ADMIN");
  if (!rateLimit(`admin-reset:${admin.id}`, 20, 60 * 60 * 1000)) throw new HttpError(429, "Urinishlar juda koʻp. Birozdan keyin qayta urinib koʻring.");

  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, role: true, isActive: true } });
  if (!target) throw new HttpError(404, "Foydalanuvchi topilmadi.");
  if (target.role === "ADMIN") throw new HttpError(403, "Admin hisobining parolini bu yerdan oʻzgartirib boʻlmaydi.");
  if (!target.isActive) throw new HttpError(409, "Bu hisob faolsizlantirilgan.");

  const password = makeTempPassword();
  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: target.id }, data: { passwordHash, tokenVersion: { increment: 1 } } });
    // A reset or Telegram link asked for earlier must not undo or outlive this: every older session is gone too.
    await tx.authToken.deleteMany({ where: unusedLinks(target.id, "reset", "telegram") });
  });
  await logAudit({ actorId: admin.id, action: "PASSWORD_RESET_BY_ADMIN", entity: "User", entityId: target.id });

  const res = ok({ email: target.email, password });
  res.headers.set("Cache-Control", "no-store");
  return res;
});
