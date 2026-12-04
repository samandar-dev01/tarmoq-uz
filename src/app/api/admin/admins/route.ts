import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, requireRole, whileSignedIn } from "@/lib/auth";
import { requireCurrentPassword } from "@/lib/accountGuard";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { logAudit } from "@/lib/audit";
import { isOwner } from "@/lib/owner";
import { makeTempPassword } from "@/lib/tempPassword";

const schema = z.object({
  name: z.string().trim().min(2, "Ism-familiyani kiriting").max(80, "Ism 80 ta belgidan oshmasin"),
  email: z.string().trim().toLowerCase().email("Email manzilini toʻgʻri kiriting"),
  currentPassword: z.string().min(1, "Joriy parolni kiriting").max(200),
});

const taken = () => new HttpError(409, "Bu email bilan hisob allaqachon mavjud. Admin uchun boshqa email kiriting.");

/**
 * The owner (src/lib/owner.ts), and nobody else, adds an admin account. It is always a NEW account: an existing client or
 * creator is never turned into an admin. The server makes a random temporary password, saves only its hash, and answers with
 * the password in clear text, ONCE, for the owner to pass on.
 *
 * The owner's own password is asked again, so a browser left signed in (or a stolen session) can not leave itself a second
 * admin behind. The audit log records who added whom, never the password.
 */
export const POST = handle(async (req) => {
  const owner = await requireRole("ADMIN");
  if (!isOwner(owner)) throw new HttpError(403, "Admin hisobini faqat sayt egasi qoʻsha oladi.");
  const input = schema.parse(await readJson(req));
  await requireCurrentPassword(owner.id, input.currentPassword);
  if (await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } })) throw taken();

  const password = makeTempPassword();
  const passwordHash = await hashPassword(password);
  let created: { id: string; email: string };
  try {
    // Not written if this session was ended while the password was being checked.
    created = await whileSignedIn((tx) =>
      tx.user.create({ data: { name: input.name, email: input.email, role: "ADMIN", passwordHash }, select: { id: true, email: true } }),
    );
  } catch (e) {
    // Someone took the address between the check above and the save.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") throw taken();
    throw e;
  }
  await logAudit({ actorId: owner.id, action: "ADMIN_CREATED", entity: "User", entityId: created.id, meta: { email: created.email } });

  const res = ok({ email: created.email, password }, 201);
  res.headers.set("Cache-Control", "no-store");
  return res;
});
