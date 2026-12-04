import { randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { msg } from "@/i18n/dictionary";
import { logAudit } from "@/lib/audit";
import { readFormLimited } from "@/lib/body";
import { HttpError, handle, ok } from "@/lib/http";
import { notifyPortfolioFull, notifyPortfolioUploaded } from "@/lib/notify";
import { checkPortfolioFile, isVideoType, PHOTO_CATEGORY, PORTFOLIO_MAX_BYTES, PORTFOLIO_MAX_MB, POSTER_MAX_BYTES, posterKeyOf, usablePoster } from "@/lib/portfolioPure";
import { invalidatePublicListing } from "@/lib/publicCache";
import { LIMITS, rateLimit, retryAfterSeconds } from "@/lib/rateLimit";
import { putFile, removeFile } from "@/lib/storage";

/**
 * The most all portfolio files together may take. Storage is shared with finished orders, receipts and photos (Supabase's
 * free plan holds 1 GB in all), and a full store would stop creators delivering paid work.
 */
const totalCapBytes = () => Number(process.env.PORTFOLIO_TOTAL_MB || 500) * 1024 * 1024;

/** A file left behind costs space, never a broken profile, so a failed removal is only logged. */
const dropQuietly = (key: string, hasPoster: boolean) =>
  Promise.all(
    [key, ...(hasPoster ? [posterKeyOf(key)] : [])].map((k) => removeFile(k, "portfolio").catch((e) => console.error("Could not remove an old portfolio file:", e))),
  );

/**
 * Puts up the creator's portfolio video (multipart: `file`, and the cover picture the browser took as `poster`), replacing
 * the one before it. Old link items are left in the database; nothing shows them.
 */
export const POST = handle(async (req) => {
  const user = await requireRole("PROVIDER");
  const profile = await prisma.providerProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, slug: true, status: true, category: { select: { slug: true } } },
  });
  if (!profile) throw new HttpError(409, "Fayl yuklash uchun avval 1-qadamda yoʻnalishni tanlang.");
  if (profile.status === "SUSPENDED") throw new HttpError(403, "Profilingiz toʻxtatilgan. Qoʻllab-quvvatlash xizmatiga murojaat qiling.");

  const limitKey = `portfolio:${user.id}`;
  if (!rateLimit(limitKey, LIMITS.portfolioUpload.limit, LIMITS.portfolioUpload.windowMs)) {
    throw new HttpError(429, "Juda koʻp urinish. Bir necha daqiqa kuting.", undefined, { "Retry-After": String(retryAfterSeconds(limitKey)) });
  }

  const tooBig = msg("Fayl juda katta (eng koʻpi {max} MB).", { max: PORTFOLIO_MAX_MB });
  // The body is counted while it is read; 64 KB is the form's own framing around the two files.
  const form = await readFormLimited(req, PORTFOLIO_MAX_BYTES + POSTER_MAX_BYTES + 64 * 1024, tooBig);
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Yuklash uchun faylni tanlang.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const checked = checkPortfolioFile(file.name, bytes, profile.category.slug === PHOTO_CATEGORY);
  if (!checked.ok) throw new HttpError(checked.status, msg(checked.message, { max: checked.max ?? 0 }));
  const { ext, contentType } = checked.file;

  // A poster that is not what our own page makes is dropped: the video is still good without one.
  const sent = form.get("poster");
  const posterBytes = isVideoType(contentType) && sent instanceof File && sent.size <= POSTER_MAX_BYTES ? Buffer.from(await sent.arrayBuffer()) : null;
  const poster = posterBytes && usablePoster(posterBytes) ? posterBytes : null;
  const size = bytes.length + (poster?.length ?? 0);

  // The creator's own present file does not count: this one takes its place.
  const others = await prisma.portfolioItem.aggregate({ where: { fileKey: { not: null }, profileId: { not: profile.id } }, _sum: { fileSize: true } });
  if ((others._sum.fileSize ?? 0) + size > totalCapBytes()) {
    void notifyPortfolioFull();
    throw new HttpError(503, "Hozir yangi video uchun joy qolmagan. Qoʻllab-quvvatlash xizmatiga yozing.");
  }

  const key = `portfolio/${profile.id}/${randomUUID()}${ext}`;
  try {
    await putFile(key, bytes, contentType, "portfolio");
    if (poster) await putFile(posterKeyOf(key), poster, "image/jpeg", "portfolio");
  } catch (e) {
    // The bucket is missing, unreachable or full. Say so plainly; the details stay in the server log.
    console.error("Could not store a portfolio file:", e);
    await dropQuietly(key, !!poster);
    throw new HttpError(503, "Faylni hozir saqlab boʻlmadi. Birozdan keyin qayta urinib koʻring.");
  }

  let saved;
  try {
    saved = await prisma.$transaction(async (tx) => {
      // Two uploads at once (two tabs) take turns, so the profile never ends up with two files.
      await tx.$queryRaw`SELECT id FROM "ProviderProfile" WHERE id = ${profile.id} FOR UPDATE`;
      const before = await tx.portfolioItem.findMany({ where: { profileId: profile.id, fileKey: { not: null } }, select: { id: true, fileKey: true, hasPoster: true } });
      await tx.portfolioItem.deleteMany({ where: { id: { in: before.map((i) => i.id) } } });
      const item = await tx.portfolioItem.create({
        data: { profileId: profile.id, title: "", fileKey: key, mimeType: contentType, fileSize: size, hasPoster: !!poster },
        select: { id: true, mimeType: true, hasPoster: true },
      });
      return { item, before };
    });
  } catch (e) {
    await dropQuietly(key, !!poster); // the file belongs to nobody now
    throw e;
  }
  await Promise.all(saved.before.map((i) => dropQuietly(i.fileKey!, i.hasPoster)));

  await logAudit({ actorId: user.id, action: "PORTFOLIO_UPLOADED", entity: "ProviderProfile", entityId: profile.id, meta: { bytes: size, type: contentType } });
  invalidatePublicListing();
  // A draft is looked at when it is sent for review. Anything else is already past that, so the admin is told.
  if (profile.status !== "DRAFT") void notifyPortfolioUploaded({ name: user.name, slug: profile.slug });
  return ok({ item: saved.item }, 201);
});
