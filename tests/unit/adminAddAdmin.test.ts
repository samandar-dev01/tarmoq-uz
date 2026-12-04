import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { POST as changeEmail } from "@/app/api/account/email/route";
import { POST } from "@/app/api/admin/admins/route";
import { HttpError } from "@/lib/http";
import { isOwner } from "@/lib/owner";

// The route's own order of checks is what is tested here, so the database, the session and the audit log are stood in for.
const { findUnique, create, update, logAudit, requireRole, requireUser, requireCurrentPassword } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  requireUser: vi.fn(),
  logAudit: vi.fn(),
  requireRole: vi.fn(),
  requireCurrentPassword: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: { user: { findUnique } } }));
vi.mock("@/lib/auth", () => ({
  requireRole,
  requireUser,
  hashPassword: async (p: string) => `hash(${p})`,
  whileSignedIn: async (fn: (tx: unknown) => Promise<unknown>) => fn({ user: { create, update }, authToken: { deleteMany: async () => {} } }),
}));
vi.mock("@/lib/accountGuard", () => ({ requireCurrentPassword }));
vi.mock("@/lib/audit", () => ({ logAudit }));

const OWNER = { id: "admin1", email: "owner@t.test", name: "Owner", role: "ADMIN" };
const INPUT = { name: "Yangi Admin", email: " New@T.test ", currentPassword: "owner-password" };
const call = (body: unknown = INPUT) =>
  POST(new Request("http://localhost/api/admin/admins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const nothingWritten = () => {
  expect(create).not.toHaveBeenCalled();
  expect(logAudit).not.toHaveBeenCalled();
};

beforeEach(() => {
  for (const m of [findUnique, create, update, logAudit, requireRole, requireUser, requireCurrentPassword]) m.mockReset();
  vi.stubEnv("OWNER_EMAIL", " Owner@t.test ");
  requireRole.mockResolvedValue(OWNER);
  requireCurrentPassword.mockResolvedValue(undefined);
  findUnique.mockResolvedValue(null);
  create.mockResolvedValue({ id: "admin2", email: "new@t.test" });
});
afterEach(() => vi.unstubAllEnvs());

describe("who the owner is", () => {
  it("is the admin whose email is OWNER_EMAIL, however it is capitalised", () => {
    expect(isOwner(OWNER)).toBe(true);
    expect(isOwner({ role: "ADMIN", email: "other@t.test" })).toBe(false);
    expect(isOwner({ role: "CLIENT", email: "owner@t.test" })).toBe(false);
    expect(isOwner(null)).toBe(false);
  });

  it("is nobody when OWNER_EMAIL is empty", () => {
    vi.stubEnv("OWNER_EMAIL", "  ");
    expect(isOwner(OWNER)).toBe(false);
    expect(isOwner({ role: "ADMIN", email: "" })).toBe(false);
  });
});

describe("POST /api/admin/admins", () => {
  it("gives the owner a new admin account, saves only the password's hash and writes the audit log without it", async () => {
    const res = await call();
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await res.json();
    expect(body.email).toBe("new@t.test");
    expect(body.password).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);

    expect(requireCurrentPassword).toHaveBeenCalledWith("admin1", "owner-password");
    expect(create.mock.calls[0]![0].data).toEqual({ name: "Yangi Admin", email: "new@t.test", role: "ADMIN", passwordHash: `hash(${body.password})` });
    expect(logAudit).toHaveBeenCalledWith({ actorId: "admin1", action: "ADMIN_CREATED", entity: "User", entityId: "admin2", meta: { email: "new@t.test" } });
    expect(JSON.stringify(logAudit.mock.calls)).not.toContain(body.password);
  });

  it("refuses an admin who is not the owner, before looking at what was sent", async () => {
    requireRole.mockResolvedValue({ ...OWNER, id: "admin9", email: "helper@t.test" });
    expect((await call()).status).toBe(403);
    expect(requireCurrentPassword).not.toHaveBeenCalled();
    expect(findUnique).not.toHaveBeenCalled();
    nothingWritten();
  });

  it("refuses everyone when OWNER_EMAIL is not set", async () => {
    vi.stubEnv("OWNER_EMAIL", "");
    expect((await call()).status).toBe(403);
    nothingWritten();
  });

  it("refuses anyone who is not an admin", async () => {
    requireRole.mockRejectedValue(new HttpError(403, "Buning uchun sizda ruxsat yoʻq."));
    expect((await call()).status).toBe(403);
    expect(requireRole).toHaveBeenCalledWith("ADMIN");
    nothingWritten();
  });

  it("needs the owner's own password", async () => {
    requireCurrentPassword.mockRejectedValue(new HttpError(400, "Joriy parol notoʻgʻri."));
    expect((await call()).status).toBe(400);
    expect(findUnique).not.toHaveBeenCalled();
    nothingWritten();
  });

  it("never turns an existing account into an admin", async () => {
    findUnique.mockResolvedValue({ id: "u1" });
    expect((await call()).status).toBe(409);
    nothingWritten();
  });

  it("answers the same when the address is taken at the last moment", async () => {
    create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("taken", { code: "P2002", clientVersion: "5" }));
    expect((await call()).status).toBe(409);
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("checks the name and the email", async () => {
    expect((await call({ ...INPUT, name: "A" })).status).toBe(400);
    expect((await call({ ...INPUT, email: "not-an-email" })).status).toBe(400);
    nothingWritten();
  });
});

describe("the owner's email address in Settings", () => {
  const change = (email: string) =>
    changeEmail(new Request("http://localhost/api/account/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, currentPassword: "x" }) }));

  // No account holds the address here (a mistyped OWNER_EMAIL, or an owner who moved to another one).
  it("can not be taken by another admin, who would become the owner", async () => {
    requireUser.mockResolvedValue({ id: "admin9", email: "helper@t.test", role: "ADMIN" });
    expect((await change("OWNER@t.test")).status).toBe(409);
    expect(update).not.toHaveBeenCalled();
  });

  it("does not stop an admin from moving to any other address", async () => {
    requireUser.mockResolvedValue({ id: "admin9", email: "helper@t.test", role: "ADMIN" });
    expect((await change("helper2@t.test")).status).toBe(200);
    expect(update).toHaveBeenCalledTimes(1);
  });
});
