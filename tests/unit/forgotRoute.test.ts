import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/forgot/route";
import { clearAllLimits } from "@/lib/rateLimit";

// Who gets a reset link. The database and the mail are stood in for.
const { findUnique, sendResetLink, mail } = vi.hoisted(() => ({ findUnique: vi.fn(), sendResetLink: vi.fn(), mail: { on: true } }));
vi.mock("@/lib/db", () => ({ prisma: { user: { findUnique } } }));
vi.mock("@/lib/authTokens", () => ({ sendResetLink }));
vi.mock("@/lib/mail", () => ({ mailEnabled: () => mail.on }));

const account = (id: string, email: string, isActive: boolean, passwordHash: string | null) => ({ id, email, isActive, passwordHash });
const accounts = [
  account("u1", "password@t.test", true, "a-password-hash"),
  // Made through "Continue with Google", or its password was removed when the owner of the address arrived that way.
  account("u2", "google@t.test", true, null),
  account("u3", "off@t.test", false, "a-password-hash"),
  account("u4", "off-google@t.test", false, null),
];

let n = 0;
const forgot = (email: string) =>
  POST(
    new Request("http://localhost/api/auth/forgot", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.4.0.${++n}` },
      body: JSON.stringify({ email }),
    }),
  );

beforeEach(() => {
  mail.on = true;
  clearAllLimits();
  findUnique.mockReset();
  findUnique.mockImplementation(async ({ where }: { where: { email: string } }) => accounts.find((a) => a.email === where.email) ?? null);
  sendResetLink.mockReset();
  sendResetLink.mockResolvedValue(true);
});

describe("POST /api/auth/forgot", () => {
  it("sends a link to an account with a password", async () => {
    expect((await forgot("password@t.test")).status).toBe(200);
    expect(sendResetLink).toHaveBeenCalledTimes(1);
    expect(sendResetLink.mock.calls[0]![0]).toMatchObject({ id: "u1", email: "password@t.test" });
  });

  it("sends one to an account with no password too, so its owner can set one", async () => {
    expect((await forgot("google@t.test")).status).toBe(200);
    expect(sendResetLink).toHaveBeenCalledTimes(1);
    expect(sendResetLink.mock.calls[0]![0]).toMatchObject({ id: "u2", email: "google@t.test" });
  });

  it("sends nothing to a deactivated account or an unknown address, and answers every address the same", async () => {
    for (const email of ["off@t.test", "off-google@t.test", "nobody@t.test"]) {
      const res = await forgot(email);
      expect(res.status, email).toBe(200);
      expect(await res.json(), email).toEqual({ ok: true });
    }
    expect(sendResetLink).not.toHaveBeenCalled();
    expect(await (await forgot("google@t.test")).json()).toEqual({ ok: true });
  });

  it("does nothing while the site can not send email", async () => {
    mail.on = false;
    expect((await forgot("google@t.test")).status).toBe(404);
    expect(findUnique).not.toHaveBeenCalled();
    expect(sendResetLink).not.toHaveBeenCalled();
  });
});
