import type { OrderStatus } from "@prisma/client";
import { prisma } from "./db";

// When two people may see each other's contacts (what is hidden: ./contacts).

/** An order reaches these only after its money is in. A refunded order ends up CANCELLED and counts no longer. */
const PAID_STATUSES: OrderStatus[] = ["IN_PROGRESS", "DELIVERED", "COMPLETED", "DISPUTED"];

/** True when the two have at least one paid order, whichever of them is the client. */
export async function contactsOpen(a: string, b: string): Promise<boolean> {
  const paid = await prisma.order.count({
    where: { status: { in: PAID_STATUSES }, OR: [{ clientId: a, providerId: b }, { clientId: b, providerId: a }] },
  });
  return paid > 0;
}

/** Everyone `userId` has a paid order with, for a list of chats: one query for all of them. */
export async function openPartners(userId: string): Promise<Set<string>> {
  const orders = await prisma.order.findMany({
    where: { status: { in: PAID_STATUSES }, OR: [{ clientId: userId }, { providerId: userId }] },
    select: { clientId: true, providerId: true },
  });
  return new Set(orders.map((o) => (o.clientId === userId ? o.providerId : o.clientId)));
}
