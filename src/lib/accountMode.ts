// One account, two ways of using it: as a client (looking and ordering) or as a creator (listed and delivering). The
// account works in one way at a time (`User.role`) and its owner switches in the settings. Everything on the site
// already asks the role, so one rule keeps that safe: UNFINISHED ORDERS CAN ONLY EXIST ON THE SIDE THE ACCOUNT IS ON.
// A switch is refused while there are any, and a new order is made only while both accounts are on the right side.
import type { Prisma } from "@prisma/client";
import { msg } from "../i18n/dictionary";
import { HttpError } from "./errors";

export type Mode = "CLIENT" | "PROVIDER";

const SELECT = { id: true, role: true, name: true, tokenVersion: true } as const;

/**
 * Switches the account to `to`. Call it inside a transaction that already holds the account's row
 * (`whileSignedIn`, src/lib/auth.ts), so no order can be made for the account while it is being counted.
 */
export async function switchMode(tx: Prisma.TransactionClient, userId: string, to: Mode) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: SELECT });
  if (user.role === to) return { user, changed: false };
  if (user.role === "ADMIN") throw new HttpError(403, "Buning uchun sizda ruxsat yoʻq.");
  const side = user.role === "CLIENT" ? { clientId: userId } : { providerId: userId };
  const open = await tx.order.count({ where: { ...side, status: { notIn: ["COMPLETED", "CANCELLED"] } } });
  if (open > 0) throw new HttpError(409, msg("Avval tugallanmagan buyurtmalarni yakunlang: {count} ta.", { count: open }));
  // An offer a creator sent could still be accepted, which would make an order for an account that has left that side.
  if (user.role === "PROVIDER" && (await tx.offer.count({ where: { providerId: userId, status: "PENDING" } })) > 0) {
    throw new HttpError(409, "Avval javob kutayotgan takliflaringizni qaytarib oling (Xabarlar boʻlimida).");
  }
  return { user: await tx.user.update({ where: { id: userId }, data: { role: to }, select: SELECT }), changed: true };
}

/**
 * For the transaction that makes an order: refuses unless the buyer is a client and the seller has not switched to
 * being one, and holds both accounts that way until the transaction ends (a switch waits for it).
 */
export async function holdModes(tx: Prisma.TransactionClient, { clientId, providerId }: { clientId: string; providerId: string }): Promise<void> {
  const client = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "User" WHERE "id" = ${clientId} AND "role"::text = 'CLIENT' FOR SHARE`;
  if (client.length !== 1) throw new HttpError(403, "Buyurtma berish uchun mijoz rejimiga oʻting (Sozlamalar).");
  const provider = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "User" WHERE "id" = ${providerId} AND "role"::text <> 'CLIENT' AND "isActive" FOR SHARE`;
  if (provider.length !== 1) throw new HttpError(404, "Bu paket endi mavjud emas.");
}
