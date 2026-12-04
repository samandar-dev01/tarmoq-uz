import { z } from "zod";
import type { ProfileStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { HttpError, handle, ok, readJson } from "@/lib/http";
import { logAudit } from "@/lib/audit";
import { invalidatePublicListing } from "@/lib/publicCache";
import { personLinks } from "@/lib/contacts";

type Ctx = { params: Promise<{ id: string }> };
// acceptLinks: the admin was shown that the portfolio holds a link to the creator, and approves all the same.
const schema = z.object({ action: z.enum(["approve", "reject", "suspend", "reinstate"]), acceptLinks: z.boolean().optional() });

const RULES: Record<string, { from: ProfileStatus[]; to: ProfileStatus }> = {
  approve: { from: ["PENDING_REVIEW"], to: "APPROVED" },
  reject: { from: ["PENDING_REVIEW"], to: "DRAFT" }, // sent back to the provider for edits
  suspend: { from: ["APPROVED", "PENDING_REVIEW"], to: "SUSPENDED" },
  reinstate: { from: ["SUSPENDED"], to: "APPROVED" },
};

export const PATCH = handle(async (req, ctx: Ctx) => {
  const params = await ctx.params;
  const admin = await requireRole("ADMIN");
  const { action, acceptLinks } = schema.parse(await readJson(req));
  const rule = RULES[action]!;

  const profile = await prisma.providerProfile.findUnique({ where: { id: params.id }, select: { id: true } });
  if (!profile) throw new HttpError(404, "Ijodkor profili topilmadi.");
  if (action === "approve" || action === "reinstate") {
    if ((await prisma.service.count({ where: { profileId: params.id, isActive: true } })) === 0) {
      throw new HttpError(422, "Bu profilda faol paket yoʻq, shuning uchun uni faollashtirib boʻlmaydi.");
    }
  }
  // The creator may have added such a link after the admin's page was loaded, so the warning is asked for here too.
  if (action === "approve" && !acceptLinks) {
    const works = await prisma.portfolioItem.findMany({ where: { profileId: params.id }, select: { videoUrl: true, imageUrl: true } });
    if (personLinks(works).length) throw new HttpError(422, "Portfolioda aloqa havolasi bor. Sahifani yangilang va ogohlantirishni oʻqib tasdiqlang.");
  }
  const moved = await prisma.providerProfile.updateMany({
    where: { id: params.id, status: { in: rule.from } },
    data: { status: rule.to, ...(action === "reject" ? { wizardStep: 5 } : {}) },
  });
  if (moved.count !== 1) throw new HttpError(409, "Profil holati bu amalga ruxsat bermaydi.");
  // Approving, suspending or reinstating changes who the public lists show.
  invalidatePublicListing();

  await logAudit({ actorId: admin.id, action: `PROVIDER_${action.toUpperCase()}`, entity: "ProviderProfile", entityId: params.id });
  return ok({ status: rule.to });
});
