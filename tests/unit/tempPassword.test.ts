import { describe, expect, it } from "vitest";
import { makeTempPassword } from "@/lib/tempPassword";
import { passwordSchema } from "@/lib/accountSchemas";

describe("makeTempPassword", () => {
  it("is three groups of four characters, and follows the sign-up rule for a password", () => {
    for (let i = 0; i < 200; i++) {
      const p = makeTempPassword();
      expect(p).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
      expect(p.length).toBeGreaterThanOrEqual(8);
      expect(p.length).toBeLessThanOrEqual(72);
    }
  });

  it("never uses a character that looks like another one", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) for (const ch of makeTempPassword().replaceAll("-", "")) seen.add(ch);
    for (const bad of "0Oo1lI2Zz5S") expect(seen.has(bad), bad).toBe(false);
    // And the whole alphabet does get used, so the draw is not stuck on a few characters.
    expect(seen.size).toBeGreaterThan(40);
  });

  it("gives a different password every time", () => {
    const all = new Set(Array.from({ length: 500 }, () => makeTempPassword()));
    expect(all.size).toBe(500);
  });

  it("is accepted as a new password by the settings form", () => {
    const p = makeTempPassword();
    expect(passwordSchema.safeParse({ currentPassword: "old-one-here", newPassword: p, confirmPassword: p }).success).toBe(true);
  });
});
