import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/admin/users/[id]/password/route";
import { HttpError } from "@/lib/http";

// The route's own order of checks is what is tested here, so the database, the session and the audit log are stood in for.
const { findUnique, update, deleteMany, logAudit, requireRole, rateLimit } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
  deleteMany: vi.fn(),
  logAudit: vi.fn(),
  requireRole: vi.fn(),
  rateLimit: vi.fn(),
}));
vi.mock("@/lib/db", () => {
  const tx = { user: { update }, authToken: { deleteMany } };
  return { prisma: { user: { findUnique }, $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } };
});
// A cheap stand-in for bcrypt (the real one takes a good part of a second): the test checks that the hash is made FROM the shown password.
vi.mock("@/lib/auth", () => ({ requireRole, hashPassword: async (p: string) => `hash(${p})` }));
vi.mock("@/lib/audit", () => ({ logAudit }));
vi.mock("@/lib/rateLimit", () => ({ rateLimit }));

const ADMIN = { id: "admin1", email: "a@t.test", name: "Admin", role: "ADMIN" };
const call = (id = "u1") =>
  POST(new Request(`http://localhost/api/admin/users/${id}/password`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  for (const m of [findUnique, update, deleteMany, logAudit, requireRole, rateLimit]) m.mockReset();
  requireRole.mockResolvedValue(ADMIN);
  rateLimit.mockReturnValue(true);
  findUnique.mockResolvedValue({ id: "u1", email: "client@t.test", role: "CLIENT", isActive: true });
});

describe("POST /api/admin/users/[id]/password", () => {
  it("needs an admin: anyone else is refused before the database is touched", async () => {
    requireRole.mockRejectedValue(new HttpError(403, "Buning uchun sizda ruxsat yoʻq."));
    const res = await call();
    expect(res.status).toBe(403);
    expect(requireRole).toHaveBeenCalledWith("ADMIN");
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("gives a client a new password once, saves only its hash, ends their sessions and writes the audit log without the password", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.email).toBe("client@t.test");
    expect(body.password).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);

    expect(update).toHaveBeenCalledTimes(1);
    const { where, data } = update.mock.calls[0]![0];
    expect(where).toEqual({ id: "u1" });
    expect(data.passwordHash).toBe(`hash(${body.password})`);
    expect(data.tokenVersion).toEqual({ increment: 1 });
    // Old reset and Telegram links are deleted.
    expect(deleteMany.mock.calls[0]![0].where).toMatchObject({ userId: "u1", usedAt: null, kind: { in: ["reset", "telegram"] } });

    expect(logAudit).toHaveBeenCalledWith({ actorId: "admin1", action: "PASSWORD_RESET_BY_ADMIN", entity: "User", entityId: "u1" });
    expect(JSON.stringify(logAudit.mock.calls)).not.toContain(body.password);
  });

  it("works for a creator too, and makes a new password each time", async () => {
    findUnique.mockResolvedValue({ id: "u2", email: "creator@t.test", role: "PROVIDER", isActive: true });
    const a = await (await call("u2")).json();
    const b = await (await call("u2")).json();
    expect(a.password).not.toBe(b.password);
  });

  it("never resets an admin account", async () => {
    findUnique.mockResolvedValue({ id: "admin2", email: "other@t.test", role: "ADMIN", isActive: true });
    const res = await call("admin2");
    expect(res.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("refuses a deactivated account, and an account that is not there", async () => {
    findUnique.mockResolvedValue({ id: "u3", email: "gone@t.test", role: "CLIENT", isActive: false });
    expect((await call("u3")).status).toBe(409);
    findUnique.mockResolvedValue(null);
    expect((await call("nope")).status).toBe(404);
    expect(update).not.toHaveBeenCalled();
  });

  it("stops an admin who asks too many times", async () => {
    rateLimit.mockReturnValue(false);
    const res = await call();
    expect(res.status).toBe(429);
    expect(rateLimit.mock.calls[0]![0]).toBe("admin-reset:admin1");
    expect(update).not.toHaveBeenCalled();
  });
});
