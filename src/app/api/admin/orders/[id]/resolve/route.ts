import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { assertTransition } from "@/lib/orderMachine";
import { refundEscrow, releaseEscrow } from "@/lib/payments/escrow";
import { postOrderMessage } from "@/lib/messaging";
import { alertCreator } from "@/lib/creatorAlerts";
import { logAudit } from "@/lib/audit";

type Ctx = { params: Promise<{ id: string }> };
const schema = z.object({ resolution: z.enum(["release", "refund"]) });

/** Admin decides a dispute: pay the provider (order completes) or refund the client (order cancelled). */
export const POST = handle(async (req, ctx: Ctx) => {
  const params = await ctx.params;
  const admin = await requireRole("ADMIN");
  const { resolution } = schema.parse(await readJson(req));
  const order = await prisma.order.findUnique({ where: { id: params.id } });
  if (!order) throw new HttpError(404, "Buyurtma topilmadi.");
  const target = resolution === "release" ? "COMPLETED" : "CANCELLED";
  assertTransition(order.status, target, "admin");
  if (resolution === "release" && (await prisma.orderRequest.count({ where: { orderId: order.id, type: "CANCEL", status: "ACCEPTED" } })) > 0) {
    throw new HttpError(409, "Ikkala tomon bekor qilishga rozi boʻlgan: pulni faqat mijozga qaytarish mumkin.");
  }

  const money = await prisma.$transaction(async (tx) => {
    const moved = await tx.order.updateMany({
      where: { id: order.id, status: "DISPUTED" },
      data: { status: target, ...(target === "COMPLETED" ? { completedAt: new Date() } : {}) },
    });
    if (moved.count !== 1) throw new HttpError(409, "Buyurtma oʻzgargan. Sahifani yangilang.");
    const result = resolution === "release" ? await releaseEscrow(tx, order.id) : await refundEscrow(tx, order.id);
    if (resolution === "release") await tx.providerProfile.updateMany({ where: { userId: order.providerId }, data: { completedCount: { increment: 1 } } });
    await postOrderMessage(
      order.id, admin.id,
      resolution === "release" ? "Administrator nizoni hal qildi: toʻlov ijodkorga oʻtkazildi." : "Administrator nizoni hal qildi: toʻlov mijozga qaytarildi.",
      tx,
    );
    return result;
  });
  if (resolution === "refund") void alertCreator(order.id, admin.id, "cancelled");
  await logAudit({ actorId: admin.id, action: "DISPUTE_RESOLVED", entity: "Order", entityId: order.id, meta: { resolution, ...money } });
  return ok({ status: target });
});
