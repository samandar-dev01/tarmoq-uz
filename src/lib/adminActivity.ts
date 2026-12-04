import type { ProfileStatus } from "@prisma/client";
import { prisma } from "./db";
import { formatUZS } from "./format";

/**
 * What each admin has done, for the owner (/admin/activity). Everything is read from the audit log, which every admin
 * button already writes to with who and when, so there is nothing extra to record. Work done outside the site (SQL) is
 * not in it.
 */

/** Every action the site records for an admin, in words. The key is AuditLog.action. */
export const ADMIN_ACTIONS = {
  PROVIDER_APPROVE: "Ijodkorni tasdiqladi",
  PROVIDER_REJECT: "Profilni tuzatishga qaytardi",
  PROVIDER_SUSPEND: "Ijodkorni toʻxtatdi",
  PROVIDER_REINSTATE: "Ijodkorni qayta faollashtirdi",
  PAYMENT_CONFIRMED: "Toʻlovni tasdiqladi",
  PAYMENT_REJECTED: "Toʻlovni rad etdi",
  PAYMENT_REFUND_RECORDED: "Pul qaytarilganini belgiladi",
  PAYOUT_PAID: "Ijodkorga pul oʻtkazdi",
  DISPUTE_RESOLVED: "Nizoni hal qildi",
  REVIEW_HIDDEN: "Sharhni yashirdi",
  REVIEW_RESTORED: "Sharhni tikladi",
  CLIENT_SUSPENDED: "Mijozni blokladi",
  CLIENT_REINSTATED: "Mijozni qayta ochdi",
  PASSWORD_RESET_BY_ADMIN: "Parolni tikladi",
  CHAT_VIEWED: "Suhbatni ochib koʻrdi",
  ADMIN_CREATED: "Admin qoʻshdi",
} as const;
export type AdminAction = keyof typeof ADMIN_ACTIONS;

const ALL_ACTIONS = Object.keys(ADMIN_ACTIONS) as AdminAction[];
/** The decisions about creators: "who verified whom". */
export const CREATOR_ACTIONS: AdminAction[] = ["PROVIDER_APPROVE", "PROVIDER_REJECT", "PROVIDER_SUSPEND", "PROVIDER_REINSTATE"];

export const HISTORY_PER_PAGE = 50;
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

const metaOf = (meta: unknown): Record<string, unknown> => (meta && typeof meta === "object" && !Array.isArray(meta) ? (meta as Record<string, unknown>) : {});

export type AdminSummary = {
  id: string;
  name: string;
  email: string;
  /** False for someone who acted as an admin once and is not one now. */
  isAdmin: boolean;
  isActive: boolean;
  lastSeenAt: Date | null;
  counts: Partial<Record<AdminAction, number>>;
  /** All actions in the last 30 days. */
  recent: number;
  /** So'm in the transfers this admin confirmed, and in the creator payouts this admin marked paid. */
  confirmedSum: number;
  payoutSum: number;
};

/** One entry per admin (also those with nothing done yet), oldest account first. */
export async function getAdminSummaries(now = new Date()): Promise<AdminSummary[]> {
  const [counted, recent, confirmed, payouts] = await Promise.all([
    prisma.auditLog.groupBy({ by: ["actorId", "action"], where: { action: { in: ALL_ACTIONS } }, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["actorId"], where: { action: { in: ALL_ACTIONS }, createdAt: { gte: new Date(now.getTime() - RECENT_MS) } }, _count: { _all: true } }),
    prisma.auditLog.findMany({ where: { action: "PAYMENT_CONFIRMED" }, select: { actorId: true, meta: true } }),
    prisma.payout.groupBy({ by: ["paidById"], where: { status: "PAID" }, _sum: { amount: true } }),
  ]);

  const actorIds = [...new Set(counted.flatMap((c) => (c.actorId ? [c.actorId] : [])))];
  const people = await prisma.user.findMany({
    where: { OR: [{ role: "ADMIN" }, { id: { in: actorIds } }] },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, role: true, isActive: true, lastSeenAt: true },
  });

  return people.map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    isAdmin: p.role === "ADMIN",
    isActive: p.isActive,
    lastSeenAt: p.lastSeenAt,
    counts: Object.fromEntries(counted.filter((c) => c.actorId === p.id).map((c) => [c.action, c._count._all])),
    recent: recent.find((r) => r.actorId === p.id)?._count._all ?? 0,
    confirmedSum: confirmed.filter((c) => c.actorId === p.id).reduce((sum, c) => sum + (Number(metaOf(c.meta).amount) || 0), 0),
    payoutSum: payouts.find((x) => x.paidById === p.id)?._sum.amount ?? 0,
  }));
}

export type HistoryRow = {
  id: string;
  at: Date;
  adminName: string;
  label: string;
  /** Whom or what it was done to. */
  target: string;
  href: string | null;
  note: string | null;
  /** For a decision about a creator: where their profile stands NOW. */
  status: ProfileStatus | null;
};

type Target = { target: string; href?: string; status?: ProfileStatus };

const person = { select: { name: true } } as const;

/** Looks up whom the rows are about, one query per kind of record and none for a kind that is not there. */
async function targetsOf(rows: { entity: string; entityId: string }[]): Promise<Map<string, Target>> {
  const found = new Map<string, Target>();
  const load = async <T extends { id: string }>(entity: string, query: (ids: string[]) => Promise<T[]>, describe: (row: T) => Target) => {
    const ids = [...new Set(rows.filter((r) => r.entity === entity).map((r) => r.entityId))];
    if (!ids.length) return;
    for (const row of await query(ids)) found.set(`${entity}:${row.id}`, describe(row));
  };

  await Promise.all([
    load(
      "ProviderProfile",
      (ids) => prisma.providerProfile.findMany({ where: { id: { in: ids } }, select: { id: true, slug: true, status: true, user: person } }),
      (p) => ({ target: p.user.name, href: `/providers/${p.slug}`, status: p.status }),
    ),
    load(
      "User",
      (ids) => prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } }),
      (u) => ({ target: `${u.name} (${u.email})` }),
    ),
    load(
      "Payment",
      (ids) => prisma.payment.findMany({ where: { id: { in: ids } }, select: { id: true, amount: true, orderId: true, order: { select: { client: person, provider: person } } } }),
      (p) => ({ target: `${formatUZS(p.amount)}, mijoz ${p.order.client.name}, ijodkor ${p.order.provider.name}`, href: `/orders/${p.orderId}` }),
    ),
    load(
      "Payout",
      (ids) => prisma.payout.findMany({ where: { id: { in: ids } }, select: { id: true, amount: true, provider: person, payment: { select: { orderId: true } } } }),
      (p) => ({ target: `${formatUZS(p.amount)}, ijodkor ${p.provider.name}`, href: `/orders/${p.payment.orderId}` }),
    ),
    load(
      "Order",
      (ids) => prisma.order.findMany({ where: { id: { in: ids } }, select: { id: true, client: person, provider: person } }),
      (o) => ({ target: `mijoz ${o.client.name}, ijodkor ${o.provider.name}`, href: `/orders/${o.id}` }),
    ),
    load(
      "Review",
      (ids) => prisma.review.findMany({ where: { id: { in: ids } }, select: { id: true, orderId: true, author: person, order: { select: { provider: person } } } }),
      (r) => ({ target: `${r.author.name} sharhi, ijodkor ${r.order.provider.name}`, href: `/orders/${r.orderId}` }),
    ),
    // No link to a chat: opening it would itself be recorded as one more look.
    load(
      "Conversation",
      (ids) => prisma.conversation.findMany({ where: { id: { in: ids } }, select: { id: true, userA: person, userB: person } }),
      (c) => ({ target: `${c.userA.name} va ${c.userB.name}` }),
    ),
  ]);
  return found;
}

/** Newest first. Without `adminId` it is everyone's; `creatorsOnly` keeps the decisions about creators. */
export async function getAdminHistory({ adminId, creatorsOnly, page }: { adminId?: string; creatorsOnly: boolean; page: number }) {
  const found = await prisma.auditLog.findMany({
    where: { action: { in: creatorsOnly ? CREATOR_ACTIONS : ALL_ACTIONS }, ...(adminId ? { actorId: adminId } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * HISTORY_PER_PAGE,
    // One more than a page, only to know whether there is an older one.
    take: HISTORY_PER_PAGE + 1,
    select: { id: true, action: true, entity: true, entityId: true, meta: true, createdAt: true, actor: person },
  });
  const shown = found.slice(0, HISTORY_PER_PAGE);
  const targets = await targetsOf(shown);

  const rows: HistoryRow[] = shown.map((r) => {
    const t = targets.get(`${r.entity}:${r.entityId}`);
    const resolution = r.action === "DISPUTE_RESOLVED" ? metaOf(r.meta).resolution : null;
    return {
      id: r.id,
      at: r.createdAt,
      adminName: r.actor?.name ?? "Nomaʼlum",
      label: ADMIN_ACTIONS[r.action as AdminAction] ?? r.action,
      target: t?.target ?? "Oʻchirilgan yozuv",
      href: t?.href ?? null,
      note: resolution === "release" ? "Pul ijodkorga oʻtkazildi" : resolution === "refund" ? "Pul mijozga qaytarildi" : null,
      status: t?.status ?? null,
    };
  });
  return { rows, hasOlder: found.length > HISTORY_PER_PAGE };
}
