import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { formatDay } from "@/lib/format";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { ResetPassword } from "@/components/admin/AdminActions";

export const metadata = { title: "Admin: foydalanuvchilar" };

const ROLE_WORD = { CLIENT: "Mijoz", PROVIDER: "Ijodkor" } as const;

export default async function AdminUsers(props: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requirePageRole("ADMIN");
  const raw = (await props.searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 100) ?? "";
  const word = q.replace(/^@/, "");

  // Clients and creators only: an admin's password is never reset from here.
  const users = await prisma.user.findMany({
    where: {
      role: { in: ["CLIENT", "PROVIDER"] },
      ...(q
        ? {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { phone: { contains: q } },
              { telegramUsername: { contains: word, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, name: true, email: true, phone: true, telegramUsername: true, role: true, isActive: true, createdAt: true, googleSub: true, passwordHash: true },
  });

  return (
    <>
      <h1>Foydalanuvchilar</h1>
      <p className="mt-2 text-ink-soft">Parolini unutgan mijoz yoki ijodkorga yangi vaqtincha parol bering.</p>
      <div className="mt-4">
        <Alert variant="warning">
          Parolni tiklashdan oldin yozayotgan odam hisob egasi ekaniga ishonch hosil qiling. Masalan, u roʻyxatdan oʻtgan Telegram yoki telefon raqamidan yozayotganini tekshiring.
        </Alert>
      </div>

      <form method="get" action="/admin/users" className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <Field label="Qidirish" name="q" defaultValue={q} placeholder="Email, ism, telefon yoki Telegram" maxLength={100} />
        </div>
        <Button type="submit" variant="secondary">
          Qidirish
        </Button>
      </form>

      <div className="mt-6 space-y-4">
        {users.length === 0 ? (
          <EmptyState title="Hech kim topilmadi" description={q ? "Boshqa soʻz bilan qidirib koʻring." : "Hozircha mijoz va ijodkorlar yoʻq."} />
        ) : (
          users.map((u) => (
            <Card key={u.id} data-testid="user-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{u.name}</p>
                  <p className="text-sm text-ink-soft">{u.email}</p>
                  <p className="mt-2 flex flex-wrap gap-2">
                    <span className={tagClasses(u.role === "PROVIDER" ? "cobalt" : "paper")}>{ROLE_WORD[u.role as "CLIENT" | "PROVIDER"]}</span>
                    {u.phone && <span className={tagClasses("paper")}>{u.phone}</span>}
                    {u.telegramUsername && <span className={tagClasses("paper")}>@{u.telegramUsername}</span>}
                    <span className={tagClasses("paper")}>Roʻyxatdan oʻtgan: {formatDay(u.createdAt)}</span>
                    {!u.passwordHash && u.googleSub && <span className={tagClasses("lilac")}>Google orqali kirgan, paroli yoʻq</span>}
                    {!u.isActive && <span className={tagClasses("pomegranate")}>Faolsizlantirilgan</span>}
                  </p>
                </div>
                {u.isActive && <ResetPassword userId={u.id} name={u.name} />}
              </div>
            </Card>
          ))
        )}
      </div>
      {users.length === 100 && <p className="mt-4 text-sm text-ink-mute">Eng soʻnggi 100 tasi koʻrsatilgan. Qolganini topish uchun qidiring.</p>}
    </>
  );
}
