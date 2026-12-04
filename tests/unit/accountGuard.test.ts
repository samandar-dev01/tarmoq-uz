import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireCurrentPassword } from "@/lib/accountGuard";
import { HttpError } from "@/lib/http";
import { LIMITS, clearAllLimits } from "@/lib/rateLimit";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/auth";

vi.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findUnique: vi.fn().mockResolvedValue({ passwordHash: "hash" }),
    },
  },
}));

vi.mock("@/lib/auth", () => ({
  verifyPassword: vi.fn(),
}));

describe("requireCurrentPassword", () => {
  beforeEach(() => {
    clearAllLimits();
    vi.clearAllMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ passwordHash: "hash" } as any);
    vi.mocked(verifyPassword).mockReset();
    vi.mocked(verifyPassword).mockResolvedValue(false);
  });

  it("a burst of simultaneous wrong guesses cannot exceed the limit", async () => {
    const N = LIMITS.accountPasswordFailures.limit;
    vi.mocked(verifyPassword).mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(false), 20)),
    );

    const promises = Array.from({ length: 12 }, () => requireCurrentPassword("u1", "wrong"));
    const results = await Promise.allSettled(promises);

    expect(results).toHaveLength(12);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
    expect(vi.mocked(verifyPassword).mock.calls.length).toBeLessThanOrEqual(N);

    const rejections400 = results.filter(
      (r) => r.status === "rejected" && r.reason instanceof HttpError && r.reason.status === 400,
    );
    const rejections429 = results.filter(
      (r) => r.status === "rejected" && r.reason instanceof HttpError && r.reason.status === 429,
    );

    expect(rejections400).toHaveLength(N);
    expect(rejections429).toHaveLength(12 - N);
  });

  it("a wrong password is a 400 field error on currentPassword", async () => {
    vi.mocked(verifyPassword).mockResolvedValue(false);

    let error: unknown;
    try {
      await requireCurrentPassword("u1", "wrong");
    } catch (err) {
      error = err;
    }

    expect(error).toBeInstanceOf(HttpError);
    const httpError = error as HttpError;
    expect(httpError.status).toBe(400);
    expect(httpError.details).toEqual({ field: "currentPassword" });
  });

  it("a right password resolves and clears the count", async () => {
    const N = LIMITS.accountPasswordFailures.limit;
    vi.mocked(verifyPassword).mockResolvedValue(false);

    for (let i = 0; i < N - 1; i++) {
      let error: unknown;
      try {
        await requireCurrentPassword("u1", "wrong");
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
    }

    vi.mocked(verifyPassword).mockResolvedValue(true);
    await expect(requireCurrentPassword("u1", "correct")).resolves.toBeUndefined();

    vi.mocked(verifyPassword).mockResolvedValue(false);
    for (let i = 0; i < N; i++) {
      let error: unknown;
      try {
        await requireCurrentPassword("u1", "wrong");
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
    }
  });

  it("different people have separate counters", async () => {
    const N = LIMITS.accountPasswordFailures.limit;
    vi.mocked(verifyPassword).mockResolvedValue(false);

    for (let i = 0; i < N; i++) {
      let error: unknown;
      try {
        await requireCurrentPassword("u1", "wrong");
      } catch (err) {
        error = err;
      }
      expect(error).toBeInstanceOf(HttpError);
      expect((error as HttpError).status).toBe(400);
    }

    let u1LimitedError: unknown;
    try {
      await requireCurrentPassword("u1", "wrong");
    } catch (err) {
      u1LimitedError = err;
    }
    expect(u1LimitedError).toBeInstanceOf(HttpError);
    expect((u1LimitedError as HttpError).status).toBe(429);

    let u2Error: unknown;
    try {
      await requireCurrentPassword("u2", "wrong");
    } catch (err) {
      u2Error = err;
    }
    expect(u2Error).toBeInstanceOf(HttpError);
    expect((u2Error as HttpError).status).toBe(400);
  });
});
