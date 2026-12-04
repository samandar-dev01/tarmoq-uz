import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { isOwner } from "@/lib/owner";
import { Alert } from "@/components/ui/Alert";
import { Card, tagClasses } from "@/components/ui/Card";
import { AddAdmin } from "@/components/admin/AdminActions";

export const metadata = { title: "Admin: adminlar" };

export default async function AdminAdmins() {
  const viewer = await requirePageRole("ADMIN");
  // Other admins do not get this page: only the owner adds admin accounts (src/lib/owner.ts).
  if (!isOwner(viewer)) redirect("/forbidden");

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN" },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, isActive: true, createdAt: true },
  });

  return (
    <>
      <h1>Adminlar</h1>
      <p className="mt-2 text-ink-soft">Admin hisobini faqat siz qoʻsha olasiz.</p>
      <div className="mt-4">
        <Alert variant="warning">
          Yangi admin toʻlovlarni tasdiqlaydi, ijodkorlarning karta raqamlarini va barcha suhbatlarni koʻradi, foydalanuvchilarning parolini tiklaydi. Faqat toʻliq ishonadigan odamingizni qoʻshing.
        </Alert>
      </div>

      <Card className="mt-6">
        <h2 className="text-lg font-bold">Yangi admin qoʻshish</h2>
        <div className="mt-4">
          <AddAdmin />
        </div>
      </Card>

      <h2 className="mt-8 text-lg font-bold">Hozirgi adminlar</h2>
      <div className="mt-4 space-y-4">
        {admins.map((a) => (
          <Card key={a.id} data-testid="admin-card">
            <p className="font-bold">{a.name}</p>
            <p className="text-sm text-ink-soft">{a.email}</p>
            <p className="mt-2 flex flex-wrap gap-2">
              {a.id === viewer.id && <span className={tagClasses("cobalt")}>Siz</span>}
              <span className={tagClasses("paper")}>Qoʻshilgan: {formatDay(a.createdAt)}</span>
              {!a.isActive && <span className={tagClasses("pomegranate")}>Faolsizlantirilgan</span>}
            </p>
          </Card>
        ))}
      </div>
    </>
  );
}
