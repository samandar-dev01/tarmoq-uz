import { Readable } from "stream";
import { NextResponse } from "next/server";
import { canBrowseCreators, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { HttpError, handle } from "@/lib/http";
import { isVideoType, posterKeyOf } from "@/lib/portfolioPure";
import { contentDisposition, isS3, readFile, signedFileUrl } from "@/lib/storage";
import { localFileResponse } from "@/lib/storage/serveLocal";

type Ctx = { params: Promise<{ itemId: string }> };

const NOT_FOUND = () => new HttpError(404, "Fayl topilmadi.", undefined, { "Cache-Control": "no-store" });

/**
 * A creator's portfolio video or photo (`?poster=1`: a video's cover picture). Who may see it is who may see the profile
 * page: everyone for an approved creator (other creators excepted), otherwise only the creator and an admin.
 * A video on S3 is a redirect to a signed link, so the storage host sends the bytes; pictures are small and are sent from here.
 */
export const GET = handle(async (req, ctx: Ctx) => {
  const { itemId } = await ctx.params;
  const item = await prisma.portfolioItem.findUnique({
    where: { id: itemId },
    select: { fileKey: true, mimeType: true, hasPoster: true, profile: { select: { userId: true, status: true, user: { select: { isActive: true } } } } },
  });
  if (!item?.fileKey || !item.mimeType) throw NOT_FOUND();

  const published = item.profile.status === "APPROVED" && item.profile.user.isActive;
  const viewer = await getCurrentUser();
  const preview = viewer?.id === item.profile.userId || viewer?.role === "ADMIN";
  if (!preview && !(published && canBrowseCreators(viewer))) throw NOT_FOUND();

  const poster = new URL(req.url).searchParams.get("poster") === "1";
  if (poster && !item.hasPoster) throw NOT_FOUND();

  if (!poster && isVideoType(item.mimeType)) {
    const name = item.mimeType === "video/webm" ? "portfolio.webm" : "portfolio.mp4";
    if (isS3()) {
      // An hour: long enough to pause and come back. The redirect itself is never cached.
      const url = await signedFileUrl(item.fileKey, name, item.mimeType, false, "portfolio", 3600);
      return NextResponse.redirect(url, { headers: { "Cache-Control": "private, no-store" } });
    }
    return localFileResponse(req, item.fileKey, {
      "Content-Type": item.mimeType,
      "Content-Disposition": contentDisposition(name, false),
      "Cache-Control": "private, no-store",
    });
  }

  const file = await readFile(poster ? posterKeyOf(item.fileKey) : item.fileKey, "portfolio");
  if (!file) throw NOT_FOUND();
  const headers: Record<string, string> = {
    "Content-Type": poster ? "image/jpeg" : item.mimeType,
    // A new upload is a new item, so a new address. A day, not for ever: a suspended creator's pictures should go away.
    "Cache-Control": published ? "public, max-age=86400" : "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };
  if (file.size !== null) headers["Content-Length"] = String(file.size);
  return new Response(Readable.toWeb(file.stream) as unknown as ReadableStream, { headers });
});
