import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { logAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ action: z.enum(["suspend", "reinstate"]) });

/**
 * Blocks a client's account, or opens it again. A blocked account can not sign in (password or Google), and the sessions
 * it already has stop at their next request. Its orders and any held money are left as they are: the admin settles those.
 * Creators are suspended on their profile instead (../../providers).
 */
export const PATCH = handle(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const admin = await requireRole("ADMIN");
  const { action } = schema.parse(await readJson(req));
  const suspend = action === "suspend";

  if (!(await prisma.user.findFirst({ where: { id, role: "CLIENT" }, select: { id: true } }))) throw new HttpError(404, "Mijoz topilmadi.");
  // The raised session number keeps an old cookie ended even after the account is opened again.
  const moved = await prisma.user.updateMany({
    where: { id, role: "CLIENT", isActive: suspend },
    data: { isActive: !suspend, ...(suspend ? { tokenVersion: { increment: 1 } } : {}) },
  });
  if (moved.count !== 1) throw new HttpError(409, "Mijoz holati bu amalga ruxsat bermaydi.");

  await logAudit({ actorId: admin.id, action: suspend ? "CLIENT_SUSPENDED" : "CLIENT_REINSTATED", entity: "User", entityId: id });
  return ok({ isActive: !suspend });
});
