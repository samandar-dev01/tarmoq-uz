import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_ACTIONS, CREATOR_ACTIONS, getAdminHistory, getAdminSummaries, HISTORY_PER_PAGE } from "@/lib/adminActivity";

const db = vi.hoisted(() => ({
  auditLog: { groupBy: vi.fn(), findMany: vi.fn() },
  payout: { groupBy: vi.fn(), findMany: vi.fn() },
  user: { findMany: vi.fn() },
  providerProfile: { findMany: vi.fn() },
  payment: { findMany: vi.fn() },
  order: { findMany: vi.fn() },
  review: { findMany: vi.fn() },
  conversation: { findMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const NOW = new Date("2026-12-04T12:00:00Z");
const person = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, email: `${id}@t.test`, role: "ADMIN", isActive: true, lastSeenAt: null, ...over });
const row = (id: string, action: string, entity: string, entityId: string, over: Record<string, unknown> = {}) => ({
  id, action, entity, entityId, meta: null, createdAt: NOW, actor: { name: "Aziza" }, ...over,
});

beforeEach(() => {
  for (const model of Object.values(db)) for (const fn of Object.values(model)) (fn as ReturnType<typeof vi.fn>).mockReset().mockResolvedValue([]);
});

describe("numbers for each admin", () => {
  it("adds up each admin's own actions and money, and includes an admin who has done nothing", async () => {
    db.auditLog.groupBy
      .mockResolvedValueOnce([
        { actorId: "a1", action: "PROVIDER_APPROVE", _count: { _all: 3 } },
        { actorId: "a1", action: "PAYMENT_CONFIRMED", _count: { _all: 2 } },
        { actorId: "gone", action: "PROVIDER_APPROVE", _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([{ actorId: "a1", _count: { _all: 4 } }]);
    db.auditLog.findMany.mockResolvedValue([
      { actorId: "a1", meta: { amount: 100_000 } },
      { actorId: "a1", meta: { amount: 50_000 } },
      { actorId: "gone", meta: null },
    ]);
    db.payout.groupBy.mockResolvedValue([{ paidById: "a1", _sum: { amount: 70_000 } }]);
    db.user.findMany.mockResolvedValue([person("a1"), person("a2"), person("gone", { role: "CLIENT" })]);

    const [a1, a2, gone] = await getAdminSummaries(NOW);
    expect(a1).toMatchObject({ counts: { PROVIDER_APPROVE: 3, PAYMENT_CONFIRMED: 2 }, recent: 4, confirmedSum: 150_000, payoutSum: 70_000, isAdmin: true });
    expect(a2).toMatchObject({ counts: {}, recent: 0, confirmedSum: 0, payoutSum: 0 });
    // Someone who is no longer an admin keeps their history.
    expect(gone).toMatchObject({ counts: { PROVIDER_APPROVE: 1 }, isAdmin: false });
    expect(db.user.findMany.mock.calls[0]![0].where).toEqual({ OR: [{ role: "ADMIN" }, { id: { in: ["a1", "gone"] } }] });
    // The last 30 days.
    expect(db.auditLog.groupBy.mock.calls[1]![0].where.createdAt).toEqual({ gte: new Date("2026-11-04T12:00:00Z") });
  });
});

describe("who did what to whom", () => {
  it("names the creator each decision was about, with where they stand now", async () => {
    db.auditLog.findMany.mockResolvedValue([row("l1", "PROVIDER_APPROVE", "ProviderProfile", "p1")]);
    db.providerProfile.findMany.mockResolvedValue([{ id: "p1", slug: "sevara", status: "APPROVED", user: { name: "Sevara" } }]);

    const { rows, hasOlder } = await getAdminHistory({ creatorsOnly: true, page: 1 });
    expect(rows).toEqual([
      { id: "l1", at: NOW, adminName: "Aziza", label: "Ijodkorni tasdiqladi", target: "Sevara", href: "/providers/sevara", note: null, status: "APPROVED" },
    ]);
    expect(hasOlder).toBe(false);
    expect(db.auditLog.findMany.mock.calls[0]![0].where).toEqual({ action: { in: CREATOR_ACTIONS } });
    // Nothing is looked up for kinds of record that are not on the page.
    expect(db.order.findMany).not.toHaveBeenCalled();
  });

  it("keeps one admin's actions, says how a dispute ended, and survives a record that was deleted", async () => {
    db.auditLog.findMany.mockResolvedValue([
      row("l1", "DISPUTE_RESOLVED", "Order", "o1", { meta: { resolution: "refund" } }),
      row("l2", "CLIENT_SUSPENDED", "User", "deleted"),
      row("l3", "CHAT_VIEWED", "Conversation", "c1"),
    ]);
    db.order.findMany.mockResolvedValue([{ id: "o1", client: { name: "Ali" }, provider: { name: "Vali" } }]);
    db.conversation.findMany.mockResolvedValue([{ id: "c1", userA: { name: "Ali" }, userB: { name: "Vali" } }]);

    const { rows } = await getAdminHistory({ adminId: "a1", creatorsOnly: false, page: 1 });
    expect(db.auditLog.findMany.mock.calls[0]![0].where).toEqual({ action: { in: Object.keys(ADMIN_ACTIONS) }, actorId: "a1" });
    expect(rows[0]).toMatchObject({ target: "mijoz Ali, ijodkor Vali", href: "/orders/o1", note: "Pul mijozga qaytarildi" });
    expect(rows[1]).toMatchObject({ target: "Oʻchirilgan yozuv", href: null });
    expect(rows[2]).toMatchObject({ target: "Ali va Vali", href: null });
  });

  it("is read a page at a time", async () => {
    db.auditLog.findMany.mockResolvedValue(Array.from({ length: HISTORY_PER_PAGE + 1 }, (_, i) => row(`l${i}`, "CHAT_VIEWED", "Conversation", "c1")));
    const { rows, hasOlder } = await getAdminHistory({ creatorsOnly: false, page: 3 });
    expect(rows).toHaveLength(HISTORY_PER_PAGE);
    expect(hasOlder).toBe(true);
    expect(db.auditLog.findMany.mock.calls[0]![0]).toMatchObject({ skip: 2 * HISTORY_PER_PAGE, take: HISTORY_PER_PAGE + 1 });
  });
});

// A new admin button whose action is not in the list would be missing from the owner's numbers without anyone noticing.
describe("the list of admin actions", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));

  it("has every action an admin route writes to the audit log", () => {
    const written = files(join(__dirname, "..", "..", "src", "app", "api", "admin"))
      .flatMap((path) => [...readFileSync(path, "utf8").matchAll(/action: [^\n]*?(?=, entity)/g)])
      .flatMap((m) => [...m[0].matchAll(/"([A-Z_]{5,})"/g)].map((x) => x[1]!));
    expect(written.length).toBeGreaterThan(4);
    for (const action of written) expect(Object.keys(ADMIN_ACTIONS)).toContain(action);
  });
});
