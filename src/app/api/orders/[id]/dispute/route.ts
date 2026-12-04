import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { assertTransition } from "@/lib/orderMachine";
import { getParticipantOrder } from "@/lib/orders";
import { logAudit } from "@/lib/audit";
import { postOrderMessage } from "@/lib/messaging";
import { alertCreator } from "@/lib/creatorAlerts";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ reason: z.string().trim().min(10, "Muammoni tushuntiring (kamida 10 ta belgi)").max(1000) });

export const POST = handle(async (req, ctx: Ctx) => {
  const params = await ctx.params;
  const user = await requireRole("CLIENT", "PROVIDER");
  const { reason } = schema.parse(await readJson(req));
  const { order, actor } = await getParticipantOrder(params.id, user.id);
  assertTransition(order.status, "DISPUTED", actor);

  await prisma.$transaction(async (tx) => {
    const moved = await tx.order.updateMany({ where: { id: order.id, status: order.status }, data: { status: "DISPUTED" } });
    if (moved.count !== 1) throw new HttpError(409, "Buyurtma oʻzgargan. Sahifani yangilang.");
    await postOrderMessage(order.id, user.id, `Nizo ochildi: ${reason}`, tx, "dispute", reason);
  });
  void alertCreator(order.id, user.id, "dispute");
  await logAudit({ actorId: user.id, action: "ORDER_DISPUTED", entity: "Order", entityId: order.id, meta: { by: actor, reason } });
  return ok({ status: "DISPUTED" });
});
