import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole, startSession, whileSignedIn } from "@/lib/auth";
import { limitAccountAction } from "@/lib/accountGuard";
import { switchMode } from "@/lib/accountMode";
import { logAudit } from "@/lib/audit";
import { handle, ok, readJson } from "@/lib/http";
import { invalidatePublicListing } from "@/lib/publicCache";

// Only the two ways of using the site can ever be asked for: nobody becomes an admin here.
const schema = z.object({ mode: z.enum(["CLIENT", "PROVIDER"], { errorMap: () => ({ message: "Hisob turini tanlang" }) }) });

/** The signed-in person switches their own account between client and creator. Whose account it is comes from the session. */
export const POST = handle(async (req) => {
  const user = await requireRole("CLIENT", "PROVIDER");
  limitAccountAction("edit", user.id);
  const { mode } = schema.parse(await readJson(req));

  const result = await whileSignedIn((tx, userId) => switchMode(tx, userId, mode));
  if (result.changed) {
    // A fresh cookie: it carries the role, and the sign-in page remembers which tab to open next time.
    await startSession(result.user);
    await logAudit({ actorId: user.id, action: "ACCOUNT_MODE_CHANGED", entity: "User", entityId: user.id, meta: { to: mode } });
    // The creator profile appears in or leaves the public lists.
    invalidatePublicListing();
  }
  if (mode === "CLIENT") return ok({ next: "/search" });
  const profile = await prisma.providerProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
  return ok({ next: profile ? "/dashboard/provider" : "/dashboard/provider/profile/wizard" });
});
