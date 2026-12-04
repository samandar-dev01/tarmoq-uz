import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { HttpError, handle } from "@/lib/http";
import { contentDisposition, isS3, signedFileUrl } from "@/lib/storage";
import { localFileResponse } from "@/lib/storage/serveLocal";

type Ctx = { params: Promise<{ id: string; deliveryId: string }> };

/** Streams a delivered video to the order's client, provider or an admin. Supports Range requests for seeking. */
export const GET = handle(async (req, ctx: Ctx) => {
  const params = await ctx.params;
  const user = await requireUser();
  // The file is only found through an order the user is on (admins see every order's files).
  const delivery = await prisma.delivery.findFirst({
    where: {
      id: params.deliveryId,
      orderId: params.id,
      ...(user.role === "ADMIN" ? {} : { order: { OR: [{ clientId: user.id }, { providerId: user.id }] } }),
    },
  });
  if (!delivery) throw new HttpError(404, "Fayl topilmadi.");

  const download = new URL(req.url).searchParams.get("download") === "1";
  if (isS3()) {
    return NextResponse.redirect(await signedFileUrl(delivery.fileKey, delivery.fileName, delivery.mimeType, download));
  }

  return localFileResponse(req, delivery.fileKey, {
    "Content-Type": delivery.mimeType,
    "Content-Disposition": contentDisposition(delivery.fileName, download),
    "Cache-Control": "private, no-store",
  });
});
