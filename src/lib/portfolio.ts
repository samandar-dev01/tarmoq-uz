import { prisma } from "./db";

/**
 * The creator's profile when its portfolio is still only links from before uploads, else null. Such a creator is warned
 * on every page until a file is uploaded. A suspended creator can not edit, so is not asked to.
 */
export const linkOnlyProfile = (userId: string) =>
  prisma.providerProfile.findFirst({
    where: { userId, status: { not: "SUSPENDED" }, portfolio: { some: {}, none: { fileKey: { not: null } } } },
    select: { status: true, category: { select: { slug: true } } },
  });
