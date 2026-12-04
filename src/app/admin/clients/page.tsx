import type { OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePageRole } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Card, tagClasses } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { ClientActions } from "@/components/admin/AdminActions";

export const metadata = { title: "Admin: mijozlar" };
const SHOWN = 100;
/** Money is held for these: a blocked client can not accept the work, so the admin has to settle them. */
const HELD: OrderStatus[] = ["IN_PROGRESS", "DELIVERED", "DISPUTED"];

/** Clients, blocked ones first, then the newest. `?q=` searches the name, email, phone and Telegram name. */
export default async function AdminClients(props: { searchParams: Promise<{ q?: string }> }) {
  await requirePageRole("ADMIN");
  const q = ((await props.searchParams).q ?? "").trim().slice(0, 100);
  const has = { contains: q.replace(/^@/, ""), mode: "insensitive" } as const;
  const where: Prisma.UserWhereInput = { role: "CLIENT", ...(q ? { OR: [{ name: has }, { email: has }, { phone: has }, { telegramUsername: has }] } : {}) };

  const clients = await prisma.user.findMany({
    where,
    orderBy: [{ isActive: "asc" }, { createdAt: "desc" }],
    take: SHOWN,
    select: { id: true, name: true, email: true, phone: true, telegramUsername: true, isActive: true, createdAt: true },
  });
  const ids = clients.map((c) => c.id);
  const [orders, marked] = ids.length
    ? await Promise.all([
        prisma.order.groupBy({ by: ["clientId", "status"], where: { clientId: { in: ids } }, _count: { _all: true } }),
        prisma.message.groupBy({ by: ["senderId"], where: { senderId: { in: ids }, flags: { isEmpty: false } }, _count: { _all: true } }),
      ])
    : [[], []];

  const count = (clientId: string, statuses?: OrderStatus[]) =>
    orders.filter((o) => o.clientId === clientId && (!statuses || statuses.includes(o.status))).reduce((n, o) => n + o._count._all, 0);
  const markedBy = new Map(marked.map((m) => [m.senderId, m._count._all]));

  return (
    <>
      <h1>Mijozlar</h1>
      <form action="/admin/clients" className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <Field id="client-search" label="Qidirish" name="q" type="search" defaultValue={q} placeholder="Ism, email, telefon" />
        </div>
        <Button type="submit" variant="secondary">Topish</Button>
      </form>
      {clients.length === SHOWN && <p className="mt-4 text-sm text-ink-mute">Faqat {SHOWN} ta mijoz koʻrsatilmoqda. Qolganlarini qidiruv orqali toping.</p>}
      <div className="mt-6 space-y-4">
        {clients.length === 0 ? (
          <EmptyState title={q ? "Bunday mijoz topilmadi" : "Hozircha mijozlar yoʻq"} />
        ) : (
          clients.map((c) => {
            const held = count(c.id, HELD);
            return (
              <Card key={c.id} data-testid="client-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{c.name}</p>
                    <p className="break-all text-sm text-ink-soft">{c.email}</p>
                    <p className="text-sm text-ink-soft">{[c.phone, c.telegramUsername && `@${c.telegramUsername}`].filter(Boolean).join(" · ")}</p>
                    <p className="mt-2 flex flex-wrap gap-2">
                      <span className={tagClasses("paper")}>{count(c.id)} ta buyurtma</span>
                      <span className={tagClasses("paper")}>{count(c.id, ["COMPLETED"])} ta yakunlangan</span>
                      {markedBy.has(c.id) && <span className={tagClasses("saffron")}>{markedBy.get(c.id)} ta belgilangan xabar</span>}
                      <span className={tagClasses("paper")}>{formatDate(c.createdAt)} dan beri</span>
                    </p>
                    {held > 0 && (
                      <p className="mt-2 text-sm font-semibold">
                        Pul ushlab turilgan buyurtmalar: {held}. Bloklangan mijoz ishni qabul qila olmaydi: ijodkor nizo ochadi, siz hal qilasiz.
                      </p>
                    )}
                  </div>
                  <span className={tagClasses(c.isActive ? "turquoise" : "pomegranate")} data-testid="client-status">{c.isActive ? "faol" : "bloklangan"}</span>
                </div>
                <div className="mt-4"><ClientActions id={c.id} active={c.isActive} /></div>
              </Card>
            );
          })
        )}
      </div>
    </>
  );
}
