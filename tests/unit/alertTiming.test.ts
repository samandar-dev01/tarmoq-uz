import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as resolveDispute } from "@/app/api/admin/orders/[id]/resolve/route";
import { POST as answerOffer } from "@/app/api/offers/[id]/route";
import { POST as approve } from "@/app/api/orders/[id]/approve/route";
import { POST as cancel } from "@/app/api/orders/[id]/cancel/route";
import { POST as dispute } from "@/app/api/orders/[id]/dispute/route";
import { POST as revision } from "@/app/api/orders/[id]/revision/route";
import { POST as placeOrder } from "@/app/api/orders/route";
import { POST as whopWebhook } from "@/app/api/payments/whop/webhook/route";
import { confirmManualPayment, rejectManualPayment } from "@/lib/payments/manual";
import { confirmPayment } from "@/lib/payments/sandbox";
import { clearAllLimits } from "@/lib/rateLimit";

// WHEN a creator is alerted: from every road that makes one of the six events, only once the change is saved, and without
// the request waiting for Telegram. `alertCreator` is stood in for by a promise that never ends: a route that awaited it
// would hang here. The real routes run; the database and everything around it are stood in for.

const run = vi.hoisted(() => ({
  /** Set by the stand-in database when a transaction has committed. */
  committed: false,
  /** Makes the commit itself fail, after all the work inside the transaction went well. */
  failCommit: false,
  /** Every order change finds the order already changed by someone else. */
  stale: false,
  alerts: [] as { args: unknown[]; committed: boolean }[],
  user: { id: "client1", role: "CLIENT", name: "Client" },
  order: {} as Record<string, unknown>,
  actor: "client",
}));

vi.mock("@/lib/creatorAlerts", () => ({
  alertCreator: (...args: unknown[]) => {
    run.alerts.push({ args, committed: run.committed });
    return new Promise<void>(() => {});
  },
}));
vi.mock("@/lib/db", () => {
  const service = {
    id: "s1", title: "Reel", isActive: true, price: 100_000, deliveryDays: 2, revisions: 1, questions: [],
    profile: { userId: "creator1", status: "APPROVED", user: { name: "Creator", isActive: true } },
  };
  const payment = { id: "pay1", orderId: "o1", amount: 100_000, status: "REQUIRES_PAYMENT", providerPaymentId: null };
  const changed = async () => ({ count: run.stale ? 0 : 1 });
  const prisma: any = {
    service: { findUnique: async () => service },
    user: { findUniqueOrThrow: async () => ({ name: "Someone" }) },
    offer: {
      findFirst: async () => ({ id: "f1", clientId: "client1", providerId: "creator1", conversationId: "c1", description: "d", price: 100_000, deliveryDays: 2, revisions: 1, service }),
      updateMany: changed,
      update: async () => ({}),
    },
    order: {
      create: async () => ({ id: "o1", status: "AWAITING_PAYMENT" }),
      findUnique: async () => run.order,
      findFirst: async () => ({ ...run.order, status: run.stale ? "IN_PROGRESS" : "AWAITING_PAYMENT" }),
      findUniqueOrThrow: async () => ({ status: run.stale ? "CANCELLED" : "AWAITING_PAYMENT", agreedPrice: 100_000, clientId: "client1" }),
      updateMany: changed,
    },
    payment: {
      // Whop asks by its page's id first; inside the transaction, by its payment's id (not counted yet).
      findUnique: async ({ where }: any) =>
        where.providerPaymentId ? null : where.providerRef ? { ...payment, provider: "whop" } : { ...payment, provider: "manual" },
      findUniqueOrThrow: async () => payment,
      findFirst: async () => payment,
      count: async () => 0,
      create: async () => payment,
      update: async () => payment,
      updateMany: changed,
    },
    delivery: { count: async () => 1 },
    orderRequest: { count: async () => 0 },
    providerProfile: { updateMany: changed },
    conversation: { create: async () => ({ id: "c1" }) },
    message: { create: async () => ({}) },
    // The lock on the two accounts of a new order (src/lib/accountMode.ts): both are on the right side.
    $queryRaw: async () => [{}],
    $transaction: async (work: any) => {
      run.committed = false;
      const result = await work(prisma);
      if (run.failCommit) throw new Error("the commit failed");
      run.committed = true;
      return result;
    },
  };
  return { prisma };
});
vi.mock("@/lib/auth", () => ({ requireRole: async () => run.user }));
vi.mock("@/lib/orders", () => ({ getParticipantOrder: async () => ({ order: run.order, actor: run.actor }) }));
vi.mock("@/lib/messaging", () => ({ postOrderMessage: async () => {} }));
vi.mock("@/lib/notifications", () => ({ notifyOrder: async () => {}, notifyUser: async () => {} }));
vi.mock("@/lib/placeOrder", () => ({ createAcceptedAgreement: async () => {} }));
vi.mock("@/lib/orderLock", () => ({ lockOrder: async () => {} }));
vi.mock("@/lib/audit", () => ({ logAudit: async () => {} }));
vi.mock("@/lib/publicCache", () => ({ invalidatePublicListing: () => {} }));
vi.mock("@/lib/payments/escrow", () => ({
  releaseEscrow: async () => ({}),
  refundEscrow: async () => ({}),
  markPaymentHeld: async () => {
    if (run.stale) throw new Error("the order is not waiting for this payment");
  },
}));

const post = (route: (req: Request, ctx: any) => Promise<Response>, body: unknown = {}) =>
  route(new Request("http://localhost/api/test", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: "o1" }),
  });

const as = (id: string, role: string) => (run.user = { id, role, name: id });
const orderIs = (status: string, actor = "client") => {
  run.order = { id: "o1", status, clientId: "client1", providerId: "creator1", agreedPrice: 100_000, revisionsUsed: 0, revisionsAllowed: 1 };
  run.actor = actor;
};

const WHOP_SECRET = "ws_test_secret";
/** Whop's webhook, signed, with Whop's own API stood in for. */
function whopSays() {
  vi.stubEnv("WHOP_API_KEY", "key");
  vi.stubEnv("WHOP_ACCOUNT_ID", "biz_1");
  vi.stubEnv("WHOP_WEBHOOK_SECRET", WHOP_SECRET);
  vi.stubGlobal("fetch", async () => Response.json({ id: "whop_pay_1", status: "paid", checkout_configuration_id: "ch_1", presentment_total: { amount: "100000", currency: "uzs" } }));
  const body = JSON.stringify({ type: "payment.succeeded", data: { id: "whop_pay_1" } });
  const time = String(Math.floor(Date.now() / 1000));
  const signature = `v1,${createHmac("sha256", WHOP_SECRET).update(`msg_1.${time}.${body}`).digest("base64")}`;
  return whopWebhook(new Request("http://localhost/api/payments/whop/webhook", { method: "POST", headers: { "webhook-id": "msg_1", "webhook-timestamp": time, "webhook-signature": signature }, body }));
}

const CARD = { number: "4242424242424242", expMonth: 12, expYear: 2040, cvc: "123" };

type Road = { name: string; kind: string; actor: string; go: () => Promise<unknown> };
const ROADS: Road[] = [
  { name: "a client orders a package", kind: "order_new", actor: "client1", go: () => post(placeOrder, { serviceId: "s1", brief: "Toʻy uchun qisqa video kerak, ikki daqiqa.", accept: true }) },
  { name: "a client accepts an offer", kind: "order_new", actor: "client1", go: () => post(answerOffer, { action: "accept", accept: true }) },
  { name: "test cards pay", kind: "payment", actor: "client1", go: () => (orderIs("AWAITING_PAYMENT"), confirmPayment({ orderId: "o1", paymentId: "pay1", clientId: "client1", card: CARD })) },
  { name: "the admin confirms a card transfer", kind: "payment", actor: "admin1", go: () => confirmManualPayment("pay1", "admin1") },
  { name: "Whop's webhook reports a payment", kind: "payment", actor: "client1", go: whopSays },
  { name: "a client asks for a revision", kind: "revision", actor: "client1", go: () => (orderIs("DELIVERED"), post(revision, { note: "Musiqani almashtiring, iltimos." })) },
  { name: "a dispute is opened", kind: "dispute", actor: "client1", go: () => (orderIs("IN_PROGRESS"), post(dispute, { reason: "Ish vaqtida topshirilmadi." })) },
  { name: "a client accepts the work", kind: "completed", actor: "client1", go: () => (orderIs("DELIVERED"), post(approve)) },
  { name: "an order is cancelled", kind: "cancelled", actor: "client1", go: () => (orderIs("REQUESTED"), post(cancel)) },
  { name: "the admin refunds a dispute", kind: "cancelled", actor: "admin1", go: () => (as("admin1", "ADMIN"), orderIs("DISPUTED", "admin"), post(resolveDispute, { resolution: "refund" })) },
];

beforeEach(() => {
  Object.assign(run, { committed: false, failCommit: false, stale: false, alerts: [] });
  as("client1", "CLIENT");
  orderIs("REQUESTED");
  clearAllLimits();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const status = (result: unknown) => (result instanceof Response ? result.status : 200);

describe("the creator is alerted once the change is saved, and the request does not wait", () => {
  for (const road of ROADS) {
    it(`${road.name}: one "${road.kind}" alert, after the commit`, async () => {
      const result = await road.go(); // would time out if the route awaited the alert
      expect(status(result)).toBeLessThan(300);
      expect(run.alerts).toEqual([{ args: ["o1", road.actor, road.kind], committed: true }]);
    });

    it(`${road.name}: nothing is sent when the save fails`, async () => {
      run.failCommit = true;
      const result = await road.go().catch(() => "threw");
      expect(result === "threw" || status(result) >= 400).toBe(true);
      expect(run.alerts).toEqual([]);
    });
  }
});

describe("no alert where nothing happened", () => {
  it("an order someone else has just changed", async () => {
    run.stale = true;
    orderIs("DELIVERED");
    expect((await post(approve)).status).toBe(409);
    expect((await post(revision, { note: "Musiqani almashtiring, iltimos." })).status).toBe(409);
    expect((await post(cancel).catch(() => null))?.status).toBeGreaterThanOrEqual(400);
    expect(run.alerts).toEqual([]);
  });

  it("a declined test card, a rejected card transfer, a declined offer", async () => {
    orderIs("AWAITING_PAYMENT");
    expect(await confirmPayment({ orderId: "o1", paymentId: "pay1", clientId: "client1", card: { ...CARD, number: "4000000000000002" } })).toMatchObject({ ok: false });
    await rejectManualPayment("pay1", "admin1");
    expect((await post(answerOffer, { action: "decline" })).status).toBe(200);
    expect(run.alerts).toEqual([]);
  });

  it("a dispute the admin closes for the creator (not one of the six events)", async () => {
    as("admin1", "ADMIN");
    orderIs("DISPUTED", "admin");
    expect((await post(resolveDispute, { resolution: "release" })).status).toBe(200);
    expect(run.alerts).toEqual([]);
  });
});
